import {declarations} from '../services/evidenceReader.js';
import { Timestamp } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { callableOptions } from "../config/runtime.js";
import { collections, leagueStateDocumentId } from "../domain/collections.js";
import { grandOpening } from "../domain/grandOpening.js";
import { TROPHIES } from "../engines/recognitionCatalogue.js";
import { holderAt, type TrophyStanding } from "../engines/trophies.js";
import { readTrophies } from "../services/competitiveRecordsProjection.js";
import { iso, playerMap, publicPlayer } from "./querySupport.js";

interface SeasonDocument {
  name?: string;
  warRoom?: {
    status?: string;
    openedAt?: Timestamp | null;
    openedByRivalryId?: string | null;
    engineVersion?: string | null;
  } | null;
}

interface ChallengeDocument {
  challengeRevision?: number;
  seasonId?: string | null;
  pairId?: string | null;
  challengerPlayerId?: string;
  challengedPlayerId?: string;
  status?: string;
  createdAt?: Timestamp | null;
  respondedAt?: Timestamp | null;
  completedAt?: Timestamp | null;
  archivedAt?: Timestamp | null;
  matchId?: string | null;
  winningPlayerIds?: string[];
}

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
/** The emblems under the Emperor. A trophy without a holder is left out. */
export function trophyEmblems(rows: readonly TrophyStanding[], nameOf: (playerId: string) => string, nowMs: number) {
  const holder = (id: string) => holderAt(rows.find(row => row.trophyId === id), nowMs);
  const castle = holder("AR2_TROPHY_SWIFT_ASCENT"), wonder = holder("AR2_TROPHY_WONDER");
  return {
    ...(castle ? { "Fast Castle": { holder: nameOf(castle.playerId), record: `Castle Age at ${clock(-castle.score)}` } } : {}),
    ...(wonder ? { Wonder: { holder: nameOf(wonder.playerId), record: `Wonder victories: ${Math.floor(wonder.score / 1e6)}` } } : {}),
  };
}

/** The trophy box of the Players tab until the Grand Opening (12 §15.1): nothing at all before a trophy has a holder. Of
 * the other one it says only that it exists. */
export function trophyCase(rows: readonly TrophyStanding[], nameOf: (playerId: string) => string, nowMs: number) {
  const held = Object.entries(trophyEmblems(rows, nameOf, nowMs)).map(([name, award]) => ({ name, ...award }));
  return held.length ? { held, unclaimed: TROPHIES.length - held.length } : null;
}

export const getWarRoom = onCall(callableOptions, async (request) => {
  const actor = await requireLeaguePlayer(request);
  const state = await db.collection(collections.leagueState).doc(leagueStateDocumentId).get();
  const activeSeasonId = state.exists && typeof state.data()?.activeSeasonId === "string"
    ? state.data()!.activeSeasonId as string
    : null;

  const empty = {
    schemaVersion: "WAR_ROOM_V1",
    generatedAt: new Date().toISOString(),
    visible: true,
    status: "CLOSED",
    activeSeason: null,
    qualification: { status: "PENDING_SOURCE", canIssueChallenges: false, canRespond: false },
    standingsStatus: "PENDING_REVIEW",
    leaderboard: [],
    rivalries: [],
    viewer: {
      playerId: actor.playerId,
      canChallenge: false,
      qualifiedRivals: [],
      rivalries: [],
      pendingIncomingChallenge: null,
    },
    challenges: [],
    viewerChallenges: [],
  };
  if (!activeSeasonId) return { ...empty, visible: false };

  // Before the Grand Opening the season room, its dates and every legacy invitation are sealed: each
  // exists only where rivalry had qualified. Stored records and settled Battles are untouched.
  if (!grandOpening(state.data()?.personalityRevelation).open) {
    const named = await db.collection(collections.seasons).doc(activeSeasonId).get();
    return {
      ...empty,
      activeSeason: { seasonId: activeSeasonId, name: named.data()?.name ?? activeSeasonId, openedAt: null, engineVersion: null },
    };
  }

  // Challenge history is private to its two participants. Do not return the
  // previous season-wide challenges collection to every active member.
  const seasonRef = db.collection(collections.seasons).doc(activeSeasonId);
  const [seasonSnapshot, sent, received, playersSnapshot, trophies] = await Promise.all([
    seasonRef.get(),
    declarations.challenge.collection(db).where("challengerPlayerId", "==", actor.playerId).get(),
    declarations.challenge.collection(db).where("challengedPlayerId", "==", actor.playerId).get(),
    db.collection(collections.players).get(),
    readTrophies(activeSeasonId),
  ]);
  const season = seasonSnapshot.exists ? seasonSnapshot.data() as SeasonDocument : {};
  const players = playerMap(playersSnapshot);
  const docs = new Map([...sent.docs, ...received.docs]
    .filter(document => (declarations.challenge.from(document).payload as ChallengeDocument).seasonId === activeSeasonId)
    .filter(document => {
      const row = declarations.challenge.from(document).payload as ChallengeDocument;
      return row.challengerPlayerId === actor.playerId || row.challengedPlayerId === actor.playerId;
    })
    .map(document => [document.id, document]));

  const entries = (await Promise.all([...docs.values()].map(async document => {
    await declarations.challenge.verified(document);
    const current = declarations.challenge.from(document).payload as ChallengeDocument;
    const currentRevision = Number(current.challengeRevision ?? 1);
    const history = await document.ref.collection("history").get();
    // History is not a source of new eligibility. Read only canonical prior
    // revisions of this authorized pair; foreign/duplicate aliases are ignored.
    const archived = history.docs.filter(row => {
      const value = row.data() as ChallengeDocument;
      const revision = Number(value.challengeRevision ?? 1);
      return Number.isSafeInteger(revision) && revision > 0 && revision < currentRevision &&
        row.id === `R${revision}` && value.seasonId === activeSeasonId &&
        (value.challengerPlayerId === actor.playerId || value.challengedPlayerId === actor.playerId) &&
        ((value.challengerPlayerId === current.challengerPlayerId && value.challengedPlayerId === current.challengedPlayerId) ||
          (value.challengerPlayerId === current.challengedPlayerId && value.challengedPlayerId === current.challengerPlayerId));
    }).map(row => ({challenge: row.data() as ChallengeDocument, archived: true}));
    return [{challenge: current, archived: false}, ...archived].map(entry => ({
      ...entry, challengeId: document.id, currentRevision, currentStatus: current.status ?? "UNKNOWN",
    }));
  }))).flat();
  const viewerChallenges = entries.map(entry => {
    const challenge = entry.challenge;
    const revision = Number(challenge.challengeRevision ?? 1);
    return {
      challengeId: entry.challengeId,
      challengeEntryId: `${entry.challengeId}:R${revision}`,
      challengeRevision: revision,
      historyState: entry.archived ? "ARCHIVED" : "CURRENT",
      currentChallengeRevision: entry.currentRevision,
      currentChallengeStatus: entry.currentStatus,
      archivedAt: entry.archived ? iso(challenge.archivedAt) : null,
      pairId: challenge.pairId ?? null,
      challenger: publicPlayer(challenge.challengerPlayerId ?? "UNKNOWN", players.get(challenge.challengerPlayerId ?? "")),
      challenged: publicPlayer(challenge.challengedPlayerId ?? "UNKNOWN", players.get(challenge.challengedPlayerId ?? "")),
      status: challenge.status ?? "UNKNOWN",
      matchId: challenge.matchId ?? null,
      winners: (challenge.winningPlayerIds ?? []).map(playerId => publicPlayer(playerId, players.get(playerId))),
      createdAt: iso(challenge.createdAt),
      respondedAt: iso(challenge.respondedAt),
      completedAt: iso(challenge.completedAt),
      eligibilityReview: "PENDING_SOURCE",
      canRespond: false,
    };
  }).sort((left, right) =>
    String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? "")) ||
    left.challengeId.localeCompare(right.challengeId) || right.challengeRevision - left.challengeRevision);

  // Historical legacy rivalry rows/QUALIFIED flags and proposed, private
  // six-track simulations are NOT published current Relationship authority.
  // Therefore no stage-3 challenger, eligible pair or challenge-dependent
  // leaderboard may be represented as verified in this release slice.
  return {
    ...empty,
    // The legacy season status and dates came from rivalry scores; they are not revived by the opening.
    status: "PENDING_SOURCE",
    activeSeason: {
      seasonId: activeSeasonId,
      name: season.name ?? activeSeasonId,
      openedAt: null,
      engineVersion: null,
    },
    challenges: viewerChallenges,
    viewerChallenges,
    trophies: trophyEmblems(trophies, id => publicPlayer(id, players.get(id)).steamName, Date.now()),
  };
});

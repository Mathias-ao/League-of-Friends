import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { callableOptions } from "../config/runtime.js";
import { collections, leagueStateDocumentId } from "../domain/collections.js";
import { grandOpening } from "../domain/grandOpening.js";
import { publicBattles, type HighDistinctionBattle } from "../engines/highDistinctions.js";
import type { Player } from "../domain/types.js";
import {maskUnavailableSeasonAwards} from "../engines/seasonPoints.js";
import {readSeasonCompetitionRecords} from './seasonCompetitionRecord.js';
import { iso, playerMap, publicPlayer } from "./querySupport.js";

interface PlayerProfileInput {
  playerId?: string;
}

interface CompetitionStatsDocument {
  schemaVersion?: string;
  playerId?: string;
  seasonId?: string;
  matchesPlayed?: number;
  matchesWon?: number;
  matchesLost?: number;
  currentWinStreak?: number;
  currentLossStreak?: number;
  longestWinStreak?: number;
  longestLossStreak?: number;
  byFormat?: Record<string, unknown>;
  firstMatchId?: string | null;
  lastMatchId?: string | null;
  firstPlayedAt?: Timestamp | null;
  lastPlayedAt?: Timestamp | null;
}

interface RelationshipDocument {
  otherPlayerId?: string;
  matchesTogether?: number;
  wins?: number;
  losses?: number;
  firstMatchId?: string;
  lastMatchId?: string;
  firstPlayedAt?: Timestamp | null;
  lastPlayedAt?: Timestamp | null;
}

interface ChronicleEntryDocument {
  entryId?: string;
  matchId?: string;
  eventId?: string | null;
  seasonId?: string | null;
  playedAtMs?: number;
  kind?: string;
  title?: string;
  text?: string;
  relation?: string;
  tracksTouched?: string[];
}

interface RelationshipTrackDocument {
  status?: string;
  state?: string;
  stageId?: string | null;
  historicalPeakStageId?: string | null;
}

interface PairRelationshipDocument {
  pairId?: string;
  playerOneId?: string;
  playerTwoId?: string;
  relationshipEngineVersion?: string;
  relationshipRulesConfigured?: boolean;
  relationship?: {
    rivalry?: RelationshipTrackDocument;
    hostility?: RelationshipTrackDocument;
    bond?: RelationshipTrackDocument;
  } | null;
  chronicle?: ChronicleEntryDocument[];
}

interface AwardDocument {
  achievementId?: string;
  name?: string;
  description?: string;
  rank?: number;
  ownerOnly?: boolean;
  tab?: string;
  leagueWide?: boolean;
  battles?: HighDistinctionBattle[];
  scope?: string;
  status?: string;
  firstAwardedAt?: Timestamp | null;
}

interface RecordDocument {
  code?: string;
  direction?: string;
  unit?: string;
  value?: number | null;
  holders?: Array<{ playerId?: string; value?: number; matchId?: string; gameId?: string }>;
}

/** What other Retainers may see: at most three chosen awards, and never one that is its owner's alone. */
interface ShownAward {
  awardId:string;name:string;description:string;firstAwardedAt:string|null;tab?:string|null;status?:string;ownerOnly?:boolean;leagueWide?:boolean;
  battles?:{matchId:string;eventId:string|null;title:string;earnedAtMs:number}[];
}
/** What everyone sees on a profile: every High Distinction, every earned School with its explanation (owner, 25 December
 * 2026), and up to three chosen awards. */
export function showcasedAwards<T extends ShownAward>(awards:T[],showcasedAwardIds:string[],warRoomOpen:boolean):ShownAward[]{
  const chosen=showcasedAwardIds.slice(0,3),high=(award:T)=>award.tab==='High Distinctions';
  return [...awards.filter(high).flatMap(award=>{
    const battles=publicBattles(award,{warRoomOpen}) as NonNullable<ShownAward['battles']>;
    return battles.length?[{...award,battles,firstAwardedAt:new Date(battles[0].earnedAtMs).toISOString()}]:[];
  }),
  // Without its ID, which would place it in a group.
  ...awards.filter(award=>award.leagueWide&&!award.ownerOnly).map(({name,description,firstAwardedAt})=>({awardId:name,name,description,firstAwardedAt})),
  ...awards.filter(award=>chosen.includes(award.awardId)&&!award.ownerOnly&&!award.leagueWide&&!high(award))];
}

/** Leaves out what only decides who sees it. */
const publicAward=<T extends ShownAward>({status:_,ownerOnly:_owner,leagueWide:_shared,battles,...award}:T)=>
  ({...award,...(battles?{battles:battles.map(({matchId,title})=>({matchId,title}))}:{})});

function competitionStats(data: CompetitionStatsDocument | null) {
  if (!data) return null;
  return {
    schemaVersion: data.schemaVersion ?? null,
    matchesPlayed: Number(data.matchesPlayed ?? 0),
    matchesWon: Number(data.matchesWon ?? 0),
    matchesLost: Number(data.matchesLost ?? 0),
    currentWinStreak: Number(data.currentWinStreak ?? 0),
    currentLossStreak: Number(data.currentLossStreak ?? 0),
    longestWinStreak: Number(data.longestWinStreak ?? 0),
    longestLossStreak: Number(data.longestLossStreak ?? 0),
    byFormat: data.byFormat ?? {},
    firstMatchId: data.firstMatchId ?? null,
    lastMatchId: data.lastMatchId ?? null,
    firstPlayedAt: iso(data.firstPlayedAt),
    lastPlayedAt: iso(data.lastPlayedAt),
  };
}

function publicRelationshipTrack(track: RelationshipTrackDocument | undefined) {
  return {
    status: track?.status ?? "UNCONFIGURED",
    state: track?.state ?? "UNESTABLISHED",
    stageId: track?.stageId ?? null,
    historicalPeakStageId: track?.historicalPeakStageId ?? null,
  };
}

/** The veil on the legacy pair documents (design 12 §3.2): another Retainer's pairs are never returned,
 * and the owner gets shared Battle facts without any track, stage or peak. Revealed standing has its
 * own authorized read. */
export function veiledPairs<T extends { chronicle: object[] }>(pairs: T[], ownProfile: boolean) {
  if (!ownProfile) return [];
  const sealed = publicRelationshipTrack(undefined);
  return pairs.map((pair) => ({
    ...pair,
    relationshipEngineVersion: null,
    relationshipRulesConfigured: false,
    tracks: { rivalry: sealed, hostility: sealed, bond: sealed },
    chronicle: pair.chronicle.map((entry) => ({ ...entry, tracksTouched: [] })),
  }));
}

export const getPlayerProfile = onCall<PlayerProfileInput>(callableOptions, async (request) => {
  const actor = await requireLeaguePlayer(request);
  const playerId = request.data.playerId?.trim() || actor.playerId;
  const playerRef = db.collection(collections.players).doc(playerId);

  const [
    playerSnapshot,
    playersSnapshot,
    leagueStateSnapshot,
    lifetimeCompetitionSnapshot,
    achievementsSnapshot,
    opponentsSnapshot,
    teammatesSnapshot,
    lifetimeRecordsSnapshot,
    relationshipAsOneSnapshot,
    relationshipAsTwoSnapshot,
  ] = await Promise.all([
    playerRef.get(),
    db.collection(collections.players).get(),
    db.collection(collections.leagueState).doc(leagueStateDocumentId).get(),
    playerRef.collection("statistics").doc("lifetime").get(),
    playerRef.collection("achievements").get(),
    playerRef.collection("opponentStats").get(),
    playerRef.collection("teammateStats").get(),
    db.collection(collections.leagueRecords).get(),
    db.collection(collections.relationships).where("playerOneId", "==", playerId).get(),
    db.collection(collections.relationships).where("playerTwoId", "==", playerId).get(),
  ]);

  if (!playerSnapshot.exists) throw new HttpsError("not-found", "Player not found.");
  const player = playerSnapshot.data() as Player;
  if (player.membershipStatus === "SUSPENDED") {
    throw new HttpsError("not-found", "Player not found.");
  }

  const players = playerMap(playersSnapshot);
  const leagueState = leagueStateSnapshot.exists ? leagueStateSnapshot.data() : {};
  const activeSeasonId = typeof leagueState?.activeSeasonId === "string" ? leagueState.activeSeasonId : null;

  let season = null;
  if (activeSeasonId) {
    const seasonRef = db.collection(collections.seasons).doc(activeSeasonId);
    const [standingSnapshot, seasonCompetitionSnapshot, seasonRecordsSnapshot, scoringMatchesSnapshot, pointLedgerSnapshot] = await Promise.all([
      seasonRef.collection("standings").doc(playerId).get(),
      seasonRef.collection("statistics").doc(playerId).get(),
      seasonRef.collection("replayRecords").get(),
      db.collection(collections.matches).where("seasonId","==",activeSeasonId).get(),
      db.collection(collections.leaguePointLedger).where("seasonId","==",activeSeasonId).get(),
    ]);
    const seasonRecordsHeld = seasonRecordsSnapshot.docs
      .map((document) => ({ code: document.id, ...document.data() as RecordDocument }))
      .filter((record) => (record.holders ?? []).some((holder) => holder.playerId === playerId));
    const seasonRecord=(await readSeasonCompetitionRecords(scoringMatchesSnapshot.docs,playerId)).get(playerId);
    const usesCanonicalSeasonRecord=scoringMatchesSnapshot.docs.some(doc=>{
      const match=doc.data();
      return match.context?.affectsSeasonStats===true&&!!match.canonicalResult&&match.participants?.some((p:{playerId:string})=>p.playerId===playerId);
    });

    season = {
      seasonId: activeSeasonId,
      leaguePoints:maskUnavailableSeasonAwards(
        [{playerId,steamName:"",leaguePoints:Number(standingSnapshot.data()?.leaguePoints??0),leaguePointUnits:standingSnapshot.data()?.leaguePointUnits}],
        scoringMatchesSnapshot.docs.map(document=>({matchId:document.id,...document.data()})),
        pointLedgerSnapshot.docs.map(document=>document.data()))[0].leaguePoints,
      competition: usesCanonicalSeasonRecord?{matchesPlayed:(seasonRecord?.wins??0)+(seasonRecord?.losses??0),
        matchesWon:seasonRecord?.wins??0,matchesLost:seasonRecord?.losses??0}:competitionStats(
          seasonCompetitionSnapshot.exists ? seasonCompetitionSnapshot.data() as CompetitionStatsDocument : null),
      recordsHeld: seasonRecordsHeld,
    };
  }

  const relationships = (snapshot: FirebaseFirestore.QuerySnapshot) => snapshot.docs
    .map((document) => {
      const data = document.data() as RelationshipDocument;
      const otherPlayerId = data.otherPlayerId ?? document.id;
      return {
        player: publicPlayer(otherPlayerId, players.get(otherPlayerId)),
        matchesTogether: Number(data.matchesTogether ?? 0),
        wins: Number(data.wins ?? 0),
        losses: Number(data.losses ?? 0),
        firstMatchId: data.firstMatchId ?? null,
        lastMatchId: data.lastMatchId ?? null,
        firstPlayedAt: iso(data.firstPlayedAt),
        lastPlayedAt: iso(data.lastPlayedAt),
      };
    })
    .sort((left, right) => right.matchesTogether - left.matchesTogether || left.player.steamName.localeCompare(right.player.steamName));

  const pairRelationships = [...relationshipAsOneSnapshot.docs, ...relationshipAsTwoSnapshot.docs]
    .map((document) => {
      const data = document.data() as PairRelationshipDocument;
      const otherPlayerId = data.playerOneId === playerId ? data.playerTwoId : data.playerOneId;
      if (!otherPlayerId) return null;
      return {
        pairId: data.pairId ?? document.id,
        otherPlayer: publicPlayer(otherPlayerId, players.get(otherPlayerId)),
        relationshipEngineVersion: data.relationshipEngineVersion ?? null,
        relationshipRulesConfigured: data.relationshipRulesConfigured === true,
        tracks: {
          rivalry: publicRelationshipTrack(data.relationship?.rivalry),
          hostility: publicRelationshipTrack(data.relationship?.hostility),
          bond: publicRelationshipTrack(data.relationship?.bond),
        },
        chronicle: (data.chronicle ?? [])
          .map((entry) => ({
            entryId: entry.entryId ?? `${entry.matchId ?? "unknown"}:${entry.kind ?? "ENTRY"}`,
            matchId: entry.matchId ?? null,
            eventId: entry.eventId ?? null,
            seasonId: entry.seasonId ?? null,
            playedAt: Number.isFinite(entry.playedAtMs) ? new Date(Number(entry.playedAtMs)).toISOString() : null,
            kind: entry.kind ?? "ENTRY",
            title: entry.title ?? "Recorded encounter",
            text: entry.text ?? "A shared Battle was entered into the chronicle.",
            relation: entry.relation ?? null,
            tracksTouched: entry.tracksTouched ?? [],
          }))
          .sort((left, right) => (right.playedAt ?? "").localeCompare(left.playedAt ?? "")),
      };
    })
    .filter((relationship): relationship is NonNullable<typeof relationship> => relationship != null)
    .sort((left, right) => left.otherPlayer.steamName.localeCompare(right.otherPlayer.steamName));

  // A High Distinction names every Battle it was earned in, by its Event.
  const awardEventIds = [...new Set(achievementsSnapshot.docs.flatMap(document => ((document.data() as AwardDocument).battles ?? []).flatMap(row => row.eventId ?? [])))];
  const awardEvents = await Promise.all(awardEventIds.map(id => db.collection(collections.events).doc(id).get()));
  const eventTitle = (eventId: string | null) => eventId === null ? "War Room contest" : String(awardEvents.find(event => event.id === eventId)?.data()?.title ?? eventId);
  const activeAchievements = achievementsSnapshot.docs
    .map((document) => ({ awardId: document.id, ...document.data() as AwardDocument }))
    .filter((achievement) => achievement.status === "ACTIVE")
    .map((achievement) => ({
      awardId: achievement.awardId,
      achievementId: achievement.achievementId ?? null,
      name: achievement.name ?? achievement.achievementId ?? achievement.awardId,
      description: achievement.description ?? "",
      scope: achievement.scope ?? null,
      rank: achievement.rank ?? null,
      tab: achievement.tab ?? null,
      status: "ACTIVE",
      ownerOnly: achievement.ownerOnly === true,
      leagueWide: achievement.leagueWide === true,
      ...(achievement.battles ? { battles: achievement.battles.map(({ matchId, eventId, earnedAtMs }) => ({ matchId, eventId, title: eventTitle(eventId), earnedAtMs })) } : {}),
      firstAwardedAt: iso(achievement.firstAwardedAt),
    }));

  const lifetimeRecordsHeld = lifetimeRecordsSnapshot.docs
    .map((document) => ({ code: document.id, ...document.data() as RecordDocument }))
    .filter((record) => (record.holders ?? []).some((holder) => holder.playerId === playerId));

  const showcasedRecordCodes = playerId === actor.playerId
    ? (((player as Player & { showcasedRecordCodes?: string[] }).showcasedRecordCodes ?? []).filter(code => typeof code === "string").slice(0, 3))
    : [];
  const chronicleSelectedRecords = showcasedRecordCodes
    .map(code => lifetimeRecordsHeld.find(record => record.code === code))
    .filter((record): record is NonNullable<typeof record> => record != null);

  return {
    schemaVersion: "PLAYER_PROFILE_V2",
    generatedAt: new Date().toISOString(),
    player: {
      ...publicPlayer(playerId, player),
      membershipStatus: player.membershipStatus,
      role: player.role,
      powerRatingGames: Number(player.powerRatingGames ?? 0),
      powerRatingAlgorithmVersion: player.powerRatingAlgorithmVersion ?? null,
      ...(playerId === actor.playerId || actor.role === "ADMIN" ? { goldBalance: Number(player.goldBalance ?? 0) } : {}),
    },
    lifetime: {
      competition: competitionStats(
        lifetimeCompetitionSnapshot.exists ? lifetimeCompetitionSnapshot.data() as CompetitionStatsDocument : null,
      ),
      recordsHeld: lifetimeRecordsHeld,
    },
    activeSeason: season,
    // Never expose another player's full achievement collection.
    achievements: showcasedAwards(activeAchievements,
      (player as Player & {showcasedAwardIds?: string[]}).showcasedAwardIds ?? [], grandOpening(leagueState?.personalityRevelation).open).map(publicAward),
    ...(playerId === actor.playerId ? {
      achievementCollection: activeAchievements.map(publicAward),
      chronicleShowcase: { selectedRecords: chronicleSelectedRecords },
    } : {}),
    opponents: relationships(opponentsSnapshot),
    teammates: relationships(teammatesSnapshot),
    relationships: veiledPairs(pairRelationships, actor.playerId === playerId),
  };
});

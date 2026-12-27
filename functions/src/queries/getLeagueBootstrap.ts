import {eventPublication} from './eventPublication.js';
import {checkInWindow} from "../services/eventTiming.js";
import { Timestamp } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { callableOptions } from "../config/runtime.js";
import { collections, leagueStateDocumentId } from "../domain/collections.js";
import { grandOpening, SEALED_WAR_ROOM } from "../domain/grandOpening.js";
import {rankLadder,ranksBeforeLastEvent} from "../engines/seasonStandings.js";
import { iso, playerMap, publicPlayer } from "./querySupport.js";
import {readStatisticsGateway} from "../services/statisticsGateway.js";
import {readPage} from '../services/storedPages.js';
import {readTrophies} from '../services/competitiveRecordsProjection.js';
import {readWorn} from '../services/wornHonours.js';

interface LeagueStateDocument {
  activeSeasonId?: string | null;
  featuredEventId?: string | null;
  currentEmperorPlayerId?: string | null;
}

interface SeasonDocument {
  name?: string;
  status?: string;
  startsAt?: Timestamp | null;
  endsAt?: Timestamp | null;
  warRoom?: {
    status?: string;
    openedAt?: Timestamp | null;
    openedByRivalryId?: string | null;
    engineVersion?: string | null;
  } | null;
}

interface EventDocument {
  seasonId?: string | null;
  title?: string;
  description?: string;
  artworkUrl?: string | null;
  status?: string;
  startsAt?: Timestamp | null;
  endsAt?: Timestamp | null;
  signupDeadlineAt?: Timestamp | null;
  warmupOpensAt?:Timestamp|null;
  checkInOpensAt?: Timestamp | null;
  checkInClosesAt?: Timestamp | null;
  minParticipants?: number | null;
  maxParticipants?: number | null;
  signupRosterVisibility?: string;
  competitionStyle?: string;
}

interface EventParticipantDocument {
  rsvp?: string;
  signupState?: string;
  attendanceStatus?: string;
  respondedAt?: Timestamp | null;
}

interface RivalryDocument {
  pairId?: string;
  playerOneId?: string;
  playerTwoId?: string;
  encounters?: number;
  rivalryScore?: number;
  status?: string;
}

interface ChallengeDocument {
  challengeRevision?: number;
  challengerPlayerId?: string;
  challengedPlayerId?: string;
  status?: string;
  matchId?: string | null;
  sourceRivalryId?: string | null;
  createdAt?: Timestamp | null;
}

interface ActivityDocument {
  type?: string;
  matchId?: string;
  challengeId?: string;
  seasonId?: string | null;
  eventId?: string | null;
  format?: string;
  playerIds?: string[];
  winningPlayerIds?: string[];
  resultRevision?: number;
  occurredAt?: Timestamp | null;
}

function eventSummary(eventId: string, event: EventDocument) {
  const checkIn=checkInWindow(event);
  return {
    eventId,
    title: event.title ?? eventId,
    description: event.description ?? "",
    artworkUrl: event.artworkUrl ?? null,
    officialMatchIds:(event as any).officialMatchIds??[],
    status: event.status ?? "UNKNOWN",
    startsAt: iso(event.startsAt),
    endsAt: iso(event.endsAt),
      ...eventPublication(event),
    signupDeadlineAt: iso(event.signupDeadlineAt),
    checkInOpensAt: iso(checkIn.opensAt),
    checkInClosesAt: iso(checkIn.closesAt),
    minParticipants: event.minParticipants ?? null,
    maxParticipants: event.maxParticipants ?? null,
    signupRosterVisibility: event.signupRosterVisibility ?? "VISIBLE",
    competitionStyle: event.competitionStyle ?? null,
  };
}

/** The newest dozen entries. Legacy War Room invitations came from superseded rivalry scores and were
 * private correspondence, so they are always dropped, before the limit, rather than leaving gaps. */
async function recentActivity() {
  for (let size = 12; ; size *= 4) {
    const page = (await db.collection(collections.activity).orderBy("occurredAt", "desc").limit(size).get()).docs;
    const visible = page.filter((document) => !String(document.data().type).startsWith("WAR_ROOM_"));
    if (visible.length >= 12 || page.length < size) return visible.slice(0, 12);
  }
}

export const getLeagueBootstrap = onCall(callableOptions, async (request) => {
  const enteredAt = performance.now();
  if (request.data != null && (typeof request.data !== "object" || Array.isArray(request.data) || Object.keys(request.data).length > 0))
    return readStatisticsGateway(request, enteredAt);
  const actor = await requireLeaguePlayer(request);
  const [leagueStateSnapshot, playersSnapshot, activityDocuments] = await Promise.all([
    db.collection(collections.leagueState).doc(leagueStateDocumentId).get(),
    db.collection(collections.players).get(),
    recentActivity(),
  ]);

  const players = playerMap(playersSnapshot);
  const leagueState = leagueStateSnapshot.exists
    ? leagueStateSnapshot.data() as LeagueStateDocument
    : {};
  const activeSeasonId = leagueState.activeSeasonId ?? null;
  const fallbackEmperorPlayerId = [...players.entries()]
    .find(([, player]) => player.role === "ADMIN" && player.membershipStatus === "ACTIVE")?.[0] ?? null;
  const currentEmperorPlayerId = leagueState.currentEmperorPlayerId ?? fallbackEmperorPlayerId;

  const activity = activityDocuments.map((document) => {
    const data = document.data() as ActivityDocument;
    const playerIds = Array.isArray(data.playerIds) ? data.playerIds : [];
    const winningPlayerIds = Array.isArray(data.winningPlayerIds) ? data.winningPlayerIds : [];
    return {
      activityId: document.id,
      type: data.type ?? "UNKNOWN",
      matchId: data.matchId ?? null,
      challengeId: data.challengeId ?? null,
      seasonId: data.seasonId ?? null,
      eventId: data.eventId ?? null,
      format: data.format ?? null,
      resultRevision: Number(data.resultRevision ?? 1),
      occurredAt: iso(data.occurredAt),
      players: playerIds.map((playerId) => publicPlayer(playerId, players.get(playerId))),
      winners: winningPlayerIds.map((playerId) => publicPlayer(playerId, players.get(playerId))),
    };
  });

  if (!activeSeasonId) {
    return {
      schemaVersion: "LEAGUE_BOOTSTRAP_V1",
      revelation: grandOpening((leagueState as { personalityRevelation?: unknown }).personalityRevelation),
      generatedAt: new Date().toISOString(),
      viewer: {
        ...publicPlayer(actor.playerId, players.get(actor.playerId)),
        role: actor.role,
        goldBalance: actor.player.goldBalance,
      },
      activeSeason: null,
      upcomingEvent: null,
      emperor: currentEmperorPlayerId && players.has(currentEmperorPlayerId)
        ? { ...publicPlayer(currentEmperorPlayerId, players.get(currentEmperorPlayerId)), leaguePoints: 0 }
        : null,
      leaderboard: [],
      activity,
      warRoom: {
        visible: false,
        status: "CLOSED",
        canChallenge: false,
        qualifiedRivals: [],
        viewerRivalries: [],
        pendingIncomingChallenge: null,
      },
    };
  }

  const revelation = grandOpening((leagueState as { personalityRevelation?: unknown }).personalityRevelation);
  const seasonRef = db.collection(collections.seasons).doc(activeSeasonId);
  const [seasonSnapshot, eventsSnapshot, standings, wornBy] = await Promise.all([
    seasonRef.get(),
    db.collection(collections.events).where("seasonId", "==", activeSeasonId).get(),
    readPage("season", activeSeasonId),
    readTrophies(activeSeasonId).then((trophies) => readWorn(revelation.open, trophies, players)).catch(() => () => ({})),
  ]);

  const season = seasonSnapshot.exists ? seasonSnapshot.data() as SeasonDocument : {};
  const now = Date.now();
  const eligibleEvents = eventsSnapshot.docs
    .map((document) => ({ id: document.id, data: document.data() as EventDocument }))
    .filter(({ data }) => data.status === "PUBLISHED" || data.status === "ACTIVE")
    .sort((left, right) => {
      const leftTime = left.data.startsAt instanceof Timestamp ? left.data.startsAt.toMillis() : Number.MAX_SAFE_INTEGER;
      const rightTime = right.data.startsAt instanceof Timestamp ? right.data.startsAt.toMillis() : Number.MAX_SAFE_INTEGER;
      return leftTime - rightTime || left.id.localeCompare(right.id);
    });

  const featured = leagueState.featuredEventId
    ? eligibleEvents.find((event) => event.id === leagueState.featuredEventId) ?? null
    : null;
  const upcoming = eligibleEvents.find((event) => (
    !(event.data.startsAt instanceof Timestamp) || event.data.startsAt.toMillis() >= now
  )) ?? null;
  const active = eligibleEvents.find((event) => event.data.status === "ACTIVE") ?? null;
  const selectedEvent = featured ?? active ?? upcoming ?? eligibleEvents[0] ?? null;

  let upcomingEvent = null;
  if (selectedEvent) {
    const participantsSnapshot = await db.collection(collections.events)
      .doc(selectedEvent.id)
      .collection("participants")
      .get();
    const participantDocs = participantsSnapshot.docs.map((document) => ({
      id: document.id,
      data: document.data() as EventParticipantDocument,
    }));
    const viewerParticipation = participantDocs.find((participant) => participant.id === actor.playerId)?.data ?? null;
    const confirmed = participantDocs.filter((participant) => (
      participant.data.rsvp === "YES" && participant.data.signupState === "CONFIRMED"
    ));
    const waiting = participantDocs.filter((participant) => (
      participant.data.rsvp === "YES" && participant.data.signupState === "WAITING_LIST"
    ));
    const rosterVisible = selectedEvent.data.signupRosterVisibility !== "HIDDEN";

    upcomingEvent = {
      ...eventSummary(selectedEvent.id, selectedEvent.data),
      confirmedCount: confirmed.length,
      waitingListCount: waiting.length,
      viewer: {
        rsvp: viewerParticipation?.rsvp ?? "UNANSWERED",
        signupState: viewerParticipation?.signupState ?? "NONE",
        attendanceStatus: viewerParticipation?.attendanceStatus ?? "NOT_CHECKED",
        respondedAt: iso(viewerParticipation?.respondedAt),
      },
      roster: rosterVisible
        ? confirmed.map((participant) => publicPlayer(participant.id, players.get(participant.id)))
        : null,
    };
  }

  const {emperor:ranked,ladder}=rankLadder(standings!.shared.rows,players,currentEmperorPlayerId);
  const earlier=ranksBeforeLastEvent(standings!.shared.before,currentEmperorPlayerId);
  const leaderboard=ladder.map(row=>({...row,...wornBy(row.playerId),rankBefore:earlier.get(row.playerId)??null}));
  const emperorRow=ranked??(currentEmperorPlayerId&&players.has(currentEmperorPlayerId)?{
    ...publicPlayer(currentEmperorPlayerId,players.get(currentEmperorPlayerId)),leaguePoints:0,
    wins:0,losses:0,
  }:null),emperor=emperorRow&&{...emperorRow,...wornBy(emperorRow.playerId)};

  return {
    schemaVersion: "LEAGUE_BOOTSTRAP_V1",
    revelation,
    generatedAt: new Date().toISOString(),
    viewer: {
      ...publicPlayer(actor.playerId, players.get(actor.playerId)),
      role: actor.role,
      goldBalance: actor.player.goldBalance,
    },
    activeSeason: {
      seasonId: activeSeasonId,
      name: season.name ?? activeSeasonId,
      status: season.status ?? "UNKNOWN",
      startsAt: iso(season.startsAt),
      endsAt: iso(season.endsAt),
      currentEmperorPlayerId,
    },
    upcomingEvent,
    emperor,
    leaderboard,
    activity,
    warRoom: SEALED_WAR_ROOM,
  };
});

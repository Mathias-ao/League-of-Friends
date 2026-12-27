import { seasonClosed } from "../../services/seasonLock.js";
import { officialResultsEvidence, type ResultProvenance } from "../../domain/resultProvenance.js";
import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import type { CanonicalGameResult, MatchFormat, MatchParticipant } from "../../domain/types.js";
import {
  COMPETITION_STATS_VERSION,
  rebuildCompetitionStatistics,
  type StatisticsMatchInput,
} from "../../engines/statisticsEngine.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import { replaceProjection, type ProjectionRow } from "../../services/projectionReplacement.js";
import {
  adminResultProcessingActor,
  type ResultProcessingActor,
} from "../../services/resultProcessingActor.js";
import { canonicalRevision, resultProcessingJobId } from "../results/resultSupport.js";

export interface ProcessStatisticsInput {
  requestId: string;
  matchId: string;
}

interface MatchForStatistics {
  status?: string;
  seasonId?: string | null;
  eventId?: string | null;
  format?: MatchFormat;
  participants?: MatchParticipant[];
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  context?: {
    affectsLifetimeStats?: boolean;
    affectsSeasonStats?: boolean;
  } | null;
  activeResultDisputeId?: string | null;
  completedAt?: Timestamp | null;
  firstCompletedAt?: Timestamp | null;
}

interface ProcessingJob {
  status?: string;
  resultRevision?: number;
  pendingSteps?: string[];
  completedSteps?: string[];
  attempts?: number;
}

function timestampMillis(value: unknown): number | null {
  return value instanceof Timestamp ? value.toMillis() : null;
}

async function stableOrderAt(
  transaction: Transaction,
  snapshot: FirebaseFirestore.QueryDocumentSnapshot,
  match: MatchForStatistics,
): Promise<number> {
  const firstCompletedAt = timestampMillis(match.firstCompletedAt);
  if (firstCompletedAt != null) return firstCompletedAt;

  if (canonicalRevision(match.canonicalResult) > 1) {
    const history = await transaction.get(snapshot.ref.collection("resultHistory").doc("R1"));
    const acceptedAt = history.data()?.canonicalResult?.acceptedAt;
    const historyMillis = timestampMillis(acceptedAt);
    if (historyMillis != null) return historyMillis;
  }

  const completedAt = timestampMillis(match.completedAt);
  if (completedAt != null) return completedAt;

  throw new HttpsError(
    "failed-precondition",
    `Completed Match ${snapshot.id} is missing a stable completion timestamp.`,
  );
}

function assertStatableMatch(
  snapshot: FirebaseFirestore.QueryDocumentSnapshot,
  match: MatchForStatistics,
): asserts match is MatchForStatistics & {
  format: MatchFormat;
  participants: MatchParticipant[];
  canonicalResult: CanonicalGameResult;
} {
  if (!match.format || !Array.isArray(match.participants) || match.participants.length < 2 || !match.canonicalResult) {
    throw new HttpsError("failed-precondition", `Completed Match ${snapshot.id} is missing statistics inputs.`);
  }
}

function statsDocument(stats: {
  playerId: string;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  currentWinStreak: number;
  currentLossStreak: number;
  longestWinStreak: number;
  longestLossStreak: number;
  byFormat: unknown;
  firstMatchId: string | null;
  lastMatchId: string | null;
  firstPlayedAtMs: number | null;
  lastPlayedAtMs: number | null;
}, rebuiltAt: Timestamp) {
  return {
    schemaVersion: COMPETITION_STATS_VERSION,
    playerId: stats.playerId,
    matchesPlayed: stats.matchesPlayed,
    matchesWon: stats.matchesWon,
    matchesLost: stats.matchesLost,
    currentWinStreak: stats.currentWinStreak,
    currentLossStreak: stats.currentLossStreak,
    longestWinStreak: stats.longestWinStreak,
    longestLossStreak: stats.longestLossStreak,
    byFormat: stats.byFormat,
    firstMatchId: stats.firstMatchId,
    lastMatchId: stats.lastMatchId,
    firstPlayedAt: stats.firstPlayedAtMs == null ? null : Timestamp.fromMillis(stats.firstPlayedAtMs),
    lastPlayedAt: stats.lastPlayedAtMs == null ? null : Timestamp.fromMillis(stats.lastPlayedAtMs),
    rebuiltAt,
  };
}

export async function processStatistics(
  input: ProcessStatisticsInput,
  actor: ResultProcessingActor,
) {
  const { requestId, matchId } = input;
  if (!matchId) throw new HttpsError("invalid-argument", "matchId is required.");

  const triggerMatchRef = db.collection(collections.matches).doc(matchId);
  // One transaction reads every input and writes the difference with the job. A concurrent result makes
  // Firestore run the whole calculation again, and a failure leaves the previous statistics in place.
  return db.runTransaction(async (transaction) => {
    const triggerSnapshot = await transaction.get(triggerMatchRef);
    if (!triggerSnapshot.exists) throw new HttpsError("not-found", "Match not found.");

    const triggerMatch = triggerSnapshot.data() as MatchForStatistics;
    if (triggerMatch.status !== "COMPLETED" || !triggerMatch.canonicalResult) {
      throw new HttpsError("failed-precondition", "Only a completed Match with a canonical result can trigger statistics.");
    }
    if (triggerMatch.activeResultDisputeId) {
      throw new HttpsError("failed-precondition", "Statistics processing is blocked while a result dispute is open.");
    }

    // Players only name where rows are stored. Locking them would hold up every wallet write.
    const [completedSnapshot, playersSnapshot, seasonsSnapshot] = await Promise.all([
      transaction.get(db.collection(collections.matches).where("status", "==", "COMPLETED")),
      db.collection(collections.players).get(),
      transaction.get(db.collection(collections.seasons)),
    ]);

    const eligible = completedSnapshot.docs
      .map((snapshot) => ({ snapshot, data: snapshot.data() as MatchForStatistics }))
      .filter(({ data }) => (
        !data.activeResultDisputeId &&
        data.canonicalResult &&
        (data.context?.affectsLifetimeStats === true || data.context?.affectsSeasonStats === true)
      ));

    const matches: StatisticsMatchInput[] = await Promise.all(eligible.map(async ({ snapshot, data }) => {
      assertStatableMatch(snapshot, data);
      return {
        matchId: snapshot.id,
        seasonId: data.seasonId ?? null,
        format: data.format,
        participants: data.participants,
        canonicalResult: {
          ...data.canonicalResult,
          revision: canonicalRevision(data.canonicalResult),
        } as CanonicalGameResult,
        affectsLifetimeStats: data.context?.affectsLifetimeStats === true,
        affectsSeasonStats: data.context?.affectsSeasonStats === true,
        orderAtMs: await stableOrderAt(transaction, snapshot, data),
      };
    }));

    if (!matches.some((match) => match.matchId === matchId)) {
      throw new HttpsError("failed-precondition", "The triggering Match is not eligible to affect statistics.");
    }

    // War Room contests change a run of wins. What it is without them is kept beside it, for the time before the Grand Opening.
    const contests = new Set(eligible.filter(({ data }) => data.eventId == null).map(({ snapshot }) => snapshot.id));
    const eventStreaks = new Map<string, number>();
    let rebuilt;
    try {
      rebuilt = rebuildCompetitionStatistics(matches);
      if (contests.size) for (const stats of rebuildCompetitionStatistics(matches.filter((match) => !contests.has(match.matchId))).seasonal)
        eventStreaks.set(`${stats.seasonId}/${stats.playerId}`, stats.longestWinStreak);
    } catch (error) {
      throw new HttpsError(
        "failed-precondition",
        error instanceof Error ? error.message : "Statistics rebuild failed.",
      );
    }

    // A closed Season keeps its rows. Career totals still count its Battles.
    const openSeasons = seasonsSnapshot.docs.filter((season) => !seasonClosed(season.data()));
    const closedSeasonIds = new Set(seasonsSnapshot.docs.filter((season) => seasonClosed(season.data())).map((season) => season.id));
    const stored = (await Promise.all([
      ...playersSnapshot.docs.flatMap((player) => [
        transaction.get(player.ref.collection("statistics").doc("lifetime")).then((row) => [row]),
        transaction.get(player.ref.collection("opponentStats")).then((rows) => rows.docs),
        transaction.get(player.ref.collection("teammateStats")).then((rows) => rows.docs),
      ]),
      ...openSeasons.map((season) => transaction.get(season.ref.collection("statistics")).then((rows) => rows.docs)),
    ])).flat();

    const rebuiltAt = Timestamp.now();
    const players = db.collection(collections.players);
    const battlesOf = new Map<string, StatisticsMatchInput[]>();
    for (const match of matches) {
      for (const { playerId } of match.participants) battlesOf.set(playerId, [...(battlesOf.get(playerId) ?? []), match]);
    }
    const provenance = (playerId: string, counts: (match: StatisticsMatchInput) => boolean): ResultProvenance => ({
      evidence: officialResultsEvidence((battlesOf.get(playerId) ?? []).filter(counts)),
      processorRevision: null,
      configuration: COMPETITION_STATS_VERSION,
    });
    const relationshipRow = (store: string, { playerId, otherPlayerId, ...relationship }: (typeof rebuilt.opponents)[number]): ProjectionRow => ({
      ref: players.doc(playerId).collection(store).doc(otherPlayerId),
      data: {
        schemaVersion: COMPETITION_STATS_VERSION,
        playerId,
        otherPlayerId,
        ...relationship,
        firstPlayedAt: Timestamp.fromMillis(relationship.firstPlayedAtMs),
        lastPlayedAt: Timestamp.fromMillis(relationship.lastPlayedAtMs),
        rebuiltAt,
      },
    });
    const replacement = replaceProjection(stored, [
      ...rebuilt.lifetime.map((stats) => ({
        ref: players.doc(stats.playerId).collection("statistics").doc("lifetime"),
        data: { ...statsDocument(stats, rebuiltAt), provenance: provenance(stats.playerId, (match) => match.affectsLifetimeStats) },
      })),
      ...rebuilt.seasonal.filter((stats) => !closedSeasonIds.has(stats.seasonId)).map((stats) => ({
        ref: db.collection(collections.seasons).doc(stats.seasonId).collection("statistics").doc(stats.playerId),
        data: {
          ...statsDocument(stats, rebuiltAt),
          ...(contests.size && (eventStreaks.get(`${stats.seasonId}/${stats.playerId}`) ?? 0) !== stats.longestWinStreak ?
            { eventLongestWinStreak: eventStreaks.get(`${stats.seasonId}/${stats.playerId}`) ?? 0 } : {}),
          seasonId: stats.seasonId,
          provenance: provenance(stats.playerId, (match) => match.affectsSeasonStats && match.seasonId === stats.seasonId),
        },
      })),
      ...rebuilt.opponents.map((relationship) => relationshipRow("opponentStats", relationship)),
      ...rebuilt.teammates.map((relationship) => relationshipRow("teammateStats", relationship)),
    ]);

    const triggerRevision = canonicalRevision(triggerMatch.canonicalResult);
    const revisionedJobRef = db.collection(collections.processingJobs).doc(resultProcessingJobId(matchId, triggerRevision));
    const legacyJobRef = db.collection(collections.processingJobs).doc(`MATCH_RESULT_${matchId}`);

    const [revisionedJobSnapshot, legacyJobSnapshot] = await Promise.all([
      transaction.get(revisionedJobRef),
      transaction.get(legacyJobRef),
    ]);
    const jobSnapshot = revisionedJobSnapshot.exists
      ? revisionedJobSnapshot
      : triggerRevision === 1 && legacyJobSnapshot.exists
        ? legacyJobSnapshot
        : null;
    if (!jobSnapshot) throw new HttpsError("failed-precondition", "No processing job exists for the current result revision.");

    const job = jobSnapshot.data() as ProcessingJob;
    if (job.status === "BLOCKED" || job.status === "SUPERSEDED") {
      throw new HttpsError("failed-precondition", "The current result processing job cannot process statistics.");
    }

    if (actor.source === "ADMIN") {
      await reserveIdempotencyKey(transaction, requestId, "adminProcessStatistics", actor.authUid);
    }

    replacement.apply(transaction);
    const completedSteps = new Set(job.completedSteps ?? []);
    const alreadyProcessed = completedSteps.has("STATISTICS");
    completedSteps.add("STATISTICS");
    const pendingSteps = (job.pendingSteps ?? []).filter((step) => step !== "STATISTICS");
    const jobCompleted = pendingSteps.length === 0;
    const now = Timestamp.now();

    transaction.update(jobSnapshot.ref, {
      status: jobCompleted ? "COMPLETED" : "PENDING",
      completedSteps: [...completedSteps],
      pendingSteps,
      attempts: Number(job.attempts ?? 0) + 1,
      lastError: null,
      updatedAt: now,
      ...(jobCompleted ? { completedAt: now } : {}),
    });

    transaction.update(triggerMatchRef, {
      processingState: jobCompleted ? "COMPLETE" : "PENDING",
      statisticsProcessedRevision: triggerRevision,
      statisticsSchemaVersion: COMPETITION_STATS_VERSION,
      statisticsRebuiltAt: rebuiltAt,
      updatedAt: now,
    });

    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "COMPETITION_STATISTICS_REBUILT",
      targetType: "MATCH",
      targetId: matchId,
      after: {
        triggerResultRevision: triggerRevision,
        schemaVersion: COMPETITION_STATS_VERSION,
        canonicalMatches: matches.length,
        lifetimePlayers: rebuilt.lifetime.length,
        seasonalPlayers: rebuilt.seasonal.length,
        opponentRelationships: rebuilt.opponents.length,
        teammateRelationships: rebuilt.teammates.length,
        processingSource: actor.source,
      },
    });

    const triggerPlayerIds = new Set(triggerMatch.participants?.map((participant) => participant.playerId) ?? []);
    const triggerPlayerStats = rebuilt.lifetime.filter((stats) => triggerPlayerIds.has(stats.playerId));

    return {
      success: true,
      matchId,
      resultRevision: triggerRevision,
      schemaVersion: COMPETITION_STATS_VERSION,
      canonicalMatches: matches.length,
      lifetimePlayers: rebuilt.lifetime.length,
      seasonalPlayers: rebuilt.seasonal.length,
      opponentRelationships: rebuilt.opponents.length,
      teammateRelationships: rebuilt.teammates.length,
      alreadyProcessed: alreadyProcessed,
      remainingSteps: pendingSteps,
      triggerPlayerStats,
    };
  });
}

export const adminProcessStatistics = onCall<ProcessStatisticsInput>(callableOptions, async (request) => {
  const actor = await requireAdmin(request);
  return processStatistics(request.data, adminResultProcessingActor(actor));
});

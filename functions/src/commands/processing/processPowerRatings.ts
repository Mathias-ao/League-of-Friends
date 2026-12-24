import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections, leagueStateDocumentId } from "../../domain/collections.js";
import type { CanonicalGameResult, MatchFormat, MatchParticipant } from "../../domain/types.js";
import {
  POWER_RATING_ALGORITHM,
  POWER_RATING_ENGINE_VERSION,
  rebuildPowerRatings,
  type PowerRatingMatchInput,
} from "../../engines/powerRatingEngine.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import {
  adminResultProcessingActor,
  type ResultProcessingActor,
} from "../../services/resultProcessingActor.js";
import { canonicalRevision, resultProcessingJobId } from "../results/resultSupport.js";
import { POWER_RATING_BALANCE } from "../../engines/powerRatingBalance.js";
import { committedPowerRatingBinding } from "../../engines/powerRatingBinding.js";
import { bindingDigest } from "../../engines/nativeRecordingIntegration.js";

export interface ProcessPowerRatingsInput {
  requestId: string;
  matchId: string;
}

interface MatchForRating {
  status?: string;
  format?: MatchFormat;
  participants?: MatchParticipant[];
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  context?: { affectsPowerRating?: boolean } | null;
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

/** The name every stored rating already carries for AOF_POWER_RATING_V1. A new version needs its own name here. */
const profile = {
  profileId: "BUILTIN_DEFAULT",
  profileVersion: 0,
  name: "Built-in Power Rating V1",
  config: POWER_RATING_BALANCE.config,
};
const configuration = { version: POWER_RATING_BALANCE.version, fingerprint: POWER_RATING_BALANCE.fingerprint };

export const POWER_RATING_REBUILD_LIMITS = Object.freeze({
  completedMatches: 2048, players: 512, historyEntries: 8192, transactionWrites: 450,
});

const capacity = (input: string) => new HttpsError("failed-precondition",
  `Power Rating rebuild exceeds its complete ${input} budget. The prior generation remains intact.`);

function timestampMillis(value: unknown): number | null {
  return value instanceof Timestamp ? value.toMillis() : null;
}

async function resolveStableOrderAt(
  transaction: Transaction,
  matchSnapshot: FirebaseFirestore.QueryDocumentSnapshot,
  match: MatchForRating,
): Promise<number> {
  const firstCompletedAt = timestampMillis(match.firstCompletedAt);
  if (firstCompletedAt != null) return firstCompletedAt;

  const revision = canonicalRevision(match.canonicalResult);
  if (revision > 1) {
    const historySnapshot = await transaction.get(matchSnapshot.ref.collection("resultHistory").doc("R1"));
    if (historySnapshot.exists) {
      const acceptedAt = historySnapshot.data()?.canonicalResult?.acceptedAt;
      const historyMillis = timestampMillis(acceptedAt);
      if (historyMillis != null) return historyMillis;
    }
  }

  const completedAt = timestampMillis(match.completedAt);
  if (completedAt != null) return completedAt;

  throw new HttpsError(
    "failed-precondition",
    `Completed Match ${matchSnapshot.id} is missing a stable completion timestamp.`,
  );
}

function assertRateableMatch(
  snapshot: FirebaseFirestore.QueryDocumentSnapshot,
  data: MatchForRating,
): asserts data is MatchForRating & {
  format: MatchFormat;
  participants: MatchParticipant[];
  canonicalResult: CanonicalGameResult;
} {
  if (!data.format || !Array.isArray(data.participants) || data.participants.length < 2 || !data.canonicalResult) {
    throw new HttpsError("failed-precondition", `Completed Match ${snapshot.id} is missing rating inputs.`);
  }
  if (data.canonicalResult.type !== "TEAM_WIN" && data.canonicalResult.type !== "PLAYER_WIN") {
    throw new HttpsError("failed-precondition", `Completed Match ${snapshot.id} has an unsupported canonical result.`);
  }
}

async function readTrigger(
  transaction: Transaction,
  { matchId, expectedResultRevision }: { matchId: string; expectedResultRevision?: number | null },
) {
  const jobs = db.collection(collections.processingJobs);
  const ref = db.collection(collections.matches).doc(matchId);
  const snapshot = await transaction.get(ref);
  if (!snapshot.exists) throw new HttpsError("not-found", "Match not found.");
  const match = snapshot.data() as MatchForRating;
  if (match.status !== "COMPLETED" || !match.canonicalResult || match.activeResultDisputeId) {
    throw new HttpsError("failed-precondition", "Only a completed, undisputed Match with a canonical result can trigger rating processing.");
  }
  const revision = canonicalRevision(match.canonicalResult);
  if (expectedResultRevision != null && revision !== expectedResultRevision) {
    throw new HttpsError("failed-precondition", "The triggering rating job is for an older result revision.");
  }
  const [revisionedJobSnapshot, legacyJobSnapshot] = await Promise.all([
    transaction.get(jobs.doc(resultProcessingJobId(matchId, revision))),
    transaction.get(jobs.doc(`MATCH_RESULT_${matchId}`)),
  ]);
  const jobSnapshot = revisionedJobSnapshot.exists
    ? revisionedJobSnapshot
    : revision === 1 && legacyJobSnapshot.exists
      ? legacyJobSnapshot
      : null;
  if (!jobSnapshot) throw new HttpsError("failed-precondition", "No processing job exists for the current result revision.");
  const job = jobSnapshot.data() as ProcessingJob;
  if ((job.resultRevision != null && job.resultRevision !== revision) || job.status === "BLOCKED" || job.status === "SUPERSEDED") {
    throw new HttpsError("failed-precondition", "The current result processing job cannot process ratings.");
  }
  return { ref, match, revision, job, jobRef: jobSnapshot.ref };
}

export async function processPowerRatings(
  input: ProcessPowerRatingsInput,
  actor: ResultProcessingActor,
  expectedResultRevision?: number | null,
) {
  const { requestId, matchId } = input;
  if (!matchId) throw new HttpsError("invalid-argument", "matchId is required.");
  return (await rebuildAllPowerRatings({ requestId, matchId, expectedResultRevision }, actor))!;
}

/** A release with new approved numbers rebuilds every rating once, without waiting for the next result. */
export async function applyPowerRatingConfiguration(actor: ResultProcessingActor): Promise<void> {
  const stored = (await db.collection(collections.leagueState).doc(leagueStateDocumentId).get()).data()?.powerRatingProjection;
  if (stored && stored.configuration?.fingerprint !== configuration.fingerprint) await rebuildAllPowerRatings(null, actor);
}

/** With a trigger, also finishes that Battle's job. Without one, does nothing once the numbers are in use. */
async function rebuildAllPowerRatings(
  trigger: { requestId: string; matchId: string; expectedResultRevision?: number | null } | null,
  actor: ResultProcessingActor,
) {
  const matches = db.collection(collections.matches);
  const players = db.collection(collections.players);
  const leagueStateRef = db.collection(collections.leagueState).doc(leagueStateDocumentId);

  // Read every input and commit the diff, the generation and the job together.
  // Firestore retries the complete calculation if another result or profile wins
  // the race. A failed transaction leaves the previous projection intact.
  return db.runTransaction(async (transaction) => {
    const leagueState = await transaction.get(leagueStateRef);
    if (!trigger && leagueState.data()?.powerRatingProjection?.configuration?.fingerprint === configuration.fingerprint) return null;
    const processing = trigger && await readTrigger(transaction, trigger);
    const [completedSnapshot, allPlayers] = await Promise.all([
      transaction.get(matches.where("status", "==", "COMPLETED").limit(POWER_RATING_REBUILD_LIMITS.completedMatches + 1)),
      transaction.get(players.limit(POWER_RATING_REBUILD_LIMITS.players + 1)),
    ]);
    if (completedSnapshot.size > POWER_RATING_REBUILD_LIMITS.completedMatches) throw capacity("result read");
    if (allPlayers.size > POWER_RATING_REBUILD_LIMITS.players) throw capacity("player read");

    const eligible = completedSnapshot.docs
      .map((snapshot) => ({ snapshot, data: snapshot.data() as MatchForRating }))
      .filter(({ data }) => (
        data.context?.affectsPowerRating === true &&
        !data.activeResultDisputeId &&
        data.canonicalResult && data.canonicalResult.type!=="COALITION_WIN"
      ));

    const ratingMatches: PowerRatingMatchInput[] = await Promise.all(
      eligible.map(async ({ snapshot, data }) => {
        assertRateableMatch(snapshot, data);
        const orderAtMs = await resolveStableOrderAt(transaction, snapshot, data);
        return {
          matchId: snapshot.id,
          format: data.format,
          participants: data.participants,
          canonicalResult: {
            ...data.canonicalResult,
            revision: canonicalRevision(data.canonicalResult),
          } as CanonicalGameResult,
          orderAtMs,
        };
      }),
    );

    // Shared victories have no approved skill-rating model, but corrections must
    // still rebuild the eligible history to remove a formerly rated solo result.
    const triggerMatch=processing?.match;
    const unratedCoalition=triggerMatch?.format==="FFA" && triggerMatch.context?.affectsPowerRating===true &&
      triggerMatch.canonicalResult?.type==="COALITION_WIN";
    if (trigger && !ratingMatches.some((match) => match.matchId === trigger.matchId) && !unratedCoalition) {
      throw new HttpsError("failed-precondition", "The triggering Match is not eligible to affect Power Rating.");
    }

    let rebuilt;
    try {
      rebuilt = rebuildPowerRatings(ratingMatches, profile.config);
    } catch (error) {
      throw new HttpsError(
        "failed-precondition",
        error instanceof Error ? error.message : "Power Rating rebuild failed.",
      );
    }

    const playerById = new Map(allPlayers.docs.map(snapshot => [snapshot.id, snapshot]));
    const projections = new Map(rebuilt.projections.map(p => [p.playerId, p]));
    const previouslyRated = allPlayers.docs.filter(snapshot => {
      const p = snapshot.data();
      return Number(p.powerRatingGames ?? 0) > 0 || p.currentPowerRating != null;
    });
    const playerIds = new Set([
      ...projections.keys(), ...previouslyRated.map(p => p.id),
      ...(unratedCoalition ? triggerMatch!.participants?.map(p => p.playerId) ?? [] : []),
    ]);
    for (const id of playerIds) {
      if (!playerById.has(id)) throw new HttpsError("failed-precondition", `Rated player ${id} no longer exists.`);
    }
    if (actor.source === "ADMIN") {
      const link = await transaction.get(db.collection(collections.authLinks).doc(actor.authUid));
      const admin = actor.playerId ? playerById.get(actor.playerId)?.data() : null;
      if (link.data()?.playerId !== actor.playerId || admin?.role !== "ADMIN" || admin.membershipStatus !== "ACTIVE") {
        throw new HttpsError("permission-denied", "Active linked administrator permission is required.");
      }
    }
    const histories: Array<{id: string; snapshot: FirebaseFirestore.QuerySnapshot}> = [];
    const historyPlayers = [...playerIds];
    let remainingHistory = POWER_RATING_REBUILD_LIMITS.historyEntries;
    for (let offset = 0; offset < historyPlayers.length; offset += 8) {
      // Bound the lookahead per player as well as the complete aggregate.
      const batch = await Promise.all(historyPlayers.slice(offset, offset + 8).map(async id => ({
        id, snapshot: await transaction.get(players.doc(id).collection("ratingHistory")
          .limit(Math.min(remainingHistory, POWER_RATING_REBUILD_LIMITS.completedMatches) + 1)),
      })));
      for (const history of batch) {
        remainingHistory -= history.snapshot.size;
        if (remainingHistory < 0 || history.snapshot.size > POWER_RATING_REBUILD_LIMITS.completedMatches) throw capacity("history read");
        histories.push(history);
      }
    }
    const provenance = {
      powerRatingAlgorithmVersion: POWER_RATING_ENGINE_VERSION,
      powerRatingProfileId: profile.profileId,
      powerRatingProfileVersion: profile.profileVersion,
    };
    const generation = bindingDigest([provenance, profile.config,
      [...ratingMatches].sort((a, b) => a.matchId.localeCompare(b.matchId))]);
    const historyByPlayer = new Map<string, Map<string, object>>();
    for (const entry of rebuilt.history) {
      const history = historyByPlayer.get(entry.playerId) ?? new Map<string, object>();
      history.set(entry.matchId, {
        previousRating: entry.previousRating, newRating: entry.newRating, delta: entry.delta,
        expectedScore: entry.expectedScore, actualScore: entry.actualScore,
        algorithm: POWER_RATING_ALGORITHM, algorithmVersion: POWER_RATING_ENGINE_VERSION,
        powerRatingProfileId: profile.profileId, powerRatingProfileVersion: profile.profileVersion,
        matchId: entry.matchId, sourceRevision: entry.sourceRevision, ratedMatchNumber: entry.ratedMatchNumber,
        provisionalAfter: entry.provisionalAfter, orderAt: Timestamp.fromMillis(entry.orderAtMs), reason: "MATCH_RESULT",
      });
      historyByPlayer.set(entry.playerId, history);
    }
    const changes: Array<() => void> = [];
    const now = Timestamp.now();
    const unchanged = (data: FirebaseFirestore.DocumentData, values: object) =>
      bindingDigest(Object.fromEntries(Object.keys(values).map(key => [key, data[key]]))) === bindingDigest(values);
    for (const { id, snapshot } of histories) {
      const desired = historyByPlayer.get(id) ?? new Map<string, object>();
      for (const row of snapshot.docs) {
        const next = desired.get(row.id);
        if (!next) changes.push(() => transaction.delete(row.ref));
        else if (!unchanged(row.data(), next)) changes.push(() => transaction.set(row.ref, { ...next, rebuiltAt: now }));
        desired.delete(row.id);
      }
      for (const [resultId, next] of desired) {
        const ref = players.doc(id).collection("ratingHistory").doc(resultId);
        changes.push(() => transaction.set(ref, { ...next, rebuiltAt: now }));
      }
      const p = projections.get(id), player = playerById.get(id)!;
      if (!p && !snapshot.size && Number(player.data().powerRatingGames ?? 0) === 0 && player.data().currentPowerRating == null) continue;
      const next = { ...provenance, currentPowerRating: p?.currentPowerRating ?? null,
        powerRatingGames: p?.ratedMatchCount ?? 0, provisionalRating: p?.provisionalRating ?? true };
      if (!unchanged(player.data(), next)) changes.push(() => transaction.update(player.ref, {
        ...next, powerRatingUpdatedAt: now, updatedAt: now,
      }));
    }
    const orderedAt = new Map(ratingMatches.map(m => [m.matchId, m.orderAtMs]));
    for (const { snapshot, data } of eligible) {
      if (!data.firstCompletedAt) {
        changes.push(() => transaction.update(snapshot.ref, { firstCompletedAt: Timestamp.fromMillis(orderedAt.get(snapshot.id)!) }));
      }
    }
    const playerBindings = Object.fromEntries(rebuilt.projections.map(player=>[
      player.playerId, committedPowerRatingBinding(generation,player.playerId,player.currentPowerRating,
        player.ratedMatchCount,player.provisionalRating),
    ]));
    const previousProjection=leagueState.data()?.powerRatingProjection;
    if (previousProjection?.generation!==generation ||
      previousProjection.configuration?.fingerprint!==configuration.fingerprint ||
      bindingDigest(previousProjection.playerBindings??null)!==bindingDigest(playerBindings)) {
      const powerRatingProjection={...provenance,configuration,generation,playerBindings,committedAt:now};
      changes.push(()=>leagueState.exists?transaction.update(leagueStateRef,{powerRatingProjection}):
        transaction.set(leagueStateRef,{powerRatingProjection},{merge:true}));
    }
    // Reserve room for the result job, Match, audit and optional idempotency record.
    if (changes.length + (actor.source === "ADMIN" ? 4 : 3) > POWER_RATING_REBUILD_LIMITS.transactionWrites) {
      throw capacity("atomic write");
    }
    if (trigger && actor.source === "ADMIN") {
      await reserveIdempotencyKey(transaction, trigger.requestId, "adminProcessPowerRatings", actor.authUid);
    }
    for (const change of changes) change();
    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "POWER_RATINGS_REBUILT",
      targetType: processing ? "MATCH" : "LEAGUE",
      targetId: trigger?.matchId ?? leagueStateDocumentId,
      after: {
        triggerResultRevision: processing?.revision ?? null,
        configuration,
        algorithmVersion: POWER_RATING_ENGINE_VERSION,
        powerRatingProfileId: profile.profileId,
        powerRatingProfileVersion: profile.profileVersion,
        config: profile.config,
        ratedMatches: ratingMatches.length,
        ratedPlayers: rebuilt.projections.length,
        historyEntries: rebuilt.history.length,
        processingSource: actor.source,
      },
    });

    if (!trigger || !processing || !triggerMatch) return null;

    const completedSteps = new Set(processing.job.completedSteps ?? []);
    const alreadyProcessed = completedSteps.has("POWER_RATING");
    completedSteps.add("POWER_RATING");
    const pendingSteps = (processing.job.pendingSteps ?? []).filter((step) => step !== "POWER_RATING");
    const jobCompleted = pendingSteps.length === 0;

    transaction.update(processing.jobRef, {
      status: jobCompleted ? "COMPLETED" : "PENDING",
      completedSteps: [...completedSteps],
      pendingSteps,
      attempts: Number(processing.job.attempts ?? 0) + 1,
      lastError: null,
      updatedAt: now,
      ...(jobCompleted ? { completedAt: now } : {}),
    });

    transaction.update(processing.ref, {
      processingState: jobCompleted ? "COMPLETE" : "PENDING",
      powerRatingProcessedRevision: processing.revision,
      powerRatingParticipation:unratedCoalition ? "UNRATED_COALITION":"RATED",
      powerRatingAlgorithmVersion: POWER_RATING_ENGINE_VERSION,
      powerRatingProfileId: profile.profileId,
      powerRatingProfileVersion: profile.profileVersion,
      powerRatingRebuiltAt: now,
      updatedAt: now,
    });

    const triggerPlayerIds = new Set(triggerMatch.participants?.map((participant) => participant.playerId) ?? []);
    const triggerPlayerRatings = rebuilt.projections
      .filter((projection) => triggerPlayerIds.has(projection.playerId))
      .map((projection) => ({
        playerId: projection.playerId,
        rating: projection.currentPowerRating,
        ratedMatchCount: projection.ratedMatchCount,
        provisional: projection.provisionalRating,
      }));

    return {
      success: true,
      matchId: trigger.matchId,
      resultRevision: processing.revision,
      algorithmVersion: POWER_RATING_ENGINE_VERSION,
      powerRatingProfile: {
        id: profile.profileId,
        version: profile.profileVersion,
        name: profile.name,
        config: profile.config,
      },
      ratedMatches: ratingMatches.length,
      ratedPlayers: rebuilt.projections.length,
      historyEntries: rebuilt.history.length,
      alreadyProcessed,
      remainingSteps: pendingSteps,
      triggerPlayerRatings,
    };
  });
}

export const adminProcessPowerRatings = onCall<ProcessPowerRatingsInput>(callableOptions, async (request) => {
  const actor = await requireAdmin(request);
  return processPowerRatings(request.data, adminResultProcessingActor(actor));
});

import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections, leagueStateDocumentId } from "../../domain/collections.js";
import type { CanonicalGameResult, MatchFormat, MatchParticipant } from "../../domain/types.js";
import {
  DEFAULT_POWER_RATING_CONFIG,
  POWER_RATING_ALGORITHM,
  POWER_RATING_ENGINE_VERSION,
  rebuildPowerRatings,
  validatePowerRatingConfig,
  type PowerRatingConfig,
  type PowerRatingMatchInput,
} from "../../engines/powerRatingEngine.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import {
  adminResultProcessingActor,
  type ResultProcessingActor,
} from "../../services/resultProcessingActor.js";
import { canonicalRevision, resultProcessingJobId } from "../results/resultSupport.js";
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

interface PowerRatingProfileDocument {
  name?: string;
  profileVersion?: number;
  engineVersion?: string;
  config?: PowerRatingConfig;
}

interface ResolvedPowerRatingProfile {
  profileId: string;
  profileVersion: number;
  name: string;
  config: PowerRatingConfig;
}

export const POWER_RATING_REBUILD_LIMITS = Object.freeze({
  completedMatches: 2048, players: 512, historyEntries: 8192, transactionWrites: 450,
});

const capacity = (input: string) => new HttpsError("failed-precondition",
  `Power Rating rebuild exceeds its complete ${input} budget. The prior generation remains intact.`);

function timestampMillis(value: unknown): number | null {
  return value instanceof Timestamp ? value.toMillis() : null;
}

async function loadActivePowerRatingProfile(
  transaction: Transaction,
  leagueStateSnapshot: FirebaseFirestore.DocumentSnapshot,
): Promise<ResolvedPowerRatingProfile> {
  const profileId = leagueStateSnapshot.exists && typeof leagueStateSnapshot.data()?.powerRatingProfileId === "string"
    ? leagueStateSnapshot.data()!.powerRatingProfileId as string
    : null;

  if (!profileId) {
    return {
      profileId: "BUILTIN_DEFAULT",
      profileVersion: 0,
      name: "Built-in Power Rating V1",
      config: DEFAULT_POWER_RATING_CONFIG,
    };
  }

  const profileSnapshot = await transaction.get(db.collection(collections.powerRatingProfiles).doc(profileId));
  if (!profileSnapshot.exists) {
    throw new HttpsError("failed-precondition", "The active Power Rating profile does not exist.");
  }

  const profile = profileSnapshot.data() as PowerRatingProfileDocument;
  if (profile.engineVersion !== POWER_RATING_ENGINE_VERSION) {
    throw new HttpsError("failed-precondition", "The active Power Rating profile uses an unsupported engine version.");
  }
  if (!profile.config || typeof profile.profileVersion !== "number") {
    throw new HttpsError("failed-precondition", "The active Power Rating profile is incomplete.");
  }

  try {
    validatePowerRatingConfig(profile.config);
  } catch (error) {
    throw new HttpsError(
      "failed-precondition",
      error instanceof Error ? error.message : "The active Power Rating profile is invalid.",
    );
  }

  return {
    profileId,
    profileVersion: profile.profileVersion,
    name: profile.name ?? `Power Rating Profile ${profile.profileVersion}`,
    config: profile.config,
  };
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

export async function processPowerRatings(
  input: ProcessPowerRatingsInput,
  actor: ResultProcessingActor,
  expectedResultRevision?: number | null,
) {
  const { requestId, matchId } = input;
  if (!matchId) throw new HttpsError("invalid-argument", "matchId is required.");

  const matches = db.collection(collections.matches);
  const players = db.collection(collections.players);
  const jobs = db.collection(collections.processingJobs);
  const leagueStateRef = db.collection(collections.leagueState).doc(leagueStateDocumentId);
  const triggerMatchRef = matches.doc(matchId);

  // Read every input and commit the diff, the generation and the job together.
  // Firestore retries the complete calculation if another result or profile wins
  // the race. A failed transaction leaves the previous projection intact.
  return db.runTransaction(async (transaction) => {
    const [leagueState, triggerSnapshot] = await Promise.all([
      transaction.get(leagueStateRef), transaction.get(triggerMatchRef),
    ]);
    if (!triggerSnapshot.exists) throw new HttpsError("not-found", "Match not found.");
    const triggerMatch = triggerSnapshot.data() as MatchForRating;
    if (triggerMatch.status !== "COMPLETED" || !triggerMatch.canonicalResult || triggerMatch.activeResultDisputeId) {
      throw new HttpsError("failed-precondition", "Only a completed, undisputed Match with a canonical result can trigger rating processing.");
    }
    const triggerRevision = canonicalRevision(triggerMatch.canonicalResult);
    if (expectedResultRevision != null && triggerRevision !== expectedResultRevision) {
      throw new HttpsError("failed-precondition", "The triggering rating job is for an older result revision.");
    }
    const [profile, completedSnapshot, allPlayers, revisionedJobSnapshot, legacyJobSnapshot] = await Promise.all([
      loadActivePowerRatingProfile(transaction, leagueState),
      transaction.get(matches.where("status", "==", "COMPLETED").limit(POWER_RATING_REBUILD_LIMITS.completedMatches + 1)),
      transaction.get(players.limit(POWER_RATING_REBUILD_LIMITS.players + 1)),
      transaction.get(jobs.doc(resultProcessingJobId(matchId, triggerRevision))),
      transaction.get(jobs.doc(`MATCH_RESULT_${matchId}`)),
    ]);
    if (completedSnapshot.size > POWER_RATING_REBUILD_LIMITS.completedMatches) throw capacity("result read");
    if (allPlayers.size > POWER_RATING_REBUILD_LIMITS.players) throw capacity("player read");
    const jobSnapshot = revisionedJobSnapshot.exists
      ? revisionedJobSnapshot
      : triggerRevision === 1 && legacyJobSnapshot.exists
        ? legacyJobSnapshot
        : null;
    if (!jobSnapshot) throw new HttpsError("failed-precondition", "No processing job exists for the current result revision.");

    const job = jobSnapshot.data() as ProcessingJob;
    if ((job.resultRevision != null && job.resultRevision !== triggerRevision) || job.status === "BLOCKED" || job.status === "SUPERSEDED") {
      throw new HttpsError("failed-precondition", "The current result processing job cannot process ratings.");
    }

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
    const unratedCoalition=triggerMatch.format==="FFA" && triggerMatch.context?.affectsPowerRating===true &&
      triggerMatch.canonicalResult.type==="COALITION_WIN";
    if (!ratingMatches.some((match) => match.matchId === matchId) && !unratedCoalition) {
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
      ...(unratedCoalition ? triggerMatch.participants?.map(p => p.playerId) ?? [] : []),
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
      bindingDigest(previousProjection.playerBindings??null)!==bindingDigest(playerBindings)) {
      const powerRatingProjection={...provenance,generation,playerBindings,committedAt:now};
      changes.push(()=>leagueState.exists?transaction.update(leagueStateRef,{powerRatingProjection}):
        transaction.set(leagueStateRef,{powerRatingProjection},{merge:true}));
    }
    // Reserve room for the result job, Match, audit and optional idempotency record.
    if (changes.length + (actor.source === "ADMIN" ? 4 : 3) > POWER_RATING_REBUILD_LIMITS.transactionWrites) {
      throw capacity("atomic write");
    }
    if (actor.source === "ADMIN") {
      await reserveIdempotencyKey(transaction, requestId, "adminProcessPowerRatings", actor.authUid);
    }
    for (const change of changes) change();
    const completedSteps = new Set(job.completedSteps ?? []);
    const alreadyProcessed = completedSteps.has("POWER_RATING");
    completedSteps.add("POWER_RATING");
    const pendingSteps = (job.pendingSteps ?? []).filter((step) => step !== "POWER_RATING");
    const jobCompleted = pendingSteps.length === 0;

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
      powerRatingProcessedRevision: triggerRevision,
      powerRatingParticipation:unratedCoalition ? "UNRATED_COALITION":"RATED",
      powerRatingAlgorithmVersion: POWER_RATING_ENGINE_VERSION,
      powerRatingProfileId: profile.profileId,
      powerRatingProfileVersion: profile.profileVersion,
      powerRatingRebuiltAt: now,
      updatedAt: now,
    });

    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "POWER_RATINGS_REBUILT",
      targetType: "MATCH",
      targetId: matchId,
      after: {
        triggerResultRevision: triggerRevision,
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
      matchId,
      resultRevision: triggerRevision,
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

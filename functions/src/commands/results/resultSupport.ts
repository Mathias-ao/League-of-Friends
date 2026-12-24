import { Timestamp, type DocumentReference, type DocumentSnapshot, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { db } from "../../config/firebase.js";
import { collections } from "../../domain/collections.js";
import type {
  CanonicalGameResult,
  GameOutcome,
  MatchFormat,
  MatchParticipant,
  SeriesRule,
} from "../../domain/types.js";
import { ResultValidationError, normalizeOutcome, winningPlayerIds, losingPlayerIds } from "../../engines/resultEngine.js";

export interface MatchForResult {
  opponentKind?:string;
  seasonId?: string | null;
  eventId?: string | null;
  format?: MatchFormat;
  gameConfigSnapshot?: {diplomacyEnabled?:boolean|null};
  participants?: MatchParticipant[];
  status?: string;
  seriesRule?: SeriesRule;
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  scoringSnapshot?: { rules?: Record<string, unknown> } | null;
  goldRewardSnapshot?: {
    attendance?: number;
    matchCompletion?: number;
    matchWin?: number;
    additionalRewards?: Record<string, number>;
  } | null;
  context?: {
    affectsLeaguePoints?: boolean;
    affectsGold?: boolean;
    affectsPowerRating?: boolean;
  } | null;
  activeResultDisputeId?: string | null;
  processingState?: string | null;
  completedAt?: Timestamp | null;
  firstCompletedAt?: Timestamp | null;
}

export interface GameForResult {
  activeReplayStatisticsId?:string;
  recordingResultBinding?:{sourceHash:string};
  status?: string;
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  activeResultDisputeId?: string | null;
  completedAt?: Timestamp | null;
  firstCompletedAt?: Timestamp | null;
}

export interface ResultSubmissionDocument {
  submittedBy: string;
  outcome: GameOutcome;
  status: string;
}

export function rethrowResultValidation(error: unknown): never {
  if (!(error instanceof ResultValidationError)) throw error;

  switch (error.code) {
    case "INVALID_ARGUMENT":
      throw new HttpsError("invalid-argument", error.message);
    case "PERMISSION_DENIED":
      throw new HttpsError("permission-denied", error.message);
    case "FAILED_PRECONDITION":
      throw new HttpsError("failed-precondition", error.message);
  }
}

export function assertResultShape(match: MatchForResult): asserts match is MatchForResult & {
  format: MatchFormat;
  participants: MatchParticipant[];
} {
  if(match.opponentKind==='AI')throw new HttpsError('failed-precondition','AI warm-ups use the participation review workflow.');
  if (!match.format || !Array.isArray(match.participants) || match.participants.length < 2) {
    throw new HttpsError("failed-precondition", "Match result configuration is incomplete.");
  }
}

export function isSingleGameMatch(match: MatchForResult): boolean {
  return match.seriesRule?.maxGames === 1 && match.seriesRule.gamesRequiredToWin === 1;
}

export function canonicalRevision(result: MatchForResult["canonicalResult"] | GameForResult["canonicalResult"]): number {
  const revision = result?.revision;
  return typeof revision === "number" && Number.isInteger(revision) && revision >= 1 ? revision : 1;
}

export function resultProcessingJobId(matchId: string, revision: number): string {
  return `MATCH_RESULT_${matchId}_R${revision}`;
}

export function queueResultProcessingJob(
  transaction: Transaction,
  input: {
    matchId: string;
    gameId: string;
    seasonId: string | null;
    eventId: string | null;
    revision: number;
    previousRevision: number | null;
    correctionCaseId: string | null;
    affectsPowerRating?:boolean;
    jobRef?: DocumentReference;
  },
): void {
  const now = Timestamp.now();
  const processingJobRef = input.jobRef ?? db.collection(collections.processingJobs)
    .doc(resultProcessingJobId(input.matchId, input.revision));

  transaction.set(
    processingJobRef,
    {
      type: input.revision === 1 ? "MATCH_RESULT_ACCEPTED" : "MATCH_RESULT_CORRECTED",
      status: "PENDING",
      pipelineVersion: 1,
      matchId: input.matchId,
      gameId: input.gameId,
      seasonId: input.seasonId,
      eventId: input.eventId,
      resultRevision: input.revision,
      previousRevision: input.previousRevision,
      correctionCaseId: input.correctionCaseId,
      pendingSteps: [
        "SCORING",
        "GOLD",
        ...(input.affectsPowerRating===false ? [] : ["POWER_RATING"]),
        "STATISTICS",
        "ACHIEVEMENTS",
        "RIVALRIES",
        "RECORDS",
        "ACTIVITY",
      ],
      completedSteps: [],
      attempts: 0,
      lastError: null,
      blockedReason: null,
      createdAt: now,
      updatedAt: now,
    },
    { merge: false },
  );
}

/** League-wide rebuilds that leave a disputed Battle out. Season Points and Gold keep their settled entries. */
const REBUILT_WITHOUT_DISPUTED = ["POWER_RATING", "STATISTICS", "ACHIEVEMENTS", "RIVALRIES", "RECORDS", "ACTIVITY"];

/** Queue the current job again after its Battle returns. The five-minute schedule runs it; a run still
 * holding the lease keeps it and reads the reopened steps itself. */
export function reopenResultProcessingJob(
  transaction: Transaction,
  job: DocumentSnapshot,
  affectsPowerRating: boolean | undefined,
  now: Timestamp,
): void {
  const data = job.data() ?? {};
  const again = REBUILT_WITHOUT_DISPUTED.filter((step) => step !== "POWER_RATING" || affectsPowerRating !== false);
  const pendingSteps = [...new Set<string>([...(data.pendingSteps ?? []), ...again])];
  transaction.update(job.ref, {
    status: "PENDING",
    pendingSteps,
    completedSteps: (data.completedSteps ?? []).filter((step: string) => !pendingSteps.includes(step)),
    completedAt: null,
    lastError: null,
    blockedReason: null,
    blockedByDisputeId: null,
    automation: {
      ...(data.automation ?? {}),
      status: data.automation?.status === "RUNNING" ? "RUNNING" : "QUEUED",
      // Tells a run still under way that a failure it meets may only be the dispute that has just ended.
      reopened: true,
      failingSince: null,
      updatedAt: now,
    },
    updatedAt: now,
  });
}

export function previewCanonicalGameResult(input: {
  match: MatchForResult & {format: MatchFormat; participants: MatchParticipant[]};
  outcome: GameOutcome; revision: number; source: CanonicalGameResult['source'];
  submissionId: string|null; submittedBy: string|null; confirmedBy: string|null;
}): CanonicalGameResult {
  let outcome;
  try {outcome=normalizeOutcome(input.match.format,input.match.participants,input.outcome,input.match.gameConfigSnapshot);}
  catch(error) {rethrowResultValidation(error);}
  return {...outcome, revision:input.revision,
    winningPlayerIds:winningPlayerIds(outcome,input.match.participants),
    losingPlayerIds:losingPlayerIds(outcome,input.match.participants),source:input.source,
    submissionId:input.submissionId,submittedBy:input.submittedBy,confirmedBy:input.confirmedBy};
}

export function applyCanonicalGameResult(
  transaction: Transaction,
  input: {
    matchId: string;
    gameId: string;
    matchRef: DocumentReference;
    gameRef: DocumentReference;
    match: MatchForResult & { format: MatchFormat; participants: MatchParticipant[] };
    submissionId: string | null;
    submittedBy: string | null;
    confirmedBy: string | null;
    source: "PLAYER_CONFIRMED" | "ADMIN_RESOLVED" | "ADMIN_CORRECTED" | "RECORDING_VERIFIED";
    outcome: GameOutcome;
    revision?: number;
    previousRevision?: number | null;
    correctionCaseId?: string | null;
    acceptedAt?: Timestamp;
    processingJobRef?: DocumentReference;
  },
): { canonicalResult: CanonicalGameResult; matchCompleted: boolean } {
  const now = input.acceptedAt ?? Timestamp.now();
  const revision = input.revision ?? 1;
  const firstCompletedAt = input.match.firstCompletedAt ?? input.match.completedAt ?? now;
  const canonicalResult = previewCanonicalGameResult({...input,revision});

  transaction.update(input.gameRef, {
    status: "COMPLETED",
    canonicalResult: {
      ...canonicalResult,
      acceptedAt: now,
    },
    resultRevision: revision,
    activeResultDisputeId: null,
    firstCompletedAt,
    ...(revision === 1 ? { completedAt: now } : { lastResultCorrectedAt: now }),
    updatedAt: now,
  });

  const matchCompleted = isSingleGameMatch(input.match);
  if (matchCompleted) {
    transaction.update(input.matchRef, {
      status: "COMPLETED",
      canonicalResult: {
        ...canonicalResult,
        sourceGameId: input.gameId,
        acceptedAt: now,
      },
      resultVersion: revision,
      processingState: "PENDING",
      activeResultDisputeId: null,
      firstCompletedAt,
      ...(revision === 1 ? { completedAt: now } : { lastResultCorrectedAt: now }),
      updatedAt: now,
    });

    queueResultProcessingJob(transaction, {
      matchId: input.matchId,
      gameId: input.gameId,
      seasonId: input.match.seasonId ?? null,
      eventId: input.match.eventId ?? null,
      revision,
      previousRevision: input.previousRevision ?? null,
      correctionCaseId: input.correctionCaseId ?? null,
      affectsPowerRating:input.match.context?.affectsPowerRating,
      jobRef:input.processingJobRef,
    });
  } else {
    transaction.update(input.matchRef, {
      status: "ACTIVE",
      activeResultDisputeId: null,
      updatedAt: now,
    });
  }

  return { canonicalResult, matchCompleted };
}

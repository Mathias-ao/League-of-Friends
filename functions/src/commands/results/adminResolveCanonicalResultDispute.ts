import {assertSeasonOpen} from '../../services/seasonLock.js';
import {declare} from '../../services/evidenceWriter.js';
import {declarations,readEvidence} from '../../services/evidenceReader.js';
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import { normalizeOutcome } from "../../engines/resultEngine.js";
import { assertProvenWinner, currentMapException, isMapExceptionRequest, requiredMapException, type MapExceptionRequest } from "../../services/recordingReview.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import {
  applyCanonicalGameResult,
  assertResultShape,
  canonicalRevision,isSingleGameMatch,
  reopenResultProcessingJob,
  rethrowResultValidation,
  resultProcessingJobId,
  type GameForResult,
  type MatchForResult,
} from "./resultSupport.js";

interface AdminResolveCanonicalResultDisputeInput {
  requestId: string;
  matchId: string;
  gameId: string;
  disputeId: string;
  resolution: "UPHOLD" | "CORRECT";
  reason: string;
  expectedSourceHash?:string;
  mapException?:MapExceptionRequest|null;
  winnerTeam?: number | null;
  winnerPlayerId?: string | null;
  winnerPlayerIds?: string[];
}

interface ResultDisputeDocument {
  status?: string;
  openedBy?: string;
  resultRevision?: number;
  canonicalResultSnapshot?: unknown;
}

export const adminResolveCanonicalResultDispute = onCall<AdminResolveCanonicalResultDisputeInput>(
  callableOptions,
  async (request) => {
    const actor = await requireAdmin(request);
    const { requestId, matchId, gameId, disputeId, resolution } = request.data;
    const reason = request.data.reason?.trim();

    if (!matchId || !gameId || !disputeId) {
      throw new HttpsError("invalid-argument", "matchId, gameId, and disputeId are required.");
    }
    if (resolution !== "UPHOLD" && resolution !== "CORRECT") {
      throw new HttpsError("invalid-argument", "resolution must be UPHOLD or CORRECT.");
    }
    if (!reason || reason.length > 1000) {
      throw new HttpsError("invalid-argument", "A resolution reason of 1–1000 characters is required.");
    }

    const mapException = request.data.mapException ?? null;
    if (mapException && !isMapExceptionRequest(mapException)) {
      throw new HttpsError("invalid-argument", "An exception names the announced maps, the recorded map and every other known reason.");
    }

    const matchRef = db.collection(collections.matches).doc(matchId);
    const gameRef = matchRef.collection("games").doc(gameId);
    const disputeRef = declarations.dispute.collection(gameRef).doc(disputeId);

    const transactionResult = await db.runTransaction(async (transaction) => {
      const [matchSnapshot, gameSnapshot, disputeSnapshot] = await Promise.all([
        transaction.get(matchRef),
        transaction.get(gameRef),
        declarations.dispute.checked(transaction.get(disputeRef),transaction),
      ]);

      if (!matchSnapshot.exists) throw new HttpsError("not-found", "Match not found.");
      if (!gameSnapshot.exists) throw new HttpsError("not-found", "Game not found.");
      if (!disputeSnapshot.exists) throw new HttpsError("not-found", "Result dispute not found.");

      const match = matchSnapshot.data() as MatchForResult & { activeResultDisputeId?: string | null };
      const game = gameSnapshot.data() as GameForResult & { activeResultDisputeId?: string | null };
      const dispute = disputeSnapshot.data() as ResultDisputeDocument;
      assertResultShape(match);
      await assertSeasonOpen(ref => transaction.get(ref), match.seasonId);

      if (dispute.status !== "OPEN") {
        throw new HttpsError("failed-precondition", "This result dispute is already resolved.");
      }
      if (game.activeResultDisputeId !== disputeId || match.activeResultDisputeId !== disputeId) {
        throw new HttpsError("failed-precondition", "This is not the active correction dispute for the result.");
      }
      if (!game.canonicalResult || isSingleGameMatch(match)&&!match.canonicalResult) {
        throw new HttpsError("failed-precondition", "The disputed canonical result is missing.");
      }

      if(game.recordingResultBinding&&!request.data.expectedSourceHash)throw new HttpsError("failed-precondition","Review the active recording and supply its source hash.");
      if(request.data.expectedSourceHash&&request.data.expectedSourceHash!==game.activeReplayStatisticsId)throw new HttpsError("aborted","The active recording changed during review.");
      const reviewedSource=request.data.expectedSourceHash?(await readEvidence(gameRef,request.data.expectedSourceHash,transaction)).row:null;
      if(request.data.expectedSourceHash&&(reviewedSource?.state!=='READY'||reviewedSource.sourceHash!==request.data.expectedSourceHash||reviewedSource.matchId!==matchId||reviewedSource.gameId!==gameId))throw new HttpsError("failed-precondition","The reviewed recording is unavailable or belongs to another Game.");
      if(resolution==="UPHOLD"&&game.recordingResultBinding?.sourceHash&&game.recordingResultBinding.sourceHash!==game.activeReplayStatisticsId)throw new HttpsError("failed-precondition","The accepted recording was replaced. Correct and rebind the result after reviewing the new source.");
      // An exception holds for its recording through every review of the result. Another recording needs its own.
      const kept=currentMapException(game);
      const decidedSource=reviewedSource??(game.activeReplayStatisticsId?(await readEvidence(gameRef,game.activeReplayStatisticsId,transaction)).source:null);
      const exception=decidedSource&&!kept?requiredMapException(match,game,decidedSource,mapException):null;
      const oldRevision = canonicalRevision(game.canonicalResult);
      const matchRevision=match.canonicalResult?canonicalRevision(match.canonicalResult):oldRevision;
      const currentJobRef = db.collection(collections.processingJobs)
        .doc(resultProcessingJobId(matchId, matchRevision));
      const legacyJobRef = db.collection(collections.processingJobs).doc(`MATCH_RESULT_${matchId}`);
      const [currentJobSnapshot, legacyJobSnapshot] = await Promise.all([
        transaction.get(currentJobRef),
        transaction.get(legacyJobRef),
      ]);

      let correctedOutcome = null;
      if (resolution === "CORRECT") {
        try {
          correctedOutcome = normalizeOutcome(match.format, match.participants, {
            winnerTeam: request.data.winnerTeam,
            winnerPlayerId: request.data.winnerPlayerId,
            ...(request.data.winnerPlayerIds!=null ? {winnerPlayerIds:request.data.winnerPlayerIds} : {}),
          }, match.gameConfigSnapshot);
        } catch (error) {
          rethrowResultValidation(error);
        }
      }

      await reserveIdempotencyKey(
        transaction,
        requestId,
        "adminResolveCanonicalResultDispute",
        actor.authUid,
      );

      const now = Timestamp.now();
      const recordedException=exception?{recordingMapException:{...exception,reason,acceptedBy:actor.playerId,acceptedAt:now}}:{};
      const auditedException=exception?{mapException:{...exception,otherReasons:mapException!.otherReasons}}:{};

      if (resolution === "UPHOLD") {
        if(decidedSource&&(kept||exception))assertProvenWinner(match,game,decidedSource,game.canonicalResult.winningPlayerIds??[]);
        declare(transaction,db,'dispute',actor.playerId,dispute).update(disputeRef, {
          status: "RESOLVED_UPHELD",
          resolution: "UPHOLD",
          resolutionReason: reason,
          resolvedBy: actor.playerId,
          resolvedAt: now,
          updatedAt: now,
        });
        transaction.update(gameRef, {
          status: "COMPLETED",
          activeResultDisputeId: null,
          ...recordedException,
          updatedAt: now,
        });
        transaction.update(matchRef, {
          status:match.canonicalResult?"COMPLETED":"ACTIVE",
          activeResultDisputeId: null,
          processingState: "PENDING",
          updatedAt: now,
        });

        for (const jobSnapshot of [currentJobSnapshot, legacyJobSnapshot]) {
          if (!jobSnapshot.exists) continue;
          // Other results may have been rebuilt without this Battle while it was disputed, so a finished
          // job runs its rebuilds again. A legacy job counts only when no revisioned one exists.
          const status = jobSnapshot.data()?.status;
          const current = jobSnapshot === currentJobSnapshot || !currentJobSnapshot.exists;
          if (status !== "BLOCKED" && !(status === "COMPLETED" && current && match.canonicalResult)) continue;
          reopenResultProcessingJob(transaction, jobSnapshot, match.context?.affectsPowerRating, now);
        }

        writeAdminAudit(transaction, {
          actorUid: actor.authUid,
          actorPlayerId: actor.playerId,
          action: "CANONICAL_RESULT_DISPUTE_UPHELD",
          targetType: "GAME",
          targetId: `${matchId}/${gameId}`,
          reason,
          before: dispute.canonicalResultSnapshot ?? game.canonicalResult,
          after: {...game.canonicalResult,...auditedException},
        });

        return {
          resolution: "UPHOLD" as const,
          resultRevision: oldRevision,
          canonicalResult: game.canonicalResult,
        };
      }

      if (!correctedOutcome) {
        throw new HttpsError("internal", "Correction outcome was not prepared.");
      }

      const newRevision = oldRevision + 1;
      const gameHistoryRef = gameRef.collection("resultHistory").doc(`R${oldRevision}`);
      const matchHistoryRef = matchRef.collection("resultHistory").doc(`R${matchRevision}`);

      transaction.set(gameHistoryRef, {
        revision: oldRevision,
        canonicalResult: game.canonicalResult,
        replacedByRevision: newRevision,
        correctionCaseId: disputeId,
        archivedAt: now,
      });
      if(match.canonicalResult)transaction.set(matchHistoryRef, {
        revision: matchRevision,
        canonicalResult: match.canonicalResult,
        replacedByRevision: newRevision,
        correctionCaseId: disputeId,
        archivedAt: now,
      });

      for (const jobSnapshot of [currentJobSnapshot, legacyJobSnapshot]) {
        if (!jobSnapshot.exists) continue;
        const status = jobSnapshot.data()?.status;
        if (status === "COMPLETED" || status === "SUPERSEDED") continue;
        transaction.update(jobSnapshot.ref, {
          status: "SUPERSEDED",
          blockedReason: "RESULT_CORRECTED",
          supersededByRevision: newRevision,
          updatedAt: now,
        });
      }

      const accepted = applyCanonicalGameResult(transaction, {
        matchId,
        gameId,
        matchRef,
        gameRef,
        match,
        submissionId: null,
        submittedBy: null,
        confirmedBy: null,
        source: "ADMIN_CORRECTED",
        outcome: correctedOutcome,
        revision: newRevision,
        previousRevision: oldRevision,
        correctionCaseId: disputeId,
      });
      if(decidedSource&&(kept||exception))assertProvenWinner(match,game,decidedSource,accepted.canonicalResult.winningPlayerIds);
      if(exception)transaction.update(gameRef,recordedException);
      if(request.data.expectedSourceHash)transaction.update(gameRef,{recordingResultBinding:{sourceHash:request.data.expectedSourceHash,resolverVersion:'AOF_ADMIN_RECORDING_REVIEW_V1',evidenceToken:null}});

      declare(transaction,db,'dispute',actor.playerId,dispute).update(disputeRef, {
        status: "RESOLVED_CORRECTED",
        resolution: "CORRECT",
        resolutionReason: reason,
        resolvedBy: actor.playerId,
        resolvedAt: now,
        correctedToRevision: newRevision,
        correctedOutcome,
        updatedAt: now,
      });

      writeAdminAudit(transaction, {
        actorUid: actor.authUid,
        actorPlayerId: actor.playerId,
        action: "CANONICAL_RESULT_CORRECTED",
        targetType: "GAME",
        targetId: `${matchId}/${gameId}`,
        reason,
        before: game.canonicalResult,
        after: {...accepted.canonicalResult,...auditedException},
      });

      return {
        resolution: "CORRECT" as const,
        resultRevision: newRevision,
        canonicalResult: accepted.canonicalResult,
      };
    });

    return {
      success: true,
      matchId,
      gameId,
      disputeId,
      ...transactionResult,
    };
  },
);

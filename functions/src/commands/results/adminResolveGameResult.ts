import {assertSeasonOpen} from '../../services/seasonLock.js';
import {declare} from '../../services/evidenceWriter.js';
import {readOriginalRecording} from '../../services/originalRecording.js';
import {declarations,readEvidence} from '../../services/evidenceReader.js';
import { Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import { normalizeOutcome } from "../../engines/resultEngine.js";
import { assertNoOtherMap } from "../../services/recordingReview.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import { bindingDigest } from "../../engines/nativeRecordingIntegration.js";
import { currentSpecialReviewOriginal } from "../../services/recordingIngress.js";
import { revalidateEventAdministrator } from "../../services/eventManagementState.js";
import {
  applyCanonicalGameResult,
  assertResultShape,
  rethrowResultValidation,
  type GameForResult,
  type MatchForResult,
  type ResultSubmissionDocument,
} from "./resultSupport.js";

interface AdminResolveGameResultInput {
  requestId: string;
  matchId: string;
  gameId: string;
  submissionId: string;
  reason: string;
  sourceHash?:string;
  playedWithinWindow?:boolean;
  rejectTimingEvidence?:boolean;
  retainedReview?:{uploadId:string;sha256:string;submissionRevision:string};
}

export const adminResolveGameResult = onCall<AdminResolveGameResultInput>({...callableOptions,memory:'512MiB'}, async (request) => {
  const actor = await requireAdmin(request);
  const { requestId, matchId, gameId, submissionId } = request.data;
  const reason = request.data.reason?.trim();

  if (!matchId || !gameId || !submissionId) {
    throw new HttpsError("invalid-argument", "matchId, gameId, and submissionId are required.");
  }
  if (!reason || reason.length > 1000) {
    throw new HttpsError("invalid-argument", "A resolution reason of 1–1000 characters is required.");
  }

  const matchRef = db.collection(collections.matches).doc(matchId);
  const gameRef = matchRef.collection("games").doc(gameId);
  const submissionRef = declarations.result.collection(gameRef).doc(submissionId);

  const transactionResult = await db.runTransaction(async (transaction) => {
    await revalidateEventAdministrator(transaction,actor);
    const [matchSnapshot, gameSnapshot, submissionSnapshot] = await Promise.all([
      transaction.get(matchRef),
      transaction.get(gameRef),
      declarations.result.checked(transaction.get(submissionRef),transaction),
    ]);

    if (!matchSnapshot.exists) throw new HttpsError("not-found", "Match not found.");
    if (!gameSnapshot.exists) throw new HttpsError("not-found", "Game not found.");
    if (!submissionSnapshot.exists) throw new HttpsError("not-found", "Result submission not found.");

    const match = matchSnapshot.data() as MatchForResult;
    const game = gameSnapshot.data() as GameForResult;
    const submission = submissionSnapshot.data() as ResultSubmissionDocument;
    assertResultShape(match);
    await assertSeasonOpen(ref => transaction.get(ref), match.seasonId);
    if(matchSnapshot.data()?.warmupChallenge?.mode==='SPECIAL'&&submission.status!=='PENDING_ADMIN_REVIEW')
      throw new HttpsError('failed-precondition','Only a current Special result awaiting Emperor review can be accepted.');
    if(request.data.rejectTimingEvidence===true) {
      if(submission.status!=='PENDING_ADMIN_REVIEW'||!submissionSnapshot.data()?.requiresTimingReview||match.scoringSnapshot?.rules?.act!=='WARMUP'||match.canonicalResult||game.canonicalResult||reason.length<8)throw new HttpsError('failed-precondition','Only unresolved late warm-up evidence may be rejected through this review.');
      const ledger=await transaction.get(db.collection('leaguePointLedger').where('matchId','==',matchId));
      if(ledger.size)throw new HttpsError('failed-precondition','Awarded results require the correction workflow.');
      await reserveIdempotencyKey(transaction,requestId,'adminResolveGameResult',actor.authUid);
      const now=Timestamp.now();
      transaction.update(matchRef,{status:'VOID',resolutionReason:reason,resolvedBy:actor.playerId,updatedAt:now});
      transaction.update(gameRef,{status:'VOID',resolutionReason:reason,updatedAt:now});
      declare(transaction,db,'result',actor.playerId,submission).update(submissionRef,{status:'REJECTED',resolvedBy:actor.playerId,resolutionReason:reason,updatedAt:now});
      writeAdminAudit(transaction,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'WARMUP_TIMING_EVIDENCE_REJECTED',targetType:'GAME',targetId:matchId+'/'+gameId,reason,after:{submissionId,status:'VOID'}});
      return {matchCompleted:false,canonicalResult:null,rejected:true};
    }
    let timingReview:Record<string,unknown>|null=null;
    if(submissionSnapshot.data()?.requiresTimingReview) {
      const sourceHash=request.data.sourceHash;
      const proof=request.data.retainedReview;
      if(request.data.playedWithinWindow!==true||reason.length<8)
        throw new HttpsError('failed-precondition','Verify timely completion against the original recording and explain the evidence.');
      if(proof){
        if(submission.status!=='PENDING_ADMIN_REVIEW'||proof.submissionRevision!==bindingDigest(submissionSnapshot.data())||
           !match.participants.some(player=>player.playerId===submission.submittedBy))
          throw new HttpsError('failed-precondition','The reported result changed. Reopen the current review.');
        const retained=await currentSpecialReviewOriginal(matchRef,gameId,matchSnapshot.data(),gameSnapshot.data(),transaction);
        if(!retained||proof.uploadId!==retained.uploadId||proof.sha256!==retained.original.sha256)
          throw new HttpsError('failed-precondition','Choose the same original recording retained for this Special Warmup.');
        const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
        const bucket=process.env.REPLAY_BUCKET?.trim()||(project?project+'.appspot.com':null);
        if(!bucket)throw new HttpsError('failed-precondition','Replay evidence storage is unavailable.');
        await readOriginalRecording(getStorage().bucket(bucket),retained.original);
        timingReview={kind:'RETAINED_SPECIAL_ORIGINAL',uploadId:retained.uploadId,sourceHash:retained.original.sha256,
          generation:retained.original.generation,playedWithinWindow:true,
          playOpensAt:retained.window.opensAt,playClosesAt:retained.window.closesAt};
      }else{
        if(typeof sourceHash!=='string'||!/^[0-9a-f]{64}$/.test(sourceHash)||gameSnapshot.data()?.activeReplayStatisticsId!==sourceHash)
          throw new HttpsError('failed-precondition','The active recording is required for timing review.');
        const source=(await readEvidence(gameRef,sourceHash,transaction)).row;
        if(source?.state!=='READY'||source.sourceHash!==sourceHash||source.matchId!==matchId||source.gameId!==gameId)
          throw new HttpsError('failed-precondition','The active recording is not ready for timing review.');
        timingReview={sourceHash,playedWithinWindow:true};
      }
    }

    if (['COMPLETED','CANCELLED','VOID','REMAKE','NO_CONTEST'].includes(game.status??'')||
      ['COMPLETED','CANCELLED','VOID','PROPOSED'].includes(match.status??'')) {
      throw new HttpsError("failed-precondition", "This Game already has a canonical result.");
    }

    // The Emperor accepts another map in the review of the recording, where both maps are named.
    await assertNoOtherMap(transaction, gameRef, match, game);

    let outcome;
    try {
      outcome = normalizeOutcome(match.format, match.participants, submission.outcome, match.gameConfigSnapshot);
    } catch (error) {
      rethrowResultValidation(error);
    }

    await reserveIdempotencyKey(
      transaction,
      requestId,
      "adminResolveGameResult",
      actor.authUid,
    );

    const accepted = applyCanonicalGameResult(transaction, {
      matchId,
      gameId,
      matchRef,
      gameRef,
      match,
      submissionId,
      submittedBy: submission.submittedBy,
      confirmedBy: null,
      source: "ADMIN_RESOLVED",
      outcome,
    });

    const now = Timestamp.now();
    declare(transaction,db,'result',actor.playerId,submission).update(submissionRef, {
      status: "ADMIN_ACCEPTED",
      resolvedBy: actor.playerId,
      resolvedAt: now,
      resolutionReason: reason,
      updatedAt: now,
    });

    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "GAME_RESULT_ADMIN_RESOLVED",
      targetType: "GAME",
      targetId: `${matchId}/${gameId}`,
      reason,
      before: {
        matchStatus: match.status ?? null,
        gameStatus: game.status ?? null,
      },
      after: {
        submissionId,
        timingReview,
        canonicalResult: accepted.canonicalResult,
        matchCompleted: accepted.matchCompleted,
      },
    });

    return {
      matchCompleted: accepted.matchCompleted,
      canonicalResult: accepted.canonicalResult,
    };
  });

  return {
    success: true,
    matchId,
    gameId,
    submissionId,
    status: "RESOLVED",
    ...transactionResult,
  };
});

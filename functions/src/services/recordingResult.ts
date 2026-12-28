import {assertSeasonOpen,seasonIsClosed} from './seasonLock.js';
import {gameClaimKey,gameClaimRef,readEvidence,readHeldEvidence} from './evidenceReader.js';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {deriveRecordingOutcome} from '../engines/recordingOutcome.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {NATIVE_PLAYER_UPLOAD} from '../engines/nativePlayerUpload.js';
import {activeNativeStatisticsSource,ACTIVE_NATIVE_SOURCE_VERSION} from '../engines/activeNativeStatisticsSource.js';
import {applyCanonicalGameResult,assertResultShape} from '../commands/results/resultSupport.js';
import {writeAdminAudit} from './audit.js';
import {assertProvenWinner,requiredMapException,type MapExceptionRequest} from './recordingReview.js';

/** Outcome resolution has its own retryable stage. Statistics remain usable as
 * evidence while unsupported outcomes wait for a source-bound Emperor review. */
/** A review that waits names no winner: members can read it. */
const undecided={outcome:null,evidenceToken:null};
export async function resolveRecordingResult(matchId:string,gameId:string,review?:{sourceHash:string;outcome:any;reason:string;actorUid:string;actorPlayerId:string;playedWithinWindow:boolean;mapException?:MapExceptionRequest|null},firestore:typeof db=db) {
  return firestore.runTransaction(async tx=>{
    const matchRef=firestore.collection('matches').doc(matchId),gameRef=matchRef.collection('games').doc(gameId);
    const [ms,gs]=await Promise.all([tx.get(matchRef),tx.get(gameRef)]),match=ms.data(),game=gs.data();
    if(!match||!game)return {state:'NO_RECORDING'};
    if(!game.activeReplayStatisticsId){
      const held=await readHeldEvidence(matchRef,gameRef,tx);
      if(held)return {state:held,availability:'PENDING'};
      return {state:'NO_RECORDING'};
    }
    const {ref,source,binding:input}=await readEvidence(gameRef,game.activeReplayStatisticsId,tx);
    if(!source && input?.state==='PENDING')
      return {state:input.reason==='UNSUPPORTED_BUILD'?'UNSUPPORTED_BUILD':'PENDING',availability:'PENDING'};
    if(!source||source.state!=='READY'||source.sourceHash!==game.activeReplayStatisticsId||source.matchId!==matchId||source.gameId!==gameId)return {state:'NO_RECORDING'};
    if(review&&review.sourceHash!==source.sourceHash)throw new HttpsError('aborted','The active recording changed. Review it again.');
    // The manually published native source has *already* bound an accepted
    // Game result. Source/active-Game triggers are at-least-once and must never
    // feed it back through the legacy recording-winner inference or rewrite
    // outcomeQualification into a contradictory pending review.
    if(source.nativePublicationVersion===ACTIVE_NATIVE_SOURCE_VERSION&&source.ordinaryUploadVersion!==NATIVE_PLAYER_UPLOAD){
      if(review)throw new HttpsError('failed-precondition',
        'Native READY results require a canonical correction dispute; replay review cannot rebind them.');
      return currentOfficialGameOutcome(game,match).qualification==='OFFICIAL'
        ?{state:'RESULT_ALREADY_RESOLVED'}
        :{state:'NATIVE_OFFICIAL_RESULT_UNAVAILABLE'};
    }
    if(source.ordinaryUploadVersion===NATIVE_PLAYER_UPLOAD&&!activeNativeStatisticsSource(matchId,gameId,match,game,source.sourceHash,source,true,true))
      throw new HttpsError('failed-precondition','Native recording is no longer a qualified current source.');
    if(match.opponentKind==='AI')return {state:'LEGACY_AI_REVIEW'};
    // A winner the recording proves is told only to the Emperor, never stored with a review that every member may read.
    const {provenWinnerTeam:_,...qualification}=deriveRecordingOutcome(match,game,source) as ReturnType<typeof deriveRecordingOutcome>&{provenWinnerTeam?:unknown};
    const late=source.timingQualification==='ADMIN_REVIEW_REQUIRED';
    const resolved={...qualification,...(late?{...undecided,state:'PENDING_ADMIN_REVIEW',code:'TIMING',codes:['TIMING',...qualification.codes],reason:'Verify completion before the warm-up deadline against this recording.'}:{})};
    if(await seasonIsClosed(ref=>tx.get(ref),match.seasonId,firestore)){
      if(review)await assertSeasonOpen(ref=>tx.get(ref),match.seasonId,firestore);
      return {state:'SEASON_CLOSED'};
    }
    if(game.canonicalResult||game.activeResultDisputeId||match.activeResultDisputeId||['COMPLETED','CANCELLED','VOID','PROPOSED','DISPUTED'].includes(match.status)) {
      if(review)throw new HttpsError('failed-precondition','Use the correction dispute control for an accepted result.');
      // Never override an accepted human/admin result or reopen a cancelled Battle.
      if(game.canonicalResult&&game.recordingResultBinding?.sourceHash===source.sourceHash)return {state:'RESULT_ALREADY_RESOLVED'};
      if(JSON.stringify(source.outcomeQualification)!==JSON.stringify(resolved))tx.update(ref,{outcomeQualification:resolved});
      return {state:'RESULT_ALREADY_RESOLVED'};
    }
    if(review&&late&&!review.playedWithinWindow)throw new HttpsError('failed-precondition','Verify timely play before accepting late warm-up evidence.');
    if(!review&&resolved.state!=='VERIFIED') {
      if(JSON.stringify(source.outcomeQualification)!==JSON.stringify(resolved))tx.update(ref,{outcomeQualification:resolved});
      return resolved;
    }
    assertResultShape(match);
    const exception=review?requiredMapException(match,game,source,review.mapException):null;
    const outcome=review?.outcome??qualification.outcome!;
    const guid=source.matchFacts?.game?.guid;
    // One recorded Game may have several perspectives, but cannot score in two Battles.
    const claimRef=typeof guid==='string'&&guid?gameClaimRef(firestore,gameClaimKey(guid,'capped')):null;
    const claim=claimRef?await tx.get(claimRef):null;
    let reclaimed=false;
    if(claim?.exists&&(claim.data()?.matchId!==matchId||claim.data()?.gameId!==gameId)) {
      const previousMatchRef=firestore.collection('matches').doc(claim.data()!.matchId),previousGameRef=previousMatchRef.collection('games').doc(claim.data()!.gameId);
      const [previousMatch,previousGame]=await Promise.all([tx.get(previousMatchRef),tx.get(previousGameRef)]),oldMatch=previousMatch.data(),oldGame=previousGame.data();
      const previousSource=typeof oldGame?.activeReplayStatisticsId==='string'?(await readEvidence(previousGameRef,oldGame.activeReplayStatisticsId,tx)).row:null;
      // A wrong-Battle upload may be reused only after the original attribution
      // is withdrawn or a reviewed correction accepts a different recorded Game.
      reclaimed=['CANCELLED','VOID'].includes(oldMatch?.status)||oldGame?.canonicalResult?.source==='ADMIN_CORRECTED'&&previousSource?.state==='READY'&&typeof previousSource.matchFacts?.game?.guid==='string'&&previousSource.matchFacts.game.guid!==guid&&currentOfficialGameOutcome(oldGame,oldMatch).qualification==='OFFICIAL';
      if(!reclaimed) {
        if(review)throw new HttpsError('failed-precondition','This recorded Game is already attached to another Battle.');
        const blocked={...resolved,...undecided,state:'PENDING_ADMIN_REVIEW',code:'ALREADY_USED',codes:['ALREADY_USED',...resolved.codes],reason:'This recorded Game is already attached to another Battle. Upload the correct recording.'};
        tx.update(ref,{outcomeQualification:blocked});return blocked;
      }
    }
    const result=applyCanonicalGameResult(tx,{matchId,gameId,matchRef,gameRef,match,submissionId:null,submittedBy:null,confirmedBy:review?.actorPlayerId??null,source:review?'ADMIN_RESOLVED':'RECORDING_VERIFIED',outcome});
    if(exception)assertProvenWinner(match,game,source,result.canonicalResult.winningPlayerIds);
    const binding={sourceHash:source.sourceHash,evidenceToken:qualification.evidenceToken,resolverVersion:qualification.modelVersion};
    tx.update(gameRef,{recordingResultBinding:binding,...(exception?{recordingMapException:{...exception,reason:review!.reason,acceptedBy:review!.actorPlayerId,acceptedAt:Timestamp.now()}}:{})});
    tx.update(ref,{outcomeQualification:{...resolved,state:review?'ADMIN_VERIFIED':'VERIFIED',acceptedResultRevision:result.canonicalResult.revision,reviewReason:review?.reason??null},resultQualification:'OFFICIAL'});
    if(claimRef&&!claim?.exists)tx.create(claimRef,{matchId,gameId,sourceHash:source.sourceHash,createdAt:Timestamp.now()});
    if(claimRef&&reclaimed)tx.set(claimRef,{matchId,gameId,sourceHash:source.sourceHash,replacedClaim:claim!.data(),reassignedAt:Timestamp.now()});
    writeAdminAudit(tx,{actorUid:review?.actorUid??'SYSTEM_RECORDING_RESOLVER',actorPlayerId:review?.actorPlayerId??null,action:exception?'RECORDING_RESULT_ACCEPTED_ON_OTHER_MAP':review?'RECORDING_RESULT_REVIEWED':'RECORDING_RESULT_ACCEPTED',targetType:'GAME',targetId:matchId+'/'+gameId,reason:review?.reason??null,after:{...binding,outcome,...(exception?{mapException:{...exception,otherReasons:review!.mapException!.otherReasons}}:{})}});
    return {state:'ACCEPTED',matchCompleted:result.matchCompleted};
  });
}

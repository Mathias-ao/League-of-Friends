import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {competitionId} from '../../services/competitionInput.js';
import {readEvidence} from '../../services/evidenceReader.js';
import {rereadAfterNames,unrecognisedNames,type NameBinding} from '../../services/recordingIngress.js';
import {normalizeReplayName} from '../../services/steamProfile.js';
import {writeAdminAudit} from '../../services/audit.js';

/** Confirms which recorded name belongs to which starter, for this one Game. Until its result is accepted the names can be
 * replaced, also while an earlier recording waits for review. That recording and its review stay until another one, or
 * the same one under the new names, has been read. `expectedRevision` refuses to overwrite names the Emperor has not seen. */
export const adminBindReplayParticipants=onCall(callableOptions,async request=>{
  const actor=await requireAdmin(request),{matchId,gameId,bindings,reason,expectedRevision}=request.data;
  competitionId(matchId,'Battle');competitionId(gameId,'Game');
  if(typeof reason!=='string'||reason.trim().length<8||reason.length>1000||!Array.isArray(bindings)||bindings.length<2||bindings.length>8||bindings.some(p=>typeof p?.sourceName!=='string'||!p.sourceName.trim()||p.sourceName.length>100||typeof p.playerId!=='string')||
    expectedRevision!==undefined&&!Number.isSafeInteger(expectedRevision))throw new HttpsError('invalid-argument','Provide a unique observed name for each starter and explain the identity review.');
  const names:NameBinding[]=bindings.map(p=>({sourceName:p.sourceName.trim(),sourceNameNormalized:normalizeReplayName(p.sourceName),playerId:p.playerId}));
  if(new Set(names.map(p=>p.sourceName)).size!==names.length||new Set(names.map(p=>p.playerId)).size!==names.length)throw new HttpsError('invalid-argument','Names and starters must be unique.');
  return db.runTransaction(async tx=>{
    const ref=db.collection('matches').doc(matchId),gameRef=ref.collection('games').doc(gameId);
    const [ms,gs]=await Promise.all([tx.get(ref),tx.get(gameRef)]),match=ms.data(),game=gs.data();
    if(!match||!game||!['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.status)||!['READY','AWAITING_CONFIRMATION'].includes(game.status)||game.canonicalResult||match.activeResultDisputeId||game.activeResultDisputeId)throw new HttpsError('failed-precondition','Names can be confirmed until the result of the Game is accepted.');
    if(game.players?.length!==names.length||names.some(p=>!game.players.some((q:any)=>q.playerId===p.playerId)))throw new HttpsError('failed-precondition','Bind exactly the approved Game starters.');
    const revision=Number(game.recordingNamesReview?.revision??(game.replayParticipantBindings?.length?1:0));
    if(expectedRevision!==undefined&&expectedRevision!==revision)throw new HttpsError('aborted','The names of this Game were changed meanwhile. Review them again.');
    const active=typeof game.activeReplayStatisticsId==='string'?(await readEvidence(gameRef,game.activeReplayStatisticsId,tx)).source:null;
    // Two names that differ only by capitals or spaces are two starters only where one recording holds both.
    const alike=names.filter(p=>names.some(q=>q!==p&&q.sourceNameNormalized===p.sourceNameNormalized));
    if(alike.length){
      const recordings:string[][]=[(active?.playerMapping??[]).map((row:{sourceName:string})=>row.sourceName),await unrecognisedNames(tx,db,matchId,gameId)];
      if(!recordings.some(held=>alike.every(p=>held.some(name=>name.trim()===p.sourceName))))throw new HttpsError('invalid-argument','Names and starters must be unique.');
    }
    const reread=await rereadAfterNames(tx,db,matchId,gameId,{...game,replayParticipantBindings:names},active?.playerMapping);
    const now=Timestamp.now();
    tx.update(gameRef,{replayParticipantBindings:names,recordingNamesReview:{revision:revision+1,reviewedBy:actor.playerId,reviewedAt:now,reason:reason.trim()},updatedAt:now});
    reread?.();
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:revision?'REPLAY_IDENTITIES_REPLACED':'REPLAY_IDENTITIES_BOUND',targetType:'GAME',targetId:matchId+'/'+gameId,reason:reason.trim(),before:game.replayParticipantBindings??[],after:names});
    return {success:true,revision:revision+1,readingAgain:!!reread};
  });
});

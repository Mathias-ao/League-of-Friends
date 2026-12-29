import {declare} from '../../services/evidenceWriter.js';
import {declarations} from '../../services/evidenceReader.js';
import {competitionId} from '../../services/competitionInput.js';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {writeAdminAudit} from '../../services/audit.js';
import {readEventFinalisation,writeEventConclusion} from '../../services/eventFinalisation.js';
import {readBattleProtection,revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {EXCLUSIVE_ORDINARY_WARMUP} from '../../engines/eventWarmupChallenge.js';
import {readOrdinaryWarmupRelease} from '../../services/ordinaryWarmupReservations.js';
export const adminFinaliseEvent=onCall(callableOptions,async request=>{
  const actor=await requireAdmin(request),{eventId,expectedRevision}=request.data;
  competitionId(eventId,'Event');
  if(typeof eventId!=='string'||!Number.isInteger(expectedRevision))throw new HttpsError('invalid-argument','Provide the Event and expected closure revision.');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection('events').doc(eventId),snap=await tx.get(ref),event=snap.data();
    if(!event)throw new HttpsError('not-found','Event not found.');
    const revision=event.finalisationRevision??0;
    if(event.status==='COMPLETED')return {success:true,alreadyFinalised:true,revision};
    if(revision!==expectedRevision)throw new HttpsError('aborted','The Event changed; reload before closing it.');
    const readiness=await readEventFinalisation(ref,event,tx);
    if(!readiness.canFinalise)throw new HttpsError('failed-precondition','Resolve the Event checklist before finalising.',readiness.blockers);
    await writeEventConclusion(tx,ref,event,actor.playerId);
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_FINALISED',targetType:'EVENT',targetId:eventId,after:{revision:revision+1}});
    return {success:true,revision:revision+1};
  });
});
/** The separate way to close an Event in which no main Battle can take place, because fewer than two players came (owner,
 * 29 December 2026; 02 §An Event without a main Battle). It settles nothing: what the Warmups brought stays, and nobody
 * wins for being the only one there. */
export const adminConcludeEventWithoutMain=onCall(callableOptions,async request=>{
  const actor=await requireAdmin(request),{eventId,expectedRevision}=request.data,reason=request.data.reason?.trim?.();
  competitionId(eventId,'Event');
  if(!Number.isInteger(expectedRevision)||typeof reason!=='string'||reason.length<8||reason.length>1000)
    throw new HttpsError('invalid-argument','Explain why the Event is closed without a main Battle.');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection('events').doc(eventId),event=(await tx.get(ref)).data();
    if(!event)throw new HttpsError('not-found','Event not found.');
    const revision=event.finalisationRevision??0;
    if(event.status==='COMPLETED')return {success:true,alreadyFinalised:true,revision};
    if(revision!==expectedRevision)throw new HttpsError('aborted','The Event changed; reload before closing it.');
    const {withoutMain}=await readEventFinalisation(ref,event,tx);
    if(!withoutMain||withoutMain.closed||!withoutMain.allowed)
      throw new HttpsError('failed-precondition','This Event cannot be closed without a main Battle yet.',withoutMain&&!withoutMain.closed?withoutMain.blockers:[]);
    await writeEventConclusion(tx,ref,event,actor.playerId,reason);
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_CONCLUDED_WITHOUT_MAIN',targetType:'EVENT',targetId:eventId,
      reason,before:{status:event.status},after:{status:'COMPLETED',revision:revision+1,present:withoutMain.present}});
    return {success:true,revision:revision+1};
  });
});
export const adminResolveUnplayedEventMatch=onCall(callableOptions,async request=>{
  const actor=await requireAdmin(request),{matchId,reason,confirmUnplayed}=request.data;
  competitionId(matchId,'Battle');
  if(typeof matchId!=='string'||typeof reason!=='string'||reason.trim().length<8||reason.length>1000)throw new HttpsError('invalid-argument','Explain why this unplayed Battle is cancelled.');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection('matches').doc(matchId),snap=await tx.get(ref),match=snap.data();
    if(!match?.eventId)throw new HttpsError('not-found','Event Battle not found.');
    const event=await tx.get(db.collection('events').doc(match.eventId));
    let invitation,release;
    if(event.data()?.warmupPairingPolicy===EXCLUSIVE_ORDINARY_WARMUP&&match.warmupChallenge&&match.warmupChallenge.mode!=='SPECIAL'){
      invitation=await tx.get(declarations.roundTable.collection(event.ref).doc(match.warmupChallenge.challengeId));
      const challenge=invitation.data();
      if(challenge?.pairingPolicy!==EXCLUSIVE_ORDINARY_WARMUP||challenge.matchId!==matchId||challenge.status!=='ACCEPTED')
        throw new HttpsError('failed-precondition','This Warmup reservation needs review.');
      release=await readOrdinaryWarmupRelease(tx,event.ref,match.seasonId,
        challenge.mercenary?[challenge.guestPlayerId]:challenge.participantIds,invitation.id,matchId);
    }
    const battle=await readBattleProtection(snap,async (query,cap)=>{
      const rows=await tx.get(query.limit(cap+1));
      if(rows.size>cap)throw new HttpsError('failed-precondition','This Battle retains history and needs review.');
      return rows;
    },release?.selectedMatchIds,true);
    if(event.data()?.status==='COMPLETED'||!battle.safe||
      (match.warmupChallenge||match.recordingPolicy)&&confirmUnplayed!==true)
      throw new HttpsError('failed-precondition','Confirm no play, including offline. Battles with play or recording commitments require review.');
    const now=Timestamp.now();
    release?.release();
    if(invitation)declare(tx,db,'roundTable',actor.playerId,invitation.data()).update(invitation.ref,{status:'CANCELLED',cancelledAt:now});
    for(const game of battle.games.docs)tx.update(game.ref,{status:'CANCELLED',updatedAt:now});
    tx.update(ref,{status:'CANCELLED',resolutionReason:reason.trim(),resolvedBy:actor.playerId,updatedAt:now});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_MATCH_CANCELLED',targetType:'MATCH',targetId:matchId,after:{reason:reason.trim()}});
    return {success:true};
  });
});

/** Invalid recording evidence can be rejected before any official Game result.
 * Accepted Battles continue through disputes; this cannot bypass reward reversal. */
export const adminRejectUnresolvedEventMatch=onCall(callableOptions,async request=>{
  const actor=await requireAdmin(request),{matchId,reason}=request.data;competitionId(matchId,'Battle');
  if(typeof reason!=='string'||reason.trim().length<8||reason.length>1000)throw new HttpsError('invalid-argument','Explain why the recorded Battle is invalid.');
  await db.runTransaction(async tx=>{
    const ref=db.collection('matches').doc(matchId),match=(await tx.get(ref)).data();
    if(!match?.eventId)throw new HttpsError('not-found','Event Battle not found.');
    const [games,event,ledger]=await Promise.all([tx.get(ref.collection('games')),tx.get(db.collection('events').doc(match.eventId)),tx.get(db.collection('leaguePointLedger').where('matchId','==',matchId))]);
    if(!['PUBLISHED','ACTIVE'].includes(event.data()?.status)||!['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.status)||match.canonicalResult||ledger.size||games.docs.some(g=>g.data().canonicalResult||g.data().activeResultDisputeId)||!games.docs.some(g=>g.data().activeReplayStatisticsId))throw new HttpsError('failed-precondition','Reject only recorded Battles without any accepted Game result. Accepted results require the correction workflow.');
    const now=Timestamp.now();
    for(const game of games.docs)tx.update(game.ref,{status:'VOID',resolutionReason:reason.trim(),updatedAt:now});
    tx.update(ref,{status:'VOID',resolutionReason:reason.trim(),resolvedBy:actor.playerId,updatedAt:now});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'UNRESOLVED_RECORDING_REJECTED',targetType:'MATCH',targetId:matchId,reason:reason.trim()});
  });return {success:true};
});

import {assertSeasonOpen} from '../../services/seasonLock.js';
import {declare} from '../../services/evidenceWriter.js';
import {declarations} from '../../services/evidenceReader.js';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {verifyEventEconomyBalanceSnapshot} from '../../engines/eventEconomyBalance.js';
import {writeAdminAudit} from '../../services/audit.js';
import {competitionId} from '../../services/competitionInput.js';
import {revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {eligibleByeWindow,hasOrdinaryWarmupOpportunity,hasWillingByeEvidence} from '../../services/warmupBye.js';

export const reviewWarmupBye = onCall<{
  eventId:string; playerId:string; challengeId:string; expectedRevision:number; decision:'CONFIRM'|'WITHDRAW'; reason:string;
}>(callableOptions,async request => {
  const actor = await requireAdmin(request);
  const {eventId,playerId,challengeId,expectedRevision,decision,reason} = request.data;
  competitionId(eventId,'Event');competitionId(playerId,'Retainer');competitionId(challengeId,'challenge');
  if (!['CONFIRM','WITHDRAW'].includes(decision) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 ||
      typeof reason !== 'string' || reason.trim().length < 8 || reason.length > 1000) {
    throw new HttpsError('invalid-argument','Provide the current Bye review, evidence reference and reason.');
  }
  if (actor.playerId === playerId) throw new HttpsError('permission-denied','Another authorized reviewer must review your Bye.');
  return db.runTransaction(async tx => {
    await revalidateEventAdministrator(tx,actor);
    const ref = db.collection('events').doc(eventId);
    const receipt = ref.collection('warmupByes').doc(playerId);
    const [eventSnapshot,previous] = await Promise.all([tx.get(ref),declarations.roundTable.checked(tx.get(receipt),tx)]);
    const event=eventSnapshot.data();
    if (!event?.eventEconomyBalance) throw new HttpsError('failed-precondition','This Event has no Bye policy.');
    await assertSeasonOpen(ref=>tx.get(ref),event.seasonId);
    const balance=verifyEventEconomyBalanceSnapshot(event.eventEconomyBalance);
    if (!balance.finalEventRewards || (previous.data()?.revision ?? 0) !== expectedRevision) {
      throw new HttpsError('aborted','The Bye policy or review changed.');
    }
    if (decision === 'CONFIRM') {
      const [challengeSnapshot,signup,entry,player,matches] = await Promise.all([
        declarations.roundTable.checked(tx.get(declarations.roundTable.collection(ref).doc(challengeId)),tx),tx.get(ref.collection('participants').doc(playerId)),
        tx.get(db.doc('seasons/'+event.seasonId+'/participants/'+playerId)),tx.get(db.collection('players').doc(playerId)),
        tx.get(db.collection('matches').where('eventId','==',eventId)),
      ]);
      const challenge=challengeSnapshot.data();
      if (!eligibleByeWindow(event,Date.now()) || !hasWillingByeEvidence(challenge,playerId) || signup.data()?.rsvp!=='YES' ||
          signup.data()?.signupState!=='CONFIRMED' || entry.data()?.status!=='ENTERED' ||
          player.data()?.membershipStatus!=='ACTIVE' || hasOrdinaryWarmupOpportunity(event,matches.docs,playerId)) {
        throw new HttpsError('failed-precondition','The record does not support a willing Retainer without a replacement Warmup.');
      }
    } else if (previous.data()?.status !== 'VERIFIED_NO_REPLACEMENT' || previous.data()?.challengeId !== challengeId) {
      throw new HttpsError('failed-precondition','No current confirmed Bye matches this withdrawal.');
    }
    const revision=expectedRevision+1;
    const status=decision==='CONFIRM'?'VERIFIED_NO_REPLACEMENT':'WITHDRAWN';
    declare(tx,db,'roundTable',actor.playerId,previous.data(),decision).set(receipt,{playerId,seasonId:event.seasonId,policyFingerprint:balance.fingerprint,challengeId,status,revision,
      reviewedBy:actor.playerId,reviewedAt:Timestamp.now()});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'WARMUP_BYE_REVIEWED',
      targetType:'EVENT',targetId:eventId,after:{playerId,challengeId,revision,status,reason:reason.trim()}});
    return {revision,status};
  });
});

export const getWarmupByeReviews = onCall<{eventId:string}>(callableOptions,async request=>{
  const actor=await requireAdmin(request);
  const {eventId}=request.data;
  competitionId(eventId,'Event');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection('events').doc(eventId),event=(await tx.get(ref)).data();
    if (!event?.eventEconomyBalance?.finalEventRewards || !eligibleByeWindow(event,Date.now())) return {reviews:[]};
    const [signups,attempts,receipts,matches]=await Promise.all([
      tx.get(ref.collection('participants')),declarations.roundTable.checked(tx.get(declarations.roundTable.collection(ref)),tx),
      tx.get(ref.collection('warmupByes')),tx.get(db.collection('matches').where('eventId','==',eventId)),
    ]);
    const byPlayer=new Map(receipts.docs.map(row=>[row.id,row.data()]));
    const reviews=signups.docs.flatMap(row=>{
      if (row.id===actor.playerId) return [];
      const current=byPlayer.get(row.id);
      if (current?.status==='VERIFIED_NO_REPLACEMENT') return [{
        playerId:row.id,challengeId:current.challengeId as string,revision:current.revision as number,confirmed:true,
      }];
      if (row.data().rsvp!=='YES' || row.data().signupState!=='CONFIRMED' ||
          hasOrdinaryWarmupOpportunity(event,matches.docs,row.id)) return [];
      const attempted=attempts.docs.find(attempt=>hasWillingByeEvidence(attempt.data(),row.id));
      return attempted?[{playerId:row.id,challengeId:attempted.id,revision:(current?.revision??0) as number,confirmed:false}]:[];
    });
    return {reviews};
  });
});

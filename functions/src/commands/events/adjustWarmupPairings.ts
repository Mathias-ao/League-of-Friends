import {warmupEmperor} from '../../services/formationReview.js';
import {declare} from '../../services/evidenceWriter.js';
import {createHash} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {competitionId} from '../../services/competitionInput.js';
import {readEventManagementState,revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {warmupAdjustment} from '../../engines/warmupAdjustment.js';
import {warmupWindow} from '../../services/eventTiming.js';
import {writeWarmup} from '../../services/warmupLifecycle.js';
import {writeAdminAudit} from '../../services/audit.js';
import {scoringSlotId} from '../../engines/seasonPoints.js';
export const adminAdjustWarmupPairings=onCall(callableOptions,async request=>{
 const actor=await requireAdmin(request),{eventId,previewToken,requestId,confirm,offlineUnplayed,reason}=request.data;
 competitionId(eventId,'Event');
 return db.runTransaction(async tx=>{
  await revalidateEventAdministrator(tx,actor);
  const state=await readEventManagementState(tx,eventId),{event,ref}=state;
  if(event.warmupEnabled===false||!event.warmupPolicy||!event.warmupSchedule||!['PUBLISHED','ACTIVE'].includes(event.status))throw new HttpsError('failed-precondition','This Event has no generated warmups to adjust.');
  if(Date.now()>=warmupWindow(event.startsAt,event.warmupOpensAt,event.timezone,event.warmupClosesAt).closesAt.toMillis())throw new HttpsError('failed-precondition','The warmup playing window is closed. Record cancellations without changing played history.');
  const guestIds=new Set(state.guests.docs.map(g=>g.data().matchId));
  const plan=warmupAdjustment({eligible:state.eligible,previousRoster:event.warmupSchedule.rosterIds??[],unpairedPlayerId:event.warmupSchedule.unpairedPlayerId,
   battles:state.battles.filter(b=>b.match.scoringSnapshot?.rules?.act==='WARMUP').map(b=>({id:b.snapshot.id,playerIds:b.match.participants?.map((p:any)=>p.playerId)??[],protected:!b.safe||guestIds.has(b.snapshot.id)||b.match.opponentKind!=='HUMAN',current:!['CANCELLED','VOID','SUPERSEDED'].includes(b.match.status)&&!b.match.replacementMatchId}))});
  const response={...plan,previewToken:state.token,preserved:state.battles.filter(b=>plan.protectedIds.includes(b.snapshot.id)).map(b=>({matchId:b.snapshot.id,reasons:b.reasons.length?b.reasons:['Accepted guest or special opportunity']})),roster:state.eligible.map(id=>({playerId:id,steamName:state.players.find(p=>p.id===id)?.data()?.steamName??id}))};
  if(confirm!==true)return response;
  competitionId(requestId,'request');
  const operationRef=ref.collection('managementRequests').doc(requestId),previous=await tx.get(operationRef);
  const digest=createHash('sha256').update(JSON.stringify({previewToken,offlineUnplayed,reason})).digest('hex');
  if(previous.exists){if(previous.data()?.actorUid!==actor.authUid||previous.data()?.digest!==digest)throw new HttpsError('already-exists','That request identity belongs to another operation.');return JSON.parse(previous.data()!.responseJson);}
  if(previewToken!==state.token)throw new HttpsError('aborted','The Event roster, Battle or evidence changed. Review a fresh adjustment preview.');
  if(!plan.changed)return {...response,success:true,noOp:true};
  if(offlineUnplayed!==true||typeof reason!=='string'||reason.trim().length<8||reason.length>1000)throw new HttpsError('invalid-argument','Confirm the proposed cancelled Battles have not been played offline and record the reason.');
  const now=Timestamp.now(),cancelled=state.battles.filter(b=>plan.cancelIds.includes(b.snapshot.id));
  const transfer=new Set<string>();
  for(const b of cancelled){
   if(!b.safe)throw new HttpsError('aborted','A Battle is now protected. Refresh the preview.');
   for(const p of b.match.participants??[]){const slot=state.slots.docs.find(s=>s.id===scoringSlotId('WARMUP',p.playerId));if(slot?.data().matchId===b.snapshot.id)transfer.add(p.playerId);}
  }
  const newIds=plan.pairs.map((_,i)=>eventId+'-ADJ-'+createHash('sha256').update(actor.authUid+':'+requestId).digest('hex').slice(0,16)+'-'+(i+1));
  // Slots owned by retained/protected/unknown Battles never transfer.
  for(let i=0;i<plan.pairs.length;i++){
   const ids=plan.pairs[i];
   if(ids.some(id=>state.slots.docs.some(s=>s.data().act==='WARMUP'&&s.data().playerId===id)&&!transfer.has(id)))throw new HttpsError('failed-precondition','A scoring opportunity is reserved by another Battle. Review it separately.');
  }
  const emperor=plan.pairs.length?await warmupEmperor(tx,state.league):null;
  for(const b of cancelled){
   tx.update(b.snapshot.ref,{status:'CANCELLED',supersededByMatchIds:newIds,resolutionReason:reason.trim(),resolvedBy:actor.playerId,supersededAt:now,updatedAt:now});
   for(const game of b.games.docs)tx.update(game.ref,{status:'CANCELLED',updatedAt:now});
  }
  for(let i=0;i<plan.pairs.length;i++){
   const ids=plan.pairs[i];writeWarmup(tx,ref,event,ids,newIds[i],now,emperor,ids.filter(id=>transfer.has(id)));
   tx.update(db.collection('matches').doc(newIds[i]),{replacesMatchIds:plan.cancelIds,adjustmentRequestId:requestId});
  }
  const paired=new Set(plan.pairs.flat());
  for(const id of transfer)if(!paired.has(id))tx.delete(ref.collection('scoringSlots').doc(scoringSlotId('WARMUP',id)));
  for(const invite of state.challenges.docs)if(invite.data().status==='PENDING'&&invite.data().challengerPlayerId!==plan.unpairedPlayerId)declare(tx,db,'roundTable',actor.playerId,invite.data()).update(invite.ref,{status:'EXPIRED',resolvedAt:now,resolutionReason:'ROSTER_ADJUSTED'});
  tx.update(ref,{warmupSchedule:{...event.warmupSchedule,adjustmentRevision:Number(event.warmupSchedule.adjustmentRevision??0)+1,rosterIds:state.eligible,status:plan.unpairedPlayerId?(Date.now()<event.warmupPolicy.guestAcceptanceDeadlineAt.toMillis()?'GUEST_PENDING':'ADMIN_REVIEW'):'PAIRED',unpairedPlayerId:plan.unpairedPlayerId,pairs:[...plan.retainedIds,...plan.protectedIds].map(id=>({matchId:id})).concat(newIds.map(id=>({matchId:id}))),adjustedAt:now},warmupMatchIds:[...(event.warmupMatchIds??[]),...newIds],revision:Number(event.revision??0)+1,updatedAt:now});
  const result={...response,success:true,newMatchIds:newIds};
  tx.create(operationRef,{actorUid:actor.authUid,digest,responseJson:JSON.stringify(result),createdAt:now});
  writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'WARMUP_PAIRINGS_ADJUSTED',targetType:'EVENT',targetId:eventId,reason:reason.trim(),before:{revision:event.revision??0,roster:event.warmupSchedule.rosterIds??[]},after:{revision:Number(event.revision??0)+1,plan:{...plan,pairs:plan.pairs.map(playerIds=>({playerIds}))},newIds,offlineUnplayed:true}});
  return result;
 });
});

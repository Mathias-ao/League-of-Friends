import {revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {createHash} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {competitionId} from '../../services/competitionInput.js';
import {writeAdminAudit} from '../../services/audit.js';
/** Audited individual consent exception. This never reopens registration,
 * creates attendance, modifies a Battle or grants a scoring opportunity. */
export const adminManageEventRoster=onCall(callableOptions,async request=>{
 const actor=await requireAdmin(request),{eventId,playerId,rsvp,consentConfirmed,reason,requestId}=request.data;
 for(const [value,label] of [[eventId,'Event'],[playerId,'player'],[requestId,'request']])competitionId(value,label);
 if(!['YES','NO'].includes(rsvp)||consentConfirmed!==true||typeof reason!=='string'||reason.trim().length<8||reason.length>1000)throw new HttpsError('invalid-argument','Record the player’s actual requested response and consent, plus an exception reason.');
 return db.runTransaction(async tx=>{
  await revalidateEventAdministrator(tx,actor);
  const ref=db.collection('events').doc(eventId),operationRef=ref.collection('managementRequests').doc(requestId);
  const [snapshot,participants,player,operation]=await Promise.all([tx.get(ref),tx.get(ref.collection('participants')),tx.get(db.collection('players').doc(playerId)),tx.get(operationRef)]);
  const digest=createHash('sha256').update(JSON.stringify({eventId,playerId,rsvp,consentConfirmed,reason})).digest('hex');
  if(operation.exists){if(operation.data()?.actorUid!==actor.authUid||operation.data()?.digest!==digest)throw new HttpsError('already-exists','Request identity already used.');return operation.data()!.response;}
  const event=snapshot.data();
  if(!event||!['PUBLISHED','ACTIVE'].includes(event.status)||event.completedAt||event.finalisedAt)throw new HttpsError('failed-precondition','Record roster exceptions only for an open Event.');
  const old=participants.docs.find(p=>p.id===playerId)?.data(),member=await tx.get(db.collection('seasons').doc(event.seasonId).collection('participants').doc(playerId));
  if(rsvp==='YES'&&(player.data()?.membershipStatus!=='ACTIVE'||member.data()?.status!=='ENTERED'))throw new HttpsError('failed-precondition','Late entry requires an active player entered in this Season.');
  const confirmed=participants.docs.filter(p=>p.id!==playerId&&p.data().rsvp==='YES'&&p.data().signupState==='CONFIRMED');
  let signupState=rsvp==='NO'?'NONE':old?.rsvp==='YES'&&old?.signupState==='CONFIRMED'?'CONFIRMED':event.maxParticipants==null||confirmed.length<event.maxParticipants?'CONFIRMED':event.waitingListEnabled!==false?'WAITING_LIST':null;
  if(!signupState)throw new HttpsError('resource-exhausted','The Event is full and the waiting list is disabled.');
  // Honor the existing waiting-list order before a new exception consumes a place.
  const waiting=participants.docs.filter(p=>(p.id!==playerId||rsvp==='YES')&&p.data().rsvp==='YES'&&p.data().signupState==='WAITING_LIST')
   .sort((a,b)=>(a.data().respondedAt?.toMillis?.()??Number.MAX_SAFE_INTEGER)-(b.data().respondedAt?.toMillis?.()??Number.MAX_SAFE_INTEGER)||a.id.localeCompare(b.id));
  const vacancies=event.maxParticipants==null?Infinity:event.maxParticipants-confirmed.length;
  const eligibleWaiting=[];
  for(const candidate of waiting){const [p,m]=await Promise.all([tx.get(db.collection('players').doc(candidate.id)),tx.get(db.collection('seasons').doc(event.seasonId).collection('participants').doc(candidate.id))]);if(p.data()?.membershipStatus==='ACTIVE'&&m.data()?.status==='ENTERED')eligibleWaiting.push(candidate);}
  const priority=eligibleWaiting.slice(0,Math.max(0,vacancies-(old?.signupState==='CONFIRMED'&&rsvp==='YES'?1:0)));
  const promoted=priority.filter(p=>p.id!==playerId);
  if(rsvp==='YES'&&old?.signupState==='WAITING_LIST')signupState=priority.some(p=>p.id===playerId)?'CONFIRMED':'WAITING_LIST';
  else if(rsvp==='YES'&&old?.signupState!=='CONFIRMED'&&promoted.length>=vacancies)signupState=event.waitingListEnabled!==false?'WAITING_LIST':null;
  if(!signupState)throw new HttpsError('resource-exhausted','Existing waiting-list players have priority.');
  const now=Timestamp.now(),participant={playerId,rsvp,signupState,attendanceStatus:old?.attendanceStatus??'NOT_CHECKED',respondedAt:now,createdAt:old?.createdAt??now,updatedAt:now,registrationSource:'ADMIN_CONSENT_EXCEPTION',exceptionReason:reason.trim(),consentRecordedBy:actor.playerId};
  for(const candidate of promoted)tx.update(candidate.ref,{signupState:'CONFIRMED',promotedAt:now,updatedAt:now});
  tx.set(ref.collection('participants').doc(playerId),participant,{merge:true});
  tx.update(ref,{revision:Number(event.revision??0)+1,updatedAt:now});
  const response={success:true,eventId,playerId,rsvp,signupState,promotedPlayerIds:promoted.map(p=>p.id)};
  tx.create(operationRef,{actorUid:actor.authUid,digest,response,createdAt:now});
  writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_ROSTER_EXCEPTION',targetType:'EVENT',targetId:eventId,reason:reason.trim(),before:old??null,after:{participant,promotedPlayerIds:response.promotedPlayerIds,consentConfirmed:true}});
  return response;
 });
});

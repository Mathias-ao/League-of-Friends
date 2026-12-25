import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {collections,leagueStateDocumentId} from '../../domain/collections.js';
import {writeAdminAudit} from '../../services/audit.js';
import {competitionId} from '../../services/competitionInput.js';
import {declarations} from '../../services/evidenceReader.js';
import {declare} from '../../services/evidenceWriter.js';
import {eventPaidOut} from '../../services/seasonClosing.js';
import {revalidateEventAdministrator} from '../../services/eventManagementState.js';

/** Only an Event in which nothing was played. An unplayed Battle is cancelled first, with its own checks. */
export const adminCancelEvent=onCall<{eventId:string;reason:string}>(callableOptions,async request=>{
  const actor=await requireAdmin(request),{eventId}=request.data,reason=request.data.reason?.trim?.();
  competitionId(eventId,'Event');
  if(typeof reason!=='string'||reason.length<8||reason.length>1000)throw new HttpsError('invalid-argument','Explain why the Event is cancelled.');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection('events').doc(eventId),league=db.collection(collections.leagueState).doc(leagueStateDocumentId);
    const [row,matches,invitations,state]=await Promise.all([tx.get(ref),tx.get(db.collection('matches').where('eventId','==',eventId)),
      declarations.roundTable.checked(tx.get(declarations.roundTable.collection(ref)),tx),tx.get(league)]);
    const event=row.data();
    if(!event)throw new HttpsError('not-found','Event not found.');
    if(event.status==='CANCELLED')return {success:true,alreadyCancelled:true};
    if(event.status==='COMPLETED')throw new HttpsError('failed-precondition','A concluded Event cannot be cancelled.');
    if(matches.docs.some(match=>!['CANCELLED','VOID','SUPERSEDED'].includes(match.data().status)))
      throw new HttpsError('failed-precondition','This Event has Battles that are open or played. Cancel each unplayed Battle first, or conclude the Event.');
    if(await eventPaidOut(tx,ref))
      throw new HttpsError('failed-precondition','This Event has a confirmed Bye or has already paid Gold or points. Withdraw the Bye first, or conclude the Event.');
    const now=Timestamp.now();
    for(const invitation of invitations.docs)if(invitation.data().status==='PENDING')
      declare(tx,db,'roundTable',actor.playerId,invitation.data()).update(invitation.ref,{status:'EXPIRED',resolvedAt:now});
    tx.update(ref,{status:'CANCELLED',featured:false,cancelledAt:now,cancelledBy:actor.playerId,resolutionReason:reason,updatedAt:now});
    if(state.data()?.featuredEventId===eventId)tx.update(league,{featuredEventId:null,updatedAt:now});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_CANCELLED',targetType:'EVENT',targetId:eventId,
      reason,before:{status:event.status},after:{status:'CANCELLED'}});
    return {success:true};
  });
});

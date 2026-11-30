import {createHash} from 'node:crypto';
import type {Transaction,Query,DocumentSnapshot,QuerySnapshot,DocumentReference} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
/** Complete bounded transaction reads, including absent evidence queries. A
 * preview token is not authority: commit repeats every read and the policy. */
export async function readEventManagementState(tx:Transaction,eventId:string){
 const snapshots:DocumentSnapshot[]=[],ref=db.collection('events').doc(eventId);
 const read=async(reference:DocumentReference)=>{const value=await tx.get(reference);snapshots.push(value);return value;};
 const query=async(reference:Query,cap:number)=>{
  const value=await tx.get(reference.limit(cap+1)) as QuerySnapshot;
  if(value.size>cap)throw new HttpsError('resource-exhausted','This Event exceeds the complete management safety-read limit. No changes were made.');
  snapshots.push(...value.docs);return value;
 };
 const eventSnapshot=await read(ref),event=eventSnapshot.data();
 if(!event)throw new HttpsError('not-found','Event not found.');
 if(!['DRAFT','PUBLISHED','ACTIVE'].includes(event.status)||event.finalisedAt||event.finalizedAt||event.completedAt)
  throw new HttpsError('failed-precondition','This Event is closed. Historical Events cannot be reopened.');
 const [participants,matches,slots,challenges,guests,plans,members,league,season,selections]=await Promise.all([
  query(ref.collection('participants'),100),query(db.collection('matches').where('eventId','==',eventId),100),
  query(ref.collection('scoringSlots'),200),query(ref.collection('warmupChallenges'),200),query(ref.collection('warmupGuests'),100),
  query(ref.collection('matchPlans'),100),query(db.collection('seasons').doc(event.seasonId).collection('participants'),100),
  read(db.collection('leagueState').doc('singleton')),read(db.collection('seasons').doc(event.seasonId)),query(ref.collection('warmupSelections'),100)]);
 const playerIds=new Set<string>([...participants.docs.map(p=>p.id),...matches.docs.flatMap(m=>(m.data().participants??[]).map((p:any)=>p.playerId))]);
 const players=await Promise.all([...playerIds].sort().map(id=>read(db.collection('players').doc(id))));
 const selectedMatchIds=new Set<string>(selections.docs.map(row=>row.data().selected?.matchId).filter(Boolean));
 const battles=await Promise.all(matches.docs.map(snapshot=>readBattleProtection(snapshot,query,selectedMatchIds)));
 // Sort paths and commit revisions, so query enumeration order cannot affect CAS.
 const token=createHash('sha256').update(snapshots.map(s=>[s.ref.path,s.exists,s.updateTime?.toMillis(),s.updateTime?.nanoseconds,s.data()])
  .sort((a,b)=>String(a[0]).localeCompare(String(b[0]))).map(row=>JSON.stringify(row)).join('\n')).digest('hex');
 const eligible=participants.docs.filter(p=>p.data().rsvp==='YES'&&p.data().signupState==='CONFIRMED'&&
  members.docs.some(m=>m.id===p.id&&m.data().status==='ENTERED')&&players.some(row=>row.id===p.id&&row.data()?.membershipStatus==='ACTIVE')).map(p=>p.id).sort();
 return {ref,eventSnapshot,event,participants,matches,slots,challenges,guests,plans,members,players,league,season,battles,eligible,token};
}
export async function revalidateEventAdministrator(tx:Transaction,actor:{authUid:string;playerId:string}){
 const [player,link]=await Promise.all([tx.get(db.collection('players').doc(actor.playerId)),tx.get(db.collection('authLinks').doc(actor.authUid))]);
 if(player.data()?.membershipStatus!=='ACTIVE'||player.data()?.role!=='ADMIN'||link.data()?.playerId!==actor.playerId)throw new HttpsError('permission-denied','Administrator authority changed. Sign in again.');
}

/** Shared safety fence for roster edits and mutually requested cancellation. */
export async function readBattleProtection(
 snapshot:DocumentSnapshot,
 query:(reference:Query,cap:number)=>Promise<QuerySnapshot>,
 selectedMatchIds:ReadonlySet<string>=new Set(),
 allowUntouchedDraft=false,
){
  const match=snapshot.data()!,reasons:string[]=[];
  const [games,drafts,occurrence,occurrenceHistory,attestations,ledger,gold,warRoom]=await Promise.all([
   query(snapshot.ref.collection('games'),8),query(snapshot.ref.collection('civilizationDrafts'),8),
   query(snapshot.ref.collection('occurrence'),1),query(snapshot.ref.collection('occurrenceRevisions'),100),
   query(snapshot.ref.collection('occurrenceAttestations'),100),query(db.collection('leaguePointLedger').where('matchId','==',snapshot.id),100),
   query(db.collection('goldLedger').where('matchId','==',snapshot.id),100),query(db.collection('warRoomPointLedger').where('matchId','==',snapshot.id),100)]);
  if(match.status!=='READY')reasons.push('Battle state is '+String(match.status));
  if(selectedMatchIds.has(snapshot.id))reasons.push('Retained best-warmup scoring selection');
  if(match.canonicalResult||match.startedAt||match.completedAt||match.firstCompletedAt||match.startersConfirmedBy||match.activeResultDisputeId||match.processingState||match.replacementMatchId)reasons.push('Play, starters, result, processing or replacement commitment');
  if(!Array.isArray(match.participants)||match.participants.length<2||!games.size)reasons.push('Incomplete Battle authority');
  if(occurrence.size||occurrenceHistory.size||attestations.size||ledger.size||gold.size||warRoom.size)reasons.push('Occurrence or awarded history');
  if((await query(snapshot.ref.collection('resultHistory'),100)).size||(await query(db.collection('processingJobs').where('matchId','==',snapshot.id),100)).size)reasons.push('Historical results or processing jobs');
  if(drafts.size&&(!allowUntouchedDraft||drafts.docs.some(row=>{
   const draft=row.data();
   return draft.status!=='ACTIVE'||draft.currentTurnIndex!==0||!Array.isArray(draft.selections)||draft.selections.length>0;
  })))reasons.push('Existing civilization draft');
  for(const game of games.docs){
   const g=game.data();
   if(g.status!=='READY'||g.startedAt||g.completedAt||g.canonicalResult||g.activeReplayStatisticsId||g.replay||g.replayStatisticsState||g.activeResultDisputeId||g.resultSubmissionId||g.players?.some((p:any)=>p.civilization))reasons.push('Game '+game.id+' has play/evidence/result commitment');
   for(const name of ['nativeReplayValidationJobs','nativeReplayValidations','nativeReplayPublications','replaySources','recordingIngress','resultSubmissions','resultDisputes','resultHistory'])
    if((await query(game.ref.collection(name),100)).size)reasons.push('Game '+game.id+' retains '+name);
  }
  return {snapshot,match,games,drafts,reasons,safe:reasons.length===0};
}

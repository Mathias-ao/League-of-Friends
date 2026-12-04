import {Timestamp,type Transaction,type DocumentReference} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {eventEconomyDigest} from '../../engines/eventEconomy.js';
import {PLAYER_WARMUP_MODEL,EXCLUSIVE_ORDINARY_WARMUP,exclusiveOrdinaryWarmup,matchesAnnouncedWarmupTerms,
  warmupParticipants,type WarmupOption} from '../../engines/eventWarmupChallenge.js';
import {competitionId} from '../../services/competitionInput.js';
import {currentGoldAuthority,operationalWarmupTerms,type OperationalTerms} from '../../services/operationalEventGold.js';
import {readOrdinaryReservations} from '../../services/ordinaryWarmupReservations.js';
import {writeWarmup} from '../../services/warmupLifecycle.js';
import {checkActor,openWindow,readRoster} from './playerWarmupChallenges.js';

type Data=FirebaseFirestore.DocumentData;
const unavailable=()=>new HttpsError('failed-precondition','Mercenary Matches require an open ordinary Warmup with an announced 1v1 format.');
function formatFor(event:Data|undefined) {
  if(!event?.eventEconomyBalance?.finalEventRewards||!exclusiveOrdinaryWarmup(event))return null;
  const index=event.warmupPolicy.formats?.findIndex((option:WarmupOption)=>option.format==='ONE_V_ONE')??-1;
  return index<0?null:{index,option:event.warmupPolicy.formats[index] as WarmupOption};
}

async function formalWarmup(tx:Transaction,eventRef:DocumentReference,event:Data,playerId:string,reservation:Data|undefined){
  if(typeof reservation?.matchId!=='string'||!event.warmupMatchIds?.includes(reservation.matchId))return null;
  const row=await tx.get(db.collection('matches').doc(reservation.matchId)),match=row.data();
  if(!match||match.status!=='COMPLETED'||match.activeResultDisputeId||match.replacementMatchId||match.mercenary||
    match.opponentKind==='AI'||match.eventId!==eventRef.id||match.seasonId!==event.seasonId||
    match.scoringSnapshot?.rules?.act!=='WARMUP'||match.warmupChallenge?.mode==='SPECIAL')return null;
  const authority=await currentGoldAuthority(tx,row,match);
  if(!authority?.replayHash||!authority.genuineParticipants.includes(playerId))return null;
  return {formalMatchId:row.id,formalRevision:match.canonicalResult.revision as number,formalSourceHash:authority.replayHash};
}

const offers=(ref:DocumentReference)=>ref.collection('warmupChallenges').where('mercenary','==',true);
function authorizationUsed(rows: readonly FirebaseFirestore.QueryDocumentSnapshot[],ids:readonly string[]) {
  return rows.some(row=>row.data().authorisedAt instanceof Timestamp&&row.data().participantIds?.some((id:string)=>ids.includes(id)));
}

export const manageMercenaryWarmup=onCall<{
  eventId:string;action:'OFFER'|'CONSENT'|'DECLINE'|'AUTHORIZE';assistedPlayerId?:string;requestId?:string;challengeId?:string;
}>(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  const {eventId,action,assistedPlayerId,requestId,challengeId}=request.data;
  competitionId(eventId,'Event');
  if(!['OFFER','CONSENT','DECLINE','AUTHORIZE'].includes(action))throw new HttpsError('invalid-argument','Choose a Mercenary action.');
  if(action==='OFFER'){
    competitionId(assistedPlayerId,'assisted Retainer');competitionId(requestId,'request');
    if(assistedPlayerId===actor.playerId)throw new HttpsError('invalid-argument','Choose another Retainer.');
  }else competitionId(challengeId,'challenge');
  return db.runTransaction(async tx=>{
    const ref=db.collection('events').doc(eventId);
    const id=action==='OFFER'?eventEconomyDigest(['MERCENARY',actor.playerId,requestId]).slice(0,32):challengeId!;
    const invitation=ref.collection('warmupChallenges').doc(id);
    const [snapshot,prior,league]=await Promise.all([
      tx.get(ref),tx.get(invitation),tx.get(db.doc('leagueState/singleton')),checkActor(tx,actor),
    ]);
    const event=snapshot.data(),row=prior.data(),emperor=league.data()?.currentEmperorPlayerId;
    if(action==='AUTHORIZE'&&actor.playerId!==emperor)throw new HttpsError('permission-denied','The current Emperor authorizes Mercenary Matches.');
    if(action==='OFFER'&&row){
      if(!row.mercenary||row.challengerPlayerId!==actor.playerId||row.guestPlayerId!==assistedPlayerId)
        throw new HttpsError('already-exists','This request already has different terms.');
      return {challengeId:id,status:row.status,matchId:row.matchId??null};
    }
    if(action!=='OFFER'){
      if(!row?.mercenary||action!=='AUTHORIZE'&&!row.participantIds.includes(actor.playerId))
        throw new HttpsError('not-found','This Mercenary offer is unavailable.');
      if(action==='DECLINE'&&['PENDING','AWAITING_AUTHORIZATION'].includes(row.status)){
        tx.update(invitation,{status:'DECLINED',resolvedAt:Timestamp.now(),resolvedBy:actor.playerId});
        return {challengeId:id,status:'DECLINED',matchId:null};
      }
      if(['ACCEPTED','CANCELLED','DECLINED','WITHDRAWN'].includes(row.status)||
          action==='CONSENT'&&row.status==='AWAITING_AUTHORIZATION'){
        return {challengeId:id,status:row.status,matchId:row.matchId??null};
      }
    }
    const format=formatFor(event);
    if(!event||!format)throw unavailable();
    const now=Timestamp.now(),window=openWindow(event,now);
    const ids:[string,string]=action==='OFFER'?[actor.playerId,assistedPlayerId!]:[row!.challengerPlayerId,row!.guestPlayerId];
    if(row&&(now.toMillis()>=row.deadlineAt.toMillis()||!matchesAnnouncedWarmupTerms(event.warmupPolicy,row)))
      throw new HttpsError('failed-precondition','The announced Warmup terms changed or the offer expired.');
    const [roster,reservations,related]=await Promise.all([
      readRoster(tx,ref,event.seasonId,ids),readOrdinaryReservations(tx,ref,ids),tx.get(offers(ref)),
    ]);
    if(authorizationUsed(related.docs,ids)||reservations[1].exists||roster[1].hasSlot){
      throw new HttpsError('failed-precondition','A Retainer already has a Warmup or has used their Mercenary authorization.');
    }
    const formal=await formalWarmup(tx,ref,event,ids[0],reservations[0].data());
    if(!formal||row&&row.formalMatchId!==formal.formalMatchId){
      throw new HttpsError('failed-precondition','A current completed formal Warmup is required before volunteering.');
    }
    if(action==='OFFER'){
      if(related.docs.some(doc=>{
        const pending=doc.data();
        return pending.challengerPlayerId===actor.playerId && ['PENDING','AWAITING_AUTHORIZATION'].includes(pending.status) &&
          pending.deadlineAt?.toMillis()>now.toMillis()&&matchesAnnouncedWarmupTerms(event.warmupPolicy,pending);
      }))throw new HttpsError('failed-precondition','Withdraw your open Mercenary offer before sending another.');
      tx.create(invitation,{mercenary:true,modelVersion:PLAYER_WARMUP_MODEL,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP,
        challengerPlayerId:ids[0],guestPlayerId:ids[1],participantIds:ids,
        participants:warmupParticipants('ONE_V_ONE',ids[0],ids[1],[],[]),mode:event.warmupPolicy.mode,
        ...formal,formatIndex:format.index,option:format.option,status:'PENDING',acceptedPlayerIds:[ids[0]],
        acceptedAtByPlayer:{[ids[0]]:now},createdAt:now,deadlineAt:window.closesAt});
      return {challengeId:id,status:'PENDING',matchId:null};
    }
    const matchId=eventId+'-W-'+id;
    if(action==='CONSENT'){
      if(row!.status!=='PENDING'||ids[1]!==actor.playerId)throw new HttpsError('permission-denied','The assisted Retainer must consent.');
      const economyTerms=operationalWarmupTerms({eventId,matchId,pairingId:id,emperorId:emperor??null,event,league:league.data(),
        ids,players:roster.map(entry=>entry.player)});
      if(!economyTerms)throw unavailable();
      tx.update(invitation,{status:'AWAITING_AUTHORIZATION',acceptedPlayerIds:ids,
        acceptedAtByPlayer:{...row!.acceptedAtByPlayer,[ids[1]]:now},economyTerms});
      return {challengeId:id,status:'AWAITING_AUTHORIZATION',matchId:null};
    }
    if(row!.status!=='AWAITING_AUTHORIZATION'||!ids.every(playerId=>row!.acceptedAtByPlayer?.[playerId] instanceof Timestamp)){
      throw new HttpsError('failed-precondition','Both Retainers must consent before the Emperor can authorize play.');
    }
    const economyTerms=row!.economyTerms as OperationalTerms|undefined;
    if(economyTerms?.kind!=='ORDINARY_WARMUP'||economyTerms.policyFingerprint!==event.eventEconomyBalance.fingerprint||
      economyTerms.agreement.matchId!==matchId||economyTerms.agreement.pairingRevision!==id)
      throw new HttpsError('failed-precondition','The agreed Mercenary reward terms need to be renewed.');
    const mercenary={...formal,mercenaryPlayerId:ids[0],assistedPlayerId:ids[1],authorisedBy:actor.playerId,authorisedAt:now};
    tx.create(reservations[1].ref,{challengeId:id,matchId,createdAt:now});
    writeWarmup(tx,ref,{...event,warmupOpensAt:now,warmupClosesAt:window.closesAt},ids,matchId,now,false,emperor,[],[ids[0]],{
      id,mode:row!.mode,option:row!.option,participants:row!.participants,chooserPlayerId:ids[1],completionGold:0,economyTerms,mercenary,
    });
    tx.update(invitation,{status:'ACCEPTED',matchId,authorisedBy:actor.playerId,authorisedAt:now,resolvedAt:now});
    for(const other of related.docs){
      const competing=other.data();
      if(other.id!==id&&['PENDING','AWAITING_AUTHORIZATION'].includes(competing.status)&&
        competing.participantIds?.some((playerId:string)=>ids.includes(playerId))){
        tx.update(other.ref,{status:'WITHDRAWN',resolvedAt:now});
      }
    }
    tx.update(ref,{warmupMatchIds:[...(event.warmupMatchIds??[]),matchId],updatedAt:now});
    return {challengeId:id,status:'ACCEPTED',matchId};
  });
});

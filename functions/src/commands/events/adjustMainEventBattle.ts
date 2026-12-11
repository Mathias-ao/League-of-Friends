import {createHash} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {civilizationSetFromConfig} from '../../domain/civilizationCatalogue.js';
import type {GameConfiguration,MatchParticipant} from '../../domain/types.js';
import {createCivilizationDraft} from '../../engines/civilizationDraftEngine.js';
import {scoringSlotId} from '../../engines/seasonPoints.js';
import {writeAdminAudit} from '../../services/audit.js';
import {competitionId} from '../../services/competitionInput.js';
import {refreshMainBattleGoldTerms} from '../../services/refreshMainBattleGoldTerms.js';
import {readBattleProtection,revalidateEventAdministrator} from '../../services/eventManagementState.js';

import {participantIdsOrThrow} from '../../domain/matchParticipants.js';
interface Input {
  eventId:string;
  matchId:string;
  requestId:string;
  removePlayerId:string;
  addPlayerId:string;
  reason:string;
  confirmUnplayed:boolean;
}

/** Leave the approved plan and every other Battle intact. The original slot
 * remains reserved to the absent player and cannot reopen another opportunity. */
export const adminAdjustMainEventBattle=onCall<Input>(callableOptions,async request=>{
  const actor=await requireAdmin(request);
  const {eventId,matchId,requestId,removePlayerId,addPlayerId,confirmUnplayed}=request.data;
  for(const [id,label] of [[eventId,'Event'],[matchId,'Battle'],[requestId,'request'],[removePlayerId,'absent player'],[addPlayerId,'replacement']])competitionId(id,label);
  const reason=typeof request.data.reason==='string'?request.data.reason.trim():'';
  if(confirmUnplayed!==true||reason.length<8||reason.length>1000||addPlayerId===removePlayerId)
    throw new HttpsError('invalid-argument','Explain the attendance change and confirm the Battle has not been played, including offline.');
  const digest=createHash('sha256').update(JSON.stringify([matchId,removePlayerId,addPlayerId,reason])).digest('hex');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection('events').doc(eventId),matchRef=db.collection('matches').doc(matchId);
    const operation=ref.collection('managementRequests').doc(requestId);
    const [snapshot,matchSnapshot,prior]=await Promise.all([tx.get(ref),tx.get(matchRef),tx.get(operation)]);
    if(prior.exists){
      if(prior.data()?.digest!==digest||prior.data()?.actorUid!==actor.authUid)throw new HttpsError('already-exists','This request has already been used.');
      return prior.data()!.response;
    }
    const event=snapshot.data(),match=matchSnapshot.data();
    if(!event||!['PUBLISHED','ACTIVE'].includes(event.status)||event.finalisedAt||!event.officialMatchIds?.includes(matchId)||
      !match||match.eventId!==eventId||match.seasonId!==event.seasonId||match.scoringSnapshot?.rules?.act!=='MAIN')
      throw new HttpsError('failed-precondition','Choose a current, approved Main Event Battle.');
    const outgoing=ref.collection('participants').doc(removePlayerId),incoming=ref.collection('participants').doc(addPlayerId);
    const slots=ref.collection('scoringSlots');
    const oldSlot=slots.doc(scoringSlotId('MAIN',removePlayerId)),newSlot=slots.doc(scoringSlotId('MAIN',addPlayerId));
    const [oldSignup,newSignup,activePlayer,entry,oldReservation,newReservation,protectedBattle]=await Promise.all([
      tx.get(outgoing),tx.get(incoming),tx.get(db.collection('players').doc(addPlayerId)),
      tx.get(db.collection('seasons').doc(event.seasonId).collection('participants').doc(addPlayerId)),tx.get(oldSlot),tx.get(newSlot),
      readBattleProtection(matchSnapshot,async (query,cap)=>{
        const rows=await tx.get(query.limit(cap+1));
        if(rows.size>cap)throw new HttpsError('failed-precondition','This Battle retains history and needs review.');
        return rows;
      },new Set(),true),
    ]);
    if(!protectedBattle.safe)throw new HttpsError('failed-precondition','This Battle has play, recording, result or draft commitments.');
    const participants=match.participants as MatchParticipant[];
    if(!participants.some(player=>player.playerId===removePlayerId)||participants.some(player=>player.playerId===addPlayerId)||
       !oldSignup.exists||oldReservation.data()?.matchId!==matchId||oldReservation.data()?.seasonId!==event.seasonId||newReservation.exists)
      throw new HttpsError('failed-precondition','The selected players no longer have these Battle assignments.');
    if(newSignup.data()?.rsvp!=='YES'||newSignup.data()?.signupState!=='CONFIRMED'||
       activePlayer.data()?.membershipStatus!=='ACTIVE'||entry.data()?.status!=='ENTERED')
      throw new HttpsError('failed-precondition','Admit the replacement to the Event before assigning the Battle.');
    const roster=participants.map(player=>player.playerId===removePlayerId?{...player,playerId:addPlayerId}:player);
    const economyTerms=await refreshMainBattleGoldTerms(tx,matchId,match,roster,match.format);
    const now=Timestamp.now(),config=match.gameConfigSnapshot as GameConfiguration;
    const drafts=protectedBattle.games.docs.map(game=>config.civilizations.mode==='DRAFT'?createCivilizationDraft({
      matchId,gameId:game.id,gameNumber:game.data().gameNumber,participants:roster,
      civilizationConfiguration:config.civilizations,civilizationSet:civilizationSetFromConfig(config),
    }):null);
    tx.update(matchRef,{participants:roster,participantIds:participantIdsOrThrow(roster),plannedParticipants:roster,...economyTerms,
      originalApprovedParticipants:match.originalApprovedParticipants??match.plannedParticipants??participants,
      balanceEstimate:null,attendanceRevision:Number(match.attendanceRevision??0)+1,updatedAt:now});
    protectedBattle.games.docs.forEach((game,index)=>{
      tx.update(game.ref,{
        players:roster.map(player=>game.data().players.find((old:MatchParticipant)=>old.playerId===player.playerId)??{
          ...player,color:null,civilization:null,civilizationSelection:'UNKNOWN',position:null,
        }),
        replayParticipantBindings:(event.replayParticipantBindings??[]).filter((binding:{playerId:string})=>roster.some(player=>player.playerId===binding.playerId)),
        updatedAt:now,
      });
      if(drafts[index])tx.set(matchRef.collection('civilizationDrafts').doc(game.id),{
        matchId,gameId:game.id,participantIds:roster.map(player=>player.playerId),...drafts[index],
        createdBy:actor.playerId,createdAt:now,updatedAt:now,completedAt:null,
      });
    });
    tx.create(newSlot,{playerId:addPlayerId,act:'MAIN',matchId,seasonId:event.seasonId,createdAt:now});
    tx.update(outgoing,{attendanceStatus:'NO_SHOW',attendanceResolvedBy:actor.playerId,updatedAt:now});
    tx.update(incoming,{attendanceStatus:'LATE_ADDED',attendanceResolvedBy:actor.playerId,updatedAt:now});
    tx.update(ref,{revision:Number(event.revision??0)+1,updatedAt:now});
    const response={success:true,matchId};
    tx.create(operation,{actorUid:actor.authUid,digest,response,createdAt:now});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'MAIN_BATTLE_ATTENDANCE_ADJUSTED',targetType:'MATCH',
      targetId:matchId,reason,before:participants,after:roster});
    return response;
  });
});

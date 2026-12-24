import {declare} from './evidenceWriter.js';
import {declarations,readEvidence} from './evidenceReader.js';
/** Formal Duel lifecycle and Treasury (design 12 §§11–13). Contracts and reservations are server-only;
 * Gold leaves a wallet once, through the existing ledger, only on verified commencement. Every command
 * is bound to the contract revision the player saw. Standing is judged only at issue and activation. */
import {createHash} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {availableGold,COMPLETION_WINDOW_MS,duelPairId,duelTerms,EXTENSION_MS,LATE_UPLOAD_GRACE_MS,FORMAL_DUEL_FEE,FORMAL_DUEL_VERSION,MAX_ACTIVE_PER_RETAINER,
  MAX_PENDING_OUTGOING,OPEN_DUEL_STATES,proposedTimes,RESCHEDULED_PLAY_MS,RESPONSE_WINDOW_MS,type DuelStatus} from '../domain/formalDuel.js';
import {writeAdminAudit} from './audit.js';
import {duelProject,withDuelQualification,type DuelContext} from './duelEligibility.js';
import {readBattleProtection} from './eventManagementState.js';
import {NATIVE_RECORDING_POLICY} from '../engines/nativePlayerUpload.js';

import {participantIdsOrThrow} from '../domain/matchParticipants.js';
export type DuelActor={authUid:string;playerId:string};
const CONTRACTS=declarations.duel.store,LOCKS='warRoomPairLocks';
const fail=(message:string)=>new HttpsError('failed-precondition',message);
const invalid=(message:string)=>new HttpsError('invalid-argument',message);
const stale=()=>new HttpsError('aborted','This challenge changed since you read it. Refresh.');
const id=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);
const contractRef=(context:{db:any},contractId:string)=>context.db.collection(CONTRACTS).doc(contractId);
const player=(context:{db:any},playerId:string)=>context.db.collection(collections.players).doc(playerId);
const isParty=(contract:any,playerId:string)=>contract.issuerPlayerId===playerId||contract.opponentPlayerId===playerId;

async function activeMember(tx:any,context:{db:any},actor:DuelActor){
  const [row,link]=await Promise.all([tx.get(player(context,actor.playerId)),
    tx.get(context.db.collection('authLinks').doc(actor.authUid))]);
  if(row.data()?.membershipStatus!=='ACTIVE'||link.data()?.playerId!==actor.playerId)
    throw new HttpsError('permission-denied','Active League membership is required.');
  return row.data();
}

/** Appends to the contract's own correspondence and audit trail; never to the League activity feed. */
function record(tx:any,context:{db:any},contract:any,contractId:string,entry:string,actor:string|null,now:Timestamp,prior?:any){
  declare(tx,context.db,'duel',actor,prior,entry).set(contractRef(context,contractId),contract);
  tx.create(contractRef(context,contractId).collection('entries').doc('R'+contract.revision),
    {entry,byPlayerId:actor,status:contract.status,reservation:contract.reservation,at:now,
      agreedAtMs:contract.agreedAtMs??null,offeredTimes:contract.offeredTimes??[]});
}
const next=(contract:any,change:Record<string,unknown>,now:Timestamp)=>
  ({...contract,...change,revision:contract.revision+1,updatedAt:now});
const release=(tx:any,context:{db:any},contract:any,wallet:any,now:Timestamp)=>
  tx.update(player(context,contract.issuerPlayerId),
    {goldReserved:Math.max(0,Number(wallet.goldReserved??0)-contract.fee),updatedAt:now});
const unlock=(tx:any,context:{db:any},contract:any)=>
  tx.delete(context.db.collection(LOCKS).doc(duelPairId(contract.issuerPlayerId,contract.opponentPlayerId)));

/** Lapsed invitations release their reservation and pair lock as soon as either Retainer returns. */
async function expireLapsed(context:{db:any},playerIds:string[]){
  const lapsed=(c:any)=>['INVITED','COUNTERED'].includes(c?.status)&&c.expiresAtMs<=Date.now();
  const rows=await Promise.all(playerIds.flatMap(playerId=>['issuerPlayerId','opponentPlayerId'].map(
    field=>context.db.collection(CONTRACTS).where(field,'==',playerId).get())));
  for(const contractId of new Set(rows.flatMap((result:any)=>result.docs.filter((d:any)=>lapsed(d.data())).map((d:any)=>d.id as string)))){
    await context.db.runTransaction(async(tx:any)=>{
      const contract=(await declarations.duel.read(contractRef(context,contractId),tx)).payload;
      if(!contract||!lapsed(contract))return;
      const wallet=(await tx.get(player(context,contract.issuerPlayerId))).data(),now=Timestamp.now();
      release(tx,context,contract,wallet,now);unlock(tx,context,contract);
      record(tx,context,next(contract,{status:'EXPIRED',reservation:'RELEASED'},now),contractId,'EXPIRED',null,now,contract);
    });
  }
}

export async function issueFormalDuel(context:DuelContext,actor:DuelActor,data:any){
  duelProject(context.env);
  const opponentId=data?.opponentPlayerId,terms=duelTerms(data?.terms),times=proposedTimes(data?.times,Date.now());
  if(!id(opponentId)||opponentId===actor.playerId||!id(data.requestId)||!terms||!times||
    Object.keys(data).sort().join()!=='opponentPlayerId,requestId,terms,times')
    throw invalid('Name one opponent, the terms and up to five future times.');
  const contractId='DUEL_'+createHash('sha256').update(actor.playerId+'\0'+data.requestId).digest('hex').slice(0,32);
  const existing=(await declarations.duel.read(contractRef(context,contractId))).payload;
  if(existing){
    if(existing.opponentPlayerId!==opponentId)throw new HttpsError('already-exists','That request was already used.');
    return {contractId,revision:existing.revision,status:existing.status};
  }
  await expireLapsed(context,[actor.playerId,opponentId]);
  return withDuelQualification(context,actor.playerId,opponentId,async(tx,qualification)=>{
    const lockRef=context.db.collection(LOCKS).doc(duelPairId(actor.playerId,opponentId));
    const [wallet,opponent,lock,mine,prior]=await Promise.all([activeMember(tx,context,actor),
      tx.get(player(context,opponentId)),tx.get(lockRef),
      tx.get(context.db.collection(CONTRACTS).where('issuerPlayerId','==',actor.playerId)),
      declarations.duel.checked(tx.get(contractRef(context,contractId)),tx)]);
    if(prior.exists)return {contractId,revision:prior.data()!.revision,status:prior.data()!.status};
    if(opponent.data()?.membershipStatus!=='ACTIVE')throw fail('That Retainer cannot be challenged.');
    if(lock.exists)throw new HttpsError('already-exists','A challenge between you is already open.');
    const pending=mine.docs.filter((d:any)=>['INVITED','COUNTERED'].includes(d.data().status));
    if(pending.length>=MAX_PENDING_OUTGOING)throw fail('Answer or withdraw an earlier invitation first.');
    if(availableGold(wallet)<FORMAL_DUEL_FEE)throw fail(`A Formal Duel reserves ${FORMAL_DUEL_FEE} Gold.`);
    const now=Timestamp.now();
    const contract={version:FORMAL_DUEL_VERSION,kind:'FORMAL_DUEL',issuerPlayerId:actor.playerId,opponentPlayerId:opponentId,
      terms,offeredTimes:times,agreedAtMs:null,rescheduleBy:null,cancelBy:null,status:'INVITED' as DuelStatus,
      fee:FORMAL_DUEL_FEE,reservation:'HELD',matchId:null,outcome:null,issuedQualification:qualification,
      activatedQualification:null,expiresAtMs:now.toMillis()+RESPONSE_WINDOW_MS,revision:1,createdAt:now,updatedAt:now};
    record(tx,context,contract,contractId,'ISSUED',actor.playerId,now);
    tx.create(lockRef,{contractId});
    tx.update(player(context,actor.playerId),{goldReserved:Number(wallet.goldReserved??0)+FORMAL_DUEL_FEE,updatedAt:now});
    return {contractId,revision:1,status:contract.status};
  });
}

const gameConfig=(terms:{map:string;civilizations:string;victory:string})=>({
  maps:{pool:[terms.map],selectionMode:'UNRESTRICTED'},
  civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:terms.victory==='STANDARD',relic:terms.victory==='STANDARD',customRuleCode:null},
  diplomacyEnabled:false,additionalSettings:{agreedCivilizations:terms.civilizations},
});

/** The one canonical standalone Battle. No Season Points, Event Gold, War Room Points or scoring act. */
function createBattle(tx:any,context:{db:any},contractId:string,contract:any,seasonId:string,agreedAtMs:number,now:Timestamp){
  const matchRef=context.db.collection(collections.matches).doc(contractId+'-M1');
  const participants=[{playerId:contract.issuerPlayerId,team:1,slot:1},{playerId:contract.opponentPlayerId,team:2,slot:2}];
  const config=gameConfig(contract.terms);
  tx.create(matchRef,{seasonId,eventId:null,recordingPolicy:NATIVE_RECORDING_POLICY,warRoomContractId:contractId,
    context:{type:'WAR_ROOM',affectsLeaguePoints:false,affectsWarRoomPoints:false,affectsGold:false,
      affectsSeasonStats:true,affectsLifetimeStats:true,affectsPowerRating:true},
    format:'ONE_V_ONE',teamSizes:[1,1],participants,participantIds:participantIdsOrThrow(participants),balanceEstimate:null,status:'READY',
    seriesRule:{maxGames:1,gamesRequiredToWin:1},gameConfigSnapshot:config,
    scoringSnapshot:{profileId:FORMAL_DUEL_VERSION,profileVersion:1,rules:{}},
    goldRewardSnapshot:{attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}},
    scheduledAt:Timestamp.fromMillis(agreedAtMs),canonicalResult:null,createdBy:contract.issuerPlayerId,
    createdAt:now,updatedAt:now,completedAt:null});
  tx.create(matchRef.collection('games').doc('G1'),{gameNumber:1,status:'READY',
    players:participants.map(p=>({...p,color:null,civilization:null,civilizationSelection:'UNKNOWN',position:null})),
    gameConfigSnapshot:config,replay:null,canonicalResult:null,startedAt:null,completedAt:null,createdAt:now,updatedAt:now});
  return matchRef.id;
}

const ACTIONS=['ACCEPT','COUNTER','DECLINE','WITHDRAW','RESCHEDULE','CANCEL'] as const;

export async function answerFormalDuel(context:DuelContext,actor:DuelActor,data:any){
  duelProject(context.env);
  const action=data?.action as typeof ACTIONS[number],contractId=data?.contractId;
  if(!id(contractId)||!ACTIONS.includes(action)||!Number.isSafeInteger(data.revision))
    throw invalid('Name the challenge, the revision you read and one action.');
  const seen=(await declarations.duel.read(contractRef(context,contractId))).payload;
  if(!seen||!isParty(seen,actor.playerId))throw new HttpsError('not-found','Challenge not found.');

  const apply=async(tx:any,qualification?:unknown)=>{
    const ref=contractRef(context,contractId);
    const [member,row]=await Promise.all([activeMember(tx,context,actor),tx.get(ref)]);
    const contract=(await declarations.duel.verified(row,tx)).payload;
    if(!member||!contract||contract.revision!==data.revision)throw stale();
    const now=Timestamp.now(),mine=contract.issuerPlayerId===actor.playerId;
    const pending=contract.status==='INVITED'||contract.status==='COUNTERED';
    const myTurn=contract.status==='INVITED'?!mine:contract.status==='COUNTERED'&&mine;
    const done=(updated:any,entry:string)=>{record(tx,context,updated,contractId,entry,actor.playerId,now,contract);
      return {contractId,revision:updated.revision,status:updated.status as DuelStatus,matchId:updated.matchId};};
    const end=async(status:DuelStatus,entry:string)=>{
      const wallet=(await tx.get(player(context,contract.issuerPlayerId))).data();
      release(tx,context,contract,wallet,now);unlock(tx,context,contract);
      return done(next(contract,{status,reservation:'RELEASED'},now),entry);
    };
    if(pending&&contract.expiresAtMs<=now.toMillis())return end('EXPIRED','EXPIRED');

    if(action==='WITHDRAW'){
      if(!pending||!mine)throw fail('Only the issuer may withdraw an unaccepted challenge.');
      return end('WITHDRAWN','WITHDRAWN');
    }
    if(action==='DECLINE'){
      if(!myTurn)throw fail('There is nothing for you to decline.');
      return end('DECLINED','DECLINED');
    }
    if(action==='COUNTER'||action==='RESCHEDULE'){
      const times=proposedTimes(data.times,now.toMillis());
      if(!times)throw invalid('Offer up to five future times.');
      if(action==='COUNTER'){
        if(!myTurn)throw fail('It is not your turn to propose dates.');
        return done(next(contract,{status:mine?'INVITED':'COUNTERED',offeredTimes:times,
          expiresAtMs:now.toMillis()+RESPONSE_WINDOW_MS},now),'COUNTERED');
      }
      if(contract.status!=='ARRANGED')throw fail('Only an arranged, unplayed Duel can be rescheduled.');
      return done(next(contract,{offeredTimes:times,rescheduleBy:actor.playerId},now),'RESCHEDULE_PROPOSED');
    }
    if(action==='CANCEL'){
      if(contract.status!=='ARRANGED')throw fail('Only an arranged, unplayed Duel can be cancelled.');
      const lapsed=now.toMillis()>contract.completeByMs+LATE_UPLOAD_GRACE_MS;
      if(!lapsed&&!contract.cancelBy)return done(next(contract,{cancelBy:actor.playerId},now),'CANCEL_PROPOSED');
      if(!lapsed&&contract.cancelBy===actor.playerId)throw fail('The other Retainer has to agree.');
      const matchRef=context.db.collection(collections.matches).doc(contract.matchId);
      const protection=await readBattleProtection(await tx.get(matchRef),(query,cap)=>tx.get(query.limit(cap+1)));
      if(!protection.safe)throw fail('There is evidence of play or a pending recording; this Duel stays held for review.');
      const wallet=(await tx.get(player(context,contract.issuerPlayerId))).data();
      release(tx,context,contract,wallet,now);unlock(tx,context,contract);
      tx.update(matchRef,{status:'CANCELLED',updatedAt:now});
      const status:DuelStatus=lapsed?'EXPIRED':'CANCELLED';
      return done(next(contract,{status,reservation:'RELEASED'},now),status);
    }
    // ACCEPT
    const time=data.time;
    if(!contract.offeredTimes.includes(time)||time<=now.toMillis())throw invalid('Choose one of the offered times.');
    if(contract.status==='ARRANGED'){
      if(!contract.rescheduleBy||contract.rescheduleBy===actor.playerId)throw fail('There is no new date for you to accept.');
      const latest=contract.firstCompleteByMs+EXTENSION_MS;
      if(time>latest)throw invalid('That date is beyond the one extension a Duel allows.');
      tx.update(context.db.collection(collections.matches).doc(contract.matchId),{scheduledAt:Timestamp.fromMillis(time),updatedAt:now});
      return done(next(contract,{agreedAtMs:time,rescheduleBy:null,
        completeByMs:Math.max(contract.completeByMs,Math.min(time+RESCHEDULED_PLAY_MS,latest))},now),'RESCHEDULED');
    }
    if(!myTurn)throw fail('There is nothing for you to accept.');
    if(!qualification)throw stale();
    const completeByMs=now.toMillis()+COMPLETION_WINDOW_MS;
    if(time>completeByMs)throw invalid('Choose a time within the thirty days a Duel has to be played.');
    const parties=[contract.issuerPlayerId,contract.opponentPlayerId];
    const [league,wallet,opponent,...open]=await Promise.all([
      tx.get(context.db.collection('leagueState').doc(leagueStateDocumentId)),
      tx.get(player(context,contract.issuerPlayerId)),tx.get(player(context,contract.opponentPlayerId)),
      ...parties.flatMap(party=>['issuerPlayerId','opponentPlayerId'].map(
        field=>tx.get(context.db.collection(CONTRACTS).where(field,'==',party))))]);
    const seasonId=league.data()?.activeSeasonId;
    if(!id(seasonId))throw fail('There is no active Season.');
    if([wallet,opponent].some((p:any)=>p.data()?.membershipStatus!=='ACTIVE'))throw fail('A participant is no longer active.');
    // The reservation is already held; a later correction may still have taken the Gold behind it.
    if(availableGold(wallet.data())<0)throw fail('The issuer no longer has the reserved Gold.');
    const active=(index:number)=>[...open[index*2].docs,...open[index*2+1].docs]
      .filter((d:any)=>['ARRANGED','IN_PLAY'].includes(d.data().status)).length;
    if(parties.some((_,index)=>active(index)>=MAX_ACTIVE_PER_RETAINER))
      throw fail('One of you already has the most active challenges allowed.');
    const matchId=createBattle(tx,context,contractId,contract,seasonId,time,now);
    return done(next(contract,{status:'ARRANGED',agreedAtMs:time,matchId,completeByMs,firstCompleteByMs:completeByMs,
      activatedQualification:qualification},now),'ACCEPTED');
  };

  // Only activation needs current standing; every other action works on the contract alone.
  const activating=action==='ACCEPT'&&(seen.status==='INVITED'||seen.status==='COUNTERED')&&seen.expiresAtMs>Date.now();
  return activating?withDuelQualification(context,seen.issuerPlayerId,seen.opponentPlayerId,(tx,q)=>apply(tx,q)):
    context.db.runTransaction((tx:any)=>apply(tx));
}

/** Idempotent. Commencement is a READY recording bound to this Battle, or a current official result;
 * a date passing proves nothing, and a disputed result holds the outcome without charging twice. */
export async function reconcileFormalDuel(context:{db:any},contractId:string){
  return context.db.runTransaction(async(tx:any)=>{
    const contract=(await declarations.duel.read(contractRef(context,contractId),tx)).payload;
    if(!contract||!['ARRANGED','IN_PLAY','RESOLVED'].includes(contract.status))return null;
    const matchRef=context.db.collection(collections.matches).doc(contract.matchId);
    const [matchRow,games]=await Promise.all([tx.get(matchRef),tx.get(matchRef.collection('games'))]);
    const match=matchRow.data();
    if(!match||match.warRoomContractId!==contractId)return null;
    const sources=await Promise.all(games.docs.map(async(game:any)=>{
      const sourceId=game.data().activeReplayStatisticsId;
      if(!id(sourceId))return false;
      const source=(await readEvidence(game.ref,sourceId,tx)).source;
      // An accepted upload alone is not play: the recording must be this Battle's, between these two,
      // with a completely read body and elapsed game time. The map label is not a qualified fact.
      return source?.state==='READY'&&source.matchId===matchRef.id&&source.gameId===game.id&&source.sourceHash===sourceId&&
        source.matchFacts?.game?.bodyParseComplete===true&&source.matchFacts.game.observedDurationMs>0&&
        Array.isArray(source.playerMapping)&&source.playerMapping.map((p:any)=>p.playerId).sort().join()===
          [contract.issuerPlayerId,contract.opponentPlayerId].sort().join();
    }));
    // A result with no winner (no contest, remake) is not an outcome and does not by itself prove play.
    const official=match.status==='COMPLETED'&&match.canonicalResult?.winningPlayerIds?.length===1&&!match.activeResultDisputeId;
    // A settled result without a winner (no contest, remake) ends the Duel; a dispute only holds it.
    const voided=!official&&!match.activeResultDisputeId&&!games.docs.some((g:any)=>g.data().activeResultDisputeId)&&
      (match.status==='COMPLETED'&&!!match.canonicalResult||
        games.docs.length>0&&games.docs.every((g:any)=>['NO_CONTEST','REMAKE'].includes(g.data().status)));
    // Both Retainers confirming a result shows they played; an administrator's ruling alone does not.
    const played=sources.some(Boolean)||official&&match.canonicalResult.source==='PLAYER_CONFIRMED'||
      contract.playReviewed===true;
    if(contract.status==='ARRANGED'&&!played){
      if(!voided)return null;
      const wallet=(await tx.get(player(context,contract.issuerPlayerId))).data(),now=Timestamp.now();
      release(tx,context,contract,wallet,now);unlock(tx,context,contract);
      if(match.status!=='COMPLETED')tx.update(matchRef,{status:'CANCELLED',updatedAt:now});
      record(tx,context,next(contract,{status:'CANCELLED',reservation:'RELEASED',rescheduleBy:null,cancelBy:null},now),
        contractId,'VOIDED',null,now,contract);
      return 'CANCELLED';
    }
    const outcome=official?{winningPlayerIds:match.canonicalResult.winningPlayerIds,
      resultRevision:match.canonicalResult.revision??1}:null;
    // Once resolved, a dispute leaves the recorded outcome in place until the corrected result arrives.
    const status:DuelStatus=outcome||voided||contract.status==='RESOLVED'?'RESOLVED':'IN_PLAY';
    const kept=voided?null:outcome??contract.outcome;
    const due=contract.reservation==='HELD';
    const wallet=due?(await tx.get(player(context,contract.issuerPlayerId))).data():null;
    // A correction may have taken the Gold behind the reservation. The fee then stays reserved and
    // under review rather than becoming a debt; play and result stand.
    const charge=due&&Number(wallet.goldBalance??0)>=contract.fee;
    const feeReview=due&&!charge?'SHORTFALL':null;
    if(!charge&&status===contract.status&&feeReview===(contract.feeReview??null)&&
      JSON.stringify(kept)===JSON.stringify(contract.outcome))return status;
    const now=Timestamp.now();
    if(charge){
      tx.create(context.db.collection(collections.goldLedger).doc(contractId+'_FEE'),
        {playerId:contract.issuerPlayerId,amount:-contract.fee,transactionType:'WAR_ROOM_FEE',component:'FORMAL_DUEL',
          warRoomContractId:contractId,matchId:matchRef.id,eventId:null,createdAt:now});
      tx.update(player(context,contract.issuerPlayerId),{goldBalance:Number(wallet.goldBalance??0)-contract.fee,
        goldReserved:Math.max(0,Number(wallet.goldReserved??0)-contract.fee),updatedAt:now});
    }
    if(status==='RESOLVED'&&contract.status!=='RESOLVED')unlock(tx,context,contract);
    record(tx,context,next(contract,{status,reservation:charge?'SPENT':contract.reservation,feeReview,outcome:kept,
      rescheduleBy:null,cancelBy:null},now),contractId,status==='RESOLVED'?'RESULT':'COMMENCED',null,now,contract);
    return status;
  });
}

/** Both administrator rulings need a written reason and the evidence inspected. */
function reviewed(data:any){
  const contractId=data?.contractId,reason=data?.reason,evidenceRefs=data?.evidenceRefs;
  if(!id(contractId)||typeof reason!=='string'||reason.trim().length<20||reason.length>1000||!Array.isArray(evidenceRefs)||
    evidenceRefs.length<1||evidenceRefs.length>12||evidenceRefs.some((v:any)=>typeof v!=='string'||v.length<16||v.length>256))
    throw invalid('Name the challenge, the reason and the evidence you reviewed.');
  return {contractId,reason:reason.trim() as string,evidenceRefs:evidenceRefs as string[]};
}

/** The review a held Duel waits for when its Battle has a result or a deadline passed but nothing
 * automatic proves whether it was played. */
export async function reviewHeldDuel(context:{db:any},actor:DuelActor,data:any){
  const {contractId,reason,evidenceRefs}=reviewed(data);
  if(typeof data.played!=='boolean'||!Number.isSafeInteger(data.revision))throw invalid('State the revision read and whether it was played.');
  await context.db.runTransaction(async(tx:any)=>{
    const member=await activeMember(tx,context,actor);
    const contract=(await declarations.duel.read(contractRef(context,contractId),tx)).payload;
    if(member.role!=='ADMIN'||!contract||isParty(contract,actor.playerId))
      throw new HttpsError('permission-denied','An uninvolved administrator must review this.');
    if(contract.revision!==data.revision)throw stale();
    if(contract.status!=='ARRANGED')throw fail('Only a held, unproven Duel needs this review.');
    const matchRef=context.db.collection(collections.matches).doc(contract.matchId);
    const match=(await tx.get(matchRef)).data();
    const games=(await tx.get(matchRef.collection('games'))).docs.map((game:any)=>game.data());
    const evidence=[match,...games].some((row:any)=>row?.canonicalResult||row?.activeResultDisputeId||row?.activeReplayStatisticsId);
    // Held means there is a result or recording to judge, or the deadline and grace have passed. Only
    // evidence can show it was played.
    if(!evidence&&(data.played||!(Date.now()>contract.completeByMs+LATE_UPLOAD_GRACE_MS)))
      throw fail('Nothing here is held for review.');
    const wallet=data.played?null:(await tx.get(player(context,contract.issuerPlayerId))).data();
    const now=Timestamp.now();
    if(data.played)record(tx,context,next(contract,{playReviewed:true,status:'IN_PLAY'},now),contractId,'PLAY_CONFIRMED',actor.playerId,now,contract);
    else{
      release(tx,context,contract,wallet,now);unlock(tx,context,contract);
      // The Battle goes with it, so it cannot later be played or hold back anyone's history. A completed
      // Battle keeps its official result and what that result already did.
      if(match.status!=='COMPLETED')tx.update(matchRef,{status:'CANCELLED',updatedAt:now});
      record(tx,context,next(contract,{status:'CANCELLED',reservation:'RELEASED'},now),contractId,'REVIEWED_UNPLAYED',actor.playerId,now,contract);
    }
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'REVIEW_HELD_FORMAL_DUEL',
      targetType:CONTRACTS,targetId:contractId,reason,after:{evidenceRefs,played:data.played}});
  });
  // Charges, or holds a shortfall, through the one settlement path.
  const status=data.played?await reconcileFormalDuel(context,contractId):'CANCELLED';
  return {contractId,status};
}

/** Definitive proof that activation lacked authority (§13): the contract and its fee are reversed; the
 * genuine Battle, its official result and independent effects are left alone. */
export async function invalidateFormalDuel(context:{db:any},actor:DuelActor,data:any){
  const {contractId,reason,evidenceRefs}=reviewed(data);
  return context.db.runTransaction(async(tx:any)=>{
    const member=await activeMember(tx,context,actor);
    if(member.role!=='ADMIN')throw new HttpsError('permission-denied','Administrator authority is required.');
    const contract=(await declarations.duel.read(contractRef(context,contractId),tx)).payload;
    if(!contract)throw new HttpsError('not-found','Challenge not found.');
    if(isParty(contract,actor.playerId))throw new HttpsError('permission-denied','A participant cannot judge their own challenge.');
    if(contract.status==='INVALIDATED')return {contractId,status:contract.status};
    if(!['ARRANGED','IN_PLAY','RESOLVED'].includes(contract.status))throw fail('Only an activated challenge can be invalidated.');
    const wallet=(await tx.get(player(context,contract.issuerPlayerId))).data();
    const now=Timestamp.now(),spent=contract.reservation==='SPENT';
    // An untouched Battle goes with the contract; anything played or pending is left alone.
    const matchRef=context.db.collection(collections.matches).doc(contract.matchId);
    const untouched=(await readBattleProtection(await tx.get(matchRef),(query,cap)=>tx.get(query.limit(cap+1)))).safe;
    if(untouched)tx.update(matchRef,{status:'CANCELLED',updatedAt:now});
    if(spent){
      tx.create(context.db.collection(collections.goldLedger).doc(contractId+'_FEE_REVERSAL'),
        {playerId:contract.issuerPlayerId,amount:contract.fee,transactionType:'WAR_ROOM_FEE_REVERSAL',component:'FORMAL_DUEL',
          warRoomContractId:contractId,matchId:contract.matchId,eventId:null,createdAt:now});
      tx.update(player(context,contract.issuerPlayerId),{goldBalance:Number(wallet.goldBalance??0)+contract.fee,updatedAt:now});
    }else release(tx,context,contract,wallet,now);
    if(OPEN_DUEL_STATES.includes(contract.status))unlock(tx,context,contract);
    record(tx,context,next(contract,{status:'INVALIDATED',reservation:spent?'REVERSED':'RELEASED'},now),
      contractId,'INVALIDATED',actor.playerId,now,contract);
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'INVALIDATE_FORMAL_DUEL',
      targetType:CONTRACTS,targetId:contractId,reason,after:{evidenceRefs}});
    return {contractId,status:'INVALIDATED'};
  });
}

/** Only the two participants ever read a contract; invitations and refusals are private correspondence. */
export async function readMyFormalDuels(context:{db:any},actor:DuelActor){
  await expireLapsed(context,[actor.playerId]);
  // A fee held for shortfall settles once the Gold is there again.
  const held=await Promise.all(['issuerPlayerId','opponentPlayerId'].map(
    field=>context.db.collection(CONTRACTS).where(field,'==',actor.playerId).get()));
  for(const row of held.flatMap((result:any)=>result.docs))
    if(row.data().feeReview==='SHORTFALL')await reconcileFormalDuel(context,row.id);
  const [wallet,issued,received,admins]=await Promise.all([player(context,actor.playerId).get(),
    context.db.collection(CONTRACTS).where('issuerPlayerId','==',actor.playerId).get(),
    context.db.collection(CONTRACTS).where('opponentPlayerId','==',actor.playerId).get(),
    context.db.collection('players').where('role','==','ADMIN').get()]);
  await Promise.all([...issued.docs,...received.docs].map(row=>declarations.duel.verified(row)));
  const reviewers=admins.docs.filter((row:any)=>row.data().membershipStatus==='ACTIVE').map((row:any)=>row.id);
  return {version:FORMAL_DUEL_VERSION,fee:FORMAL_DUEL_FEE,availableGold:availableGold(wallet.data()??{}),
    duels:[...issued.docs,...received.docs].map((row:any)=>{
      const c=row.data();
      return {contractId:row.id,revision:c.revision,status:c.status,issuerPlayerId:c.issuerPlayerId,
        opponentPlayerId:c.opponentPlayerId,terms:c.terms,offeredTimes:c.offeredTimes,agreedAtMs:c.agreedAtMs,
        rescheduleBy:c.rescheduleBy,cancelBy:c.cancelBy,fee:c.fee,reservation:c.reservation,feeReview:c.feeReview??null,completeByMs:c.completeByMs??null,matchId:c.matchId,
        outcome:c.outcome,expiresAtMs:c.expiresAtMs,
        // Review and invalidation need an administrator who is neither Retainer; the Emperor never judges
        // their own Duel. Without one a held Duel stays held, and says so, rather than being decided by a party.
        independentReviewer:reviewers.some((id:string)=>id!==c.issuerPlayerId&&id!==c.opponentPlayerId)};
    })};
}

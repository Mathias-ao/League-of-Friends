import {hash as subjectHash} from '../lib/services/evidenceReconciliation.js';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {manageMercenaryWarmup} from '../lib/commands/events/mercenaryWarmups.js';
import {cancelEventWarmupBattle,createEventWarmupChallenge,respondToEventWarmupChallenge} from '../lib/commands/events/playerWarmupChallenges.js';
import {submitGameResult} from '../lib/commands/results/submitGameResult.js';
import {respondToGameResult} from '../lib/commands/results/respondToGameResult.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {reconcileBestWarmupsOnMatch,reconcileSeasonPointsOnGameSource} from '../lib/triggers/seasonPoints.js';
import {readEventRoundoff} from '../lib/services/eventRoundoff.js';
import {queueResultProcessingJob} from '../lib/commands/results/resultSupport.js';
import {operationalWarmupTerms,reconcileOperationalEventGold} from '../lib/services/operationalEventGold.js';

assert.equal(process.env.GCLOUD_PROJECT,'demo-aof-native-player');
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
const balance=loadEventEconomyBalance();
const seasonId='mercenary-season',eventId='mercenary-event',event=db.doc('events/'+eventId);
const names=['helper','formal-rival','assisted','other','emperor','other-admin'].map(id=>'mercenary-'+id);
const [helper,rival,assisted,other,emperor,admin]=names;
process.env.AOF_EVENT_GOLD_SEASON=seasonId;
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=balance.fingerprint;
const now=Date.now();
await Promise.all([
  db.doc('leagueState/singleton').set({currentEmperorPlayerId:emperor},{merge:true}),
  db.doc('seasons/'+seasonId).set({status:'ACTIVE'}),
  event.set({status:'ACTIVE',seasonId,warmupEnabled:true,startsAt:Timestamp.fromMillis(now),
    warmupOpensAt:Timestamp.fromMillis(now-300000),warmupClosesAt:Timestamp.fromMillis(now+600000),
    warmupPairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1',eventEconomyBalance:balance,
    warmupPolicy:{modelVersion:'AOF_PLAYER_WARMUPS_V1',mode:'RIGID',scoringPolicy:'AOF_BEST_WARMUP_V1',
      formats:[{format:'ONE_V_ONE',label:'Duel',gameConfig:{diplomacyEnabled:false,civilizations:{mode:'UNRESTRICTED'}}}]}}),
  ...names.flatMap(playerId=>[
    db.doc('players/'+playerId).set({membershipStatus:'ACTIVE',steamName:playerId,role:[admin,emperor].includes(playerId)?'ADMIN':'PLAYER',goldBalance:0}),
    db.doc('authLinks/'+playerId).set({playerId}),
    db.doc('seasons/'+seasonId+'/participants/'+playerId).set({status:'ENTERED'}),
    event.collection('participants').doc(playerId).set({rsvp:'YES',signupState:'CONFIRMED'}),
  ]),
]);
const call=(fn,uid,args)=>fn.run({auth:{uid},data:{eventId,...args}});
const merc=(uid,action,args)=>call(manageMercenaryWarmup,uid,{action,...args});
const offer=(uid,target,requestId)=>merc(uid,'OFFER',{assistedPlayerId:target,requestId});
const detail=uid=>call(getEventDetail,uid,{section:'essential'});
const formalInvite=await call(createEventWarmupChallenge,helper,{opponentPlayerId:rival,requestId:'formal'});
const formal=await call(respondToEventWarmupChallenge,rival,{challengeId:formalInvite.challengeId,response:'ACCEPT'});
await assert.rejects(offer(helper,assisted,'too-early'),error=>error.code==='failed-precondition');

async function complete(matchId,hash,winner,loser,winnerTeam){
  const match=db.doc('matches/'+matchId),game=match.collection('games').doc('G1');
  const submitted=await call(submitGameResult,winner,{matchId,gameId:game.id,winnerTeam});
  await call(respondToGameResult,loser,{matchId,gameId:game.id,submissionId:submitted.submissionId,response:'CONFIRM'});
  const before=await game.get();
  const source=game.collection('replaySources').doc(hash);
  const players=before.data().players;
  await source.set({state:'READY',matchId,gameId:game.id,sourceHash:hash,playerMapping:players});
  await game.update({replayStatisticsState:'READY',activeReplayStatisticsId:hash});
  const after=await game.get();
  const delivery={id:'mercenary-source-'+matchId,params:{matchId},data:{before,after}};
  await reconcileSeasonPointsOnGameSource.run(delivery);
  return {match,game,source,delivery};
}
const formalRecord=await complete(formal.matchId,'1'.repeat(64),rival,helper,2);
const refused=await offer(helper,assisted,'refused');
await assert.rejects(merc(emperor,'AUTHORIZE',{challengeId:refused.challengeId}),error=>error.code==='invalid-argument');
await merc(assisted,'DECLINE',{challengeId:refused.challengeId});
const agreed=await offer(helper,assisted,'agreed');
assert.equal((await offer(helper,assisted,'agreed')).challengeId,agreed.challengeId);
await assert.rejects(call(respondToEventWarmupChallenge,assisted,{challengeId:agreed.challengeId,response:'ACCEPT'}),
  error=>error.code==='not-found');
await assert.rejects(merc(admin,'CONSENT',{challengeId:agreed.challengeId}),error=>error.code==='not-found');
await assert.rejects(merc(helper,'CONSENT',{challengeId:agreed.challengeId}),error=>error.code==='permission-denied');
assert.ok(!(await detail(emperor)).warmup.challenges.some(row=>row.challengeId===agreed.challengeId));
const [authorised,retry]=await Promise.all([
  merc(assisted,'CONSENT',{challengeId:agreed.challengeId}),merc(assisted,'CONSENT',{challengeId:agreed.challengeId}),
]);
assert.equal(authorised.status,'ACCEPTED');
assert.ok((await detail(assisted)).warmup.challenges.some(row=>row.challengeId===agreed.challengeId&&row.matchId===authorised.matchId));
assert.equal(authorised.matchId,retry.matchId);
await assert.rejects(offer(helper,other,'duplicate'),error=>error.code==='failed-precondition');
await assert.rejects(offer(rival,assisted,'duplicate-assisted'),error=>error.code==='failed-precondition');
const {match,game,source,delivery}=await complete(authorised.matchId,'2'.repeat(64),helper,assisted,1);
await Promise.all([reconcileSeasonPointsOnGameSource.run(delivery),reconcileSeasonPointsOnGameSource.run(delivery)]);
const wallet=async playerId=>(await db.doc('players/'+playerId).get()).data().goldBalance;
const points=async playerId=>(await db.doc('seasons/'+seasonId+'/standings/'+playerId).get()).data().leaguePoints;
assert.deepEqual(await Promise.all([wallet(helper),wallet(assisted),points(helper),points(assisted)]),[15,5,3,1]);
const treasury=(await readEventRoundoff(eventId,helper)).viewerTreasury;
assert.ok(treasury.entries.some(entry=>entry.matchId===authorised.matchId&&entry.component==='MERCENARY_SERVICE'&&entry.amount===10));
assert.equal(treasury.entries.filter(entry=>entry.matchId===authorised.matchId).length,1);
const correspondence=(await event.collection('warmupChallenges').doc(agreed.challengeId).get()).data();
assert.ok(correspondence.acceptedAtByPlayer[helper]&&correspondence.acceptedAtByPlayer[assisted]);
assert.ok(correspondence.agreedAt instanceof Timestamp);
assert.equal(correspondence.authorisedBy,undefined);
assert.equal((await match.get()).data().mercenary.formalMatchId,formal.matchId);
assert.equal((await match.get()).data().eventEconomyTerms.agreement.digest,correspondence.economyTerms.agreement.digest);
await assert.rejects(call(cancelEventWarmupBattle,helper,{challengeId:agreed.challengeId,confirmUnplayed:true}),
  error=>error.code==='failed-precondition');

const formalBefore=await formalRecord.match.get();
const correctedFormal={...formalBefore.data().canonicalResult,winningPlayerIds:[helper],losingPlayerIds:[rival],winnerTeam:1,revision:2};
await formalRecord.game.update({canonicalResult:correctedFormal});
await formalRecord.match.update({canonicalResult:correctedFormal,scoringResultRevision:2});
await reconcileBestWarmupsOnMatch.run({params:{matchId:formal.matchId},data:{before:formalBefore,after:await formalRecord.match.get()}});
assert.equal((await event.collection('warmupSelections').doc(helper).get()).data().selected.matchId,formal.matchId);
assert.equal(await points(helper),3,'correction to formal victory removes the Mercenary points opportunity');
assert.equal(await wallet(helper),40,'formal victory and fixed service remain distinct');
const mercBefore=await match.get();
const correctedMerc={...mercBefore.data().canonicalResult,winningPlayerIds:[assisted],losingPlayerIds:[helper],winnerTeam:2,revision:2};
await db.runTransaction(async tx=>{
  tx.update(game,{canonicalResult:correctedMerc});
  tx.update(match,{canonicalResult:correctedMerc,scoringResultRevision:2});
  queueResultProcessingJob(tx,{matchId:match.id,gameId:game.id,seasonId,eventId,revision:2,previousRevision:1,correctionCaseId:'emulator-correction'});
});
await reconcileBestWarmupsOnMatch.run({params:{matchId:match.id},data:{before:mercBefore,after:await match.get()}});
assert.deepEqual(await Promise.all([wallet(helper),wallet(assisted),points(helper),points(assisted)]),[40,30,3,3]);
const ready=await source.get();
await source.update({state:'WITHDRAWN'});
const withdrawn=await source.get();
const {reconcileSeasonPointsOnPlacementSource}=await import('../lib/triggers/seasonPoints.js');
await reconcileSeasonPointsOnPlacementSource.run({id:'mercenary-withdrawn',params:{matchId:match.id},data:{before:ready,after:withdrawn}});
assert.deepEqual(await Promise.all([wallet(helper),wallet(assisted)]),[30,0]);
await source.update({state:'READY'});
await reconcileSeasonPointsOnPlacementSource.run({id:'mercenary-restored',params:{matchId:match.id},data:{before:withdrawn,after:await source.get()}});
assert.deepEqual(await Promise.all([wallet(helper),wallet(assisted)]),[40,30]);

// These two controlled historical fixtures predate the revision store.
async function seedPredecessor(ref,patch){
  assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^127\.0\.0\.1:/);
  const binding=db.collection('declarationEvidence').doc(subjectHash(ref.path));
  assert.ok((await binding.get()).exists);
  await db.batch().delete(binding).update(ref,patch).commit();
}
const toCancel=await offer(rival,other,'cancel');
const legacyRef=event.collection('warmupChallenges').doc(toCancel.challengeId);
const frozenLegacy=operationalWarmupTerms({eventId,matchId:eventId+'-W-'+toCancel.challengeId,pairingId:toCancel.challengeId,
  emperorId:emperor,event:(await event.get()).data(),ids:[rival,other],players:[]});
await seedPredecessor(legacyRef,{status:'AWAITING_AUTHORIZATION',acceptedAtByPlayer:{[rival]:Timestamp.now(),[other]:Timestamp.now()},
  acceptedPlayerIds:[rival,other],economyTerms:frozenLegacy});
assert.ok((await detail(other)).warmup.challenges.some(row=>row.challengeId===toCancel.challengeId&&row.status==='PENDING'&&
  !row.acceptedPlayerIds.includes(other)));
const unplayed=await merc(other,'CONSENT',{challengeId:toCancel.challengeId});
assert.equal((await db.doc('matches/'+unplayed.matchId).get()).data().eventEconomyTerms.agreement.digest,frozenLegacy.agreement.digest);
await call(cancelEventWarmupBattle,rival,{challengeId:toCancel.challengeId,confirmUnplayed:true});
const cancelled=await call(cancelEventWarmupBattle,other,{challengeId:toCancel.challengeId,confirmUnplayed:true});
assert.equal(cancelled.status,'CANCELLED');
assert.equal((await db.doc('matches/'+unplayed.matchId).get()).data().status,'CANCELLED');
assert.equal((await event.collection('ordinaryWarmupReservations').doc(other).get()).exists,false);
assert.equal((await event.collection('ordinaryWarmupReservations').doc(rival).get()).data().matchId,formal.matchId);
assert.equal(await wallet(other),0);
await assert.rejects(offer(rival,emperor,'cancel-does-not-reset'),error=>error.code==='failed-precondition');
// Existing accepted Council records remain valid accounting inputs.
const legacyAccepted=event.collection('warmupChallenges').doc(agreed.challengeId);
const currentMatch=(await match.get()).data().mercenary;
const {agreedAt,...formalBinding}=currentMatch;
await match.update({mercenary:{...formalBinding,authorisedAt:agreedAt,authorisedBy:emperor}});
await seedPredecessor(legacyAccepted,{agreedAt:null,authorisedAt:agreedAt,authorisedBy:emperor});
await reconcileOperationalEventGold(eventId);
assert.deepEqual(await Promise.all([wallet(helper),wallet(assisted)]),[40,30]);
console.log('Mercenary mutual consent, cap, signed Gold, points and Treasury passed.');

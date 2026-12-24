import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {readCurrentBattleOccurrenceInputs} from '../lib/commands/results/battleOccurrence.js';
import {BATTLE_OCCURRENCE_VERSION,occurrenceSourceBinding} from '../lib/integration/battleOccurrence.js';
import {concludeReadyEvent} from '../lib/services/eventFinalisation.js';
import {resultProcessingJobId} from '../lib/commands/results/resultSupport.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {finalEvent1} from './support/final-event-1.mjs';
import {reconcileStreakGoldOnOccurrence,reconcileStreakGoldOnGameClaim} from '../lib/triggers/seasonPoints.js';

const project='demo-aof-native-player';
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^(127\.0\.0\.1|localhost):[0-9]+$/);
const first='streak-first',second='streak-second',third='streak-third',other='streak-excluded';
const balance=loadEventEconomyBalance();
// The middle Season froze the earlier policy: a break pays the same, and both must stay authorized.
const older=finalEvent1();
assert.notEqual(older.fingerprint,balance.fingerprint);
process.env.AOF_EVENT_STREAK_SEASONS=[first,second,third].join(',');
process.env.AOF_EVENT_STREAK_AUTHORIZED_POLICIES=JSON.stringify({[second]:[older.fingerprint],[third]:[balance.fingerprint]});
for(const season of [first,second,third,other])await db.doc('seasons/'+season).set({status:'COMPLETED'});
for(const player of ['a','b','c','d'])await db.doc('players/'+player).set({goldBalance:0});

async function seed(id,seasonId,index,winningIds,main=false,revision=1){
 const players=['a','b','c','d'].map((playerId,i)=>({playerId,team:i<2?1:2}));
 const eventId=id+'-event',planId=main?'approved':null;
 const event={seasonId,officialMatchIds:main?[id]:[],warmupMatchIds:main?[]:[id],
   approvedMatchPlanId:planId,matchPlanStatus:main?'APPROVED':null,eventEconomyBalance:seasonId===second?older:balance};
 const sourceHash=String(index+1).padStart(64,'0'),gameId='G1';
 const result={type:'TEAM_WIN',winnerTeam:players.find(p=>p.playerId===winningIds[0]).team,
   winningPlayerIds:winningIds,losingPlayerIds:players.map(p=>p.playerId).filter(p=>!winningIds.includes(p)),
   source:'RECORDING_VERIFIED',sourceGameId:gameId,revision};
 const match={eventId,seasonId,format:'TWO_V_TWO',participants:players,status:'COMPLETED',
   matchNumber:main?1:0,sourceMatchPlanId:planId,scoringSnapshot:{rules:{act:main?'MAIN':'WARMUP'}},
   canonicalResult:result,seriesRule:{maxGames:1,gamesRequiredToWin:1}};
 const game={players,gameNumber:1,status:'COMPLETED',canonicalResult:result,activeReplayStatisticsId:sourceHash,
   replayStatisticsRevision:1,recordingResultBinding:{sourceHash}};
 const playerMapping=players.map((p,i)=>({playerId:p.playerId,replaySlot:i+1}));
 const originalRecording={sha256:sourceHash,generation:'7'},recordedEvents={sha256:'c'.repeat(64),generation:'7'};
 const statistics={sha256:'d'.repeat(64),generation:'7'},processorRevision='e'.repeat(64),guid='streak-guid-'+id;
 const source={state:'READY',matchId:id,gameId,sourceHash,originalRecording,recordedEvents,statistics,processorRevision,
   playerMapping,matchFacts:{game:{guid}},ordinaryUploadVersion:'AOF_NATIVE_PLAYER_UPLOAD_V1',uploadedAt:Timestamp.fromMillis(100000)};
 const mr=db.doc('matches/'+id),claim=db.doc('recordingGameClaims/'+Buffer.from(guid).toString('hex'));
 const claimData={matchId:id,gameId,sourceHash};
 await Promise.all([db.doc('events/'+eventId).set(event),mr.set(match),mr.collection('games').doc(gameId).set(game),
   db.doc('matches/'+id+'/games/'+gameId+'/replaySources/'+sourceHash).set(source),claim.set(claimData),
   ...(main?[db.doc('events/'+eventId+'/matchPlans/'+planId).set({status:'APPROVED',officialMatchIds:[id],matches:[{}]})]:[])]);
 const sourceBinding=await db.runTransaction(async tx=>occurrenceSourceBinding(await readCurrentBattleOccurrenceInputs(tx,id)));
 assert.ok(sourceBinding);
 await mr.collection('occurrence').doc('current').set({version:BATTLE_OCCURRENCE_VERSION,battleId:id,status:'APPROVED',revision,
   sourceBinding,bounds:[{gameId,notBeforeMs:index*100+10,notAfterMs:index*100+80}],precedes:[],proof:{kind:'ADMIN_REVIEWED'}});
 return {claim,claimData};
}
await seed('excluded-a',other,0,['a','b']);
await seed('excluded-b',other,1,['a','b']);
const earliest=await seed('earliest',first,2,['a','b']);
await seed('middle',first,3,['a','b']);
await seed('latest',second,4,['a','b']);
await seed('breaker',second,5,['c','d'],true);
await seed('later-breaker',third,6,['c','d'],true);
const wallet=async id=>(await db.doc('players/'+id).get()).data().goldBalance;
const payouts=async()=>await db.collection('goldLedger').where('component','==','STREAK_BREAK').get();
delete process.env.AOF_EVENT_STREAK_PROJECT;
await reconcileStreakGoldOnOccurrence.run({});
assert.equal((await payouts()).size,0);
process.env.AOF_EVENT_STREAK_PROJECT=project;
await Promise.all([reconcileStreakGoldOnOccurrence.run({}),reconcileStreakGoldOnOccurrence.run({})]);
assert.deepEqual(await Promise.all(['c','d'].map(wallet)),[10,10]);
assert.equal((await payouts()).size,4);
await earliest.claim.delete();
await reconcileStreakGoldOnGameClaim.run({});
assert.deepEqual(await Promise.all(['c','d'].map(wallet)),[0,0]);
await earliest.claim.set(earliest.claimData);
await reconcileStreakGoldOnGameClaim.run({});
assert.deepEqual(await Promise.all(['c','d'].map(wallet)),[10,10]);
await reconcileStreakGoldOnOccurrence.run({});
assert.equal((await payouts()).size,12);
await seed('breaker',second,5,['a','b'],true,2);
process.env.AOF_EVENT_STREAK_AUTHORIZED_POLICIES=JSON.stringify({[third]:[balance.fingerprint]});
await assert.rejects(reconcileStreakGoldOnOccurrence.run({}),/entire previously settled cohort/);
assert.equal((await payouts()).size,12,'revoked prior scope prevents any replacement writes');
process.env.AOF_EVENT_STREAK_AUTHORIZED_POLICIES=JSON.stringify({[second]:[older.fingerprint],[third]:[balance.fingerprint]});
await Promise.all([reconcileStreakGoldOnOccurrence.run({}),reconcileStreakGoldOnOccurrence.run({})]);
const byEvent=new Map();
for(const doc of (await payouts()).docs){
 const row=doc.data();
 byEvent.set(row.eventId,(byEvent.get(row.eventId)??0)+row.amount);
}
assert.equal(byEvent.get('breaker-event'),0);
assert.equal(byEvent.get('later-breaker-event'),20);
assert.deepEqual(await Promise.all(['c','d'].map(wallet)),[10,10]);
console.log('Cross-Season team payouts, source withdrawal, restoration and the atomic payout move passed.');


const receipt=db.doc('leagueState/OFFICIAL_COMPETITION_STREAK_GOLD_V1');
const beforeIncomplete=(await receipt.get()).data();
const priorEntries=(await payouts()).size;
await db.doc('events/unproven-roster-event').set({seasonId:third,warmupMatchIds:['unproven-roster']});
await db.doc('matches/unproven-roster').set({eventId:'unproven-roster-event',seasonId:third,format:'ONE_V_ONE',
 status:'READY',scoringSnapshot:{rules:{act:'WARMUP'}},participants:[]});
await reconcileStreakGoldOnOccurrence.run({});
assert.deepEqual((await receipt.get()).data(),beforeIncomplete);
assert.equal((await payouts()).size,priorEntries);
assert.deepEqual(await Promise.all(['c','d'].map(wallet)),[10,10]);
await seed('unproven-roster',third,7,['c','d']);
await reconcileStreakGoldOnOccurrence.run({});
assert.equal((await payouts()).size,priorEntries);
assert.deepEqual(await Promise.all(['c','d'].map(wallet)),[10,10]);
console.log('Incomplete roster coverage preserves the receipt, ledger and wallets through recovery.');

const conclusion=db.doc('events/breaker-event'),breaker=db.doc('matches/breaker');
await conclusion.update({status:'ACTIVE',manualFinalisation:true,warmupEnabled:false,startsAt:Timestamp.fromMillis(10)});
await db.doc('processingJobs/'+resultProcessingJobId('breaker',2)).set({matchId:'breaker',resultRevision:2,status:'COMPLETED',pendingSteps:[]});
delete process.env.AOF_EVENT_AUTOMATIC_VERDICT_SEASON;
assert.equal(await concludeReadyEvent('breaker-event'),false);
process.env.AOF_EVENT_AUTOMATIC_VERDICT_SEASON=second;
await breaker.update({activeResultDisputeId:'open-review'});
assert.equal(await concludeReadyEvent('breaker-event'),false);
await breaker.update({activeResultDisputeId:null});
assert.deepEqual((await Promise.all([concludeReadyEvent('breaker-event'),concludeReadyEvent('breaker-event')])).sort(),[false,true]);
assert.equal((await conclusion.get()).data().finalisationMode,'AUTOMATIC');
assert.equal((await db.doc('activity/EVENT_COMPLETED_breaker-event').get()).data().type,'EVENT_COMPLETED');
console.log('Automatic conclusion waits for existing authority and closes once.');

import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {operationalMainTerms,operationalWarmupTerms,reconcileOperationalEventGold,releasedEventEconomyBalance} from '../lib/services/operationalEventGold.js';

import {reconcileBestWarmups,BEST_WARMUP_POLICY} from '../lib/services/bestWarmup.js';
import {reconcileBestWarmupsOnMatch,reconcileOperationalGoldOnLegacyAward,reconcileSeasonPointsOnPlacementSource} from '../lib/triggers/seasonPoints.js';

assert.equal(process.env.GCLOUD_PROJECT,'demo-aof-native-player');
assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^(127\.0\.0\.1|localhost):[0-9]+$/);
const eventId='e2-controlled-event',seasonId='e2-controlled-season',battleId='e2-controlled-battle';
const balance=loadEventEconomyBalance();
assert.equal(releasedEventEconomyBalance(seasonId),null,'runtime activation is off by default');
process.env.AOF_EVENT_GOLD_SEASON=seasonId;
process.env.AOF_EVENT_GOLD_FINGERPRINT=balance.fingerprint;
assert.equal(releasedEventEconomyBalance(seasonId).fingerprint,balance.fingerprint);
assert.equal(releasedEventEconomyBalance('other-season'),null);
delete process.env.AOF_EVENT_GOLD_SEASON;
delete process.env.AOF_EVENT_GOLD_FINGERPRINT;

const emperor='e2-emperor',winner='e2-winner',allied='e2-allied',loser='e2-loser';
const ids=[emperor,winner,allied,loser],participants=ids.map(playerId=>({playerId}));
const event={seasonId,officialMatchIds:[battleId],eventEconomyBalance:balance};
const match=db.collection('matches').doc(battleId),game=match.collection('games').doc('G1');
const eventRef=db.collection('events').doc(eventId);
const hash='f'.repeat(64),source=game.collection('replaySources').doc(hash);
const terms=operationalMainTerms({eventId,matchId:battleId,format:'TWO_V_TWO',emperorId:emperor,event,ids,players:new Map()});
const result={source:'RECORDING_VERIFIED',type:'TEAM_WIN',revision:1,sourceGameId:'G1',winningPlayerIds:[winner,allied],losingPlayerIds:[emperor,loser]};
await Promise.all([
  eventRef.set(event),match.set({seasonId,eventId,participants,format:'TWO_V_TWO',status:'COMPLETED',canonicalResult:result,eventEconomyTerms:terms}),
  game.set({players:participants,status:'COMPLETED',canonicalResult:result,
    activeReplayStatisticsId:hash,replayStatisticsState:'READY',recordingResultBinding:{sourceHash:hash}}),
  source.set({state:'READY',sourceHash:hash,matchId:battleId,gameId:'G1',playerMapping:participants}),
  ...ids.map(id=>db.collection('players').doc(id).set({goldBalance:7.5})),
]);
const wallet=async id=>(await db.collection('players').doc(id).get()).data().goldBalance;
const rows=async()=>(await db.collection('goldLedger').where('eventId','==',eventId).get()).docs.map(row=>row.data());
await reconcileOperationalEventGold(eventId);
assert.equal((await rows()).length,0,'stored terms cannot activate settlement');
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=balance.fingerprint;
process.env.AOF_EVENT_GOLD_SEASON='unauthorized-season';
await reconcileOperationalEventGold(eventId);
assert.equal(await wallet(winner),7.5,'wrong Season cannot activate settlement');
process.env.AOF_EVENT_GOLD_SEASON=seasonId;
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS='9'.repeat(64);
await reconcileOperationalEventGold(eventId);
assert.equal((await rows()).length,0,'wrong fingerprint cannot activate settlement');
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=balance.fingerprint;
await Promise.all([reconcileOperationalEventGold(eventId),reconcileOperationalEventGold(eventId)]);
assert.equal(await wallet(winner),7.5+balance.policy.mainService+balance.mainVictory+balance.mainImperialVictory);
assert.equal(await wallet(emperor),7.5+balance.policy.mainService);
const first=await rows();
assert.equal(first.length,8);
assert.ok(first.every(row=>row.amount>0));
await source.update({state:'WITHDRAWN'});
await Promise.all([reconcileOperationalEventGold(eventId),reconcileOperationalEventGold(eventId)]);
assert.deepEqual(await Promise.all(ids.map(wallet)),[7.5,7.5,7.5,7.5]);
assert.equal((await rows()).filter(row=>row.amount<0).length,8);
await source.update({state:'READY'});
delete process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS;
await reconcileOperationalEventGold(eventId);
assert.equal((await rows()).length,16,'revocation prevents positive restoration');
assert.equal(await wallet(winner),7.5);
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=balance.fingerprint;
await reconcileOperationalEventGold(eventId);
assert.equal(await wallet(winner),7.5+balance.policy.mainService+balance.mainVictory+balance.mainImperialVictory);
assert.equal((await rows()).length,24);
console.log('Concurrent Gold settlement, signed source withdrawal and restoration passed.');


const warmupId='e2-controlled-ordinary',specialId='e2-controlled-special';
const baseline=new Map(await Promise.all(ids.map(async id=>[id,await wallet(id)])));
const afterMain=id=>baseline.get(id);
const warmupTerms=operationalWarmupTerms({
  eventId,matchId:warmupId,pairingId:'agreed',emperorId:null,event,ids:[winner,loser],players:[],
});
await eventRef.update({warmupMatchIds:[warmupId,specialId],warmupPolicy:{scoringPolicy:BEST_WARMUP_POLICY}});
async function recordedDuel(matchId,opponent,extra,status){
  const pair=[winner,opponent].map(playerId=>({playerId}));
  const duel={source:'RECORDING_VERIFIED',type:'PLAYER_WIN',revision:1,sourceGameId:'G1',
    winningPlayerIds:[winner],losingPlayerIds:[opponent]};
  const match=db.collection('matches').doc(matchId),game=match.collection('games').doc('G1');
  const source=game.collection('replaySources').doc(hash);
  await Promise.all([
    match.set({matchId,eventId,seasonId,format:'ONE_V_ONE',participants:pair,status,canonicalResult:duel,...extra}),
    game.set({players:pair,status:'COMPLETED',canonicalResult:duel,activeReplayStatisticsId:hash,
      replayStatisticsState:'READY',recordingResultBinding:{sourceHash:hash}}),
    source.set({state:'READY',sourceHash:hash,matchId,gameId:'G1',playerMapping:pair}),
  ]);
  return {match,source};
}
const ordinary=await recordedDuel(warmupId,loser,{eventEconomyTerms:warmupTerms},'COMPLETED');
const special=await recordedDuel(specialId,emperor,{warmupScoringPolicy:BEST_WARMUP_POLICY,scoringResultRevision:1,
  warmupChallenge:{mode:'SPECIAL',chooserPlayerId:winner,challengeId:'legacy-special',completionGold:3}},'READY');
const matchDelivery=(before,after)=>reconcileBestWarmupsOnMatch.run({params:{matchId:after.id},data:{before,after}});
await matchDelivery({data:()=>undefined},await ordinary.match.get());
const ordinaryGold=balance.policy.warmupVictoryCompletion+balance.policy.victory.NEUTRAL;
assert.equal(await wallet(winner),afterMain(winner)+ordinaryGold);

const beforeSpecial=await special.match.get();
await special.match.update({status:'COMPLETED'});
const afterSpecial=await special.match.get();
await matchDelivery(beforeSpecial,afterSpecial);
assert.equal(await wallet(winner),afterMain(winner)+3,'ordinary-first settlement rechecks legacy award');
assert.equal(await wallet(loser),afterMain(loser)+balance.policy.warmupCompletion,'other ordinary entitlement stays payable');
assert.equal(await wallet(allied),afterMain(allied),'unrelated Main award is preserved');

const sourceDelivery=async(matchId,source,state)=>{
  const before=await source.get();
  await source.update({state});
  const after=await source.get();
  await reconcileSeasonPointsOnPlacementSource.run({id:'controlled-source',params:{matchId},data:{before,after}});
};
await sourceDelivery(warmupId,ordinary.source,'WITHDRAWN');
await sourceDelivery(warmupId,ordinary.source,'READY');
assert.equal(await wallet(winner),afterMain(winner)+3,'legacy-first settlement excludes ordinary overlap');

await special.source.update({state:'WITHDRAWN'});
await reconcileBestWarmups(eventId);
const legacyRows=(await db.collection('goldLedger').where('matchId','==',specialId).get()).docs;
const signed=legacyRows.find(row=>row.data().amount===-3);
assert.ok(signed);
const awardDelivery={data:{before:{data:()=>undefined},after:signed}};
await reconcileOperationalGoldOnLegacyAward.run(awardDelivery);
await reconcileOperationalGoldOnLegacyAward.run(awardDelivery);
assert.equal(await wallet(winner),afterMain(winner)+ordinaryGold,'direct legacy writer reversal restores ordinary once');

await sourceDelivery(specialId,special.source,'READY');
assert.equal(await wallet(winner),afterMain(winner)+3,'source restoration reinstates legacy exclusion');
const finalRowCount=(await rows()).length;
await matchDelivery(beforeSpecial,afterSpecial);
assert.equal((await rows()).length,finalRowCount,'duplicate Match deliveries have no effect');
assert.equal(await wallet(loser),afterMain(loser)+balance.policy.warmupCompletion);
assert.equal(await wallet(emperor),afterMain(emperor));
console.log('Automatic legacy overlap reconciliation passed across Match, source and ledger delivery.');

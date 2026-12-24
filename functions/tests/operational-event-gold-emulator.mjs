import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {finalEvent1} from './support/final-event-1.mjs';
import {readEventRoundoff} from '../lib/services/eventRoundoff.js';
import {eventTreasury} from '../lib/engines/eventTreasury.js';
import {eventGoldPolicy} from '../lib/services/eventGoldApproval.js';
import {operationalMainTerms,operationalWarmupTerms,reconcileOperationalEventGold} from '../lib/services/operationalEventGold.js';

import {reconcileBestWarmups,BEST_WARMUP_POLICY} from '../lib/services/bestWarmup.js';
import {reconcileBestWarmupsOnMatch,reconcileOperationalGoldOnLegacyAward,reconcileSeasonPointsOnPlacementSource} from '../lib/triggers/seasonPoints.js';

assert.equal(process.env.GCLOUD_PROJECT,'demo-aof-native-player');
assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^(127\.0\.0\.1|localhost):[0-9]+$/);
const eventId='e2-controlled-event',seasonId='e2-controlled-season',battleId='e2-controlled-battle';
const balance=loadEventEconomyBalance();
assert.equal(eventGoldPolicy(seasonId),null,'runtime activation is off by default');
process.env.AOF_EVENT_GOLD_SEASON=seasonId;
process.env.AOF_EVENT_GOLD_FINGERPRINT=balance.fingerprint;
assert.equal(eventGoldPolicy(seasonId).fingerprint,balance.fingerprint);
assert.equal(eventGoldPolicy('other-season'),null);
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


// Two Events of one Season: one froze FINAL_EVENT_1, the other the current policy.
const older=finalEvent1();
assert.notEqual(older.fingerprint,balance.fingerprint);
async function ffaBattle(key,policy,diplomacyEnabled,main=false){
  const id='e2-ffa-'+key,ffaId=id+'-battle',roster=['a','b','c'].map(name=>id+'-'+name);
  const people=roster.map((playerId,index)=>({playerId,slot:index+1,team:null}));
  const ffaEvent={seasonId,[main?'officialMatchIds':'warmupMatchIds']:[ffaId],eventEconomyBalance:policy};
  const ref=db.collection('matches').doc(ffaId),ffaGame=ref.collection('games').doc('G1'),ffaSource=ffaGame.collection('replaySources').doc(hash);
  const agreed=operationalMainTerms({eventId:id,matchId:ffaId,format:'FFA',emperorId:roster[2],event:ffaEvent,ids:roster,players:new Map()},main?'MAIN_BATTLE':'MULTIPLAYER_WARMUP');
  const official=(names,revision)=>({source:'ADMIN_CORRECTED',type:names.length===1?'PLAYER_WIN':'COALITION_WIN',revision,sourceGameId:'G1',
    winningPlayerIds:names.map(name=>id+'-'+name),losingPlayerIds:roster.filter(player=>!names.includes(player.at(-1)))});
  await Promise.all([db.collection('events').doc(id).set(ffaEvent),
    ref.set({eventId:id,seasonId,format:'FFA',participants:people,status:'READY',canonicalResult:null,eventEconomyTerms:agreed,
      gameConfigSnapshot:{diplomacyEnabled},scoringSnapshot:{rules:{act:main?'MAIN':'WARMUP',diplomacyEnabled}}}),
    ffaGame.set({players:people,status:'READY',canonicalResult:null,diplomacyEnabled,activeReplayStatisticsId:hash,replayStatisticsState:'READY'}),
    ffaSource.set({state:'READY',sourceHash:hash,matchId:ffaId,gameId:'G1',playerMapping:people}),
    ...roster.map(player=>db.collection('players').doc(player).set({goldBalance:0}))]);
  const change=async patch=>{
    const before=await ref.get();
    await ref.update(patch);
    const after=await ref.get();
    await Promise.all([matchDelivery(before,after),matchDelivery(before,after)]);
  };
  return {
    wallets:()=>Promise.all(roster.map(wallet)),
    entries:async()=>(await db.collection('goldLedger').where('eventId','==',id).get()).docs.map(row=>row.data()),
    decide:async(names,revision)=>{
      const canonicalResult=official(names,revision);
      await ffaGame.update({status:'COMPLETED',canonicalResult});
      await change({status:'COMPLETED',canonicalResult});
    },
    dispute:id=>change({activeResultDisputeId:id}),
    evidence:state=>sourceDelivery(ffaId,ffaSource,state),
  };
}
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=older.fingerprint;
const unapproved=await ffaBattle('unapproved',balance,true);
await unapproved.decide(['a'],1);
assert.deepEqual(await unapproved.wallets(),[0,0,0],'a frozen policy missing from the settlement list pays nothing');
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=[older.fingerprint,balance.fingerprint].join(',');
await unapproved.decide(['a'],2);
assert.deepEqual(await unapproved.wallets(),[50,5,5],'adding it settles on the next change');
for(const [key,policy,sole] of [['main-old',older,70],['main-new',balance,90]]){
  const battle=await ffaBattle(key,policy,true,true);
  for(const [revision,[names,expected]] of [[['a'],[sole,20,20]],[['a','b'],[70,70,20]],[['b'],[20,sole,20]]].entries()){
    await battle.decide(names,revision+1);
    assert.deepEqual(await battle.wallets(),expected,key+' Main Event winners '+names);
  }
  await battle.dispute('open');
  assert.deepEqual(await battle.wallets(),[0,0,0]);
  await battle.dispute(null);
  await battle.evidence('WITHDRAWN');
  assert.deepEqual(await battle.wallets(),[0,sole-20,0],'an Emperor-decided victory stands; service needs the recording');
  await battle.evidence('READY');
  assert.deepEqual(await battle.wallets(),[20,sole,20]);
  const entries=await battle.entries(),{eventId:id}=entries[0];
  assert.deepEqual(eventTreasury(entries,id,id+'-b',new Set([id+'-battle'])),{total:sole,entries:[
    {matchId:null,component:'MAIN_SERVICE',amount:20},{matchId:id+'-battle',component:'MAIN_VICTORY',amount:sole-20}]},
    key+' Verdict shows the settled Main Event amount');
}
for(const [key,policy,sole] of [['old',older,30],['new',balance,50]]){
  const warmup=await ffaBattle(key,policy,true);
  await warmup.decide(['a'],1);
  assert.deepEqual(await warmup.wallets(),[sole,5,5],key+' sole winner');
  await warmup.decide(['a','b'],2);
  assert.deepEqual(await warmup.wallets(),[30,30,5],key+' corrected to a shared win');
  await warmup.decide(['b'],3);
  assert.deepEqual(await warmup.wallets(),[5,sole,5],key+' corrected back to one winner');
  await warmup.dispute('open');
  assert.deepEqual(await warmup.wallets(),[0,0,0],key+' disputed result is Pending');
  await warmup.dispute(null);
  assert.deepEqual(await warmup.wallets(),[5,sole,5]);
  await warmup.evidence('WITHDRAWN');
  assert.deepEqual(await warmup.wallets(),[0,0,0],key+' withdrawn recording');
  await warmup.evidence('READY');
  assert.deepEqual(await warmup.wallets(),[5,sole,5]);
  const entries=await warmup.entries();
  const reduction=entries.find(row=>row.component==='WARMUP_VICTORY'&&row.sourceVersion===2&&row.playerId.endsWith('-a'));
  assert.equal(reduction?.amount,key==='new'?-20:undefined,'only the difference is booked');
  assert.ok(entries.every(row=>row.sourceVersion===1||row.correction));
  const {eventId:id,matchId:battle}=entries[0];
  assert.deepEqual(eventTreasury(entries,id,id+'-b',new Set([battle])),{total:sole,entries:[
    {matchId:battle,component:'WARMUP_COMPLETION',amount:10},{matchId:battle,component:'WARMUP_VICTORY',amount:sole-10}]},
    key+' Verdict shows the settled amount after every correction');
}
const standard=await ffaBattle('standard',balance,false);
await standard.decide(['a'],1);
assert.deepEqual(await standard.wallets(),[50,5,5],'an FFA without diplomacy pays its winner the same');
console.log('Sole and shared Warmup and Main Event FFA wins settle under both frozen policies in one Season, through corrections, dispute and withdrawal.');


// Places: Pending without a verified order, then settled, changed, corrected and withdrawn by signed entries.
const standardVictory={diplomacyEnabled:false,victory:{conquest:true,wonder:true,relic:true,customRuleCode:null}};
for(const [act,policy,base,sole,second,third] of [['WARMUP',balance,5,50,20,10],['MAIN',balance,20,90,35,15],['MAIN',older,20,70,0,0]]){
  const id='e2-places-'+act.toLowerCase()+(policy===older?'-old':''),battleKey=id+'-battle',main=act==='MAIN';
  const roster=['a','b','c','d','e'].map(name=>id+'-'+name),people=roster.map((playerId,index)=>({playerId,slot:index+1,team:null}));
  const placesEvent={seasonId,[main?'officialMatchIds':'warmupMatchIds']:[battleKey],eventEconomyBalance:policy};
  const ref=db.collection('matches').doc(battleKey),placesGame=ref.collection('games').doc('G1'),placesSource=placesGame.collection('replaySources').doc(hash);
  const won=(winnerName,revision)=>({source:'RECORDING_VERIFIED',type:'PLAYER_WIN',revision,sourceGameId:'G1',
    winningPlayerIds:[id+'-'+winnerName],losingPlayerIds:roster.filter(player=>player!==id+'-'+winnerName)});
  const order=(ranks,resultRevision)=>({modelVersion:'AOF_FFA_PLACEMENTS_V2',qualification:'VERIFIED',policy:'ELIMINATION_ORDER',
    sourceStatisticsId:hash,replaySha256:hash,resultRevision,players:roster.map((playerId,index)=>({playerId,...(ranks[index]>3?{state:'NO_PLACE'}:{state:'VERIFIED',place:ranks[index]})}))});
  await Promise.all([db.collection('events').doc(id).set(placesEvent),
    ref.set({eventId:id,seasonId,format:'FFA',participants:people,status:'COMPLETED',canonicalResult:won('a',1),gameConfigSnapshot:standardVictory,
      scoringSnapshot:{rules:{act,diplomacyEnabled:false,placementPolicy:main?'ELIMINATION_ORDER':'NONE'}},
      eventEconomyTerms:operationalMainTerms({eventId:id,matchId:battleKey,format:'FFA',emperorId:null,event:placesEvent,ids:roster,players:new Map()},
        main?'MAIN_BATTLE':'MULTIPLAYER_WARMUP')}),
    placesGame.set({players:people,status:'COMPLETED',canonicalResult:won('a',1),activeReplayStatisticsId:hash,replayStatisticsState:'READY',
      recordingResultBinding:{sourceHash:hash}}),
    placesSource.set({state:'READY',sourceHash:hash,matchId:battleKey,gameId:'G1',playerMapping:people}),
    ...roster.map(player=>db.collection('players').doc(player).set({goldBalance:0}))]);
  const wallets=()=>Promise.all(roster.map(wallet));
  const evidence=async qualifiedFFAPlacements=>{
    const before=await placesSource.get();
    await placesSource.update({qualifiedFFAPlacements});
    const delivery={id:'places',params:{matchId:battleKey},data:{before,after:await placesSource.get()}};
    // Delivered twice; concurrent deliveries are covered above.
    await reconcileSeasonPointsOnPlacementSource.run(delivery);
    await reconcileSeasonPointsOnPlacementSource.run(delivery);
  };
  const treasuryOf=async name=>(await readEventRoundoff(id,id+'-'+name)).viewerTreasury;
  const waiting=policy===older?undefined:[battleKey];
  await reconcileOperationalEventGold(id);
  assert.deepEqual(await wallets(),[sole,base,base,base,base],'missing evidence holds back no other reward');
  assert.deepEqual((await treasuryOf('b')).placementPending,waiting);
  assert.equal((await treasuryOf('b')).entries.some(row=>row.component.endsWith('_PLACEMENT')),false);
  assert.equal((await treasuryOf('a')).placementPending,undefined);
  await evidence(order([1,2,3,4,5],1));
  assert.deepEqual(await wallets(),[sole,base+second,base+third,base,base],'late evidence settles the places');
  assert.equal((await treasuryOf('b')).placementPending,undefined);
  assert.equal((await treasuryOf('b')).entries.find(row=>row.component===act+'_PLACEMENT')?.amount,second||undefined);
  await evidence(order([1,3,2,4,5],1));
  assert.deepEqual(await wallets(),[sole,base+third,base+second,base,base],'changed evidence moves the places');
  await evidence(order([1,2,2,4,5],1));
  const tied=Math.floor((second+third)/2);
  assert.deepEqual(await wallets(),[sole,base+tied,base+tied,base,base]);
  const [first,runnerUp,...others]=order([1,2,3,4,5],1).players;
  const partly=players=>({...order([1,2,3,4,5],1),players});
  await evidence(partly([first,runnerUp,...others.map((row,index)=>({playerId:row.playerId,...(index<2?{state:'PENDING',bestPlace:3,reason:'doubt'}:{state:'NO_PLACE'})}))]));
  assert.deepEqual(await wallets(),[sole,base+second,base,base,base],'a doubtful third place holds back no proven second');
  assert.deepEqual((await treasuryOf('c')).placementPending,waiting);
  assert.equal((await treasuryOf('e')).placementPending,undefined);
  await evidence(null);
  assert.deepEqual(await wallets(),[sole,base,base,base,base],'withdrawn evidence takes back only the places');
  assert.deepEqual((await treasuryOf('b')).placementPending,waiting);
  await evidence(order([1,2,3,4,5],1));
  await evidence(order([1,9,9,9,9],1));
  assert.deepEqual(await wallets(),[sole,base,base,base,base],'a Wonder, relic or King of the Hill win has no places; all else stays');
  assert.equal((await treasuryOf('b')).placementPending,undefined,'and nothing is shown as pending');
  assert.equal((await treasuryOf('b')).entries.some(row=>row.component.endsWith('_PLACEMENT')),false);
  await evidence(order([1,2,3,4,5],1));
  const before=await ref.get();
  await placesGame.update({canonicalResult:won('b',2)});
  await ref.update({canonicalResult:won('b',2)});
  await matchDelivery(before,await ref.get());
  assert.deepEqual(await wallets(),[base,sole,base,base,base],'an order for the earlier result never pays');
  await evidence(order([2,1,3,4,5],2));
  assert.deepEqual(await wallets(),[base+second,sole,base+third,base,base]);
  await sourceDelivery(battleKey,placesSource,'WITHDRAWN');
  assert.deepEqual(await wallets(),[0,0,0,0,0]);
  await sourceDelivery(battleKey,placesSource,'READY');
  assert.deepEqual(await wallets(),[base+second,sole,base+third,base,base]);
}
console.log('FFA places stay Pending without a verified order and settle through late, changed, corrected and withdrawn evidence.');

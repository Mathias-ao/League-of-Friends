import assert from 'node:assert/strict';
import test from 'node:test';
import {EVENT_ECONOMY_CONTRACT, proposeOrdinaryWarmupAwards, quoteOrdinaryWarmup} from '../lib/engines/eventEconomy.js';
import {loadEventEconomyBalance, prepareEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {mainBattleGoldTerms, mainBattleGoldAwards, multiplayerWarmupAwards, eliminationGoldAwards} from '../lib/engines/operationalEventGold.js';
import {committedPowerRatingBinding} from '../lib/engines/powerRatingBinding.js';
import {excludeOverlappingLegacyWarmupGold,operationalWarmupTerms} from '../lib/services/operationalEventGold.js';
import {planEventGoldReconciliation} from '../lib/engines/eventGoldReconciliation.js';

const generation='a'.repeat(64), sourceRevision='b'.repeat(64);
const makeBalance=(mainVictory=40)=>prepareEventEconomyBalance({
  policy:{contract:EVENT_ECONOMY_CONTRACT,policyId:'CONTROLLED_POLICY',status:'PROPOSED',cutoff:100,warmupCompletion:10,
    victory:{PUNCHING_UP:30,EQUAL:20,PUNCHING_DOWN:10,NEUTRAL:20},
    streak:[{minimumWins:3,gold:10},{minimumWins:5,gold:20},{minimumWins:7,gold:30}],
    imperialParticipation:5,mainService:20,bye:10},
  mainVictory,mainImperialVictory:10,elimination:{PUNCHING_UP:20,EQUAL:15,PUNCHING_DOWN:10,NEUTRAL:15},
  handicapPrices:{'110':150,'120':300},
});
const players=['anna','erik','ida','freja'].map((playerId,index)=>({playerId,rating:{generation,value:1000+100*index,provisional:false}}));
const terms=(opts={})=>mainBattleGoldTerms({eventId:'E1',matchId:'B1',format:'TWO_V_TWO',emperorPlayerId:'erik',ratingGeneration:generation,
  balance:makeBalance(),players,...opts});
const authority=(opts={})=>({winnerIds:['anna','ida'],sourceRevision,format:'TWO_V_TWO',rosterIds:players.map(p=>p.playerId),genuineParticipants:players.map(p=>p.playerId),...opts});
const plan=(sourceRevision,desired,previous=null,committed=[])=>planEventGoldReconciliation({scopeId:'E1',
  sourceRevision,desired,previous,committed,legacyWarmupEntitlement:'ABSENT'});

test('ordinary team and FFA Warmups use fixed victory pay, with the team Imperial bounty only', () => {
  const balance = loadEventEconomyBalance();
  const roster = [{playerId:'anna',team:1},{playerId:'erik',team:2},{playerId:'ida',team:1},{playerId:'freja',team:2}];
  const team = multiplayerWarmupAwards(terms({balance}), authority(), roster);
  assert.deepEqual(team.filter(row => row.component === 'WARMUP_COMPLETION').map(row => row.gold), [10, 5, 10, 5]);
  assert.deepEqual(team.filter(row => row.component === 'WARMUP_VICTORY').map(row => row.gold), [20, 20]);
  assert.deepEqual(team.filter(row => row.component === 'IMPERIAL_PARTICIPATION').map(row => row.playerId), ['anna', 'ida']);
  const ffa = multiplayerWarmupAwards(terms({balance,format:'FFA'}), authority({format:'FFA',winnerIds:['anna']}),
    roster.map(player => ({...player,team:null})));
  assert.deepEqual(ffa.filter(row => row.component !== 'WARMUP_COMPLETION').map(row => [row.component, row.gold]),
    [['WARMUP_VICTORY', 20]]);
  const paid = plan(1, team);
  const correction = plan(2, multiplayerWarmupAwards(terms({balance}), authority({winnerIds:['erik','freja']}), roster),
    paid.revision, paid.entries);
  assert.equal(correction.entries.filter(row => row.component === 'IMPERIAL_PARTICIPATION').reduce((n,row)=>n+row.amount,0), -20);
});

test('Main service requires genuine play, team victory pays each winner, and the defeated Emperor adds a separate bounty',()=>{
  const {service,victories}=mainBattleGoldAwards(terms(),authority({genuineParticipants:['anna','erik']}));
  assert.deepEqual(service.map(row=>[row.playerId,row.gold]),[['anna',20],['erik',20]]);
  assert.deepEqual(victories.map(row=>[row.playerId,row.component,row.gold]),[
    ['anna','MAIN_VICTORY',40],['anna','MAIN_IMPERIAL_VICTORY',10],['ida','MAIN_VICTORY',40],['ida','MAIN_IMPERIAL_VICTORY',10],
  ]);
  assert.equal(mainBattleGoldAwards(terms(),authority({winnerIds:['erik','anna']})).victories.some(row=>row.component==='MAIN_IMPERIAL_VICTORY'),false);
  assert.throws(()=>mainBattleGoldAwards(terms(),authority({winnerIds:['outsider']})),/canonical winners/);
});

test('Warmup Imperial is victory-only and retires under original terms when the canonical result reverses',()=>{
  const frozen=quoteOrdinaryWarmup({eventId:'E1',matchId:'W1',pairingRevision:'P1',ratingGeneration:generation,emperorPlayerId:'erik',
    policy:makeBalance().policy,players:[players[0],players[1]]});
  const result={eventId:'E1',matchId:'W1',participants:['anna','erik'],winnerId:'erik',sourceHash:sourceRevision,resultRevision:1};
  assert.equal(proposeOrdinaryWarmupAwards(frozen,result).some(row=>row.component==='IMPERIAL_PARTICIPATION'),false);
  const desired=proposeOrdinaryWarmupAwards(frozen,{...result,winnerId:'anna'});
  assert.equal(desired.find(row=>row.component==='IMPERIAL_PARTICIPATION').gold,5);
  const first=plan(1,desired);
  const correction=plan(2,proposeOrdinaryWarmupAwards(frozen,{...result,resultRevision:2}),first.revision,first.entries);
  assert.equal(correction.entries.find(row=>row.component==='IMPERIAL_PARTICIPATION').amount,-5);
  assert.ok(correction.entries.every(row=>row.matchId==='W1'));
});

test('Battle victory corrections retain old policy and distinct same-Event Battle keys',()=>{
  const original=terms(),different=terms({matchId:'B2',balance:makeBalance(55)});
  const first=mainBattleGoldAwards(original,authority()),second=mainBattleGoldAwards(different,authority());
  assert.equal(first.service[0].key,second.service[0].key);
  assert.notEqual(first.victories[0].key,second.victories[0].key);
  assert.equal(first.victories[0].gold,40);
  assert.equal(second.victories[0].gold,55);
  const paid=plan(1,[...first.victories,...second.victories,...first.service]);
  const withdrawn=plan(2,[...first.victories,...first.service],paid.revision,paid.entries);
  assert.ok(withdrawn.entries.every(row=>row.matchId==='B2'&&row.amount<0));
  const history=[...paid.entries,...withdrawn.entries];
  assert.deepEqual(plan(2,[...first.victories,...first.service],withdrawn.revision,history).entries,[]);
  assert.deepEqual(plan(3,[...first.victories,...second.victories,...first.service],withdrawn.revision,history).entries.map(row=>row.matchId),Array(4).fill('B2'));
});

test('FFA elimination credits stack per fallen Retainer, while coalition wins stay distinct from Imperial eligibility',()=>{
  const ffa=authority({format:'FFA',winnerIds:['anna','ida'],reckoningRevision:'c'.repeat(64)});
  assert.deepEqual(mainBattleGoldAwards(terms({format:'FFA'}),ffa).victories.map(row=>[row.playerId,row.component]),[
    ['anna','MAIN_VICTORY'],['ida','MAIN_VICTORY'],
  ]);
  const credit=(fallenPlayerId,eliminatorPlayerId='anna')=>({matchId:'B1',fallenPlayerId,eliminatorPlayerId,authorityRevision:ffa.reckoningRevision,evidenceId:'d'.repeat(64)});
  const awarded=eliminationGoldAwards(terms({format:'FFA'}),ffa,[credit('erik'),credit('ida')]);
  assert.deepEqual(awarded.map(row=>[row.playerId,row.fallenPlayerId,row.gold]),[['anna','erik',20],['anna','ida',20]]);
  assert.throws(()=>eliminationGoldAwards(terms({format:'FFA'}),ffa,[credit('erik'),credit('erik','ida')]),/conflicting/);
  const first=plan(1,awarded),corrected=eliminationGoldAwards(terms({format:'FFA'}),ffa,[credit('erik','ida'),credit('ida')]);
  const history=plan(2,corrected,first.revision,first.entries);
  assert.deepEqual(history.entries.filter(row=>row.fallenPlayerId==='erik').map(row=>[row.playerId,row.amount]).sort(),[['anna',-20],['ida',10]]);
});


test('a matching profile alone cannot label an unbound rating as part of the committed generation',()=>{
  const provenance={powerRatingAlgorithmVersion:'V1',powerRatingProfileId:'BUILTIN',powerRatingProfileVersion:1};
  const settledPlayer=(playerId,currentPowerRating)=>({playerId,...provenance,currentPowerRating,provisionalRating:false,powerRatingGames:5});
  const snapshots=[settledPlayer('anna',1000),settledPlayer('erik',1100)];
  const playerBindings=Object.fromEntries(snapshots.map(player=>[player.playerId,
    committedPowerRatingBinding(generation,player.playerId,player.currentPowerRating,player.powerRatingGames,player.provisionalRating)]));
  const prepare=(ratings,bindings)=>operationalWarmupTerms({eventId:'E1',matchId:'W1',pairingId:'P1',emperorId:null,
    ids:['anna','erik'],event:{eventEconomyBalance:makeBalance()},players:ratings,
    league:{powerRatingProjection:{...provenance,generation,playerBindings:bindings}},
  }).agreement.players[0];
  assert.equal(prepare(snapshots,playerBindings).tier,'PUNCHING_UP');
  const stale=[snapshots[0],settledPlayer('erik',1500)];
  assert.equal(prepare(stale,playerBindings).tier,'NEUTRAL');
  assert.equal(prepare(snapshots,undefined).tier,'NEUTRAL');
});


test('legacy Special Warmup entitlement suppresses only that Retainer’s competing awards until withdrawn',()=>{
  const balance=makeBalance();
  const agreement=quoteOrdinaryWarmup({
    eventId:'E1',matchId:'W1',pairingRevision:'FIRST',ratingGeneration:generation,emperorPlayerId:null,
    policy:balance.policy,players:players.slice(0,2),
  });
  const warmup=proposeOrdinaryWarmupAwards(agreement,{
    eventId:'E1',matchId:'W1',participants:['anna','erik'],winnerId:'anna',resultRevision:1,sourceHash:sourceRevision,
  });
  const main=mainBattleGoldAwards(terms(),authority());
  const desired=[...warmup,...main.service,...main.victories];
  const row={transactionType:'MATCH_REWARD',matchId:'Special',playerId:'anna',component:'MATCH_COMPLETION',amount:5};
  const warmupIds=new Set(['W1','Special']);
  const payable=excludeOverlappingLegacyWarmupGold(desired,[row],warmupIds);
  assert.deepEqual(payable.filter(item=>item.component==='WARMUP_COMPLETION').map(item=>item.playerId),['erik']);
  assert.ok(payable.includes(main.service.find(item=>item.playerId==='anna')));
  const first=plan(1,payable);
  const restored=excludeOverlappingLegacyWarmupGold(desired,[row,{...row,amount:-5}],warmupIds);
  assert.deepEqual(restored,desired);
  const correction=plan(2,restored,first.revision,first.entries);
  assert.deepEqual(correction.entries.map(entry=>[entry.playerId,entry.amount]).sort(),[['anna',10],['anna',30]]);
  assert.deepEqual(plan(2,restored,correction.revision,[...first.entries,...correction.entries]).entries,[]);
});

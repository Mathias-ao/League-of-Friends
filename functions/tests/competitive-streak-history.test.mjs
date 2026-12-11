import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCompetitiveStreakHistory as evaluate} from '../lib/integration/competitiveStreakHistory.js';
import {occurrenceSourceBinding,BATTLE_OCCURRENCE_VERSION} from '../lib/integration/battleOccurrence.js';
import {normalizeOutcome,winningPlayerIds} from '../lib/engines/resultEngine.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {quoteOrdinaryWarmup} from '../lib/engines/eventEconomy.js';
import {planEventGoldReconciliation} from '../lib/engines/eventGoldReconciliation.js';

function battle(id,index,winningIds,options={}){
  const {main=false,team=false,seasonId='season',revision=1,normalized=team}=options;
  const ids=team?['a','mate','b','peer']:['a','b'];
  const players=ids.map((playerId,i)=>({playerId,team:i<(team?2:1)?1:2}));
  const format=team?'TWO_V_TWO':'ONE_V_ONE';
  const outcome=normalized?normalizeOutcome(format,players,{winnerTeam:players.find(p=>p.playerId===winningIds[0]).team}):
    {type:'PLAYER_WIN',winnerPlayerId:winningIds[0]};
  const result={...outcome,source:'RECORDING_VERIFIED',sourceGameId:'G1',revision,
    winningPlayerIds:winningPlayerIds(outcome,players),losingPlayerIds:ids.filter(p=>!winningIds.includes(p))};
  const sourceHash=String(index+1).padStart(64,'0');
  const match={eventId:'event-'+id,seasonId,format:team?'TWO_V_TWO':'ONE_V_ONE',participants:players,status:'COMPLETED',
    scoringSnapshot:{rules:{act:main?'MAIN':'WARMUP'}},matchNumber:main?1:0,sourceMatchPlanId:main?'plan':null,
    seriesRule:{maxGames:1,gamesRequiredToWin:1},canonicalResult:result};
  const event={seasonId,approvedMatchPlanId:main?'plan':null,matchPlanStatus:main?'APPROVED':null,
    officialMatchIds:main?[id]:[],warmupMatchIds:main?[]:[id]};
  const game={players,gameNumber:1,status:'COMPLETED',canonicalResult:result,activeReplayStatisticsId:sourceHash,
    recordingResultBinding:{sourceHash}};
  const row={battleId:id,match,event,planId:main?'plan':null,plan:main?{status:'APPROVED',officialMatchIds:[id],matches:[{}]}:null,
    games:[{gameId:'G1',game,source:{sourceHash,gameGuid:id,mappingDigest:'mapping',provenanceDigest:'a'.repeat(64),publicationAtMs:100000}}]};
  const sourceBinding=occurrenceSourceBinding(row);
  assert.ok(sourceBinding);
  row.occurrence={version:BATTLE_OCCURRENCE_VERSION,battleId:id,status:'APPROVED',sourceBinding,revision,bounds:[
    {gameId:'G1',notBeforeMs:100*index+1,notAfterMs:100*index+40}],precedes:[],proof:{kind:'ADMIN_REVIEWED'}};
  return row;
}
const player=(result,id)=>result.players.find(row=>row.playerId===id);
const terms=b=>quoteOrdinaryWarmup({eventId:b.match.eventId,matchId:b.battleId,pairingRevision:'frozen',
  ratingGeneration:'b'.repeat(64),emperorPlayerId:null,players:['a','b'].map(playerId=>({playerId,rating:null})),
  policy:loadEventEconomyBalance().policy});

test('team and solo Main/Warmup count individually while FFA and diplomacy do not interrupt',()=>{
  const warmup=battle('warmup',1,['a'],{normalized:true});
  warmup.match.paidHandicap={beneficiary:'a'};
  const main=battle('main',2,['a','mate'],{main:true,team:true});
  const mercenary=battle('mercenary',3,['a'],{main:false});
  mercenary.match.mercenary=true;
  const ffa=battle('ffa',4,['b']);
  ffa.match.format='FFA';
  const diplomacy=battle('diplomacy',5,['b']);
  diplomacy.match.format='FFA';
  diplomacy.match.gameConfigSnapshot={diplomacyEnabled:true};
  const breaker=battle('breaker',6,['b'],{normalized:true});
  const rows=[breaker,diplomacy,ffa,mercenary,main,warmup];
  const result=evaluate({battles:rows,coverage:'COMPLETE',ordinaryWarmupTerms:new Map([['breaker',terms(breaker)]])});
  assert.equal(player(result,'a').current,null);
  assert.equal(player(result,'a').breaks[0].run.count,3);
  assert.equal(player(result,'mate').current.count,1);
  assert.deepEqual(result.proposedGold.map(row=>[row.playerId,row.gold]),[['b',10]]);
  assert.deepEqual(evaluate({battles:rows.toReversed(),coverage:'COMPLETE',
    ordinaryWarmupTerms:new Map([['breaker',terms(breaker)]])}),result);
});

test('team and Main results end individual streaks without proposing their unresolved payout',()=>{
  const prior=[1,2,3].map(i=>battle('win'+i,i,['a','mate'],{team:true}));
  for(const breaker of [battle('team',4,['b','peer'],{team:true}),battle('main',4,['b'],{main:true})]){
    const result=evaluate({battles:[...prior,breaker],coverage:'COMPLETE'});
    assert.equal(player(result,'a').breaks[0].run.count,3);
    assert.deepEqual(player(result,'a').breaks[0].winningPlayerIds,breaker.match.canonicalResult.winningPlayerIds);
    assert.deepEqual(result.proposedGold,[]);
  }
});

test('stale or unresolved evidence prevents proposed Gold and correction retires earned terms exactly once',()=>{
  const before=[1,2,3].map(i=>battle('win'+i,i,['a']));
  const breaker=battle('breaker',4,['b']);
  const collect=(rows,coverage='COMPLETE')=>evaluate({battles:[...rows,breaker],coverage,
    ordinaryWarmupTerms:new Map([['breaker',terms(breaker)]])});
  const first=collect(before);
  const scope={scopeId:breaker.match.eventId,legacyWarmupEntitlement:'ABSENT'};
  const earned=planEventGoldReconciliation({...scope,sourceRevision:1,previous:null,committed:[],desired:first.proposedGold});
  const stale=structuredClone(before);
  stale[1].games[0].source=null;
  assert.equal(player(collect(stale),'a').reason,'CHRONOLOGY');
  assert.deepEqual(collect(stale).proposedGold,[]);
  assert.deepEqual(collect(before,'PENDING').proposedGold,[]);
  const corrected=[before[0],battle('win2',2,['b'],{revision:2}),before[2]];
  const retired=planEventGoldReconciliation({...scope,sourceRevision:2,previous:earned.revision,committed:earned.entries,
    desired:collect(corrected).proposedGold});
  assert.deepEqual(retired.entries.map(row=>row.amount),[-10]);
  assert.deepEqual(planEventGoldReconciliation({...scope,sourceRevision:2,previous:retired.revision,
    committed:[...earned.entries,...retired.entries],desired:[]}).entries,[]);
  assert.equal(player(collect([...before,battle('other-season',5,['a'],{seasonId:'later'})]),'a').breaks[0].run.count,3);
});


const edge=target=>({battleId:target.battleId,sourceBinding:target.occurrence.sourceBinding,revision:target.occurrence.revision});
function ffaWitness(id,index){
  const row=battle(id,index,['b'],{main:true});
  row.match.format='FFA';
  row.occurrence.sourceBinding=occurrenceSourceBinding(row);
  return row;
}
const shareBounds=(...rows)=>{
  for(const row of rows)row.occurrence.bounds=[{gameId:'G1',notBeforeMs:100,notAfterMs:140}];
};

test('excluded FFA can prove precedence without supplying a streak result',()=>{
  const first=battle('first',1,['a']),ffa=ffaWitness('ffa',2),second=battle('second',3,['a']);
  shareBounds(first,ffa,second);
  first.occurrence.precedes=[edge(ffa)];
  ffa.occurrence.precedes=[edge(second)];
  const result=evaluate({battles:[second,ffa,first],coverage:'COMPLETE'});
  assert.equal(player(result,'a').current.count,2);
  assert.deepEqual(player(result,'a').breaks,[]);
});

test('excluded FFA cannot hide a relevant canonical cycle or invalidate an unrelated one',()=>{
  const prior=[1,2,3].map(i=>battle('win'+i,i,['a'],{normalized:true}));
  const breaker=battle('breaker',4,['b'],{normalized:true});
  const ffa=ffaWitness('ffa',5);
  shareBounds(prior[0],ffa);
  prior[0].occurrence.precedes=[edge(ffa)];
  ffa.occurrence.precedes=[edge(prior[0])];
  const input={battles:[...prior,breaker,ffa],coverage:'COMPLETE',ordinaryWarmupTerms:new Map([['breaker',terms(breaker)]])};
  assert.equal(player(evaluate(input),'a').reason,'CHRONOLOGY');
  assert.deepEqual(evaluate(input).proposedGold,[]);
  prior[0].occurrence.precedes=[];
  const other=ffaWitness('unrelated-ffa',6);
  shareBounds(ffa,other);
  ffa.occurrence.precedes=[edge(other)];
  other.occurrence.precedes=[edge(ffa)];
  const resolved=evaluate({...input,battles:[...input.battles,other]});
  assert.equal(player(resolved,'a').breaks[0].run.count,3);
  assert.equal(resolved.proposedGold[0].gold,10);
});

function warRoomBattle(id,index,winningIds){
  const row=battle(id,index,winningIds);
  Object.assign(row.match,{eventId:null,warRoomContractId:'DUEL_'+id,scoringSnapshot:{rules:{}}});
  row.event=null;
  row.contract={matchId:id,issuerPlayerId:'a',opponentPlayerId:'b'};
  row.occurrence.sourceBinding=occurrenceSourceBinding(row);
  return row;
}

test('a proven War Room Battle extends and breaks streaks without an Event or a bounty',()=>{
  const battles=[battle('one',1,['a']),warRoomBattle('two',2,['a']),warRoomBattle('three',3,['b'])];
  const result=evaluate({battles,coverage:'COMPLETE'});
  const loser=player(result,'a');
  assert.deepEqual([loser.status,loser.current,loser.breaks.length,loser.breaks[0].run.count,loser.breaks[0].eventId],
    ['VERIFIED',null,1,2,null]);
  assert.equal(player(result,'b').current.count,1);
  assert.deepEqual(result.proposedGold,[]);
});

test('a War Room Battle without proof or with another contract is Pending; a corrected result needs new proof',()=>{
  const unproven=warRoomBattle('two',2,['a']);
  unproven.occurrence=null;
  const waiting=run=>[run.current,run.unprovenBattleIds];
  assert.deepEqual(waiting(player(evaluate({battles:[unproven],coverage:'COMPLETE'}),'a')),[null,['two']]);
  const foreign=warRoomBattle('two',2,['a']);
  foreign.contract={...foreign.contract,matchId:'other'};
  assert.equal(occurrenceSourceBinding(foreign),null);
  const corrected=warRoomBattle('two',2,['a']);
  corrected.match.canonicalResult.revision=2;
  assert.deepEqual(waiting(player(evaluate({battles:[corrected],coverage:'COMPLETE'}),'a')),[null,['two']]);
});

test('a later War Room Battle, unplayed or unproven, leaves earned breaks and their Gold in place',()=>{
  const history=[battle('one',1,['a']),battle('two',2,['a']),battle('three',3,['b'])];
  const before=player(evaluate({battles:history,coverage:'COMPLETE'}),'a').breaks;
  const duel=warRoomBattle('four',4,['b']);
  duel.occurrence=null;
  duel.match.createdAt={toMillis:()=>1000};
  for(const status of ['READY','COMPLETED']){
    duel.match.status=status;
    assert.deepEqual(player(evaluate({battles:[...history,duel],coverage:'COMPLETE'}),'a').breaks,before);
  }
  assert.equal(before.length,1);
  // Arranged before the break ended, it may have broken the run first: nothing is claimed.
  duel.match.createdAt={toMillis:()=>1};
  assert.deepEqual(player(evaluate({battles:[...history,duel],coverage:'COMPLETE'}),'a').breaks,[]);
});

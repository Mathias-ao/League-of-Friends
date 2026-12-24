import assert from 'node:assert/strict';
import test from 'node:test';
import {EVENT_ECONOMY_CONTRACT, priceCanonicalStreakBreak, proposeOrdinaryWarmupAwards, quoteOrdinaryWarmup} from '../lib/engines/eventEconomy.js';
import {loadEventEconomyBalance, prepareEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {mainBattleGoldTerms, mainBattleGoldAwards, multiplayerWarmupAwards, eliminationGoldAwards, placementGoldAwards, placementGoldPending, placementGoldPolicy, verifiedGoldPlaces} from '../lib/engines/operationalEventGold.js';
import {committedPowerRatingBinding} from '../lib/engines/powerRatingBinding.js';
import {excludeOverlappingLegacyWarmupGold,operationalWarmupTerms} from '../lib/services/operationalEventGold.js';
import {finalEvent1} from './support/final-event-1.mjs';
import {computeMatchRewards} from '../lib/engines/rewardEngine.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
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
    [['WARMUP_VICTORY', 40]]);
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

const free=players.map(({playerId})=>({playerId,team:null}));
const teams=players.map(({playerId},index)=>({playerId,team:index%2+1}));
const warmup=(balance,format,winnerIds,roster=free,revision=sourceRevision)=>multiplayerWarmupAwards(terms({balance,format}),
  authority({format,winnerIds,sourceRevision:revision}),roster);
const paid=awards=>Object.fromEntries(players.map(({playerId})=>[playerId,
  awards.filter(row=>row.playerId===playerId).map(row=>row.gold)]));

test('a sole FFA Warmup winner earns the larger bounty; shared, team and FINAL_EVENT_1 victories keep theirs',()=>{
  const next=loadEventEconomyBalance(),old=finalEvent1();
  for(const format of ['FFA','FFA_DIPLOMACY']){
    assert.deepEqual(paid(warmup(next,format,['anna'])),{anna:[10,40],erik:[5],ida:[5],freja:[5]});
    assert.deepEqual(paid(warmup(old,format,['anna'])),{anna:[10,20],erik:[5],ida:[5],freja:[5]});
    for(const balance of [next,old]){
      assert.deepEqual(paid(warmup(balance,format,['anna','ida'])),{anna:[10,20],erik:[5],ida:[10,20],freja:[5]});
      assert.deepEqual(paid(warmup(balance,format,['anna','ida','freja'])),{anna:[10,20],erik:[5],ida:[10,20],freja:[10,20]});
    }
  }
  // Erik is the Emperor, so his defeated opponents' team also earns the Imperial reward.
  for(const balance of [next,old])
    assert.deepEqual(paid(warmup(balance,'TWO_V_TWO',['anna','ida'],teams)),{anna:[10,20,10],erik:[5],ida:[10,20,10],freja:[5]});
  // One player against a team wins alone, but not in an FFA.
  const lone=players.map(({playerId})=>({playerId,team:playerId==='anna'?1:2}));
  assert.deepEqual(paid(warmup(next,'ASYMMETRIC_TEAM',['anna'],lone)).anna,[10,20,10]);
});

test('corrections between one and several FFA winners, withdrawal and restoration settle by signed difference',()=>{
  const net=rows=>Object.fromEntries(players.map(({playerId})=>[playerId,
    rows.filter(row=>row.playerId===playerId).reduce((sum,row)=>sum+row.amount,0)]));
  for(const [balance,sole] of [[loadEventEconomyBalance(),50],[finalEvent1(),30]])for(const format of ['FFA','FFA_DIPLOMACY']){
    const steps=[[['anna'],{anna:sole,erik:5,ida:5,freja:5}],[['anna','ida'],{anna:30,erik:5,ida:30,freja:5}],
      [['ida'],{anna:5,erik:5,ida:sole,freja:5}],[null,{anna:0,erik:0,ida:0,freja:0}],[['ida'],{anna:5,erik:5,ida:sole,freja:5}]];
    let previous=null,history=[];
    for(const [index,[winnerIds,expected]] of steps.entries()){
      const desired=winnerIds?warmup(balance,format,winnerIds,free,String(index+1).repeat(64)):[];
      const next=plan(index+1,desired,previous,history);
      history=[...history,...next.entries];previous=next.revision;
      assert.deepEqual(net(history),expected);
      assert.deepEqual(plan(index+1,desired,previous,history).entries,[],'a repeated delivery adds nothing');
    }
    const reduced=history.find(row=>row.sourceVersion===2&&row.playerId==='anna'&&row.component==='WARMUP_VICTORY');
    assert.equal(reduced?.amount,sole===50?-20:undefined);
  }
});

test('eliminations and the FFA Imperial bounty are added to the sole victory; 1v1 and streak pay are unchanged',()=>{
  const next=loadEventEconomyBalance(),old=finalEvent1();
  const all=(balance)=>{
    const won=authority({format:'FFA',winnerIds:['anna'],reckoningRevision:'c'.repeat(64)});
    const credits=['erik','ida'].map(fallenPlayerId=>({matchId:'B1',fallenPlayerId,eliminatorPlayerId:'anna',
      authorityRevision:won.reckoningRevision,evidenceId:'d'.repeat(64)}));
    return [...warmup(balance,'FFA',['anna']),...eliminationGoldAwards(terms({balance,format:'FFA'}),won,credits)]
      .filter(row=>row.playerId==='anna').map(row=>[row.component,row.gold]);
  };
  const extra=[['FFA_ELIMINATION',20],['FFA_IMPERIAL',40],['FFA_ELIMINATION',20]];
  assert.deepEqual(all(next),[['WARMUP_COMPLETION',10],['WARMUP_VICTORY',40],...extra]);
  assert.deepEqual(all(old),[['WARMUP_COMPLETION',10],['WARMUP_VICTORY',20],...extra]);

  const amounts=rows=>rows.map(row=>[row.playerId,row.component,row.gold]);
  const duel=(balance,rival,winnerId)=>amounts(proposeOrdinaryWarmupAwards(quoteOrdinaryWarmup({eventId:'E1',matchId:'W1',
    pairingRevision:'P1',ratingGeneration:generation,emperorPlayerId:'erik',policy:balance.policy,players:[players[0],rival]}),
    {eventId:'E1',matchId:'W1',participants:['anna',rival.playerId],winnerId,sourceHash:sourceRevision,resultRevision:1}));
  for(const rival of players.slice(1))for(const winnerId of ['anna',rival.playerId])
    assert.deepEqual(duel(next,rival,winnerId),duel(old,rival,winnerId));
  assert.deepEqual(duel(next,players[1],'anna').slice(0,3).map(row=>row[2]),[10,30,10]);
  const streak=(balance,count)=>priceCanonicalStreakBreak({eventId:'E1',matchId:'W1',defeatedPlayerId:'erik',winningPlayerIds:['anna'],
    run:{first:'W0',count,evidence:generation},breakingEvidence:generation,policy:balance.policy}).map(row=>row.gold);
  assert.deepEqual([2,3,5,7].map(count=>streak(next,count)),[[],[10],[20],[30]]);
  assert.deepEqual([2,3,5,7].map(count=>streak(old,count)),[[],[10],[20],[30]]);
});

test('a sole Main Event FFA winner earns the larger reward; shared, 1v1, team and FINAL_EVENT_1 victories keep theirs',()=>{
  const next=loadEventEconomyBalance(),old=finalEvent1();
  const main=(balance,format,winnerIds,people=players,revision=sourceRevision)=>{
    const ids=people.map(player=>player.playerId);
    return mainBattleGoldAwards(terms({balance,format,players:people}),
      authority({format,winnerIds,rosterIds:ids,genuineParticipants:ids,sourceRevision:revision}));
  };
  const won=(...args)=>main(...args).victories.map(row=>[row.playerId,row.component.replace('MAIN_',''),row.gold]);
  for(const format of ['FFA','FFA_DIPLOMACY']){
    assert.deepEqual(won(next,format,['anna']),[['anna','VICTORY',70]]);
    assert.deepEqual(won(old,format,['anna']),[['anna','VICTORY',50]]);
    for(const balance of [next,old])
      assert.deepEqual(won(balance,format,['anna','ida']),[['anna','VICTORY',50],['ida','VICTORY',50]]);
  }
  for(const balance of [next,old]){
    assert.deepEqual(won(balance,'ONE_V_ONE',['anna'],players.slice(0,2)),[['anna','VICTORY',50],['anna','IMPERIAL_VICTORY',10]]);
    assert.deepEqual(won(balance,'TWO_V_TWO',['anna','ida']),
      ['anna','ida'].flatMap(id=>[[id,'VICTORY',50],[id,'IMPERIAL_VICTORY',10]]));
    assert.deepEqual(won(balance,'ASYMMETRIC_TEAM',['anna']),[['anna','VICTORY',50],['anna','IMPERIAL_VICTORY',10]]);
    assert.ok(main(balance,'FFA',['anna']).service.every(row=>row.gold===20));
  }
  const everything=(balance,winnerIds,revision)=>{const {service,victories}=main(balance,'FFA_DIPLOMACY',winnerIds,players,revision);return [...service,...victories];};
  for(const [balance,step] of [[next,20],[old,0]]){
    const first=plan(1,everything(balance,['anna'],'1'.repeat(64)));
    const shared=plan(2,everything(balance,['anna','ida'],'2'.repeat(64)),first.revision,first.entries);
    const history=[...first.entries,...shared.entries];
    assert.deepEqual(shared.entries.map(row=>[row.playerId,row.amount]).sort(),[...(step?[['anna',-step]]:[]),['ida',50]]);
    const back=plan(3,everything(balance,['anna'],'3'.repeat(64)),shared.revision,history);
    assert.deepEqual(back.entries.map(row=>[row.playerId,row.amount]).sort(),[...(step?[['anna',step]]:[]),['ida',-50]]);
    const withdrawn=plan(4,[],back.revision,[...history,...back.entries]);
    assert.equal([...history,...back.entries,...withdrawn.entries].reduce((sum,row)=>sum+row.amount,0),0);
  }
});

const crowd=count=>Array.from({length:count},(_,index)=>({playerId:'p'+(index+1),rating:null}));
const ordered=ranks=>({modelVersion:'AOF_FFA_PLACEMENTS_V2',qualification:'VERIFIED',policy:'ELIMINATION_ORDER',
  sourceStatisticsId:sourceRevision,replaySha256:sourceRevision,resultRevision:1,players:ranks.map((rank,index)=>({playerId:'p'+(index+1),...(rank>3?{state:'NO_PLACE'}:{state:'VERIFIED',place:rank})}))});
const bound=ids=>({policy:'ELIMINATION_ORDER',sourceStatisticsId:sourceRevision,replaySha256:sourceRevision,resultRevision:1,
  rosterIds:ids,winnerIds:['p1']});
const proven=ranks=>verifiedGoldPlaces(ordered(ranks),bound(ranks.map((_,index)=>'p'+(index+1)))).places;
const places=(balance,act,ranks,format='FFA')=>{
  const people=crowd(ranks.length),ids=people.map(player=>player.playerId);
  return placementGoldAwards(terms({balance,format,players:people,emperorPlayerId:null}),
    authority({format,winnerIds:['p1'],rosterIds:ids,genuineParticipants:ids}),act,proven(ranks));
};

test('verified FFA places pay by number of starters, and tied players share occupied places in whole Gold',()=>{
  const balance=loadEventEconomyBalance();
  for(const [ranks,warmup,main] of [
    [[1,2],{},{}],
    [[1,2,3],{p2:20},{p2:35}],
    [[1,2,3,4],{p2:20},{p2:35}],
    [[1,2,3,4,5],{p2:20,p3:10},{p2:35,p3:15}],
    [[1,2,3,4,5,6,7,8],{p2:20,p3:10},{p2:35,p3:15}],
    // Third place pays nothing with three starters, so the tied pair shares second place alone.
    [[1,2,2],{p2:10,p3:10},{p2:17,p3:17}],
    [[1,2,2,4,5],{p2:15,p3:15},{p2:25,p3:25}],
    [[1,2,2,2,5],{p2:10,p3:10,p4:10},{p2:16,p3:16,p4:16}],
    [[1,2,3,3,5],{p2:20,p3:5,p4:5},{p2:35,p3:7,p4:7}],
  ])for(const [act,expected] of [['WARMUP',warmup],['MAIN',main]]){
    const awards=places(balance,act,ranks);
    assert.deepEqual(Object.fromEntries(awards.map(row=>[row.playerId,row.gold])),expected,act+' '+ranks);
    assert.ok(awards.every(row=>row.component===act+'_PLACEMENT'&&row.matchId==='B1'));
  }
});

test('places pay nothing without verified evidence, in diplomacy, in teams or under FINAL_EVENT_1',()=>{
  const balance=loadEventEconomyBalance(),people=crowd(5),ids=people.map(player=>player.playerId);
  const agreed=terms({balance,format:'FFA',players:people,emperorPlayerId:null});
  assert.deepEqual(placementGoldAwards(agreed,authority({format:'FFA',winnerIds:['p1'],rosterIds:ids}),'MAIN',[]),[]);
  for(const act of ['WARMUP','MAIN']){
    assert.deepEqual(places(finalEvent1(),act,[1,2,3,4,5]),[]);
    assert.deepEqual(places(balance,act,[1,2,3,4,5],'FFA_DIPLOMACY'),[]);
    assert.deepEqual(places(balance,act,[1,2,3,4],'TWO_V_TWO'),[]);
  }
  const complete=ordered([1,2,3,4,5]);
  assert.deepEqual(verifiedGoldPlaces(complete,bound(ids)).places.map(row=>[row.place,...row.playerIds]),[[2,'p2'],[3,'p3']]);
  for(const [value,binding] of [[null,bound(ids)],[ordered([1,2,3]),bound(ids)],[complete,{...bound(ids),policy:'NONE'}],
    [complete,{...bound(ids),resultRevision:2}],[complete,{...bound(ids),winnerIds:['p2']}],[complete,{...bound(ids),replaySha256:generation}],
    [complete,{...bound(ids),winnerIds:['p1','p2']}],[{...complete,qualification:'PENDING'},bound(ids)]])
    assert.deepEqual(verifiedGoldPlaces(value,binding),{noPlaces:false,places:[]});
  // Won by Wonder, relics or King of the Hill: proven to have no places, but only for this result and recording.
  const special={...complete,players:complete.players.map((row,index)=>index?{playerId:row.playerId,state:'NO_PLACE'}:row)};
  assert.deepEqual(verifiedGoldPlaces(special,bound(ids)),{noPlaces:true,places:[],evidence:special});
  for(const change of [{resultRevision:2},{replaySha256:generation},{sourceStatisticsId:generation},{policy:'NONE'}])
    assert.equal(verifiedGoldPlaces(special,{...bound(ids),...change}).noPlaces,false);

  const match=(act,extra={},rules={})=>({format:'FFA',scoringSnapshot:{rules:{act,diplomacyEnabled:false,
    placementPolicy:act==='MAIN'?'ELIMINATION_ORDER':'NONE',...rules}},
    gameConfigSnapshot:{diplomacyEnabled:false,victory:{conquest:true,wonder:false,relic:false,customRuleCode:null}},...extra});
  assert.equal(placementGoldPolicy(match('MAIN')),'ELIMINATION_ORDER');
  assert.equal(placementGoldPolicy(match('MAIN',{},{placementPolicy:'OBJECTIVE_RANK'})),'OBJECTIVE_RANK');
  assert.equal(placementGoldPolicy(match('WARMUP')),'ELIMINATION_ORDER');
  for(const act of ['MAIN','WARMUP']){
    assert.equal(placementGoldPolicy(match(act,{format:'TWO_V_TWO'})),'NONE');
    assert.equal(placementGoldPolicy(match(act,{},{diplomacyEnabled:true,placementPolicy:'NONE'})),'NONE');
    assert.equal(placementGoldPolicy(match(act,{gameConfigSnapshot:{diplomacyEnabled:true,victory:{conquest:true}}})),'NONE');
  }
  const rules=(victory,extra={})=>placementGoldPolicy(match('WARMUP',{gameConfigSnapshot:{diplomacyEnabled:false,
    victory:{conquest:true,wonder:false,relic:false,customRuleCode:null,...victory}},...extra}));
  assert.equal(rules({wonder:true,relic:true}),'ELIMINATION_ORDER','the Standard victory has places');
  assert.equal(rules({conquest:false,wonder:true}),'NONE');
  assert.equal(rules({customRuleCode:'ONAGER_ROYALE'}),'NONE');
  for(const placementPolicy of ['ELIMINATION_ORDER','OBJECTIVE_RANK'])
    assert.equal(placementGoldPolicy(match('MAIN',{gameConfigSnapshot:{diplomacyEnabled:false,
      victory:{conquest:true,wonder:false,relic:false,customRuleCode:'ONAGER_ROYALE'}}},{placementPolicy})),'NONE','a custom rule has no places in the Main Event either');
  assert.equal(rules({},{warmupChallenge:{mode:'SPECIAL'}}),'NONE');

  // A Standard Warmup decided by conquest proves its order; one ended by a Wonder or relics has no places.
  const standard={...match('WARMUP',{gameConfigSnapshot:{diplomacyEnabled:false,victory:{conquest:true,wonder:true,relic:true,customRuleCode:null}}}),
    eventEconomyTerms:{kind:'MULTIPLAYER_WARMUP',agreement:agreed}};
  const won=authority({format:'FFA',winnerIds:['p1'],rosterIds:ids,genuineParticipants:ids});
  for(const [evidence,paid,waits] of [[complete,[['p2',20],['p3',10]],false],[null,[],true],[special,[],false]]){
    const found=verifiedGoldPlaces(evidence,{...bound(ids),policy:placementGoldPolicy(standard)});
    assert.deepEqual(placementGoldAwards(agreed,won,'WARMUP',found.places).map(row=>[row.playerId,row.gold]),paid);
    assert.equal(placementGoldPending(standard,'p2',{...won,finish:found}),waits);
  }

  const pending=(policy,player,extra={})=>placementGoldPending({...match('MAIN'),eventEconomyTerms:{kind:'MAIN_BATTLE',agreement:{balance:policy}}},player,
    {winnerIds:['p1'],rosterIds:ids,finish:{noPlaces:false,places:[]},...extra});
  assert.equal(pending(balance,'p4'),true);
  assert.equal(pending(balance,'p1'),false,'the winner waits for no place');
  assert.equal(pending(balance,'outsider'),false);
  assert.equal(pending(balance,'p2',{finish:{noPlaces:false,places:proven([1,2,3,4,5])}}),false);
  assert.equal(pending(balance,'p2',{rosterIds:['p1','p2']}),false,'two starters have no paid place');
  assert.equal(pending(finalEvent1(),'p2'),false);
  // The evidence settles who can still reach a paid place.
  const wait=rows=>rows.map((_,index)=>'p'+(index+1)).filter(id=>pending(balance,id,{rosterIds:rows.map((_,index)=>'p'+(index+1)),
    finish:{noPlaces:false,places:[],evidence:{players:rows.map((row,index)=>({playerId:'p'+(index+1),...row}))}}}));
  const at=place=>({state:'VERIFIED',place}),open=bestPlace=>({state:'PENDING',bestPlace,reason:'doubt'}),none={state:'NO_PLACE'};
  assert.deepEqual(wait([at(1),at(2),open(3),open(3),none]),['p3','p4']);
  assert.deepEqual(wait([at(1),at(2),open(3),open(3)]),[],'third place pays nothing with four starters');
  assert.deepEqual(wait([at(1),none,none,none,none]),[],'a special victory leaves no places to wait for');
});

test('the lone-winner amounts need three official starters; two players in an FFA earn the ordinary victory',()=>{
  const next=loadEventEconomyBalance(),old=finalEvent1();
  for(const format of ['FFA','FFA_DIPLOMACY'])for(const [balance,count,warm,main] of [[next,2,20,50],[next,3,40,70],[old,2,20,50],[old,3,20,50]]){
    const people=crowd(count),ids=people.map(player=>player.playerId);
    const agreed=terms({balance,format,players:people,emperorPlayerId:null});
    const won=authority({format,winnerIds:['p1'],rosterIds:ids,genuineParticipants:ids});
    const victory=(rows,component)=>rows.filter(row=>row.component===component).map(row=>[row.playerId,row.gold]);
    assert.deepEqual(victory(multiplayerWarmupAwards(agreed,won,ids.map(playerId=>({playerId,team:null}))),'WARMUP_VICTORY'),[['p1',warm]]);
    assert.deepEqual(victory(mainBattleGoldAwards(agreed,won).victories,'MAIN_VICTORY'),[['p1',main]]);
  }
});

test('each place is paid on its own while another is still Pending, and later proof adds only the new place',()=>{
  const balance=loadEventEconomyBalance(),people=crowd(5),ids=people.map(player=>player.playerId);
  const agreed=terms({balance,format:'FFA',players:people,emperorPlayerId:null});
  const won=authority({format:'FFA',winnerIds:['p1'],rosterIds:ids,genuineParticipants:ids});
  const second={place:2,playerIds:['p2']},third={place:3,playerIds:['p3']},tied={place:2,playerIds:['p2','p3']};
  const match={format:'FFA',scoringSnapshot:{rules:{act:'MAIN',diplomacyEnabled:false,placementPolicy:'ELIMINATION_ORDER'}},
    eventEconomyTerms:{kind:'MAIN_BATTLE',agreement:agreed}};
  const waiting=proof=>ids.filter(id=>placementGoldPending(match,id,{...won,finish:{noPlaces:false,places:proof}}));
  const gold=(act,proof)=>placementGoldAwards(agreed,won,act,proof).map(row=>[row.playerId,row.gold]);
  assert.deepEqual([gold('MAIN',[second]),gold('WARMUP',[second])],[[['p2',35]],[['p2',20]]]);
  assert.deepEqual([gold('MAIN',[third]),gold('WARMUP',[third])],[[['p3',15]],[['p3',10]]]);
  assert.deepEqual(waiting([]),['p2','p3','p4','p5']);
  assert.deepEqual(waiting([second]),['p3','p4','p5']);
  assert.deepEqual(waiting([third]),['p2','p4','p5']);
  assert.deepEqual(waiting([second,third]),[]);
  assert.deepEqual(waiting([tied]),[],'a tie for second occupies both paid places');
  const first=plan(1,placementGoldAwards(agreed,won,'MAIN',[second]));
  const later=plan(2,placementGoldAwards(agreed,won,'MAIN',[second,third]),first.revision,first.entries);
  assert.deepEqual(later.entries.map(row=>[row.playerId,row.amount]),[['p3',15]]);
  const lost=plan(3,placementGoldAwards(agreed,won,'MAIN',[third]),later.revision,[...first.entries,...later.entries]);
  assert.deepEqual(lost.entries.map(row=>[row.playerId,row.amount]),[['p2',-35]]);
});

test('Season Points still have no places in Warmups, even when a finishing order is verified',()=>{
  const ids=['p1','p2','p3','p4','p5'];
  const rewards=computeMatchRewards({format:'FFA',mutualWarmup:true,participants:ids.map((playerId,index)=>({playerId,slot:index+1,team:null})),
    canonicalResult:{revision:1,winningPlayerIds:['p1']},context:{affectsLeaguePoints:true},placementEvidence:ordered([1,2,3,4,5]),
    placementSourceBinding:{sourceStatisticsId:sourceRevision,replaySha256:sourceRevision,rosterIds:ids,resultRevision:1,policy:'NONE',winnerIds:['p1']},
    scoringSnapshot:seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V2',act:'WARMUP',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null})});
  assert.ok(rewards.every(row=>row.leaguePoints.placement===0&&row.placementState==='NOT_APPLICABLE'));
});

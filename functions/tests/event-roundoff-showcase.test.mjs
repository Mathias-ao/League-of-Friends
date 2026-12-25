import {standard as played} from './support/game-conditions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectBattleShowcase as battle,selectEventShowcase as event,EVENT_SHOWCASE_CATALOGUE,EVENT_SHOWCASE_METRICS} from '../lib/engines/eventRoundoffShowcase.js';
import {recordsBrokenByEvent} from '../lib/engines/competitiveRecords.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {EXPERIENCE_VERSION} from '../lib/engines/statisticsExperience.js';

const min=60_000,{bars,timeBars}=RECOGNITION.commendations;
/** The owner has not set the share of proven Villagers. Two Commendations wait for it. */
const decided={...RECOGNITION,shared:{...RECOGNITION.shared,provenVillagerShare:.9}};
const selectEventShowcase=(input,balance=RECOGNITION)=>event(input,balance);
const selectBattleShowcase=(input,balance=RECOGNITION)=>battle(input,balance);
const ids=[...EVENT_SHOWCASE_METRICS.map(r=>r.id),'greatBattles'];
/** Synthetic Event: a 4v4 Main of 60 minutes and four 1v1 Warmups of 30, so a player's rate is their total divided by three. */
function fixture(){
  let serial=0;
  const participants=Array.from({length:8},(_,i)=>({playerId:`p${i}`,team:i<4?1:2}));
  const main={matchId:'M1',eventId:'E1',format:'FOUR_V_FOUR',status:'COMPLETED',scoringAct:'MAIN',acceptedGameIds:['G1'],participants,result:{revision:2,winningPlayerIds:['p0','p1','p2','p3']}};
  const warmups=Array.from({length:4},(_,i)=>({matchId:`W${i}`,eventId:'E1',format:'ONE_V_ONE',status:'COMPLETED',scoringAct:'WARMUP',acceptedGameIds:['G1'],participants:participants.slice(i*2,i*2+2).map((p,j)=>({...p,team:j+1})),result:{revision:1,winningPlayerIds:[`p${i*2}`]}}));
  const game=m=>({gameConditions:played(m.participants.length),version:EXPERIENCE_VERSION,matchId:m.matchId,gameId:'G1',seasonId:'S1',eventId:'E1',format:m.format,contextKey:`${m.format} standard`,orderAtMs:Date.parse(m.scoringAct==='MAIN'?'2026-10-24':'2026-10-17'),revision:3,sourceHash:(++serial).toString(16).padStart(64,'0'),eligible:true,exclusionReason:null,affectsSeason:true,affectsLifetime:true,durationMs:(m.scoringAct==='MAIN'?60:30)*min,evidenceTruncated:false,
    players:m.participants.map(p=>({...p,values:Object.fromEntries(ids.map(id=>[id,['castle','imperial'].includes(id)?null:0])),models:Object.fromEntries(ids.map(id=>[id,'QUALIFIED_TEST_V1'])),responseTimes:[],unavailable:{},
      commendationFacts:{farmSites:0,castlesAtMs:[],startingTownCenters:1,townCentersAtMs:[],tributeToAllies:0,provenVillagersBy20:200,discipline:{share:1,proven:1}}}))});
  return {eventId:'E1',matches:[main,...warmups],games:[main,...warmups].map(game)};
}
const player=(i,match,id)=>i.games.find(g=>g.matchId===match).players.find(p=>p.playerId===id);
const early=n=>n===null?null:Array.from({length:n},(_,i)=>i*1000);
function put(p,metric,value){
  const facts=p.commendationFacts;p.values[metric]=value;
  if(metric==='farmsPlaced')facts.farmSites=value;
  if(metric==='castles')facts.castlesAtMs=early(value);
  if(metric==='townCenters')facts.townCentersAtMs=early(value-facts.startingTownCenters);
  if(metric==='tributeSent')facts.tributeToAllies=value;
}
const set=(i,match,id,metric,value)=>put(player(i,match,id),metric,value);
const find=(i,metric,balance)=>selectEventShowcase(i,balance).find(c=>c.catalogueId.startsWith(metric+':'));
const noResults=()=>{const i=fixture();i.matches.forEach(m=>m.result=null);return i;};

test('all 64 identities keep their rank, and the catalogue the website reads holds no bar',()=>{
  assert.equal(EVENT_SHOWCASE_CATALOGUE.length,64);
  assert.deepEqual(EVENT_SHOWCASE_CATALOGUE.map(r=>r.rank),Array.from({length:64},(_,i)=>i+1));
  assert.equal(new Set(EVENT_SHOWCASE_CATALOGUE.map(r=>r.id)).size,64);
  const at=rank=>EVENT_SHOWCASE_CATALOGUE[rank-1].id;
  assert.deepEqual([1,2,3,4,9,22,23,26,45,46,64].map(at),['emperor:SPECIAL','league-record:EXTRAORDINARY','greatBattles:EXTRAORDINARY','goldControl:EXTRAORDINARY',
    'tributeSent:EXTRAORDINARY','apm:EXTRAORDINARY','season-record:EXCEPTIONAL','goldControl:EXCEPTIONAL','personal-best:NOTABLE','goldControl:NOTABLE','apm:NOTABLE']);
  assert.ok(EVENT_SHOWCASE_CATALOGUE.every(row=>!('threshold' in row))&&EVENT_SHOWCASE_METRICS.every(row=>!('thresholds' in row)));
  assert.deepEqual(['goldControl','tributeSent'].map(id=>EVENT_SHOWCASE_METRICS.find(r=>r.id===id).title),['Gold-field influence','The alliance supplied']);
});

test('every measure reaches each of its three bars exactly, and just below one earns the lower card or none',()=>{
  const tiers=[undefined,'NOTABLE','EXCEPTIONAL','EXTRAORDINARY'];
  for(const rule of EVENT_SHOWCASE_METRICS)for(const [t,bar] of ({...bars,...timeBars}[rule.id]).entries())for(const miss of [false,true]){
    const input=noResults(),main=player(input,'M1','p0'),warm=player(input,'W0','p0');
    const step={townCenters:1,castles:1,forward:1,expansions:1}[rule.id]??bar/1000,value=!miss?bar:rule.lower?bar+step:bar-step;
    if(rule.judged==='RATE'){
      // Assists and joint attacks need an ally, so only the Main counts for them.
      put(main,rule.id,value*2);put(warm,rule.id,value);
    }else if(rule.id==='apm'){put(main,'apm',value);put(warm,'apm',value);}
    else if(rule.id==='goldControl')put(main,'goldControl',value*100/8);
    else if(rule.id==='response')main.responseTimes=Array(5).fill(value/1000);
    else put(main,rule.id,value);
    const card=find(input,rule.id,decided),tier=tiers[t+(miss?0:1)];
    assert.equal(card?.tier,tier,`${rule.id} ${value}`);
    if(card)assert.equal(card.rank,{NOTABLE:46,EXCEPTIONAL:26,EXTRAORDINARY:4}[card.tier]+EVENT_SHOWCASE_METRICS.indexOf(rule));
  }
});

test('a pace is judged per 30 minutes over the Games of at least 25, so more Games earn nothing by themselves',()=>{
  const input=noResults();
  set(input,'M1','p0','raidsOut',10);set(input,'W0','p0','raidsOut',5);
  const card=find(input,'raidsOut');
  assert.equal(card.catalogueId,'raidsOut:NOTABLE');assert.equal(card.value,'5.0 detected raids per 30 min');
  assert.match(card.detail,/Across 2 Games: 15 in 90\.0 minutes of play\. Only Games of at least 25:00 count\./);
  assert.deepEqual(card.sources.map(s=>s.matchId),['M1','W0']);
  // 5 raids in 25 minutes are a pace of 6; one second less and the Game says nothing.
  const warm=input.games.find(g=>g.matchId==='W0');
  set(input,'M1','p0','raidsOut',0);set(input,'W0','p0','raidsOut',40);
  warm.durationMs=25*min;assert.equal(find(input,'raidsOut').catalogueId,'raidsOut:EXTRAORDINARY');
  warm.durationMs=25*min-1;assert.equal(find(input,'raidsOut'),undefined);
  assert.equal(selectBattleShowcase({match:input.matches[1],game:warm}).length,0,'nor does it earn a Battle card');
});

test('building measures read the best single Game, and Castles and Town Centers only its first hour',()=>{
  const input=noResults();
  for(const [metric,own] of [['castles',2],['townCenters',4],['forward',5],['expansions',6]]){
    set(input,'M1','p0',metric,own);set(input,'W0','p0',metric,own);
    assert.equal(find(input,metric),undefined,metric+' is not added up over Games');
    set(input,'W0','p0',metric,own+1);assert.equal(find(input,metric).tier,'NOTABLE',metric);
    assert.deepEqual(find(input,metric).sources.map(s=>s.matchId),['W0']);
    set(input,'W0','p0',metric,0);
  }
  const facts=player(input,'M1','p0').commendationFacts;
  facts.castlesAtMs=[10*min,20*min,60*min];assert.equal(find(input,'castles').value,'3 Castle sites');
  facts.castlesAtMs[2]++;assert.equal(find(input,'castles'),undefined,'placed after the first hour');
  facts.townCentersAtMs=[10*min,20*min,30*min,60*min];assert.equal(find(input,'townCenters').value,'5 Town Centers started or placed');
  facts.townCentersAtMs[3]++;assert.equal(find(input,'townCenters'),undefined);
  facts.townCentersAtMs[3]--;facts.startingTownCenters=null;assert.equal(find(input,'townCenters'),undefined,'an unread start is unknown');
});

test('new measures are Pending until they are known, never zero and never the older count',()=>{
  for(const [metric,fact] of [['farmsPlaced','farmSites'],['castles','castlesAtMs'],['townCenters','townCentersAtMs'],['tributeSent','tributeToAllies']]){
    const input=noResults();set(input,'M1','p0',metric,20000);
    player(input,'M1','p0').commendationFacts[fact]=null;assert.equal(find(input,metric),undefined,metric);
    delete player(input,'M1','p0').commendationFacts;assert.equal(find(input,metric),undefined,metric);
  }
});

test('Villager Commendations wait for the owner, then ask for proof as well',()=>{
  const input=noResults(),p=player(input,'M1','p0');
  set(input,'M1','p0','villagers20',60);set(input,'M1','p0','raidsOut',30);
  p.commendationFacts.provenVillagersBy20=54;
  assert.equal(find(input,'villagers20'),undefined);assert.ok(find(input,'raidsOut'),'nothing else waits');
  assert.equal(find(input,'villagers20',decided).value,'60 Villagers by 20:00 ≈');
  p.commendationFacts.provenVillagersBy20=53;assert.equal(find(input,'villagers20',decided),undefined,'one proven Villager short');
  set(input,'M1','p0','villagers20',90);p.commendationFacts.provenVillagersBy20=63;
  assert.equal(find(input,'villagers20',decided).tier,'EXCEPTIONAL','the proof decides the level');
  set(input,'M1','p0','villagers20',0);
  set(input,'M1','p0','villagerRequests',240);set(input,'W0','p0','villagerRequests',120);
  assert.equal(find(input,'villagerRequests'),undefined);assert.equal(find(input,'villagerRequests',decided).tier,'NOTABLE');
  const own=player(input,'W0','p0').commendationFacts;
  // Poor discipline takes that Game out; the rest still counts. Unknown discipline leaves the pace unknown.
  own.discipline={share:.8799,proven:1};assert.deepEqual(find(input,'villagerRequests',decided).sources.map(s=>s.matchId),['M1']);
  own.discipline={share:.88,proven:.899};assert.equal(find(input,'villagerRequests',decided).sources.length,1);
  own.discipline={share:.88,proven:.9};assert.equal(find(input,'villagerRequests',decided).sources.length,2);
  own.discipline=null;assert.equal(find(input,'villagerRequests',decided),undefined);
  // A start with extra Town Centers or extra Villagers.
  for(const [key,value] of [['townCenters',3],['villagers',18]]){
    const extra=noResults();set(extra,'M1','p0','villagers20',90);assert.ok(find(extra,'villagers20',decided));
    for(const slot of extra.games[0].gameConditions.players)slot[key].value=value;
    assert.equal(find(extra,'villagers20',decided),undefined,key);
  }
});

test('tribute counts for the whole Event, from what allies of a fixed team were sent',()=>{
  const input=noResults();set(input,'M1','p0','tributeSent',2999);assert.equal(find(input,'tributeSent'),undefined);
  set(input,'M1','p0','tributeSent',3000);assert.equal(find(input,'tributeSent').value,'3,000 resources sent to allies');
  // Orders to anyone else leave the measured amount at zero.
  player(input,'M1','p0').commendationFacts.tributeToAllies=0;assert.equal(find(input,'tributeSent'),undefined);
  set(input,'W0','p0','tributeSent',9000);assert.equal(find(input,'tributeSent'),undefined,'a duel has no ally');
  set(input,'M1','p0','tributeSent',3000);input.games[0].durationMs=10*min-1;
  assert.equal(find(input,'tributeSent'),undefined,'an alliance needs ten minutes');
});

test('an Event shows five cards, one of a kind and two of a category at most',()=>{
  const input=noResults();
  for(const [metric,value] of [['farmsPlaced',500],['villagerRequests',500],['townCenters',12],['villagers20',90]])set(input,'M1','p0',metric,value);
  assert.deepEqual(selectEventShowcase(input,decided).map(c=>c.rank),[13,14],'four of Economy give two');
  set(input,'M1','p0','forward',20);set(input,'M1','p0','raidsOut',50);set(input,'M1','p0','apm',200);set(input,'W0','p0','apm',200);set(input,'M1','p0','unitRequests',900);
  assert.deepEqual(selectEventShowcase(input,decided).map(c=>c.rank),[5,13,14,17,19]);
  // army20 and the military muster are one family.
  const army=noResults();set(army,'M1','p0','army20',8000);set(army,'M1','p0','unitRequests',900);
  assert.deepEqual(selectEventShowcase(army).map(c=>c.catalogueId),['army20:EXTRAORDINARY']);
  assert.deepEqual(selectEventShowcase(noResults()),[],'nothing is filled up');
});

test('ties share one card with all holders and source Games; order is deterministic',()=>{
  const input=noResults();set(input,'M1','p4','farmsPlaced',150);set(input,'M1','p5','farmsPlaced',150);
  assert.deepEqual(find(input,'farmsPlaced').playerIds,['p4','p5']);
  const shuffled={...input,matches:[...input.matches].reverse(),games:[...input.games].reverse().map(g=>({...g,players:[...g.players].reverse()}))};
  assert.deepEqual(selectEventShowcase(input),selectEventShowcase(shuffled));
});
test('Emperor recognition is unique, pinned before play and warm-up 1v1-only',()=>{
  const input=fixture(),warm=input.matches.find(m=>m.matchId==='W0');warm.emperorPlayerIdAtApproval='p1';
  assert.equal(selectEventShowcase(input)[0].catalogueId,'emperor:SPECIAL');
  assert.deepEqual(selectEventShowcase(input)[0].playerIds,['p0']);
  for(const mutate of [m=>m.scoringAct='MAIN',m=>m.format='FFA',m=>m.status='DISPUTED',m=>m.result.revision=0,m=>m.result.winningPlayerIds=['p1'],m=>m.result.winningPlayerIds=['p0','p1'],m=>m.emperorPlayerIdAtApproval='outsider',m=>delete m.emperorPlayerIdAtApproval]){
    const copy=structuredClone(input);mutate(copy.matches.find(m=>m.matchId==='W0'));assert.equal(find(copy,'emperor'),undefined);
  }
  input.matches[0].emperorPlayerIdAtApproval='p7';delete warm.emperorPlayerIdAtApproval;assert.equal(find(input,'emperor'),undefined,'a team defeat never creates this distinction');
});
test('unbeaten uses confirmed designated Match results, never inferred points',()=>{
  const input=fixture();assert.deepEqual(find(input,'unbeaten').playerIds,['p0','p2']);
  for(const mutate of [i=>i.matches[0].status='DISPUTED',i=>i.matches[0].result.revision=0,i=>i.matches[0].result.winningPlayerIds=['outsider'],i=>i.matches.push({...i.matches[0],matchId:'M2'}),i=>i.matches[0].result.winningPlayerIds=['p1','p3']]){
    const copy=structuredClone(input);mutate(copy);assert.equal(find(copy,'unbeaten'),undefined);
  }
});
test('official Emperor and unbeaten wins need no recording',()=>{
  const {eventId,matches:[main,warmup]}=fixture();
  warmup.emperorPlayerIdAtApproval='p1';
  assert.deepEqual(selectEventShowcase({eventId,matches:[warmup,main],games:[]}).map(c=>[c.catalogueId,c.playerIds]),[['emperor:SPECIAL',['p0']],['unbeaten:EXCEPTIONAL',['p0']]]);
});
test('missing, unqualified, duplicate and wrongly bound evidence cannot become an Event pace',()=>{
  for(const mutate of [i=>i.games=i.games.filter(g=>g.matchId!=='W0'),i=>i.games[0].eligible=false,i=>i.games[0].eventId='other',i=>i.games[0].sourceHash='preview',i=>i.games[0].version='old',i=>i.games[0].revision=0,
    i=>i.games[0].exclusionReason='disputed',i=>i.games[0].evidenceTruncated=true,i=>i.games.push(structuredClone(i.games[0])),i=>i.matches[0].acceptedGameIds=[],i=>i.matches[0].acceptedGameIds=['G1','G2'],i=>i.games[0].players.pop(),
    i=>i.games[0].players[0].team=2,i=>i.matches[0].status='DISPUTED']){
    const input=noResults();set(input,'M1','p0','farmsPlaced',210);set(input,'W0','p0','farmsPlaced',90);assert.ok(find(input,'farmsPlaced'));
    mutate(input);assert.equal(find(input,'farmsPlaced'),undefined,String(mutate));
  }
});
test('a Battle an administrator rejected or cancelled is no missing Game',()=>{
  for(const status of ['VOID','CANCELLED']){
    const input=noResults();set(input,'M1','p0','farmsPlaced',210);set(input,'W0','p0','farmsPlaced',90);
    input.matches.push({...input.matches[1],matchId:'GONE',status,acceptedGameIds:[]});assert.ok(find(input,'farmsPlaced'),status);
  }
});
test('accepted series Games and other Event Battles count once each, a reused recording not at all',()=>{
  const input=noResults();set(input,'M1','p0','farmsPlaced',100);set(input,'W0','p0','farmsPlaced',50);
  const again=structuredClone(input.games[0]);again.gameId='G2';
  input.games.push(again);input.matches[0].acceptedGameIds.push('G2');assert.equal(find(input,'farmsPlaced'),undefined,'the same recording twice');
  again.sourceHash='f'.repeat(64);assert.match(find(input,'farmsPlaced').detail,/Across 3 Games: 250 in 150\.0 minutes/);
  input.matches.push({...structuredClone(input.matches[1]),matchId:'EXTRA',scoringAct:null});
  input.games.push({...structuredClone(input.games[1]),matchId:'EXTRA',sourceHash:'e'.repeat(64)});
  assert.match(find(input,'farmsPlaced').detail,/Across 4 Games: 300 in 180\.0 minutes/);
});
test('null, negative, non-finite and mixed-model measurements are unavailable, not zero',()=>{
  for(const value of [null,-1,NaN,Infinity]){const input=noResults();set(input,'M1','p0','raidsOut',50);set(input,'W0','p0','raidsOut',value);assert.equal(find(input,'raidsOut'),undefined);}
  for(const model of ['unknown','','DIFFERENT_V2']){const input=noResults();set(input,'M1','p0','raidsOut',50);player(input,'W0','p0').models.raidsOut=model;assert.equal(find(input,'raidsOut'),undefined);}
});
test('APM is weighted by the length of each Game and needs 20 observed minutes',()=>{
  const input=noResults();set(input,'M1','p0','apm',60);set(input,'W0','p0','apm',90);
  assert.equal(find(input,'apm').value,'70.0 raw APM');assert.equal(find(input,'apm').tier,'EXCEPTIONAL');
  for(const g of input.games)g.durationMs=10*min;assert.ok(find(input,'apm'));
  input.games[0].durationMs--;assert.equal(find(input,'apm'),undefined);
});
test('gold influence is the best Game against an equal share there',()=>{
  const input=noResults();set(input,'M1','p0','goldControl',17.5);set(input,'W0','p0','goldControl',60);
  assert.equal(find(input,'goldControl').value,'1.40 × equal share');assert.deepEqual(find(input,'goldControl').sources.map(s=>s.matchId),['M1']);
  set(input,'M1','p0','goldControl',101);assert.equal(find(input,'goldControl'),undefined);
});
test('responses use the pooled median and need five of them',()=>{
  const input=noResults(),main=player(input,'M1','p0'),warm=player(input,'W0','p0');
  main.values.response=100;main.responseTimes=[100,3];warm.values.response=2;warm.responseTimes=[1,2,2];
  assert.equal(find(input,'response').value,'2.0 seconds median response ≈');
  warm.responseTimes=[1,2];assert.equal(find(input,'response'),undefined);
});
test('team measures ignore duels and never invent an ally',()=>{
  const input=noResults();set(input,'M1','p0','assistsOut',4);set(input,'W0','p0','assistsOut',null);
  assert.equal(find(input,'assistsOut').sources.length,1);
  input.matches[0].participants.forEach((p,i)=>p.team=i+1);input.games[0].players.forEach((p,i)=>p.team=i+1);assert.equal(find(input,'assistsOut'),undefined);
  for(const [game,match] of [[input.games[1],input.matches[1]],[input.games[0],input.matches[0]]]){
    for(const id of ['assistsOut','cooperation'])put(game.players[0],id,100);
    assert.ok(!selectBattleShowcase({match,game}).some(c=>/^(assistsOut|cooperation):/.test(c.catalogueId)));
  }
});
test('best timings and checkpoints consider warm-ups and require the played start and length',()=>{
  const input=noResults();set(input,'W0','p0','castle',14*min);set(input,'M1','p0','castle',15*min);
  assert.equal(find(input,'castle').value,'≈ 14:00');assert.equal(find(input,'castle').sources[0].matchId,'W0');
  const warm=input.games.find(g=>g.matchId==='W0');
  warm.gameConditions.startingAge.value=1;assert.equal(find(input,'castle').sources[0].matchId,'M1');
  input.games.forEach(g=>g.gameConditions.startingAge.value=1);assert.equal(find(input,'castle'),undefined);
  set(input,'W0','p0','army20',8000);assert.equal(find(input,'army20'),undefined);
  warm.gameConditions.startingAge.value=0;assert.equal(find(input,'army20').sources[0].matchId,'W0');
  warm.durationMs=20*min-1;assert.equal(find(input,'army20'),undefined);
});
test('Great Battles are counted over the Event, without a card for none',()=>{
  const input=noResults();assert.equal(find(input,'greatBattles'),undefined);
  set(input,'M1','p0','greatBattles',1);assert.equal(find(input,'greatBattles').rank,24);
  set(input,'W0','p0','greatBattles',1);assert.equal(find(input,'greatBattles').rank,3);
});
test('a switched-off Game contributes neither a zero nor a blocker to the Event',()=>{
  const input=fixture();set(input,'M1','p0','farmsPlaced',100);set(input,'W0','p0','farmsPlaced',null);
  const warm=input.games.find(g=>g.matchId==='W0');
  warm.gameConditions.population.value=250;assert.equal(find(input,'farmsPlaced').sources.length,1);
  delete warm.gameConditions;assert.equal(find(input,'farmsPlaced'),undefined);
  input.matches.find(m=>m.matchId==='W0').emperorPlayerIdAtApproval='p1';
  for(const g of input.games)g.gameConditions={...played(g.players.length),customScenario:{value:true,source:'controlled'}};
  assert.deepEqual(selectEventShowcase(input).map(c=>c.catalogueId),['emperor:SPECIAL','unbeaten:EXCEPTIONAL']);
});
test('uncounted extra warm-ups contribute measurements without changing counted victory honours',()=>{
  const input=fixture(),warm=input.matches[1],game=input.games[1];
  const extra={...warm,matchId:'EXTRA',countedWarmupPlayerIds:[],result:{revision:1,winningPlayerIds:['p1']}};
  input.matches[1]={...warm,countedWarmupPlayerIds:['p0']};input.matches.push(extra);
  input.games.push({...structuredClone(game),matchId:'EXTRA',sourceHash:'e'.repeat(64)});
  set(input,'EXTRA','p0','farmsPlaced',200);
  assert.deepEqual(find(input,'farmsPlaced').sources.map(s=>s.matchId),['EXTRA','M1','W0']);
  const victory=find(input,'unbeaten');assert.ok(victory.playerIds.includes('p0'),'victory honour still uses the counted warm-up result');
  assert.ok(!victory.sources.some(s=>s.matchId==='EXTRA'),'uncounted loss does not become a counted one');
  Object.assign(input.games.find(g=>g.matchId==='EXTRA'),{eligible:false,exclusionReason:'Result disputed'});
  assert.equal(find(input,'farmsPlaced'),undefined,'an ineligible Game is not treated as zero');
});

// Records. The facts of competitive-records.test.mjs are not needed: APM is an ordinary Statistic.
const recorded=game=>({game,facts:{methods:{PLACEMENTS:'v1',HONOUR:'v1',OPENING:'v1',REQUESTS:'v1'},fixedTeams:true,startingTownCenters:1,relicsOnMap:5,mapTiles:120,usualVillagers:{},players:game.players.map(p=>({playerId:p.playerId,handicapPercent:100,
  ...Object.fromEntries(['ages','farmSites','castleSites','resourcesBy20','wallTilesBy20','groundPercentBy20','scoutArrivalAtMs','scouts','archers','fishingShips','townCentersPlacedAtMs','militaryActivity']
    .map(key=>[key,{status:'PENDING',value:null,reason:'TEST'}]))}))}});
/** Earlier duels of p0 with these APM values. */
const earlier=(input,values,over={})=>values.map((apm,i)=>{
  const game={...structuredClone(input.games[1]),matchId:'OLD'+i,eventId:'E0',orderAtMs:Date.parse('2026-09-01')+i,sourceHash:(900+i).toString(16).padStart(64,'0'),...over};
  for(const p of game.players)p.values=Object.fromEntries(ids.map(id=>[id,null]));
  game.players[0].values.apm=apm;return game;
});
const withRecords=(input,old,balance)=>({...input,brokenRecords:recordsBrokenByEvent([...input.games,...old].map(recorded),RECOGNITION).get(input.eventId)});
function apmEvent(apm){
  const input=noResults();
  for(const g of input.games)for(const p of g.players)p.values={...Object.fromEntries(ids.map(id=>[id,null]))};
  set(input,'W0','p0','apm',apm);return input;
}
test('a broken league record names the old one, and the first of its kind or an equal value breaks none',()=>{
  const input=apmEvent(50),cards=old=>selectEventShowcase(withRecords(input,old));
  const [card]=cards(earlier(input,[45]));
  assert.deepEqual([card.catalogueId,card.rank,card.playerIds,card.value],['league-record:EXTRAORDINARY',2,['p0'],'50 APM']);
  assert.match(card.detail,/^Highest Average Full-Game APM: 50 APM\. The best before: 45 APM\.$/);
  assert.deepEqual(card.sources.map(s=>[s.matchId,s.role]),[['OLD0','HISTORY'],['W0','EVENT']]);
  for(const old of [[],earlier(input,[50]),earlier(input,[45,51]),earlier(input,[45],{orderAtMs:Date.parse('2026-11-01')}),earlier(input,[45],{eventId:'E1'}),
    earlier(input,[45]).map(g=>{g.players[0].models.apm='OTHER';return g;}),earlier(input,[45]).map(g=>{g.gameConditions.waterPercent.value=g.gameConditions.waterPercentMax.value=80;return g;})])
    assert.deepEqual(cards(old),[]);
});
test('Season records and personal breakthroughs keep to their scope',()=>{
  const input=apmEvent(50),only=(old,id)=>selectEventShowcase(withRecords(input,old)).map(c=>c.catalogueId).filter(row=>!id||row.startsWith(id));
  assert.deepEqual(only([...earlier(input,[60],{seasonId:'S0'}),...earlier(input,[45]).map(g=>({...g,matchId:'NOW',sourceHash:'d'.repeat(64)}))]),['season-record:EXCEPTIONAL']);
  for(const g of input.games)g.affectsSeason=g.affectsLifetime=false;
  assert.deepEqual(only(earlier(input,[40,41])),[],'two earlier Games are too few');
  assert.deepEqual(only(earlier(input,[40,41,45.4])),['personal-best:NOTABLE']);
  assert.deepEqual(only(earlier(input,[40,41,45.5])),[],'less than a tenth better');
  const others=earlier(input,[40,41,42]);for(const g of others)g.players[0].playerId='someone';
  assert.deepEqual(only(others),[],'only their own Games');
});
test('a corrected Game shows no record until it is rebuilt, and a record stands for its measure',()=>{
  const input=apmEvent(82);set(input,'M1','p0','apm',82);
  const full=withRecords(input,earlier(input,[45]));
  assert.deepEqual(selectEventShowcase(full).map(c=>c.catalogueId),['league-record:EXTRAORDINARY'],'one of a kind, so not Relentless command as well');
  full.games[1]={...full.games[1],revision:4};
  assert.deepEqual(selectEventShowcase(full).map(c=>c.catalogueId),['apm:EXTRAORDINARY']);
  assert.ok(!selectBattleShowcase({match:input.matches[1],game:input.games[1]}).some(c=>c.category==='History'));
});

test('a Battle card judges one Game against the same bars while its series goes on',()=>{
  const input=fixture(),game=input.games[0],match={...input.matches[0],status:'ACTIVE'};
  for(const [metric,value] of [['raidsOut',10],['battlesFought',48],['farmsPlaced',90],['castles',3],['forward',6]])set(input,'M1','p0',metric,value);
  const cards=selectBattleShowcase({match,game});
  assert.deepEqual(cards.map(c=>c.rank),[47,48,56,60],'four at most, in rank order');
  assert.equal(cards[0].title,'Raiding pressure');assert.equal(cards[0].value,'5.0 detected raids per 30 min');
  assert.ok(cards.every(c=>/^In this Game/.test(c.detail)&&c.sources.every(s=>s.matchId==='M1'&&s.gameId==='G1'&&s.sourceHash===game.sourceHash)));
  assert.equal(selectBattleShowcase({match:{...match,eventId:null},game:{...game,eventId:null}}).length,4,'outside an Event too');
});
test('a result-pending Battle keeps its cards only for the qualified recording',()=>{
  const input=fixture(),match={...input.matches[0],status:'ACTIVE',result:null};set(input,'M1','p0','raidsOut',30);
  const game={...input.games[0],eligible:false,exclusionReason:'Official Game result pending'};
  assert.equal(selectBattleShowcase({match,game,resultPending:true}).length,1);
  assert.deepEqual(selectBattleShowcase({match,game}),[]);
  for(const exclusionReason of ['Result disputed','Source disputed','Unverified recording'])assert.deepEqual(selectBattleShowcase({match,game:{...game,exclusionReason},resultPending:true}),[]);
  for(const status of ['DISPUTED','CANCELLED','VOID','PROPOSED'])assert.deepEqual(selectBattleShowcase({match:{...match,status},game,resultPending:true}),[]);
  for(const over of [{evidenceTruncated:true},{players:game.players.slice(1)},{sourceHash:'preview'},{eventId:'OTHER'},{revision:0}])assert.deepEqual(selectBattleShowcase({match,game:{...game,...over},resultPending:true}),[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPETITIVE_RECORDS,FEATURED_READINGS} from '../lib/engines/recognitionCatalogue.js';
import {buildCompetitiveRecords,readGameRecords,winStreakRecord} from '../lib/engines/competitiveRecords.js';
import {projectHonourFacts} from '../lib/engines/honourFacts.js';
import {nativeStatisticsExperienceInput} from '../lib/engines/nativeStatisticsReadAdapter.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {augmentSeasonShowcase} from '../lib/engines/seasonShowcaseProjection.js';
import {projectStatistics} from '../lib/engines/statisticsExperience.js';
import {genuineDuel} from './support/genuine-personality.mjs';
import {idleNumbers} from './support/honour-games.mjs';
import {lowElo} from './support/recordings.mjs';

const min=60_000,known=value=>({status:'QUALIFIED',value}),pending=reason=>({status:'PENDING',value:null,reason});
const fact=value=>({value,source:'test'});
/** Synthetic: a standard land Game of 45 minutes between a, who won, and b. */
function battle(id,{values={},facts={},game={},conditions={},all={},other={}}={}){
  const player=(playerId,own)=>({playerId,name:playerId,team:playerId==='a'?1:2,civilization:null,values:own,unavailable:{},
    models:new Proxy({},{get:()=>'v1',has:()=>true}),responseTimes:[1,1,1,1,1],composition:null,byAge:{},details:[],opening:null,mainUnit:null});
  // Whatever a test does not name is unread.
  const measured=(playerId,own)=>({...projectHonourFacts({participants:[]},[{replaySlot:1,playerId}]).players[0],playerId,handicapPercent:100,ages:known({}),farmSites:known(0),castleSites:known(0),resourcesBy20:known(0),wallTilesBy20:known(0),
    groundPercentBy20:known(0),scoutArrivalAtMs:known(null),scouts:known([]),archers:known([]),fishingShips:known([]),townCentersPlacedAtMs:known([]),
    militaryActivity:known([]),...own});
  return {game:{matchId:id,gameId:'g',seasonId:'s',eventId:null,format:'ONE_V_ONE',contextKey:'',orderAtMs:Number(id.replace(/\D/g,''))||1,revision:1,sourceHash:id,
    eligible:true,exclusionReason:null,affectsSeason:true,affectsLifetime:true,durationMs:45*min,winnerPlayerIds:['a'],version:'',episodes:[],warnings:[],evidenceTruncated:false,
    gameConditions:{version:1,...Object.fromEntries(Object.entries({mapId:9,moddedMap:false,waterPercent:0,waterPercentMax:0,sharedLandmass:true,startingAge:0,endingAge:3,
      resources:0,population:200,speed:1.7,visibility:0,treaty:0,customScenario:false,dataMod:false,cheats:false,empireWars:false,turbo:false,suddenDeath:false,
      allTechnologies:false,...conditions}).map(([key,value])=>[key,fact(value)])),
      players:[1,2].map(replaySlot=>({replaySlot,townCenters:fact(1),villagers:fact(3),usualVillagers:fact(3),militaryBuildings:fact(0)}))},
    players:[player('a',values),player('b',other)],...game},
    facts:{methods:{PLACEMENTS:'v1',HONOUR:'v1',OPENING:'v1',REQUESTS:'v1'},fixedTeams:true,startingTownCenters:1,relicsOnMap:5,mapTiles:120,usualVillagers:{a:3,b:3},players:[measured('a',facts),measured('b',{})],...all}};
}
const of=(games,balance=RECOGNITION)=>Object.fromEntries(buildCompetitiveRecords(games,balance).map(row=>[row.code,row]));
const value=(id,options,balance)=>of([battle('m1',options)],balance)['AR2_REC_'+id]?.value;
const reason=(id,options,balance=RECOGNITION)=>readGameRecords(battle('m1',options),balance).find(row=>row.recordId==='AR2_REC_'+id&&row.playerId==='a').reading.reason;

test('each record has its value, and its nearest miss has none',()=>{
  const attack=(over={})=>known([{opponentPlayerId:'b',startedAtMs:10*min,endedAtMs:10*min+45_000,orders:4,opposed:true,...over}]);
  const castle={castle:{startsAtMs:14*min,arrivalAtMs:16*min+40_000,reached:true}};
  for(const [id,hit,expected,...misses] of [
    ['SCOUT_RUSH',{facts:{scouts:known([11*min,11.5*min,12*min])}},720,{facts:{scouts:known([11*min,11.5*min])}},{facts:{scouts:pending('UNREAD_ORDER')}},{facts:{scouts:known([1,2,3])},conditions:{treaty:10}}],
    ['ARCHER_RUSH',{facts:{archers:known([12*min,13*min,14*min])}},840,{facts:{archers:known([12*min])}}],
    ['FISH_BOOM',{facts:{fishingShips:known([3,4,5,6,7,8,9,10].map(n=>n*min))}},600,{facts:{fishingShips:known([3,4,5,6,7,8,9].map(n=>n*min))}}],
    ['FC_BOOM',{facts:{ages:known(castle),townCentersPlacedAtMs:known([19*min,17*min])}},1140,{facts:{ages:known(castle),townCentersPlacedAtMs:known([17*min])}},
      {facts:{ages:known({castle:{...castle.castle,reached:false}}),townCentersPlacedAtMs:known([17*min,19*min])}}],
    ['FARMS',{facts:{farmSites:known(40)}},40,{facts:{farmSites:known(40)},game:{durationMs:25*min-1}},{facts:{farmSites:known(40)},conditions:{population:300}}],
    ['VILLAGERS_20',{values:{villagers20:55}},55,{},{values:{villagers20:55},conditions:{resources:2}}],
    ['COMMITTED_20',{facts:{resourcesBy20:known(9000)}},9000,{facts:{resourcesBy20:pending('TIME_NOT_COVERED')}}],
    ['COMMITTED_GAME',{values:{total:50000}},50000,{values:{total:50000},game:{durationMs:24*min}}],
    ['RAIDS',{values:{raidsOut:5}},5,{values:{raidsOut:5},game:{durationMs:14*min}},{values:{raidsOut:5},conditions:{sharedLandmass:false}}],
    ['ASSISTS',{values:{assistsOut:3}},3,{values:{assistsOut:3},all:{fixedTeams:false}}],
    ['CASTLES',{facts:{castleSites:known(4)}},4,{}],
    ['BATTLES',{values:{battlesFought:20}},20,{values:{battlesFought:20},game:{durationMs:14*min}}],
    ['WALLS_20',{facts:{wallTilesBy20:known(80)}},80,{facts:{wallTilesBy20:known(0)}}],
    ['MAP_EXPLORED_20',{facts:{groundPercentBy20:known(21.5)}},21.5,{facts:{groundPercentBy20:known(21.5)},conditions:{visibility:1}}],
    ['FORWARD',{values:{forward:8}},8,{values:{forward:0}}],
    ['GOLD',{values:{goldControl:75}},1.5,{values:{goldControl:75},game:{durationMs:24*min}}],
    ['RELICS',{values:{relics:3}},60,{values:{relics:3},all:{relicsOnMap:null}}],
    ['ECO_ZONES',{values:{expansions:4}},4,{}],
    ['APM',{values:{apm:61.239}},61.24,{values:{apm:61},conditions:{speed:1.5}},{values:{apm:61},game:{durationMs:14*min}}],
    ['RAID_RESPONSE',{values:{response:2.5}},2.5,{values:{}}],
    ['BATTLE_ECO',{values:{ecoActionsFights:30}},30,{}],
    ['FASTEST_WIN',{facts:{militaryActivity:attack()}},2700,{facts:{militaryActivity:known([])}},{facts:{militaryActivity:attack({orders:3})}},{facts:{militaryActivity:attack({endedAtMs:10*min+44_999})}},
      {facts:{militaryActivity:attack({opposed:false})}},{facts:{militaryActivity:attack({opponentPlayerId:'c'})}},{facts:{militaryActivity:attack()},game:{format:'FFA'}},{facts:{militaryActivity:attack()},game:{winnerPlayerIds:['b']}}],
  ]){
    assert.equal(value(id,hit),expected,id);
    misses.forEach((miss,i)=>assert.equal(value(id,miss),undefined,id+' miss '+(i+1)));
  }
});

test('every number of the records changes a result',()=>{
  const ready=n=>known(Array(n).fill(12*min)),castle=known({castle:{startsAtMs:14*min,arrivalAtMs:16*min,reached:true}});
  const facts={farmSites:known(40),scouts:ready(3),archers:ready(3),fishingShips:ready(8),ages:castle,townCentersPlacedAtMs:ready(2)},values={total:5e4,raidsOut:5,assistsOut:3,battlesFought:9,goldControl:75,apm:60};
  const games=[battle('m1',{facts,values}),...[25,15].map(minutes=>battle('m2',{facts,values,game:{durationMs:minutes*min}}))];
  assert.deepEqual(idleNumbers(RECOGNITION,balance=>balance.records,balance=>JSON.stringify(games.map(entry=>readGameRecords(entry,balance)))),[]);
});

test('ages count as they really came',()=>{
  // Malay research: 96 seconds instead of 160.
  const read=(over,game)=>value('CASTLE',{facts:{ages:known({castle:{startsAtMs:14*min,arrivalAtMs:14*min+96_386,reached:true,...over}})},...(game?{game}:{})});
  assert.equal(read({}),936.386);assert.equal(read({reached:false}),undefined,'never reached');
  for(const unknown of [{arrivalAtMs:null,reached:null},{arrivalAtMs:null}])assert.equal(read(unknown),undefined);
  assert.equal(reason('CASTLE',{facts:{ages:known({castle:{startsAtMs:14*min,arrivalAtMs:null,reached:null}})}}),'RESEARCH_TIME_UNKNOWN');
});

test('what is unknown stays Pending and is never a record',()=>{
  assert.equal(reason('DRUSH_FLUSH',{facts:{ages:pending('UNREAD')}},RECOGNITION),'ROUTE_UNREAD');
  assert.equal(reason('FARMS',{facts:{handicapPercent:null}}),'HANDICAP_UNREAD');
  assert.equal(reason('FARMS',{conditions:{population:null}}),'SETTING_UNREAD');
  assert.equal(reason('FASTEST_WIN',{}),'TIME_NOT_COVERED');
  for(const game of [{eligible:false},{format:'AI_WARMUP'}])assert.deepEqual(readGameRecords(battle('m1',{game}),RECOGNITION),[]);
  // A Game without this player's measures.
  const missing=battle('m1',{values:{apm:50}});missing.facts.players.shift();
  assert.equal(of([missing]).AR2_REC_APM,undefined);
});

test('a boosted player sets no record, everyone else does, and a boosted ally spoils only the fastest win',()=>{
  const attack=known([{opponentPlayerId:'b',startedAtMs:10*min,endedAtMs:11*min,orders:4,opposed:true}]);
  const played=(a,b)=>{
    const entry=battle('m1',{values:{apm:70},facts:{handicapPercent:a,militaryActivity:attack},other:{apm:50}});
    entry.facts.players[1].handicapPercent=b;return entry;
  };
  const holders=entry=>{const records=of([entry]);return [records.AR2_REC_APM?.holders[0].playerId,records.AR2_REC_FASTEST_WIN?.holders[0].playerId];};
  assert.deepEqual(holders(played(100,100)),['a','a']);
  assert.deepEqual(holders(played(110,100)),['b',undefined],'the boosted winner holds nothing');
  assert.deepEqual(holders(played(100,120)),['a','a'],'a boosted loser takes nothing from the winner');
  assert.deepEqual(holders(played(null,100)),['b',undefined],'only the unread player waits');
  const team=played(100,100);
  team.game.players.push({...team.game.players[0],playerId:'c',values:{apm:60}});team.game.gameConditions.players.push({...team.game.gameConditions.players[0],replaySlot:3});
  team.game.winnerPlayerIds=['a','c'];team.facts.players.push({...team.facts.players[1],playerId:'c',handicapPercent:110});
  assert.deepEqual(holders(team),['a',undefined]);
  team.facts.players[2].handicapPercent=null;
  assert.equal(readGameRecords(team,RECOGNITION).find(row=>row.recordId==='AR2_REC_FASTEST_WIN'&&row.playerId==='a').reading.reason,'HANDICAP_UNREAD');
});

test('land, water, map size and extra Villagers never compete',()=>{
  const water={conditions:{waterPercent:70,waterPercentMax:70}};
  const farms=of([battle('m1',{facts:{farmSites:known(30)}}),battle('m2',{facts:{farmSites:known(50)},...water})]);
  assert.deepEqual([farms.AR2_REC_FARMS.value,farms.AR2_REC_FARMS__WATER.value,farms.AR2_REC_FARMS__WATER.name],[30,50,'Most Farms Placed (water maps)']);
  const scouts=of([battle('m1',{facts:{scoutArrivalAtMs:known(3*min)}}),battle('m2',{facts:{scoutArrivalAtMs:known(4*min)},all:{mapTiles:220}})]);
  assert.deepEqual([scouts.AR2_REC_SCOUT_CONTACT__LAND_MAP_120.value,scouts.AR2_REC_SCOUT_CONTACT__LAND_MAP_220.value],[180,240]);
  const villagers=of([battle('m1',{values:{villagers20:50}}),battle('m2',{values:{villagers20:60},all:{usualVillagers:{a:6,b:3}}})]);
  assert.deepEqual([villagers.AR2_REC_VILLAGERS_20.value,villagers.AR2_REC_VILLAGERS_20__LAND_EXTRA_VILLAGERS.value],[50,60]);
  for(const code of [...Object.keys(farms),...Object.keys(scouts),...Object.keys(villagers)])assert.match(code,/^[A-Za-z0-9_]{1,80}$/,'can be kept on a leaf');
});

test('exact ties share a record, one player holds it once, and measuring methods are never mixed',()=>{
  const games=[battle('m3',{values:{apm:60},other:{apm:60}}),battle('m1',{values:{apm:60}}),battle('m2',{values:{apm:40}})];
  assert.deepEqual(of(games).AR2_REC_APM.holders.map(row=>[row.playerId,row.matchId]),[['a','m1'],['b','m3']]);
  assert.deepEqual(buildCompetitiveRecords(games,RECOGNITION),buildCompetitiveRecords([...games].reverse(),RECOGNITION),'any order gives the same records');
  const older=battle('m1',{values:{apm:90}}),newer=battle('m2',{values:{apm:50}});
  for(const player of older.game.players)player.models={apm:'v0'};
  assert.equal(of([older,newer]).AR2_REC_APM.value,50);
  // The worker measures Farms in a new way from m2 on. What it measured before is not compared, and other measures go on.
  const farms=[battle('m1',{facts:{farmSites:known(90),wallTilesBy20:known(90)}}),battle('m2',{facts:{farmSites:known(50),wallTilesBy20:known(50)}})];
  farms[1].facts.methods={...farms[1].facts.methods,PLACEMENTS:'v2'};
  assert.deepEqual([of(farms).AR2_REC_FARMS.value,of(farms).AR2_REC_WALLS_20.value],[50,90]);
  farms[1].facts.methods.PLACEMENTS='unknown';assert.equal(of(farms).AR2_REC_FARMS.value,90);
  assert.deepEqual(winStreakRecord([{playerId:'a',longestWinStreak:4},{playerId:'b',longestWinStreak:4},{playerId:'c',longestWinStreak:1}])[0].holders.map(row=>row.playerId),['a','b']);
  assert.deepEqual(winStreakRecord([{playerId:'c',longestWinStreak:1}]),[],'one win is no streak');
  const [run]=winStreakRecord([{playerId:'a',longestWinStreak:5,eventLongestWinStreak:3},{playerId:'b',longestWinStreak:4},{playerId:'b',longestWinStreak:2}]);
  assert.deepEqual([run.value,run.holders[0].playerId,run.beforeOpening.value,run.beforeOpening.holders.map(row=>row.playerId)],[5,'a',4,['b']],'without the wins of a War Room contest');
  assert.equal(winStreakRecord([{playerId:'a',longestWinStreak:2,eventLongestWinStreak:1}])[0].beforeOpening,null);
  assert.equal(Object.hasOwn(winStreakRecord([{playerId:'a',longestWinStreak:3},{playerId:'b',longestWinStreak:2,eventLongestWinStreak:1}])[0],'beforeOpening'),false);
});

test('a record of a War Room contest also keeps what the Events alone give',()=>{
  const played=(id,apm,eventId,options={})=>battle(id,{values:{apm},game:{eventId},...options});
  const apm=(...games)=>of(games).AR2_REC_APM,holders=rows=>rows.map(row=>[row.playerId,row.matchId]);
  const beaten=apm(played('m1',60,'e'),played('m2',70,null));
  assert.deepEqual([beaten.value,holders(beaten.holders),beaten.beforeOpening.value,holders(beaten.beforeOpening.holders)],[70,[['a','m2']],60,[['a','m1']]]);
  assert.equal(apm(played('m1',70,null)).beforeOpening,null,'nothing but a contest');
  for(const games of [[played('m1',70,'e'),played('m2',60,null)],[played('m1',70,'e'),played('m2',70,null)]])
    assert.equal(Object.hasOwn(apm(...games),'beforeOpening'),false,'a contest that holds nothing leaves no trace');
  assert.deepEqual(holders(apm(played('m1',70,null),played('m2',70,'e')).beforeOpening.holders),[['a','m2']],'a tie names the Event');
  // A new method that only a contest used must not take away the values of the Events.
  const newer=played('m2',50,null);for(const player of newer.game.players)player.models={apm:'v2'};
  assert.deepEqual([apm(played('m1',60,'e'),newer).value,apm(played('m1',60,'e'),newer).beforeOpening.value],[50,60]);
});

test('genuine: a 1v1 gives every record it can prove, equal to its own evidence',async()=>{
  const {statistics}=await genuineDuel(lowElo('1v1_arabia_elo900.aoe2record'));
  const raw=nativeStatisticsExperienceInput(statistics),mapping=[1,2].map(replaySlot=>({replaySlot,playerId:'p'+replaySlot}));
  const metadata={matchId:'m',gameId:'g',seasonId:'s',eventId:null,format:'ONE_V_ONE',contextKey:'',orderAtMs:1,revision:1,sourceHash:'x',eligible:true,exclusionReason:null,
    affectsSeason:true,affectsLifetime:true,winnerPlayerIds:['p1'],roster:mapping.map(({playerId})=>({playerId})),mapping};
  const game=augmentSeasonShowcase(raw,projectStatistics(raw,metadata),metadata),facts=projectHonourFacts(raw,mapping);
  const rows=readGameRecords({game,facts},RECOGNITION),read=(id,playerId='p1')=>rows.find(row=>row.recordId==='AR2_REC_'+id&&row.playerId===playerId)?.reading;
  assert.equal(new Set(rows.map(row=>row.recordId)).size,[...COMPETITIVE_RECORDS,...FEATURED_READINGS].length-1,'all but the Season streak are read');
  for(const [i,playerId] of ['p1','p2'].entries()){
    const own=raw.honourEvidence.players[i],castle=own.ages.find(row=>row.age==='castle');
    assert.equal(read('CASTLE',playerId).value?.value??null,castle?.reached?(castle.startsAtMs+160_000)/1000:null);
    assert.equal(read('WALLS_20',playerId).value?.value??0,own.walls.filter(row=>row.atMs<=20*min).reduce((sum,row)=>sum+row.newTiles,0));
    assert.equal(read('MAP_EXPLORED_20',playerId).value.value,own.ground.find(row=>row.minute===20).crossedPercent);
    // The Commendations' measures agree with the worker's own layer for the first 40 minutes.
    const measured=game.players[i].commendationFacts,sites=raw.openingEvidence.players[i].sites;
    for(const [buildingId,times] of [[109,measured.townCentersAtMs],[82,measured.castlesAtMs]])
      assert.deepEqual(times.filter(at=>at<=40*min),sites.find(row=>row.buildingId===buildingId)?.placedAtMs??[]);
    assert.deepEqual([measured.startingTownCenters,measured.tributeToAllies,measured.farmSites],[1,0,read('FARMS',playerId).value.value]);
    assert.equal(measured.provenVillagersBy20,3+raw.openingEvidence.players[i].villagersSeen.filter(row=>row.minute<=20).at(-1).count);
    // Same-ground placements in the first 40 minutes are counted by the worker with the same rule.
    const farms=raw.openingEvidence.players[i].sites.find(row=>row.buildingId===50)?.placedAtMs.length??0;
    assert.ok(read('FARMS',playerId).value.value>=farms&&game.durationMs>40*min||read('FARMS',playerId).value.value===farms);
  }
  // Damaged evidence costs the Game these measures and nothing else.
  const damaged=structuredClone(raw);for(const own of damaged.openingEvidence.players)for(const building of own.production)delete building.runs;
  const kept=augmentSeasonShowcase(damaged,projectStatistics(damaged,metadata),metadata).players[0];
  assert.equal('commendationFacts' in kept,false);assert.deepEqual(kept.values,game.players[0].values);
  assert.ok(rows.every(row=>row.model&&row.model!=='unknown'),'every reading names its method');
  assert.equal(facts.methods.PLACEMENTS,raw.participants[0].mapPresence.modelVersion);
  assert.equal(read('SCOUT_CONTACT').reason,'METHOD_NOT_CONFIRMED');
  assert.ok(JSON.stringify(facts).length<20_000);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {honourEligibility,cardEligibility} from '../lib/engines/gameConditions.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {standard} from './support/game-conditions.mjs';

test('settings combine independently and never invent defaults',()=>{
  const c=standard(),decision=()=>honourEligibility(c);
  assert.ok(Object.values(decision()).every(d=>d.status==='COUNTS'));
  for(const [key,value,group] of [
    ['speed',1,'Speed of play'],['speed',1.5,'Speed of play'],['population',201,'Totals and rates'],
    ['visibility',1,'Scouting'],['visibility',2,'Scouting'],['treaty',15,'Early military'],
    ['startingAge',1,'Age times'],['resources',2,'Openings']]){
    const before=c[key].value;
    c[key].value=value;
    assert.equal(decision()[group].status,'SWITCHED_OFF');
    assert.ok(decision()[group].setting);
    c[key].value=null;
    assert.equal(decision()[group].status,'PENDING');
    c[key].value=before;
  }
  c.speed.value=2;
  c.treaty.value=5;
  c.players[1].villagers.value=4;
  assert.equal(decision()['Early military'].status,'SWITCHED_OFF');
  assert.equal(decision()['Early economy'].setting,'extra Villagers');
  assert.equal(decision()['Speed of play'].status,'COUNTS');
  c.players[1].usualVillagers.value=4;
  assert.equal(decision()['Age times'].status,'COUNTS');
  c.players[0].townCenters.value=2;
  assert.equal(decision().Openings.setting,'extra Town Centers');
  c.population.value=250;
  assert.equal(cardEligibility('apm',{gameConditions:c,players:c.players}).status,'SWITCHED_OFF');
  assert.equal(decision().Scouting.status,'COUNTS');
});
test('unknown, unlisted and unsupported are distinct',()=>{
  for(const input of [undefined,{}])assert.ok(Object.values(honourEligibility(input)).every(d=>d.status==='PENDING'));
  for(const key of ['empireWars','turbo','suddenDeath','allTechnologies','cheats','customScenario','dataMod','moddedMap']){
    const c=standard();c[key].value=true;
    const expected=['cheats','customScenario','dataMod','moddedMap'].includes(key)?'SWITCHED_OFF':'PENDING';
    assert.ok(Object.values(honourEligibility(c)).every(d=>d.status===expected));
  }
});

test('an Ending Age other than Imperial is unlisted, so every honour is Pending unless the Game is unsupported',()=>{
  for(const value of [0,1,2,4,null]){
    const c=standard();c.endingAge.value=value;
    assert.ok(Object.values(honourEligibility(c)).every(d=>d.status==='PENDING'),String(value));
    for(const id of ['castle','villagers20','army20','response','apm','raidsOut'])
      assert.deepEqual(cardEligibility(id,{gameConditions:c,players:c.players}),{status:'PENDING'});
    c.customScenario.value=true;
    assert.ok(Object.values(honourEligibility(c)).every(d=>d.status==='SWITCHED_OFF'));
  }
  const c=standard();delete c.endingAge;
  assert.ok(Object.values(honourEligibility(c)).every(d=>d.status==='PENDING'));
});

test('synthetic ordinary FFA keeps independent opponents and can earn individual honours',async()=>{
  const {selectBattleShowcase}=await import('../lib/engines/eventRoundoffShowcase.js');
  const {EXPERIENCE_VERSION}=await import('../lib/engines/statisticsExperience.js');
  const participants=[1,2,3].map(team=>({playerId:'p'+team,team}));
  const match={matchId:'m',format:'FFA',status:'COMPLETED',participants};
  const game={...match,gameId:'g',eventId:null,sourceHash:'a'.repeat(64),version:EXPERIENCE_VERSION,
    eligible:true,revision:1,contextKey:'FFA',durationMs:1800000,gameConditions:standard(3),
    players:participants.map(p=>({...p,values:{castle:800000,assistsOut:20},models:{castle:'TEST',assistsOut:'TEST'},responseTimes:[]}))};
  const cards=selectBattleShowcase({match,game},RECOGNITION);
  assert.ok(cards.some(c=>c.catalogueId.startsWith('castle:')));
  assert.ok(!cards.some(c=>c.catalogueId.startsWith('assistsOut:')));
});

test('An army taking shape requires both an eligible start and no treaty',()=>{
  const c=standard(),game={gameConditions:c,players:c.players};
  const check=(status,setting)=>{
    assert.deepEqual(cardEligibility('army20',game),setting?{status,setting}:{status});
    for(const id of ['unitRequests','raidsOut'])assert.equal(cardEligibility(id,game).status,'COUNTS');
  };
  check('COUNTS');
  c.startingAge.value=1;
  check('SWITCHED_OFF','later starting age');
  c.treaty.value=null;
  check('SWITCHED_OFF','later starting age');
  c.startingAge.value=0;
  check('PENDING');
  c.treaty.value=10;
  check('SWITCHED_OFF','treaty');
  c.startingAge.value=null;
  check('SWITCHED_OFF','treaty');
  c.treaty.value=0;
  check('PENDING');
  c.startingAge.value=0;
  c.players[1].villagers.value=4;
  check('SWITCHED_OFF','extra Villagers');
  c.players[1].usualVillagers.value=4;
  check('COUNTS');
  c.players[0].townCenters.value=2;
  check('SWITCHED_OFF','extra Town Centers');
  c.players[0].townCenters.value=1;
  c.resources.value=2;
  check('SWITCHED_OFF','extra starting resources');
});

// Synthetic from here on: no genuine Nomad, Budapest, Fortress or modded-map recording exists.
const startGroups=['Openings','Age times','Early economy','Early army'];
const statuses=(c,count)=>Object.fromEntries(Object.entries(honourEligibility(c,count)).map(([group,d])=>[group,d.setting??d.status]));
const all=status=>Object.fromEntries(Object.keys(honourEligibility()).map(group=>[group,status]));
const without=(setting,groups)=>({...all('COUNTS'),...Object.fromEntries(groups.map(group=>[group,setting]))});

test('synthetic start without a Town Center switches off only what depends on it',()=>{
  const c=standard(4,0),game={gameConditions:c,players:c.players};
  assert.deepEqual(statuses(c,4),without('no starting Town Center',[...startGroups,'Forward and expansion']));
  for(const id of ['castle','villagers20','army20','forward','expansions'])
    assert.deepEqual(cardEligibility(id,game),{status:'SWITCHED_OFF',setting:'no starting Town Center'},id);
  for(const id of ['raidsOut','townCenters','castles','farmsPlaced','response','apm','goldControl'])
    assert.equal(cardEligibility(id,game).status,'COUNTS',id);
  c.population.value=250;
  assert.equal(cardEligibility('raidsOut',game).setting,'population above 200');
});

test('an incomplete header or an unknown map is never taken for a start without a Town Center',()=>{
  for(const change of [
    c=>{c.players[0].townCenters.value=1;},c=>{c.players[0].townCenters.value=2;},c=>{c.players[0].townCenters.value=null;},
    c=>{c.players[1].villagers.value=2;},c=>{c.players[1].villagers.value=0;},c=>{c.players[1].villagers.value=null;},
    c=>{c.players[1].usualVillagers.value=null;},c=>{c.players.pop();},
    c=>{c.mapId.value=9999;},c=>{c.mapId.value=10901;},c=>{c.mapId.value=null;},c=>{delete c.mapId;},
    c=>{c.moddedMap.value=null;},c=>{delete c.moddedMap;},
  ]){
    const c=standard(2,0);change(c);
    const groups=honourEligibility(c,2);
    assert.ok(startGroups.every(group=>groups[group].status==='PENDING'),String(change));
  }
});

test('synthetic starting military buildings switch off the start group, and unread ones hold it',()=>{
  const c=standard();
  c.players[1].militaryBuildings.value=1;
  assert.deepEqual(statuses(c),without('starting military buildings',startGroups));
  c.players[1].militaryBuildings.value=null;
  assert.deepEqual(statuses(c),without('PENDING',startGroups));
  delete c.players[1].militaryBuildings;
  assert.deepEqual(statuses(c),without('PENDING',startGroups));
});

test('synthetic extra Town Centers keep their existing rule and every official map is eligible',async()=>{
  const {OFFICIAL_MAPS}=await import('../lib/domain/officialMaps.js');
  assert.deepEqual(statuses(standard(2,2)),without('extra Town Centers',[...startGroups,'Forward and expansion']));
  for(const id of Object.keys(OFFICIAL_MAPS)){
    const c=standard();c.mapId.value=Number(id);
    assert.deepEqual(statuses(c),all('COUNTS'),id);
  }
});

const conflict=['raidsOut','battlesFought','greatBattles','assistsOut','cooperation','response'];
const water=change=>{const c=standard();change(c);return c;};
const waterCases={
  separated:c=>{c.sharedLandmass.value=false;},
  'mostly water':c=>{c.waterPercent.value=c.waterPercentMax.value=50.01;},
  'separated with unread shares':c=>{c.sharedLandmass.value=false;c.waterPercent.value=c.waterPercentMax.value=null;},
};
test('synthetic water maps switch off only raid and fight honours, and the rest still counts',()=>{
  for(const [name,change] of Object.entries(waterCases)){
    const c=water(change),game={gameConditions:c,players:c.players};
    assert.deepEqual(statuses(c),without('water map',['Raids and fights']),name);
    for(const id of conflict)assert.equal(cardEligibility(id,game).setting,'water map',id);
    for(const id of ['castle','forward','expansions','unitRequests','castles','goldControl'])assert.equal(cardEligibility(id,game).status,'COUNTS',id);
  }
  // Half water, or the genuine Four Lakes share, is not a water map while the players share the land.
  for(const share of [16.24,50])
    assert.deepEqual(statuses(water(c=>{c.waterPercent.value=c.waterPercentMax.value=share;})),all('COUNTS'));
});
test('water that cannot be read is Pending only when it could change the answer',()=>{
  for(const change of [c=>{c.sharedLandmass.value=null;},c=>{c.waterPercentMax.value=50.01;},c=>{delete c.waterPercent;},
    c=>{delete c.waterPercent;delete c.waterPercentMax;delete c.sharedLandmass;}])
    assert.deepEqual(statuses(water(change)),without('PENDING',['Raids and fights']),String(change));
  assert.deepEqual(statuses(water(c=>{c.waterPercentMax.value=49;})),all('COUNTS'));
});
test('raid and fight Statistics on a water map are unavailable, never zero, and leave comparisons',async()=>{
  const {qualifyStatistics,startExclusions}=await import('../lib/engines/statisticsQualification.js');
  const {conflictMeasures,measureSwitchedOff}=await import('../lib/engines/gameConditions.js');
  const run=c=>{
    const raw={gameConditions:c,participants:c.players};
    const player={values:Object.fromEntries([...conflictMeasures,'unitRequests'].map(id=>[id,0])),unavailable:{},models:{},composition:null,responseTimes:[3]};
    qualifyStatistics(player,{military:{engagements:{allyInteractionApplicability:{status:'applicable'},engagementEvidence:{battles:[]}}}},
      {observedUntilMs:3600000},{},startExclusions(raw));
    return player;
  };
  const sea=water(waterCases.separated),player=run(sea);
  for(const id of conflictMeasures){
    assert.equal(player.values[id],null,id);assert.match(player.unavailable[id],/water map/);
    assert.equal(measureSwitchedOff(id,{gameConditions:sea,players:sea.players}),true,id);
  }
  assert.deepEqual(player.responseTimes,[]);assert.equal(player.values.unitRequests,0);
  assert.match(run(water(c=>{c.sharedLandmass.value=null;})).unavailable.raidsOut,/does not show whether/);
  // A record made before terrain was read keeps its detected raids; only its honours wait.
  const old=water(c=>{delete c.waterPercent;delete c.waterPercentMax;delete c.sharedLandmass;});
  for(const c of [standard(),old])assert.ok(conflictMeasures.every(id=>run(c).values[id]===0));
});

test('measures taken from the starting Town Center are unavailable without one, never zero',async()=>{
  const {qualifyStatistics}=await import('../lib/engines/statisticsQualification.js');
  const ids=['forward','forwardEco','expansions','expansionTCs','extraTCs','secondTC','tcIdle','contact','enemySide',
    'scouting','garrisonsDuringRaids','villagers10','villagers20'];
  const run=homeAnchor=>{
    const player={values:Object.fromEntries([...ids,'raidsOut','townCenters'].map(id=>[id,0])),unavailable:{},models:{},composition:null};
    qualifyStatistics(player,{mapPresence:{homeAnchor,scoutCoverageAt5Minutes:{status:'ok'}}},{observedUntilMs:3600000});
    return player;
  };
  for(const method of ['initial_owned_object_centroid',null]){
    const player=run({method});
    for(const id of ids){assert.equal(player.values[id],null,id);assert.match(player.unavailable[id],/No starting Town Center/);}
    assert.equal(player.values.raidsOut,0);assert.equal(player.values.townCenters,0);
  }
  assert.ok(ids.every(id=>run({method:'initial_town_center'}).values[id]===0));
});

test('a start that switches Openings off clears the opening label and score in both projections',async()=>{
  const {projectStatistics}=await import('../lib/engines/statisticsExperience.js');
  const {augmentSeasonShowcase}=await import('../lib/engines/seasonShowcaseProjection.js');
  const home=['forward','forwardEco','expansions','expansionTCs','enemySide','contact'];
  const run=(c,methods=['initial_town_center','initial_town_center'])=>{
    const raw={scope:{observedUntilMs:3600000},gameConditions:c,participants:[1,2].map((slot,i)=>({playerId:slot,replaySlot:slot,
      buildOrder:{classification:{label:'Tower Rush'},executionScore:94.3,ruleVersion:'v1'},
      mapPresence:{modelVersion:'v1',homeAnchor:{method:methods[i]},forwardBuildings:{count:7},forwardEco:{count:7},expansionZones:{count:7},
        expansionTownCenters:{count:7},enemySideCommandPresence:{percent:7},enemyBaseContact:{atMs:7}}}))};
    const metadata={matchId:'m',gameId:'g',seasonId:null,eventId:null,format:'ONE_V_ONE',contextKey:'x',orderAtMs:1,revision:1,sourceHash:'a'.repeat(64),
      eligible:true,exclusionReason:null,affectsSeason:true,affectsLifetime:true,roster:[1,2].map(n=>({playerId:'p'+n,team:n})),
      mapping:[1,2].map(n=>({replaySlot:n,playerId:'p'+n}))};
    const base=projectStatistics(raw,metadata);
    // projectStatistics runs first, so its own result is copied before the Season projection.
    return [structuredClone(base).players[0],augmentSeasonShowcase(raw,base,metadata).players[0]];
  };
  const check=([base,season],opening,distances,reason)=>{
    for(const p of [base,season])assert.equal(p.opening,opening?'Tower Rush':null);
    assert.equal(season.values.buildOrderExecution,opening?94.3:null);
    for(const id of home)assert.equal(season.values[id],distances?7:null,id);
    for(const id of ['forward','expansions'])assert.equal(base.values[id],distances?7:null,id);
    if(reason)assert.match(season.unavailable.buildOrderExecution,reason);
  };
  check(run(standard()),true,true);
  const centroid='initial_owned_object_centroid';
  check(run(standard(2,0),[centroid,centroid]),false,false,/no starting Town Center/);
  check(run(standard(2,2)),false,false,/extra Town Centers/);
  for(const [change,reason] of [[c=>{c.startingAge.value=1;},/later starting age/],[c=>{c.resources.value=2;},/extra starting resources/],
    [c=>{c.players[1].villagers.value=9;},/extra Villagers/],[c=>{c.players[1].militaryBuildings.value=1;},/military buildings/]]){
    const c=standard();change(c);check(run(c),false,true,reason);
  }
  // An unread opponent start is Pending, but its spawn point must not stand in for a Town Center.
  const mixed=standard();mixed.players[1].townCenters.value=null;
  const [base,season]=run(mixed,['initial_town_center',centroid]);
  assert.equal(base.opening,null);assert.match(season.unavailable.buildOrderExecution,/was read for every player/);
  for(const id of ['buildOrderExecution','forward','forwardEco','enemySide','contact'])assert.equal(season.values[id],null,id);
  // Expansions are measured from the player's own Town Center, which was read.
  for(const id of ['expansions','expansionTCs'])assert.equal(season.values[id],7,id);
});

test('a mode that holds the honours Pending never erases raids and fights detected on land',async()=>{
  const {startExclusions}=await import('../lib/engines/statisticsQualification.js');
  const {measureExclusion}=await import('../lib/engines/gameConditions.js');
  const read=c=>[startExclusions({gameConditions:c,participants:c.players}).conflict,measureExclusion('raidsOut',{gameConditions:c,players:c.players})];
  const modes=[c=>{c.empireWars.value=true;},c=>{c.suddenDeath.value=true;},c=>{c.turbo.value=true;},c=>{c.allTechnologies.value=true;},
    c=>{c.endingAge.value=2;},c=>{c.mapId.value=9999;},c=>{c.empireWars.value=c.suddenDeath.value=null;}];
  for(const mode of modes){
    const land=water(mode);
    assert.equal(honourEligibility(land)['Raids and fights'].status,'PENDING');
    assert.deepEqual(read(land),[null,null],String(mode));
    const sea=water(c=>{mode(c);waterCases.separated(c);});
    assert.deepEqual(read(sea),['Switched off because of water map.','water map'],String(mode));
    assert.match(read(water(c=>{mode(c);c.sharedLandmass.value=null;}))[0],/does not show whether/);
  }
  assert.equal(read(water(c=>{c.customScenario.value=true;}))[1],'custom scenario');
});

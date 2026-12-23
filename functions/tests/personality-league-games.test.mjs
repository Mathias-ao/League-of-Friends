import test from 'node:test';
import assert from 'node:assert/strict';
import {personalityEligibility} from '../lib/engines/gameConditions.js';
import {qualifyPracticalBuild} from '../lib/engines/personalityV1/buildQualification.js';
import {LIVING_HISTORY_BALANCE as config} from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {aggregateRequired,leftOut,measured,pending} from '../lib/engines/personalityV1/livingHistoryMeasures.js';
import {livingGameMeasurements} from '../lib/integration/livingHistoryEvidence.js';
import {projectLivingHistory} from '../lib/integration/livingHistoryProjection.js';
import {projectSharedEconomicEvidence} from '../lib/integration/sharedEconomicEvidence.js';
import {genuineDuel,owner} from './support/genuine-personality.mjs';
import {standard} from './support/game-conditions.mjs';
import {lowElo} from './support/recordings.mjs';

const proof={automaticCostProducer:true,automaticOpportunityProducer:true};
const measure=(item,player=owner)=>livingGameMeasurements(item,player,config,proof);
const statuses=item=>{
  const {axes,marks}=measure(item);
  return {spending:axes.PROSPEROUS_MILITARIST.observation.status,
    others:[...new Set([axes.CAUTIOUS_DARING,axes.TRADITIONALIST_INNOVATOR,axes.SETTLER_EXPANSIONIST]
      .map(axis=>axis.observation.status).concat(Object.values(marks).map(mark=>mark.status)))]};
};
const values=(item,player)=>Object.values(measure(item,player).axes).map(({observation:{value}})=>
  value===null?null:Math.round(value*100)/100);
/** Synthetic: genuine Statistics with one recorded setting changed in memory. */
const changed=(item,change)=>{
  const statistics=structuredClone(item.statistics);
  change(statistics);
  return {...item,statistics};
};
const setting=(item,key,value)=>changed(item,s=>{s.gameConditions[key].value=value;});

const [arabia,desert,arena]=await Promise.all(['arabia','arabiandesert','arena']
  .map(map=>genuineDuel(lowElo('1v1_'+map+'_elo900.aoe2record'))));

test('genuine: Arabia keeps its results, Arabian Desert counts and Arena stays Pending',()=>{
  // Prosperous, Cautious, Traditionalist, Settler. The Arabia values equal the rated-only rule's.
  assert.deepEqual([values(arabia,'owner-1'),values(arabia,'owner-2')],[[100,null,null,40],[74.58,0,61.72,57.14]]);
  assert.deepEqual([values(desert,'owner-1'),values(desert,'owner-2')],[[28.69,0,null,40],[46.12,null,null,50]]);
  for(const [item,map] of [[arabia,9],[desert,216]]){
    assert.equal(item.statistics.matchFacts.rules.mapId.value,map);
    assert.equal(qualifyPracticalBuild(item,owner).spatial,true);
    assert.equal(projectSharedEconomicEvidence(item,owner).comparability.mapId,String(map));
  }
  assert.equal(qualifyPracticalBuild(arena,owner).spatial,false);
  assert.equal(projectSharedEconomicEvidence(arena,owner).comparability,null);
  assert.deepEqual(statuses(arena),{spending:'PENDING',others:['PENDING']});
});

test('synthetic: an unranked or unlabelled Game measures exactly like a ranked one',()=>{
  for(const item of [arabia,desert])for(const rated of [false,null]){
    const unranked=changed(item,s=>{
      s.matchFacts.rules.rated=rated===null?{value:null,status:'UNKNOWN'}:{...s.matchFacts.rules.rated,value:rated};
      s.matchFacts.headerFieldCandidates['de.rated']=rated;
    });
    for(const player of ['owner-1','owner-2']){
      assert.deepEqual(measure(unranked,player),measure(item,player));
      assert.deepEqual(qualifyPracticalBuild(unranked,player),qualifyPracticalBuild(item,player));
    }
  }
});

test('synthetic: a changed start or treaty leaves out early spending and holds the rest Pending',()=>{
  const cases={
    'later start':setting(arabia,'startingAge',1),
    'extra resources':setting(arabia,'resources',2),
    treaty:setting(arabia,'treaty',10),
    'extra Villagers':changed(arabia,s=>{s.gameConditions.players[1].villagers.value++;}),
    'extra Town Center':changed(arabia,s=>{s.gameConditions.players[0].townCenters.value++;}),
  };
  for(const [name,item] of Object.entries(cases)){
    assert.deepEqual(statuses(item),{spending:'LEFT_OUT',others:['PENDING']},name);
    assert.equal(qualifyPracticalBuild(item,owner).spatial,false,name);
  }
});

test('synthetic: custom scenarios, data mods and cheats measure nothing',()=>{
  for(const key of ['customScenario','dataMod','cheats'])
    assert.deepEqual(statuses(setting(arabia,key,true)),{spending:'LEFT_OUT',others:['LEFT_OUT']},key);
  // Every other switch-off together is still not an unsupported Game.
  const c=standard();
  for(const [key,value] of Object.entries({startingAge:1,population:250,speed:1,visibility:1,treaty:10}))c[key].value=value;
  assert.equal(personalityEligibility(c,2).others.status,'PENDING');
});

test('synthetic: a missing, partial or unlisted setting is Pending, never standard',()=>{
  const cases={
    'no record':changed(arabia,s=>{delete s.gameConditions;}),
    'empty record':changed(arabia,s=>{s.gameConditions={};}),
    'missing player':changed(arabia,s=>{s.gameConditions.players.pop();}),
    'larger population':setting(arabia,'population',250),
    turbo:setting(arabia,'turbo',true),
    'no source':changed(arabia,s=>{s.gameConditions.startingAge.source='';}),
  };
  for(const key of ['startingAge','resources','population','treaty','customScenario','dataMod','cheats'])
    cases['unreadable '+key]=setting(arabia,key,null);
  for(const [name,item] of Object.entries(cases))
    assert.deepEqual(statuses(item),{spending:'PENDING',others:['PENDING']},name);
  // 02: these switch off only speed-of-play and scouting honours.
  for(const [key,value] of [['speed',2],['speed',1],['visibility',1]])
    assert.deepEqual(measure(setting(arabia,key,value)),measure(arabia),key);
});

test('a left-out Game does not hold back or lower the other Game of its Battle',()=>{
  assert.deepEqual(aggregateRequired([measured(40),leftOut]),measured(40));
  assert.deepEqual(aggregateRequired([measured(40),leftOut,pending]),pending);
  assert.equal(aggregateRequired([leftOut,leftOut]).status,'UNAVAILABLE');
  const project=change=>{
    const second=changed(desert,change);
    Object.assign(second,{game:{...second.game,id:'g2',gameNumber:2},
      source:{...second.source,gameId:'g2',authorityRevision:'2'.repeat(64)}});
    const sources=[arabia,second];
    const {sliders}=projectLivingHistory(owner,[{battleId:'battle',gameIds:['g1','g2'],sources}],[],config,
      new Map(sources.map(item=>[item.source.authorityRevision,proof])));
    return Object.fromEntries(sliders.map(row=>[row.axis,row.comparableBattles]));
  };
  const feudal=project(s=>{s.gameConditions.startingAge.value=1;});
  assert.equal(feudal.PROSPEROUS_MILITARIST,1);
  assert.equal(feudal.SETTLER_EXPANSIONIST,0,'Pending still holds the Battle');
  assert.equal(project(s=>{s.gameConditions.customScenario.value=true;}).SETTLER_EXPANSIONIST,1);
  assert.equal(project(s=>{delete s.gameConditions;}).PROSPEROUS_MILITARIST,0);
});

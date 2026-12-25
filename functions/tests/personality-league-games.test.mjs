import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {automaticMilitaryOpportunity} from '../lib/engines/personalityV1/militaryOpportunity.js';
import {qualifyPracticalBuild} from '../lib/engines/personalityV1/buildQualification.js';
import {LIVING_HISTORY_BALANCE as config} from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {aggregateRequired,leftOut,measured,pending} from '../lib/engines/personalityV1/livingHistoryMeasures.js';
import {OTHER_BUILDINGS,STRATEGIC_BUILDINGS,livingGameMeasurements} from '../lib/integration/livingHistoryEvidence.js';
import {projectLivingHistory} from '../lib/integration/livingHistoryProjection.js';
import {settlementEvidence} from '../lib/integration/personalityHistory.js';
import {profileStatistics} from '../lib/integration/profileStatistics.js';
import {nativeContestedCommandEvidence} from '../lib/engines/nativeStatisticsDetail.js';
import {projectSharedEconomicEvidence} from '../lib/integration/sharedEconomicEvidence.js';
import {livingShip} from '../lib/engines/personalityV1/livingMilitaryTaxonomy.js';
import {genuineDuel,owner} from './support/genuine-personality.mjs';
import {lowElo,recordingPath} from './support/recordings.mjs';

const proof={automaticCostProducer:true,automaticOpportunityProducer:true};
const measure=(item,player=owner)=>livingGameMeasurements(item,player,config,proof);
const axes=['PROSPEROUS_MILITARIST','CAUTIOUS_DARING','TRADITIONALIST_INNOVATOR','SETTLER_EXPANSIONIST'];
/** Owner table, 08 section 9: C counts, X left out, P Pending. Axes in order, then identity marks. */
const allowed=item=>{
  const e=qualifyPracticalBuild(item,owner).eligibility,code={COUNTS:'C',SWITCHED_OFF:'X',PENDING:'P'};
  return axes.map(axis=>code[e.axes[axis].status]).join('')+' '+code[e.marks.status];
};
/** What a Game actually yields must equal its unchanged measurement wherever the table counts it. */
const checkMeasures=(item,original,table)=>{
  for(const player of ['owner-1','owner-2']){
    const now=measure(item,player),before=measure(original,player);
    const expected=(code,observation)=>code==='C'?observation:code==='X'?leftOut:pending;
    axes.forEach((axis,i)=>assert.deepEqual(now.axes[axis].observation,expected(table[i],before.axes[axis].observation),axis));
    for(const key of Object.keys(now.marks))assert.deepEqual(now.marks[key],expected(table[5],before.marks[key]),key);
  }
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

const [arabia,desert,arena,feudal]=await Promise.all([...['arabia','arabiandesert','arena']
  .map(map=>lowElo('1v1_'+map+'_elo900.aoe2record')),
  recordingPath('current-188329-settings','4v4_arabia_elo800-1400.aoe2record')].map(genuineDuel));

test('genuine: Arabia and Arabian Desert keep their results and Arena now counts',()=>{
  // Prosperous, Cautious, Traditionalist, Settler. Requests cancelled in the queue do not count.
  assert.deepEqual([values(arabia,'owner-1'),values(arabia,'owner-2')],[[100,100,null,40],[75.28,0,61.72,57.14]]);
  assert.deepEqual([values(desert,'owner-1'),values(desert,'owner-2')],[[28.76,0,null,40],[45.92,null,null,50]]);
  // The Arena Game lasts 20:46: spending is measured, and settlement still needs 30:00.
  assert.deepEqual([values(arena,'owner-1'),values(arena,'owner-2')],[[92.94,null,null,null],[28.25,null,null,null]]);
  assert.equal(settlementEvidence(arena,owner).reason,'OBSERVED_CLOCK_OR_BODY_INCOMPLETE');
  for(const [item,map] of [[arabia,9],[desert,216],[arena,29]]){
    assert.equal(allowed(item),'CCCC C');
    assert.equal(item.statistics.matchFacts.rules.mapId.value,map);
    assert.equal(qualifyPracticalBuild(item,owner).spatial,true);
    assert.equal(projectSharedEconomicEvidence(item,owner).comparability.mapId,String(map));
  }
  for(const item of [arabia,desert,arena,feudal])assert.equal(item.statistics.gameConditions.endingAge.value,3);
});

test('genuine: the statistics a stored profile keeps in memory measure exactly like the complete artifact',()=>{
  for(const item of [arabia,desert,arena,feudal])for(const {playerId:player,replaySlot:slot} of item.source.roster){
    const keep=projection=>({...item,statistics:profileStatistics(item.statistics,slot,projection)});
    const living=keep('LIVING_HISTORY'),personality=keep('PERSONALITY');
    assert.deepEqual(measure(living,player),measure(item,player));
    for(const kept of [living,personality]){
      assert.deepEqual(qualifyPracticalBuild(kept,player),qualifyPracticalBuild(item,player));
      assert.deepEqual(projectSharedEconomicEvidence(kept,player),projectSharedEconomicEvidence(item,player));
      assert.deepEqual(settlementEvidence(kept,player),settlementEvidence(item,player));
    }
    const commands=nativeContestedCommandEvidence(item.statistics,slot);
    assert.ok(Array.isArray(commands));
    assert.deepEqual(nativeContestedCommandEvidence(personality.statistics,slot),commands);
    assert.ok(JSON.stringify(personality.statistics).length<JSON.stringify(item.statistics).length/2);
  }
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

const nomad=item=>changed(item,s=>{
  for(const p of s.gameConditions.players)p.townCenters.value=0;
  for(const p of s.participants)p.mapPresence.homeAnchor.method='initial_owned_object_centroid';
});
test('synthetic: played settings leave out exactly what the owner decided, and effects add up',()=>{
  const start='XCCC X',treaty='XXCX X';
  const cases={
    'extra resources':[setting(arabia,'resources',2),start],
    'extra Villagers':[changed(arabia,s=>{s.gameConditions.players[1].villagers.value++;}),start],
    'extra Town Center':[changed(arabia,s=>{s.gameConditions.players[0].townCenters.value++;}),start],
    'starting military buildings':[changed(arabia,s=>{s.gameConditions.players[1].militaryBuildings.value=1;}),start],
    'no starting Town Center':[nomad(arabia),'XXCX X'],
    'separated by water':[setting(arabia,'sharedLandmass',false),'CXCX X'],
    'mostly water':[setting(setting(arabia,'waterPercentMax',60),'waterPercent',60),'CXCX X'],
    'separated by water, no starting Town Center':[setting(nomad(arabia),'sharedLandmass',false),'XXCX X'],
    'modded map':[setting(arabia,'moddedMap',true),'XXXX X'],
    treaty:[setting(arabia,'treaty',10),treaty],
    'treaty and extra resources':[setting(setting(arabia,'treaty',10),'resources',2),treaty],
    'population 250':[setting(arabia,'population',250),'CCCC X'],
    'population 250 and extra resources':[setting(setting(arabia,'population',250),'resources',2),start],
    'fast speed':[setting(arabia,'speed',2),'CCCC C'],
    'slow speed':[setting(arabia,'speed',1),'CCCC C'],
    'explored map':[setting(arabia,'visibility',1),'CCCC C'],
    'custom scenario':[setting(arabia,'customScenario',true),'XXXX X'],
    'data mod':[setting(arabia,'dataMod',true),'XXXX X'],
    cheats:[setting(arabia,'cheats',true),'XXXX X'],
  };
  for(const [name,[item,table]] of Object.entries(cases)){
    assert.equal(allowed(item),table,name);
    // The header still says standard resources, which these in-memory cases also change.
    if(/resources/.test(name)){
      item.statistics.matchFacts.rules.startingResourcesId.value=2;
      item.statistics.matchFacts.headerFieldCandidates['de.starting_resources_id']=2;
    }
    checkMeasures(item,arabia,table);
  }
});

const later=(item,age)=>changed(item,s=>{
  s.gameConditions.startingAge.value=age;
  s.matchFacts.rules.startingAgeId.value=age;
  s.matchFacts.headerFieldCandidates['de.starting_age_id']=age;
  // A Game that starts in an age has no request to advance to it.
  for(const row of s.livingHistoryEvidence.participants)row.ageEvidence.firstRequests=
    row.ageEvidence.firstRequests.filter(r=>r.kind!=='technology'||![101,102,103].slice(0,age).includes(r.id));
});
test('synthetic: a later start keeps placements and military variety, alone and with a treaty',()=>{
  const item=later(arabia,1),both=setting(item,'treaty',10);
  assert.equal(allowed(item),'XCCC X');
  assert.equal(allowed(both),'XXCX X');
  const read=x=>axes.map(axis=>measure(x,'owner-2').axes[axis].observation);
  const [,daring,innovator,settler]=read(arabia);
  assert.equal(innovator.status,'QUALIFIED');
  assert.equal(read(item)[0],leftOut);
  assert.deepEqual([read(item)[1],read(item)[3]],[daring,settler]);
  assert.equal(read(item)[2].status,'QUALIFIED');
  assert.deepEqual(read(both),[leftOut,leftOut,read(item)[2],leftOut]);
  // A request for an age the start already reached contradicts the recorded start.
  const conflict=changed(item,s=>{s.livingHistoryEvidence=arabia.statistics.livingHistoryEvidence;});
  assert.equal(read(conflict)[2],pending);
});

test('genuine: a Feudal start proves its ages only from the recorded starting age',()=>{
  // The only genuine changed starts are team Games, so they test this derivation, not Personality itself.
  const s=feudal.statistics,layer=s.livingHistoryEvidence;
  assert.equal(s.gameConditions.startingAge.value,1);
  assert.equal(qualifyPracticalBuild(feudal,owner).admitted,false);
  const derive=(row,age)=>automaticMilitaryOpportunity(188329,s.entityCatalogVersion,
    s.matchFacts.players.find(p=>p.replaySlot===row.replaySlot).civilization.rawId,row.ageEvidence,layer.observedUntilMs,age);
  assert.equal(layer.participants.filter(row=>derive(row,0)).length,0);
  assert.ok(layer.participants.filter(row=>derive(row,1)).length>0);
});

test('synthetic: unread water leaves the map family unknown and holds only the measures that need it',()=>{
  const family=item=>{const q=qualifyPracticalBuild(item,'owner-2');return [q.context.mapFamily,q.admitted,q.spatial];};
  assert.deepEqual(family(arabia),['LAND',true,true]);
  assert.deepEqual(family(setting(arabia,'sharedLandmass',false)),['WATER',true,false]);
  assert.deepEqual(family(setting(arabia,'sharedLandmass',null)),[null,true,false]);
});

test('synthetic: a changed start or larger population is never a standard economy for shared consumers',()=>{
  for(const item of [later(arabia,1),setting(arabia,'population',250),setting(arabia,'treaty',10)]){
    assert.equal(qualifyPracticalBuild(item,owner).spatial,false);
    const {measures,villagerRequestBounds}=projectSharedEconomicEvidence(item,owner);
    for(const key of ['startingVillagers','plausibleNetVillagerRequests','additionalTownCenterSites','nominalAdditionalHousingCapacity'])
      assert.equal(measures[key].reason,'STANDARD_LAND_CONTEXT_UNQUALIFIED');
    assert.equal(villagerRequestBounds,null);
  }
  assert.equal(projectSharedEconomicEvidence(later(arabia,1),owner).comparability.startFamily,'CHANGED');
  assert.equal(projectSharedEconomicEvidence(setting(arabia,'treaty',10),owner).comparability,null);
});

test('synthetic: unlocked teams change nothing in a 1v1',()=>{
  for(const item of [arabia,desert]){
    const unlocked=changed(item,s=>{
      s.matchFacts.rules.lockTeams.value=false;
      s.matchFacts.headerFieldCandidates['de.lock_teams']=false;
    });
    for(const player of ['owner-1','owner-2'])assert.deepEqual(measure(unlocked,player),measure(item,player));
  }
});

test('synthetic: a missing, partial or unlisted setting is Pending, never standard',()=>{
  const cases={
    'no record':[changed(arabia,s=>{delete s.gameConditions;}),'PPPP P'],
    'empty record':[changed(arabia,s=>{s.gameConditions={};}),'PPPP P'],
    'missing player':[changed(arabia,s=>{s.gameConditions.players.pop();}),'PPPP P'],
    'other slots':[changed(arabia,s=>{s.gameConditions.players.forEach((p,i)=>{p.replaySlot=i+3;});}),'PPPP P'],
    'one other slot':[changed(arabia,s=>{s.gameConditions.players[1].replaySlot=3;}),'PPPP P'],
    'repeated slot':[changed(arabia,s=>{s.gameConditions.players[1].replaySlot=1;}),'PPPP P'],
    'unreadable Ending Age':[setting(arabia,'endingAge',null),'PPPP P'],
    'custom scenario with a capped Ending Age':[setting(setting(arabia,'endingAge',2),'customScenario',true),'XXXX X'],
    'no source':[changed(arabia,s=>{s.gameConditions.startingAge.source='';}),'PPPP P'],
    'unreadable water':[setting(arabia,'sharedLandmass',null),'CPCP P'],
    'unknown map':[setting(arabia,'mapId',9999),'PPPP P'],
    'unread modded map':[setting(arabia,'moddedMap',null),'PPPP P'],
    'unreadable treaty':[setting(arabia,'treaty',null),'PPCP P'],
    'unreadable population':[setting(arabia,'population',null),'CCCC P'],
    'unreadable start under a treaty':[setting(setting(arabia,'treaty',10),'startingAge',null),'XXPX X'],
  };
  for(const key of ['empireWars','turbo','suddenDeath','allTechnologies'])cases[key]=[setting(arabia,key,true),'PPPP P'];
  for(const age of [0,1,2,4])cases['Ending Age '+age]=[setting(arabia,'endingAge',age),'PPPP P'];
  for(const key of ['startingAge','resources','customScenario','dataMod','cheats'])
    cases['unreadable '+key]=[setting(arabia,key,null),'PPPP P'];
  for(const [name,[item,table]] of Object.entries(cases)){
    assert.equal(allowed(item),table,name);
    checkMeasures(item,arabia,table);
  }
});

const project=(items,together)=>{
  const sources=items.map((item,i)=>{
    const id='g'+(i+1),battle=together?'battle':'battle'+i,digest=String(i+1).repeat(64);
    // Repeated genuine Statistics stand in for further Games of one career.
    const statistics=structuredClone(item.statistics);
    statistics.source.replaySha256=statistics.matchFacts.source.replaySha256=digest;
    return {...item,statistics,game:{...item.game,id,gameNumber:together?i+1:1,matchId:battle},
      match:{...item.match,id:battle,firstCompletedAt:{toMillis:()=>1000+i}},
      source:{...item.source,gameId:id,matchId:battle,battleId:battle,sourceHash:digest,authorityRevision:digest,gameGuid:id}};
  });
  const battles=together?[{battleId:'battle',gameIds:sources.map(s=>s.source.gameId),sources}]:
    sources.map(s=>({battleId:s.source.battleId,gameIds:[s.source.gameId],sources:[s]}));
  return Object.fromEntries(projectLivingHistory(owner,battles,[],config,
    new Map(sources.map(s=>[s.source.authorityRevision,proof]))).sliders.map(s=>[s.axis,s]));
};
const civilization=(item,id)=>changed(item,s=>{
  for(const p of s.matchFacts.players)p.civilization.rawId=id;
  for(const p of s.sharedEconomicEvidence.participants)p.civilizationRawId=id;
});
const played=item=>item.statistics.matchFacts.players.find(p=>p.replaySlot===1).civilization.rawId;

test('Games on different official maps and with different civilizations count together for one Personality',()=>{
  const [a,d]=[arabia,desert];
  assert.notEqual(played(a),played(d),'the two genuine Games have different civilizations');
  assert.equal(qualifyPracticalBuild(a,owner).admitted&&qualifyPracticalBuild(d,owner).admitted,true);
  const mixed=project([a,d,a]);
  for(const axis of ['PROSPEROUS_MILITARIST','SETTLER_EXPANSIONIST'])assert.equal(mixed[axis].comparableBattles,3,axis);
  assert.equal(mixed.SETTLER_EXPANSIONIST.status,'READY');
  // Only the grouping ignores the civilization: one-civilization careers give the same sliders for the same measures.
  for(const axis of ['PROSPEROUS_MILITARIST','SETTLER_EXPANSIONIST'])
    assert.deepEqual(project([a,d,a].map(item=>civilization(item,1)))[axis],mixed[axis]);
  // An unknown civilization holds that Game Pending and does not join the group.
  const unknown=civilization(d,null);
  assert.ok(Object.values(measure(unknown).axes).every(axis=>axis.observation.status==='PENDING'));
  assert.equal(project([a,unknown]).SETTLER_EXPANSIONIST.comparableBattles,1);
  // One Battle over both maps, and an ordinary with a changed start, also combine.
  assert.equal(project([a,d],true).PROSPEROUS_MILITARIST.comparableBattles,1);
  assert.equal(project([a,later(d,1)]).SETTLER_EXPANSIONIST.comparableBattles,2);
});

test('synthetic: one warship or Transport Ship leaves out military variety and identity progress, a Fishing Ship does not',()=>{
  const withUnit=(unitId,by30)=>changed(arabia,s=>{
    for(const p of s.livingHistoryEvidence.participants)p.militaryRequests.push({unitId,quantity:1,interval:by30?2:3,by30});
  });
  for(const id of [539,545])for(const by30 of [true,false]){
    const now=measure(withUnit(id,by30),'owner-2'),before=measure(arabia,'owner-2');
    assert.equal(now.axes.TRADITIONALIST_INNOVATOR.observation,leftOut);
    for(const axis of ['PROSPEROUS_MILITARIST','CAUTIOUS_DARING','SETTLER_EXPANSIONIST'])assert.deepEqual(now.axes[axis],before.axes[axis]);
    for(const [key,mark] of Object.entries(now.marks))
      assert.deepEqual(mark,key==='ECONOMY'&&!by30?before.marks.ECONOMY:leftOut,key);
  }
  // Fishing Ships and Trade Cogs are economy: the worker never lists them as military requests.
  assert.ok([13,17].every(id=>!livingShip(id)));
  const [a,ship]=[arabia,withUnit(539,true)];
  assert.equal(project([ship,a],true).PROSPEROUS_MILITARIST.comparableBattles,1);
});

test('a left-out Game does not hold back or lower the other Game of its Battle',()=>{
  assert.deepEqual(aggregateRequired([measured(40),leftOut]),measured(40));
  assert.deepEqual(aggregateRequired([measured(40),leftOut,pending]),pending);
  assert.equal(aggregateRequired([leftOut,leftOut]).status,'UNAVAILABLE');
  const [a,d]=[arabia,desert];
  const battles=item=>axes.map(axis=>project([a,item],true)[axis].comparableBattles);
  const [spending,,,settler]=battles(setting(d,'treaty',10));
  assert.deepEqual([spending,settler],[1,1]);
  const scenario=battles(setting(d,'customScenario',true));
  assert.deepEqual([scenario[0],scenario[3]],[1,1]);
  const unread=battles(changed(d,s=>{delete s.gameConditions;}));
  assert.deepEqual([unread[0],unread[3]],[0,0]);
});

/** Synthetic: the genuine Arabia Game with only these buildings placed, in recorded sectors. */
const daring=(placed,balance=config)=>{
  const item=changed(arabia,s=>{
    const sectors=s.participants.find(p=>p.playerId===1).mapPresence.buildingSectors;
    sectors.evidence=placed.map(([buildingId,sector],i)=>({buildingId,sector,sourceEventId:'placed-'+i,atMs:i,position:{x:10+i,y:10}}));
    sectors.classifiedPlacementCount=placed.length;
  });
  return livingGameMeasurements(item,owner,balance,proof).axes.CAUTIOUS_DARING.observation;
};
const home=(count,id=12)=>Array.from({length:count},()=>[id,'home']);
test('synthetic: a quarter of the strategic buildings forward is fully Daring',()=>{
  const score=(forward,all)=>daring([...home(all-forward),...Array.from({length:forward},()=>[87,'forward'])]).value;
  assert.deepEqual([[0,4],[1,20],[1,10],[1,5],[1,4],[2,4],[4,4]].map(([forward,all])=>score(forward,all)),[0,20,40,80,100,100,100]);
  // The approval record holds the number.
  assert.equal(daring([...home(9),[87,'forward']],{...config,forwardShareMultiplier:1}).value,10);
});
test('synthetic: Donjon, Bombard Tower and Fortified Church count; an Outpost and every other building do not',()=>{
  for(const id of [236,1665,1806])assert.equal(daring([...home(3),[id,'forward']]).value,100);
  // Nearest miss: only three strategic buildings, whatever else stands forward.
  for(const id of [598,804,665,673,199,2556,1808,1734,1889])assert.deepEqual(daring([...home(3),[id,'forward']]),pending);
  for(const id of [598,804,665,673,199,2556,1808,1734,1889])assert.equal(daring([...home(4),[id,'forward']]).value,0);
  // A building the catalogue does not know could be strategic.
  assert.deepEqual(daring([...home(4),[99999,'forward']]),pending);
  assert.equal(daring([...home(4),[87,'midMap']]).value,0);
});
test('every building of the worker catalogue is either strategic or ignored, never both',()=>{
  const ids=(name,part)=>Object.keys(JSON.parse(readFileSync(new URL('../../replay-tools/entity-catalog/'+name,import.meta.url)))[part]).map(Number);
  assert.deepEqual([...STRATEGIC_BUILDINGS,...OTHER_BUILDINGS].sort((a,b)=>a-b),
    [...new Set([...ids('aoe2de-188329-v2.json','buildings'),...ids('game-data-188329-gate-foundations.json','foundations')])].sort((a,b)=>a-b));
});

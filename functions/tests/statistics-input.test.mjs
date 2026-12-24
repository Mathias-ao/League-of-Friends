/** Recordings made before the input correction keep their numbers. They must never meet corrected ones. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {StatisticsExperience,projectStatistics} from '../lib/engines/statisticsExperience.js';
import {augmentSeasonShowcase} from '../lib/engines/seasonShowcaseProjection.js';
import {standard} from './support/game-conditions.mjs';

const INPUT='AOF_STATISTICS_INPUT_V2';
const families=Object.fromEntries(['infantry','archers','cavalry','siege','monks','warships','navalSupport','otherLandMilitary','specialMilitary'].map(id=>[id,0]));
function game(index,inputVersion,raids=[1,2],change=()=>{}){
  const participant=slot=>({playerId:slot,replaySlot:slot,buildOrder:{label:inputVersion?'Scout Rush':'Archer Rush',executionScore:80,ruleVersion:'B2'},
    opening:{modelVersion:'O6',ageUp:{feudal:{clickAtMs:500000,ageUpAtMs:630000,researchDurationMs:130000}},wallTilesBeforeFeudal:{count:3},
      housesBeforeFeudal:{count:2},wallStyle:{label:'open'},firstMilitaryUnitQueued:{atMs:700000,unit:{name:'Scout Cavalry'}}},
    economy:{modelVersion:'E5',villagersTrained:{count:90},housesBuilt:{count:9}},
    military:{modelVersion:'M5',militaryUnitsTrained:{count:10},composition:{...families,...(inputVersion?{cavalry:10}:{archers:10})},
      engagements:{modelVersion:'R3',engagementModelVersion:'G4',raidsInitiated:raids[slot-1]}},
    mapPresence:{modelVersion:'P8',homeAnchor:{method:'initial_town_center'},wallTiles:{totalWallTiles:7}},
    execution:{modelVersion:'X2',apm:20+slot}});
  const raw={scope:{observedUntilMs:3600000,...(inputVersion?{inputVersion}:{})},gameConditions:standard(2),participants:[1,2].map(participant)};
  change(raw);
  const metadata={matchId:'m'+index,gameId:'g',seasonId:'s',eventId:null,format:'ONE_V_ONE',contextKey:'same',orderAtMs:index+1,revision:1,
    sourceHash:'hash-'+index,eligible:true,exclusionReason:null,affectsSeason:true,affectsLifetime:true,
    roster:[1,2].map(n=>({playerId:'p'+n,team:n})),mapping:[1,2].map(n=>({replaySlot:n,playerId:'p'+n}))};
  return augmentSeasonShowcase(raw,projectStatistics(raw,metadata),metadata);
}

test('only measures that read the corrected input carry its version',()=>{
  const [before,after]=[game(0),game(1,INPUT)].map(g=>g.players[0].models);
  for(const id of ['feudal','earlyWalls','housesBeforeFeudal','wallStyle','villagerRequests','firstMilitaryUnit','raidsOut','battlesFought','unitRequests','buildOrderExecution','scouting'])
    assert.equal(after[id],before[id]+'+'+INPUT,id);
  for(const id of ['apm','walls','housesBuilt','castles','tributeSent','marketSales','forward','townCenters'])assert.equal(after[id],before[id],id);
  assert.ok(Object.values(before).every(model=>!model.includes(INPUT)));
});

test('old and corrected numbers are never added, ranked or beaten against each other',()=>{
  const mixed=[game(0,'',[9,1]),game(1,INPUT,[2,3]),game(2,INPUT,[4,3])],engine=new StatisticsExperience(mixed);
  const row=engine.aggregate().find(p=>p.playerId==='p1');
  assert.deepEqual([row.values.raidsOut.value,row.values.raidsOut.samples],[6,2]);
  assert.deepEqual(row.values.raidsOut.excludedModels,['R3']);
  assert.equal(row.values.walls.samples,3,'what did not change still counts everywhere');
  // Each version holds its own record, and the opening, army and main unit come from the same Games.
  assert.deepEqual(engine.records().filter(r=>r.metricId==='raidsOut').map(r=>[r.value,r.model]),[[9,'R3'],[4,'R3+'+INPUT]]);
  assert.equal(row.opening,'Scout Rush (2/2)');
  assert.deepEqual([row.composition.cavalry,row.composition.archers],[100,0]);
  const best=new StatisticsExperience([0,1,2].map(i=>game(i,'',[1,1])).concat(game(3,INPUT,[8,1])));
  assert.equal(best.personalBests('p1').find(r=>r.metricId==='raidsOut'),undefined);
});

test('an unknown age time is open with its reason, never zero or the standard time',()=>{
  const player=game(0,INPUT,[1,2],raw=>{
    const {opening}=raw.participants[0];
    Object.assign(opening.ageUp.feudal,{ageUpAtMs:null,researchDurationMs:null});
    opening.wallTilesBeforeFeudal.count=opening.housesBeforeFeudal.count=null;
  }).players[0];
  for(const id of ['feudal','earlyWalls','housesBeforeFeudal']){
    assert.equal(player.values[id],null,id);assert.match(player.unavailable[id],/age time .* is unknown/,id);
  }
  assert.match(player.unavailable.castle,/Not observed/);
});

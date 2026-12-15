import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {automaticMilitaryOpportunity} from '../lib/engines/personalityV1/militaryOpportunity.js';
import {MILITARY_OPPORTUNITY_188329 as table} from '../lib/engines/personalityV1/militaryOpportunity188329.js';
import {buildOpportunityTable} from '../../scripts/build-military-opportunity-table.mjs';

const V='AOF_ENTITY_CATALOG_V1_2',MIN=60_000,BRITONS=1;
const req=(kind,id,atMs)=>({kind,id,atMs});
// Controlled Britons Game: Feudal requested at 2 min and proven by an Archer at 7 min;
// Castle requested at 15 min and proven by a Monastery at 22 min; no Imperial request.
const evidence=(extra=[])=>({version:'AOF_AGE_EVIDENCE_V1',complete:true,firstRequests:[
  req('technology',101,2*MIN),req('unit',4,7*MIN),req('technology',102,15*MIN),req('building',104,22*MIN),...extra]});
const derive=(e=evidence(),clock=50*MIN,civ=BRITONS,build=188329)=>automaticMilitaryOpportunity(build,V,civ,e,clock);
const CASTLE=['FOOT_ARCHERS','INFANTRY','MELEE_CAVALRY','MONKS','MOUNTED_RANGED','SIEGE'];

test('opportunity intervals exist only where the observed age is proven constant',()=>{
  const o=derive();
  assert.equal(o.opportunityKey,'BUILD_188329_CIV_1');
  assert.deepEqual(o.families.whole,CASTLE);
  // 0-10 contains the Feudal request; 10-20 contains the Castle request; 20-30 is
  // Castle only from 22 min. 30-40 and 40-50 are proven Castle throughout.
  assert.deepEqual(Object.keys(o.families.intervals),['3','4']);
  assert.deepEqual(o.families.intervals['3'],CASTLE);
  assert.ok(o.traditions.includes('UNIQUE')&&o.traditions.includes('MONKS')&&!o.traditions.includes('ELEPHANTS'));
  // An Imperial request without Imperial proof leaves the final age unproven.
  assert.equal(derive(evidence([req('technology',103,45*MIN)])),null);
  // With Imperial proof (Trebuchet), the interval before the request still counts.
  const imperial=derive(evidence([req('technology',103,41*MIN),req('unit',331,49*MIN)]));
  assert.deepEqual(Object.keys(imperial.families.intervals),['3']);
});

test('inconsistent, incomplete or unsupported evidence fails closed',()=>{
  const cases={
    incomplete:[{...evidence(),complete:false}],
    version:[{...evidence(),version:'OTHER'}],
    proofBeforeAdvancement:[evidence([req('building',82,10*MIN)])],
    castleBeforeFeudal:[{...evidence(),firstRequests:[req('technology',102,MIN),req('technology',101,2*MIN)]}],
    duplicate:[evidence([req('unit',4,8*MIN)])],
    beyondClock:[evidence([req('unit',38,51*MIN)])],
    badKind:[evidence([req('object',4,8*MIN)])],
  };
  for(const [name,[e]] of Object.entries(cases))assert.equal(derive(e),null,name);
  assert.equal(derive(evidence(),50*MIN,46),null,'Chronicles civilization has no pinned tree');
  assert.equal(derive(evidence(),50*MIN,BRITONS,185872),null,'no table for build');
  assert.equal(automaticMilitaryOpportunity(188329,'AOF_ENTITY_CATALOG_V1_1',BRITONS,evidence(),50*MIN),null);
});

test('only civilization-independent ages are evidence (Siege Workshop, Serjeant excluded)',()=>{
  const civ=name=>Object.values(table.civs).find(c=>c.tree===name);
  const all=c=>Object.values(c.evidence).flat();
  // Cumans build the Siege Workshop in Feudal; Sicilians train Serjeants from a Feudal Donjon.
  assert.ok(Object.values(table.civs).every(c=>!all(c).includes('b49')));
  assert.ok(!all(civ('SICILIANS')).includes('u1658'));
  assert.ok(civ('BRITONS').evidence['3'].includes('b104'));
  // Availability itself keeps the civilization-specific age.
  assert.ok(civ('CUMANS').units['2'].includes(1258)&&civ('BRITONS').units['3'].includes(1258));
});

test('the committed table is reproducible from its pinned trees and catalogue',async()=>{
  const catalogText=readFileSync(new URL('../../replay-tools/entity-catalog/aoe2de-188329-v2.json',import.meta.url),'utf8');
  const {createHash}=await import('node:crypto');
  assert.equal(createHash('sha256').update(catalogText).digest('hex'),table.catalogSha256);
  assert.equal(table.source.commit,'e56728e76b7d08301fba7b18d5f16bc8554c109a');
  assert.equal(Object.keys(table.civs).length,56);
  // Builder semantics on a controlled tree: NotAvailable omitted, ages kept, non-military excluded.
  const tree={units_techs:[{node_id:4,node_type:'Unit',node_status:'ResearchedCompleted',age_id:2},
    {node_id:5,node_type:'Unit',node_status:'NotAvailable',age_id:4},
    {node_id:83,node_type:'Unit',node_status:'ResearchedCompleted',age_id:1},
    {node_id:24,node_type:'UnitUpgrade',node_status:'ResearchRequired',age_id:3},
    {node_id:22,node_type:'Research',node_status:'ResearchedCompleted',age_id:3}],
    buildings:[{node_id:49,node_status:'ResearchedCompleted',age_id:3},{node_id:12,node_status:'ResearchedCompleted',age_id:1}]};
  const five=Object.fromEntries([1,2,3,4,5].map(i=>['X'+i,tree]));
  const built=buildOpportunityTable(five,Object.fromEntries([1,2,3,4,5].map(i=>[i,'X'+i])),JSON.parse(catalogText),{}).civs['1'];
  assert.deepEqual(built.units,{1:[],2:[4],3:[],4:[]});
  assert.deepEqual(built.evidence,{2:['u4'],3:['b49','t22','u24'],4:[]});
  // Below the consensus minimum nothing is evidence.
  const four=Object.fromEntries([1,2,3,4].map(i=>['X'+i,tree]));
  assert.deepEqual(buildOpportunityTable(four,Object.fromEntries([1,2,3,4].map(i=>[i,'X'+i])),JSON.parse(catalogText),{})
    .civs['1'].evidence,{2:[],3:[],4:[]});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {LIVING_HISTORY_BALANCE as config,LIVING_HISTORY_BALANCE_DIGEST,validateLivingHistoryConfig}
  from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {aggregateRequired,economyMark,identitySeries,measured,militaryMarks,pending,personalitySeries,
  prosperousMilitarist,recentWindowIsAmbiguous,traditionalistInnovator} from '../lib/engines/personalityV1/livingHistoryMeasures.js';
import {livingCatalogSha256,livingMilitaryUnit} from '../lib/engines/personalityV1/livingMilitaryTaxonomy.js';
import {readMyLivingHistory} from '../lib/queries/getMyLivingHistory.js';
import {ready} from './support/private-history-fixture.mjs';

const request=(id,quantity,interval=0)=>({unit:livingMilitaryUnit(185872,'AOF_ENTITY_CATALOG_V1_2',id),
  quantity,interval,by30:interval<3});
const catalogue='AOF_ENTITY_CATALOG_V1_2';
const scores=values=>values.map(value=>({context:'STANDARD',value}));
test('configuration is strictly versioned, bounded, and independent from authority',()=>{
  assert.equal(config.earlyCommitmentWeight,.7);
  assert.throws(()=>validateLivingHistoryConfig({...config,extra:true}),/BALANCE_INVALID/);
  assert.throws(()=>validateLivingHistoryConfig({...config,earlyShareBounds:[.5,.1]}),/BALANCE_INVALID/);
  assert.throws(()=>validateLivingHistoryConfig({...config,minimumProfileGames:2}),/BALANCE_INVALID/);
  assert.ok(Object.isFrozen(config.military.INFANTRY));
});

test('Prosperous–Militarist uses approved separate weighted share curves',()=>{
  assert.equal(prosperousMilitarist(.5,.1,config),70);
  assert.ok(Math.abs(prosperousMilitarist(.1,.6,config)-30)<1e-10);
  assert.ok(Math.abs(prosperousMilitarist(.3,.3,config)-47)<1e-10);
});

test('Innovator requires an adjacent compatible opportunity and includes unchosen families',()=>{
  const rows=[request(74,15),request(4,15,1)];
  const whole=['INFANTRY','FOOT_ARCHERS','MELEE_CAVALRY'];
  const opportunity={whole,intervals:{0:whole,1:whole}};
  const result=traditionalistInnovator(rows,opportunity,2,config);
  assert.ok(Math.abs(result.value-100*(.6*Math.log(2)/Math.log(3)+.4))<1e-10);
  assert.equal(traditionalistInnovator(rows,{whole,intervals:{0:whole,1:whole.slice(0,2)}},2,config).status,'PENDING');
  assert.equal(traditionalistInnovator([rows[0],{...rows[1],interval:2}],{whole,intervals:{0:whole,2:whole}},3,config).status,'PENDING');
});

test('military thresholds use distinct normalized commitments and explicit Unique overlap',()=>{
  const a=militaryMarks([request(38,40),request(359,60),request(125,4)],null,config);
  assert.equal(a.CAVALRY.value,1);
  assert.equal(a.LEVIED.value,0);
  assert.equal(a.MONKS.value,.5);
  assert.equal(a.ELEPHANTS.status,'PENDING');
  const b=militaryMarks([request(11,20),request(74,30)],['MOUNTED_ARCHERS','INFANTRY','UNIQUE','MONKS'],config);
  assert.equal(b.MOUNTED_ARCHERS.value,1);
  assert.equal(b.UNIQUE.value,1);
  assert.equal(b.MONKS.value,0);
  assert.equal(b.CAVALRY.status,'UNAVAILABLE');
  assert.equal(livingMilitaryUnit(185872,catalogue,1746).tradition,'SIEGE');
  assert.equal(livingMilitaryUnit(185872,catalogue,21),null);
  // Build-exact: 188329 has its own pinned catalogue with identical unit IDs;
  // any other build (or catalogue version) stays unavailable.
  assert.deepEqual(livingMilitaryUnit(188329,catalogue,38),livingMilitaryUnit(185872,catalogue,38));
  assert.ok(livingMilitaryUnit(188329,catalogue,38));
  assert.equal(livingMilitaryUnit(180059,catalogue,38),null);
  assert.equal(livingMilitaryUnit(188329,'AOF_ENTITY_CATALOG_V1_1',38),null);
  assert.equal(livingMilitaryUnit(null,catalogue,38),null);
  assert.match(livingCatalogSha256(188329),/^[0-9a-f]{64}$/);
  assert.notEqual(livingCatalogSha256(188329),livingCatalogSha256(185872));
  for(const build of [null,180059,188328,188330])assert.equal(livingCatalogSha256(build),null);
});

test('Economy keeps unsupported Town Centre evidence independent of consolidation',()=>{
  assert.equal(economyMark(50,null,6,.45,config).value,1);
  assert.equal(economyMark(48,2,5,.7,config).value,1);
  assert.equal(economyMark(48,null,6,.7,config).status,'PENDING');
  assert.equal(economyMark(38,0,6,.7,config).value,.5);
  assert.equal(economyMark(34,null,9,.7,config).value,0);
});

test('one continuous lifetime grants prior tiers while the fixed recent Battle window preserves missing evidence',()=>{
  assert.equal(aggregateRequired([measured(1),measured(.5)]).value,.75);
  assert.equal(aggregateRequired([measured(1),pending]).status,'PENDING');
  const result=identitySeries('CAVALRY',[...Array(10).fill(measured(1)),...Array(8).fill(measured(0))],config);
  assert.deepEqual(result.identities.map(row=>row.id),['CAVALRY_1','CAVALRY_2']);
  assert.equal(result.affinityBand,'DORMANT');
  assert.equal(identitySeries('CAVALRY',[...Array(8).fill(measured(1)),...Array(8).fill(pending)],config).affinity,null);
  assert.equal(identitySeries('CAVALRY',Array(9).fill(measured(1/3)),config).identities[0].id,'CAVALRY_1');
  assert.deepEqual(identitySeries('CAVALRY',[measured(1),measured(1),pending],config).identities,[]);
});

test('longitudinal Personality keeps full precision, maturity, variability and the technical gate',()=>{
  const values=scores([0,5,50,80,100]);
  const result=personalitySeries('SETTLER_EXPANSIONIST',values,true,config);
  assert.equal(result.value,57.5);
  assert.equal(result.maturity,'EMERGING');
  assert.equal(result.tendency,'MIXED');
  assert.equal(result.variable,true);
  assert.equal(personalitySeries('SETTLER_EXPANSIONIST',values,false,config).value,null);
  assert.equal(personalitySeries('SETTLER_EXPANSIONIST',[{context:'A',value:1},{context:'B',value:90}],true,config).status,
    'CONTEXT_LIMITED');
});

test('only authoritative chronology inside the comparable cohort can determine the recent median',()=>{
  const view=(rows)=>personalitySeries('SETTLER_EXPANSIONIST',rows,true,config,(a,b)=>a.at-b.at);
  const row=(at,value,context='A')=>({at,value,context});
  const first=row(2,0),second=row(2,100),other=row(2,60,'B');
  const ambiguous=[row(1,50),first,other,second,row(3,20),row(4,80)];
  for(const rows of [ambiguous,[ambiguous[0],second,other,first,...ambiguous.slice(4)]]){
    assert.equal(view(rows).status,'DEVELOPING');
    assert.equal(view(rows).value,null);
  }
  const inside=[row(0,0),row(1,10),row(2,50),row(2,100),row(3,80)];
  assert.equal(view(inside).value,57.5);
  assert.equal(view([...inside,row(2,40,'B'),row(2,90,'B')]).value,57.5);
});

test('a same-clock completion cannot be ordered by neighboring scheduled plan slots',()=>{
  const point=(at,value,slot=null)=>({at,value,slot,context:'A'});
  const compare=(a,b)=>a.at-b.at||(a.slot!==null&&b.slot!==null?a.slot-b.slot:0);
  const first=point(10,10),last=point(30,80);
  const scheduled1=point(20,0,1),scheduled2=point(20,100,2),unscheduled=point(20,50);
  for(const middle of [[scheduled1,scheduled2,unscheduled],[unscheduled,scheduled2,scheduled1]]){
    const rows=[first,...middle,last];
    assert.equal(personalitySeries('SETTLER_EXPANSIONIST',rows,true,config,compare).value,null);
    const affinityOrder=[...rows,...[40,50,60,70,80].map(at=>point(at,100))].sort(compare);
    assert.equal(recentWindowIsAmbiguous(affinityOrder,config.affinityBattles,compare),true);
  }
  const ordered=[first,scheduled1,scheduled2,point(20,50,3),last];
  assert.equal(recentWindowIsAmbiguous(ordered,config.recentPersonalityBattles,compare),false);
  assert.notEqual(personalitySeries('SETTLER_EXPANSIONIST',ordered,true,config,compare).value,null);
});

test('profile shows Personality before the opening, unchanged by it, and fences selection and policy',async()=>{
  const f=await ready(),input={...f.input,env:{...f.input.env,AOF_LIVING_HISTORY_PERSONALITY:'v1'}};
  await assert.rejects(readMyLivingHistory(input),error=>error.code==='failed-precondition');
  const path='privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1';
  f.rows.set(path,{version:'AOF_LIVING_HISTORY_RUNTIME_V1',project:input.env.GCLOUD_PROJECT,
    status:'APPROVED',authorizationRef:'owner-release-review-306',revision:1,configuration:config,
    configurationDigest:LIVING_HISTORY_BALANCE_DIGEST});
  const transaction=f.db.runTransaction;
  f.db.runTransaction=fn=>transaction(tx=>fn({...tx,set:(target,data)=>f.rows.set(target.path,data)}));
  const state='leagueState/singleton',selection='players/p1/private/earnedIdentity';
  f.rows.set(state,{warRoom:{status:'OPEN'}});
  f.rows.set(selection,{selectedIdentityId:'ARCHERS_1'});
  const before=await readMyLivingHistory(input);
  assert.equal(before.personality.status,'REVEALED','Personality is not veiled (design 00 §4)');
  assert.equal(before.personality.sliders.length,4);
  assert.ok(before.personality.sliders.every(axis=>axis.value===null),'no Battles, no values');
  assert.equal(before.selectedIdentityId,'RETAINER');
  assert.deepEqual(before.identities.map(row=>row.id),['RETAINER']);
  await assert.rejects(readMyLivingHistory(input,'ARCHERS_1'),error=>error.code==='failed-precondition');
  await readMyLivingHistory(input,'RETAINER');
  assert.equal(f.rows.get(selection).selectedIdentityId,'RETAINER');
  f.rows.set(state,{personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',
    revision:1,authorizationRef:'authorized-grand-opening',openedAt:{toMillis:()=>1000}}});
  const opened=await readMyLivingHistory(input);
  assert.deepEqual(opened.personality,before.personality,'the opening changes nothing here');
  f.onDownload(()=>f.rows.delete(state));
  assert.deepEqual((await readMyLivingHistory(input)).personality,before.personality,'nor does its withdrawal');
  f.onDownload(()=>f.rows.delete(path));
  await assert.rejects(readMyLivingHistory(input),error=>error.code==='aborted');
});

test('taxonomy v3 classifies every land-military unit of the pinned 188329 catalogue',async()=>{
  const {readFileSync}=await import('node:fs');
  const catalogue=JSON.parse(readFileSync(new URL('../../replay-tools/entity-catalog/aoe2de-188329-v2.json',import.meta.url)));
  const missing=Object.entries(catalogue.units).filter(([,u])=>(u.roleKeys??[]).includes('land_military'))
    .map(([id])=>Number(id)).filter(id=>!livingMilitaryUnit(188329,'AOF_ENTITY_CATALOG_V1_2',id));
  assert.deepEqual(missing,[]);
  const unit=id=>livingMilitaryUnit(188329,'AOF_ENTITY_CATALOG_V1_2',id);
  // Regional (several civilizations) is never Unique; single-civilization units are.
  assert.deepEqual(unit(2700),{tradition:'MOUNTED_ARCHERS',family:'MOUNTED_RANGED',unique:false});
  assert.deepEqual(unit(1901),{tradition:'INFANTRY',family:'INFANTRY',unique:false});
  assert.deepEqual(unit(2708),{tradition:'CAVALRY',family:'MELEE_CAVALRY',unique:true});
  // Never-trained forms follow the trained form.
  assert.deepEqual(unit(1738),unit(1759));
  assert.deepEqual(unit(42),unit(331));
  assert.deepEqual(unit(1252),unit(1225));assert.deepEqual(unit(1253),unit(1225));
  // Owner-approved v3 decisions.
  const u=(tradition,family,unique)=>({tradition,family,unique});
  for(const [ids,expected] of [[[869,871,1954,1978],u('CAVALRY','MELEE_CAVALRY',true)],[[1570],u('CAVALRY','MELEE_CAVALRY',false)],
    [[1260,1962,1980],u('MOUNTED_ARCHERS','MOUNTED_RANGED',true)],[[1263,1923],u('SIEGE','SIEGE',true)],
    [[1911],u('ARCHERS','GUNPOWDER',true)],[[1966],u('INFANTRY','INFANTRY',true)],[[2550,2588],u('LEVIED','INFANTRY',false)]])
    for(const id of ids)assert.deepEqual(unit(id),expected,String(id));
  assert.deepEqual(unit(1260),unit(1231));assert.deepEqual(unit(1911).family,unit(5).family);
});

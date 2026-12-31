import test from 'node:test';
import assert from 'node:assert/strict';
import {opportunities,councilState,councilRequest} from '../lib/queries/myCouncil.js';

const battles=[{id:'m',players:['a','b'],result:'v1'}];
const deed={eventId:'e',actorPlayerId:'b',counterpartPlayerId:'a',track:'RIVALRY',battleId:'m',gameId:'g',
 decision:'SOURCE_ADMITTED',methodCoverage:'ADMITTED',gradeBandId:'ORDINARY',claimId:'c',claimRevision:'1',
 contributionKey:'incident',authorityRevision:'1'};
const read=(...deeds)=>opportunities('e','a',battles,deeds);
test('universal survives absent statistics, conditional needs incoming current pair evidence',()=>{
 assert.deepEqual(read().map(c=>c.name),['Honourable Conduct']);
 assert.deepEqual(opportunities('e','x',battles,[deed]),[]);
 for(const change of [{actorPlayerId:'a',counterpartPlayerId:'b'},{battleId:'warmup'},{eventId:'other'},
  {decision:'PENDING'},{track:'HOSTILITY'},{track:'CRUELTY'},{methodCoverage:'PENDING'}])
  assert.deepEqual(read({...deed,...change}),read());
 assert.deepEqual(read(deed,deed,{...deed,track:'GALLANTRY'},{...deed,track:'BOND'}).map(c=>c.name),
  ['Honourable Conduct','Worthy Adversary','Faithful Companion']);
});
test('private seal is idempotent and bound to source revision, no re-vote after correction',()=>{
 const choices=read(deed);
 const open=councilState(choices);
 assert.equal(open.write,undefined);
 const seal=open.choices[1];
 assert.deepEqual(Object.keys(seal).sort(),['name','recipient','revision']);
 const saved=councilState(choices,undefined,seal).write;
 assert.equal(saved.incident.contributionKey,'incident');
 assert.equal(councilState(choices,saved,seal).write,undefined);
 assert.throws(()=>councilState(choices,saved,open.choices[0]));
 assert.throws(()=>councilState(choices,undefined,{...seal,recipient:'a'}));
 const revised=read({...deed,claimRevision:'2'});
 assert.equal(councilState(revised,saved).state,'STALE');
 assert.throws(()=>councilState(revised,undefined,seal));
 assert.throws(()=>councilState(revised,saved,revised[1]));
});
test('no implicit hosted access, caller supplied identity, source, paths or effects',()=>{
 const env={FIREBASE_STORAGE_EMULATOR_HOST:'127.0.0.1:9199',GCLOUD_PROJECT:'demo-test',FUNCTIONS_EMULATOR:'true',FIRESTORE_EMULATOR_HOST:'localhost:8080',AOF_COUNCIL:'preview-v1'};
 const input={eventId:'e'};
 assert.deepEqual(councilRequest(env,input),input);
 for(const key of Object.keys(env))assert.throws(()=>councilRequest({...env,[key]:undefined},input));
 for(const name of ['Undaunted Spirit','Abandonment','Man of the Hour'])
  assert.throws(()=>councilRequest({...env,AOF_COUNCIL:'speech-v2'},{eventId:'e',seal:{name,revision:'r',recipient:'b',words:'x'}}));
 for(const extra of [{eventId:'../e'},{owner:'b'},{claimId:'c'},{seal:{...read()[0],effect:2}}])
  assert.throws(()=>councilRequest(env,{...input,...extra}));
});

test('late distinct evidence cannot displace the incident bound to a seal',()=>{
 const original={...deed,gameId:'game2',claimId:'second'};
 const before=read(original);
 const seal=councilState(before).choices[1];
 const saved=councilState(before,undefined,seal).write;
 const later=read(deed,original);
 assert.equal(councilState(later).choices.length,2);
 assert.equal(councilState(later,saved).state,'SEALED');
 assert.deepEqual(councilState(later,saved,seal).choices,[seal]);
 assert.equal(councilState(read(deed),saved).state,'STALE');
 assert.equal(councilState(read(deed,{...original,authorityRevision:'2'}),saved).state,'STALE');
});

import {incoming,disclosureAllowed} from '../lib/queries/myCouncil.js';
import {bound,bind} from './support/recording-history-fixture.mjs';

test('Council consumes only V1 admitted and opportunity-qualified incoming R2 and B1',()=>{
 for(const [options,track] of [[{},'RIVALRY'],[{protective:true},'BOND'],[{gallantry:true},'GALLANTRY'],[{hostility:true},'HOSTILITY']]){
  const row=bound(1,options);
  const select=(id,allow)=>incoming(id,{bound:[row],qualified:subject=>bind([row],()=>allow,subject)});
  assert.deepEqual(select('p1',true),[]);
  assert.deepEqual(select('p2',false),[]);
  const actual=select('p2',true);
  assert.equal(actual.some(d=>d.track===track),track==='RIVALRY'||track==='BOND');
  assert.ok(actual.every(d=>['RIVALRY','BOND'].includes(d.track)&&d.actorPlayerId==='p1'));
 }
});
test('unrelated results cannot invalidate the selected incident, earliest representative is deterministic',()=>{
 const later={...deed,gameId:'late',historicalOrder:{gameNumber:2}};
 const early={...deed,historicalOrder:{gameNumber:1}};
 const a=councilState(read(later,early)).choices;
 assert.deepEqual(a,councilState(read(early,later)).choices);
 const previous=councilState(read(early),undefined,a[1]).write;
 const newOptions=opportunities('e','a',[...battles,{id:'different',players:['b','c'],result:'v3'}],[early]);
 assert.equal(councilState(newOptions,previous).state,'SEALED');
});
test('Council requires separate exact project opt-in and expiring disclosure after opening',()=>{
 const project='age-of-friends-staging-eu',env={GCLOUD_PROJECT:project,FUNCTION_REGION:'europe-west1',AOF_COUNCIL:'private-e2e-v1'};
 assert.deepEqual(councilRequest(env,{eventId:'e'}),{eventId:'e'});
 for(const key of Object.keys(env))assert.throws(()=>councilRequest({...env,[key]:undefined},{eventId:'e'}));
 assert.throws(()=>councilRequest(env,{eventId:'e',details:true,owner:'a'}));
 const doc={version:'COUNCIL_DISCLOSURE_V1',status:'APPROVED',decisionRef:'test',projectId:project,eventId:'e',readers:['a'],
  incomingR2B1G2:true,socialPolicyRevision:'v1',startsAt:{toMillis:()=>1},expiresAt:{toMillis:()=>4}};
 const check=(patch={},opened=true,at=2)=>disclosureAllowed({...doc,...patch},project,'e','a',opened,at);
 assert.ok(check());assert.ok(!check({},false));assert.ok(!check({},true,4));
 for(const patch of [{eventId:'x'},{readers:['b']},{projectId:'prod'},{incomingR2B1G2:false},{status:'REVOKED'}])assert.ok(!check(patch));
});

test('named speech requires verified incoming findings in the same Battle, separately approved for hostility',()=>{
 const roster=[{id:'b1',players:['p1','p2']},{id:'other',players:['p3','p4']}];
 const options=(settings,permit=true,qualified=true)=>{
  const rows=[bound(1,settings)];
  const deeds=incoming('p2',{bound:rows,qualified:id=>bind(rows,()=>qualified,id)},permit);
  return opportunities('e1','p2',roster,deeds,true).map(c=>c.name);
 };
 const ordinary=['Honourable Conduct','Worthy Adversary'];
 assert.deepEqual(options({}),ordinary);
 assert.deepEqual(options({hostility:true},false),ordinary);
 assert.deepEqual(options({hostility:true},true,false),['Honourable Conduct']);
 assert.deepEqual(options({hostility:true,reverse:true}),['Honourable Conduct']);
 assert.deepEqual(options({hostility:true}),[...ordinary,'Broken Trust','Malice','Other grievance']);
 assert.deepEqual(options({protective:true}),[...ordinary,'Faithful Companion','Olive Branch']);
 assert.deepEqual(options({gallantry:true}),['Honourable Conduct']);
 assert.deepEqual(options({hostility:true,battle:'other'}),['Honourable Conduct']);
});

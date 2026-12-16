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
  ['Honourable Conduct','Worthy Adversary','Faithful Companion','Undaunted Spirit']);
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
test('no hosted access, caller supplied identity, source, paths or effects',()=>{
 const env={FIREBASE_STORAGE_EMULATOR_HOST:'127.0.0.1:9199',GCLOUD_PROJECT:'demo-test',FUNCTIONS_EMULATOR:'true',FIRESTORE_EMULATOR_HOST:'localhost:8080',AOF_COUNCIL:'preview-v1'};
 const input={eventId:'e'};
 assert.deepEqual(councilRequest(env,input),input);
 for(const key of Object.keys(env))assert.throws(()=>councilRequest({...env,[key]:undefined},input));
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

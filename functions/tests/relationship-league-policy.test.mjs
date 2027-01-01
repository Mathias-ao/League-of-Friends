import test from 'node:test';
import assert from 'node:assert/strict';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {relationshipLeagueAccess} from '../lib/integration/relationshipLeaguePolicy.js';

const path='runtimePolicies/relationshipLeagueV1';
const a={playerId:'a',authUid:'steam:76561198000000001'},b={playerId:'b',authUid:'uidB'};
const off={chronicle:false,reconciliation:false,grievances:false,strictBetrayal:false,q12:false};
function fixture(flags={}){
  const settings={version:'RELATIONSHIP_LEAGUE_1',projectId:'future-league',region:'europe-west1',
    status:'APPROVED',ownerApproved:true,decisionRef:'test-only',switches:{...off,...flags}};
  const env={GCLOUD_PROJECT:settings.projectId,FUNCTION_REGION:settings.region,
    AOF_RELATIONSHIP_LEAGUE_SHA256:bindingDigest(settings)};
  const rows=new Map([[path,settings],['leagueState/singleton',{activeSeasonId:'s'}],['seasons/s',{status:'ACTIVE'}]]);
  function enter({playerId,authUid},seasonId='s'){
    rows.set('authLinks/'+authUid,{playerId});
    rows.set('players/'+playerId,{membershipStatus:'ACTIVE'});
    rows.set('seasons/'+seasonId+'/participants/'+playerId,{playerId,seasonId,status:'ENTERED'});
  }
  enter(a);
  const snapshot=id=>({data:()=>rows.get(id)});
  const db={doc:id=>id},tx={get:snapshot,getAll:(...ids)=>ids.map(snapshot)};
  const read=(actor=a,peer)=>relationshipLeagueAccess({db,tx,actor,env},peer);
  return {env,settings,rows,enter,read};
}

test('absent pin reads nothing, all off grants nothing, preview cannot authorize league access',async()=>{
  assert.equal(await relationshipLeagueAccess({env:{AOF_LINKED_HISTORY:'private-v1'}}),null);
  assert.equal(await fixture().read(),null);
  const {rows,read,settings}=fixture({chronicle:true});
  rows.delete(path);
  assert.equal(await read(),null);
  rows.set(path,settings);
  assert.ok(await read());
  settings.switches.q12=true;
  assert.equal(await read(),null);
});

test('reject even freshly pinned invalid approvals and mixed project or emulator settings',async()=>{
  for(const change of [{ownerApproved:false},{decisionRef:'pending'},{status:'REVOKED'},{version:'LINKED_HISTORY_1'},
    {region:'us-central1'},{projectId:'different'},{readers:['a']},{events:['e']},{bilateral:[]},{expiresMs:1},
    {switches:{chronicle:true}},{switches:{...off,q12:'true'}},{switches:{...off,public:true}}]){
    const f=fixture({chronicle:true});
    f.env.AOF_RELATIONSHIP_LEAGUE_SHA256=bindingDigest(Object.assign(f.settings,change));
    assert.equal(await f.read(),null);
  }
  for(const change of [{GOOGLE_CLOUD_PROJECT:'other'},{FUNCTION_REGION:undefined},{FIRESTORE_EMULATOR_HOST:'localhost'}]){
    const f=fixture({chronicle:true});
    Object.assign(f.env,change);
    assert.equal(await f.read(),null);
  }
});

test('new entrants and new Seasons reuse one approval, rechecking active Season, entry and account',async()=>{
  const {rows,enter,read}=fixture({chronicle:true});
  const first=await read();
  assert.equal(await read(b),null);
  enter(b);
  assert.equal((await read(b)).revision,first.revision);
  rows.set('leagueState/singleton',{activeSeasonId:'next'});
  rows.set('seasons/next',{status:'ACTIVE'});
  assert.equal(await read(),null);
  enter(a,'next');
  assert.equal((await read()).revision,first.revision);
  for(const [key,change] of [['authLinks/'+a.authUid,{playerId:'b'}],['players/a',{role:'ADMIN',membershipStatus:'SUSPENDED'}],
    ['seasons/next',{status:'COMPLETED'}],['seasons/next/participants/a',{status:'LEFT'}],
    ['seasons/next/participants/a',{seasonId:'s'}],['seasons/next/participants/a',{playerId:'b'}]]){
    const original=rows.get(key);
    rows.set(key,{...original,...change});
    assert.equal(await read(),null);
    rows.set(key,original);
  }
});

test('each switch stands alone and cannot approve a missing recording method',async()=>{
  for(const feature of Object.keys(off)){
    const {read,enter}=fixture({[feature]:true});
    enter(b);
    const r=await read(a,b);
    assert.equal(r.chronicle.enabled,feature==='chronicle');
    assert.equal(r.reconciliation.enabled,feature==='reconciliation');
    assert.equal(r.grievances.seriousAttack.enabled,feature==='grievances');
    assert.equal(r.q12.streak.enabled,feature==='q12');
    assert.equal(r.q12.assist.enabled,feature==='q12');
    assert.equal(r.strictBetrayal.enabled,false);
    assert.equal(r.strictBetrayal.reason,feature==='strictBetrayal'?'METHOD_NOT_CONFIRMED':'SWITCH_OFF');
    if(feature==='strictBetrayal')assert.deepEqual(r.strictBetrayal.missing,['alliances','attacksWithUnlockedTeams','kingAttacks']);
    if(feature==='grievances')assert.deepEqual(r.grievances.brokenAlliance.missing,['alliances']);
    if(feature==='q12')assert.equal(r.q12.rupture.reason,'METHOD_NOT_CONFIRMED');
  }
});

test('only two distinct eligible accounts can use Q12, neither grants the other access',async()=>{
  const {read,enter,rows}=fixture({chronicle:true,q12:true});
  for(const peer of [undefined,a,b,{...b,authUid:a.authUid},{...a,authUid:b.authUid}]){
    assert.equal((await read(a,peer)).q12.streak.enabled,false);
  }
  enter(b);
  assert.deepEqual((await read(a,b)).peer,b);
  assert.deepEqual((await read(b,a)).peer,a);
  rows.delete('seasons/s/participants/b');
  assert.equal((await read(a,b)).q12.assist.enabled,false);
  enter(b);
  rows.set('players/b',{membershipStatus:'INACTIVE'});
  const access=await read(a,b);
  assert.equal(access.peer,null);
  assert.equal(access.q12.streak.reason,'PAIR_INELIGIBLE');
  assert.equal(access.chronicle.enabled,true);
  assert.equal(await read(b,a),null);
});

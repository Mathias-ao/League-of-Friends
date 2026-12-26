import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {readRetainerSummary} from '../lib/queries/getRetainerSummary.js';

const env={AOF_RETAINER_DISCLOSURE_V1:'v1',GCLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1'};
const path='privatePilotApprovals/AOF_RETAINER_DISCLOSURE_V1';
const approval={version:'AOF_RETAINER_DISCLOSURE_V1',status:'APPROVED',projectId:'age-of-friends-staging-eu',decisionRef:'owner-1',
  summaries:'ACTIVE_LEAGUE_MEMBERS',relationships:'CONCERNED_PAIR',socialPolicyRevision:'social-1',personalityConfigurationDigest:'config-1',personalityRuntimeRevision:'runtime-1'};
const opened={personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,
  authorizationRef:'emperor-1',openedAt:Timestamp.fromMillis(500)}};
const world=(league=opened,extra=[])=>memoryFirestore([['leagueState/singleton',league],[path,approval],
  ...['a','b'].flatMap(id=>[['players/'+id,{membershipStatus:'ACTIVE'}],['authLinks/uid-'+id,{playerId:id}]]),...extra]);
const history=async()=>({ownerPlayerId:'b',coverage:{complete:true},rows:[
  {track:'GALLANTRY',direction:null,otherPlayerId:null,progression:'PRIVATE_PREVIEW',stage:2,bank:7},
  {track:'RIVALRY',direction:'OUTGOING',otherPlayerId:'a',progression:'PRIVATE_PREVIEW',stage:3},
  {track:'HOSTILITY',direction:'OUTGOING',otherPlayerId:'a',progression:'PRIVATE_PREVIEW',stage:4}]});
const living=async()=>({ownerPlayerId:'b',selectedIdentityId:'EAGLE_1',
  identities:[{id:'RETAINER',name:'Retainer'},{id:'EAGLE_1',name:'Eagle',affinityBand:'FAVOURED'}],
  personality:{status:'REVEALED',includesDeclaration:true,sliders:[{axis:'CAUTIOUS_DARING',labels:['Cautious','Daring'],
    status:'READY',value:0.4,maturity:'EMERGING',tendency:'MIXED',comparableBattles:9,variable:false,later:'secret'}]}});
const social=async()=>({names:{socialPolicyRevision:'social-1'}});
const personality=(runtime='runtime-1')=>async()=>({names:{personalityConfigurationDigest:'config-1',personalityRuntimeRevision:runtime}});
const read=(summary,over={})=>readRetainerSummary({db,bucket:{},env,actor:{authUid:'uid-a',playerId:'a'},
  request:{playerId:'b',summary},history,living,socialAuthority:social,personalityAuthority:personality(),...over});
const closed=e=>e.code==='failed-precondition';

test('after the opening another member receives summaries only, never the pair or hidden tracks',async()=>{
  world();
  const reputation=await read('REPUTATION');
  assert.deepEqual(reputation.reputation.map(row=>[row.track,row.state,row.stage]),
    [['GALLANTRY','ESTABLISHED',2],['CRUELTY','UNESTABLISHED',null],['CHIVALRY','UNESTABLISHED',null]]);
  assert.doesNotMatch(JSON.stringify(reputation),/RIVALRY|HOSTILITY|bank|relationships/);
  assert.deepEqual((await read('IDENTITY')).identity,{id:'EAGLE_1',name:'Eagle'});
  assert.deepEqual(Object.keys((await read('PERSONALITY')).sliders[0]),['axis','labels','status','value','maturity','variable']);
});

test('before the opening the same three summaries are readable, and still never the pair (design 00 §4)',async()=>{
  for(const league of [{},{warRoom:{status:'OPEN'}}]){
    world(league);
    const reputation=await read('REPUTATION');
    assert.deepEqual(reputation.reputation.map(row=>[row.track,row.state,row.stage]),
      [['GALLANTRY','ESTABLISHED',2],['CRUELTY','UNESTABLISHED',null],['CHIVALRY','UNESTABLISHED',null]]);
    assert.doesNotMatch(JSON.stringify(reputation),/RIVALRY|HOSTILITY|bank|relationships/);
    assert.deepEqual((await read('IDENTITY')).identity,{id:'EAGLE_1',name:'Eagle'});
    const personality=await read('PERSONALITY');
    assert.deepEqual(Object.keys(personality.sliders[0]),['axis','labels','status','value','maturity','variable']);
    assert.doesNotMatch(JSON.stringify(personality),/comparableBattles|tendency|secret|includesDeclaration/);
  }
  // An opening during the read neither closes nor widens it.
  const store=world({});
  const during=await read('REPUTATION',{history:async()=>{store.set('leagueState/singleton',opened);return history();}});
  assert.doesNotMatch(JSON.stringify(during),/RIVALRY|relationships/);
});

test('flag, approval, named authority and membership each close the read, including during it',async()=>{
  world();
  await assert.rejects(read('REPUTATION',{env:{...env,AOF_RETAINER_DISCLOSURE_V1:undefined}}),closed);
  await assert.rejects(read('REPUTATION',{socialAuthority:async()=>({names:{socialPolicyRevision:'social-2'}})}),closed);
  await assert.rejects(read('PERSONALITY',{personalityAuthority:personality('runtime-2')}),closed);
  await assert.rejects(read('IDENTITY',{personalityAuthority:async()=>null}),closed);
  await assert.rejects(readRetainerSummary({db,env,actor:{authUid:'uid-a',playerId:'a'},request:{playerId:'b'}}),
    e=>e.code==='invalid-argument');
  for(const override of [[path,{...approval,status:'REVOKED'}],[path,{...approval,personalityConfigurationDigest:undefined}],
    ['players/b',{membershipStatus:'REMOVED'}],['players/a',{membershipStatus:'REMOVED'}]]){
    world(opened,[override]);
    await assert.rejects(read('IDENTITY'),closed,JSON.stringify(override));
  }
  world();
  await assert.rejects(read('IDENTITY',{actor:{authUid:'uid-b',playerId:'a'}}),closed);
  const store=world();
  await assert.rejects(read('REPUTATION',{history:async()=>{store.set(path,{...approval,status:'REVOKED'});return history();}}),closed);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRetainerStanding} from '../lib/domain/retainerStanding.js';
import {readMyRetainerStanding} from '../lib/queries/getMyRetainerStanding.js';

const row=(track,over={})=>({track,direction:null,otherPlayerId:null,progression:'PRIVATE_PREVIEW',stage:2,
  upBank:null,careerUnits:41,reasonCodes:['EVENT_RECORDING_OVERLAP_WITHHELD'],...over});
const view=(rows,complete=true,owner='p1')=>({ownerPlayerId:owner,rows,coverage:{complete}});
const env={AOF_RETAINER_REVELATION_V1:'v1',GCLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1'};
const open={version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,
  authorizationRef:'emperor-1',openedAt:{toMillis:()=>1}};
/** Counts every league-state read; `states` supplies one record per read. */
function input(states,rows=[row('GALLANTRY')],over={}){
  const calls={opening:0,history:0};
  return {calls,value:{env,request:{},actor:{playerId:'p1'},
    db:{doc:path=>{assert.equal(path.split('/')[0],'leagueState');
      return {get:async()=>{const state=states[Math.min(calls.opening++,states.length-1)];
        return {data:()=>({personalityRevelation:state})};}};}},
    history:async()=>{calls.history++;return view(rows);},...over}};
}

test('standing carries stages and honest states only: no units, banks, reasons or Hostility',()=>{
  const rows=[row('GALLANTRY'),row('CHIVALRY',{progression:'PENDING',stage:null}),
    row('RIVALRY',{direction:'INCOMING',otherPlayerId:'p2',upBank:9}),row('HOSTILITY',{direction:'OUTGOING',otherPlayerId:'p2'})];
  const out=projectRetainerStanding(view(rows),true);
  assert.deepEqual(out.reputation,[{track:'GALLANTRY',state:'ESTABLISHED',stage:2},
    {track:'CRUELTY',state:'UNESTABLISHED',stage:null},{track:'CHIVALRY',state:'PENDING',stage:null}]);
  assert.deepEqual(out.relationships,[{track:'RIVALRY',direction:'INCOMING',otherPlayerId:'p2',state:'ESTABLISHED',stage:2}]);
  assert.doesNotMatch(JSON.stringify(out),/careerUnits|upBank|reasonCodes|OVERLAP|HOSTILITY/);
  assert.equal(projectRetainerStanding(view([],false),true).reputation[0].state,'PENDING','an unread source is never "none"');
  const veiled=projectRetainerStanding(view(rows),false);
  assert.deepEqual(veiled.reputation,out.reputation,'Reputation is the same before the opening');
  assert.equal(veiled.relationships,null,'Relationships are veiled, never an empty "none"');
  assert.doesNotMatch(JSON.stringify(veiled),/RIVALRY|p2|HOSTILITY/);
});

test('no history is read unless the flag, project and empty request hold; before the opening only Reputation leaves',async()=>{
  for(const over of [{env:{...env,AOF_RETAINER_REVELATION_V1:undefined}},{env:{...env,GCLOUD_PROJECT:'production'}},{request:{playerId:'p2'}}]){
    const t=input([open],undefined,over);
    await assert.rejects(readMyRetainerStanding(t.value));
    assert.deepEqual(t.calls,{opening:0,history:0});
  }
  for(const state of [undefined,{...open,status:'CLOSED'}]){
    const veiled=input([state],[row('GALLANTRY'),row('RIVALRY',{direction:'OUTGOING',otherPlayerId:'p2'})]);
    const out=await readMyRetainerStanding(veiled.value);
    assert.equal(out.reputation[0].stage,2);
    assert.equal(out.relationships,null);
    assert.doesNotMatch(JSON.stringify(out),/RIVALRY|p2/);
  }
  const opened=await readMyRetainerStanding(input([open],[row('RIVALRY',{direction:'OUTGOING',otherPlayerId:'p2'})]).value);
  assert.deepEqual(opened.relationships,[{track:'RIVALRY',direction:'OUTGOING',otherPlayerId:'p2',state:'ESTABLISHED',stage:2}]);
});

test('an opening made, withdrawn or replaced during the read returns nothing',async()=>{
  for(const [before,after] of [[open,undefined],[open,{...open,revision:2}],[undefined,open]]){
    const t=input([before,after]);
    await assert.rejects(readMyRetainerStanding(t.value),e=>e.code==='failed-precondition');
  }
  const t=input([open]);
  assert.equal((await readMyRetainerStanding(t.value)).reputation[0].stage,2);
});

import {HttpsError} from 'firebase-functions/v2/https';
test('over the complete career limit, no missing Relationship or Reputation becomes a zero',async()=>{
 const history=async()=>{throw new HttpsError('resource-exhausted','Game limit');};
 for(const state of [open,undefined]){
  const standing=await readMyRetainerStanding(input([state],[],{history}).value);
  assert.equal(standing.complete,false);
  assert.ok(standing.reputation.every(r=>r.state==='PENDING'&&r.stage===null));
  assert.deepEqual(standing.relationships,state?[]:null);
 }
 await assert.rejects(readMyRetainerStanding(input([open,undefined],[],{history}).value));
 await assert.rejects(readMyRetainerStanding(input([open],[],{
  history:async()=>{throw new HttpsError('permission-denied','revoked');}}).value),{code:'permission-denied'});
});

test('separate post-opening permission allows only the owner direction of Hostility',()=>{
 const rows=['OUTGOING','INCOMING'].map(direction=>row('HOSTILITY',{direction,otherPlayerId:'someone',dormant:true}));
 assert.equal(projectRetainerStanding(view(rows),false,true).relationships,null);
 assert.deepEqual(projectRetainerStanding(view(rows),true,true).relationships,[
  {track:'HOSTILITY',direction:'OUTGOING',otherPlayerId:'someone',state:'ESTABLISHED',stage:2,dormant:true}]);
});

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
  const out=projectRetainerStanding(view([row('GALLANTRY'),row('CHIVALRY',{progression:'PENDING',stage:null}),
    row('RIVALRY',{direction:'INCOMING',otherPlayerId:'p2',upBank:9}),row('HOSTILITY',{direction:'OUTGOING',otherPlayerId:'p2'})]));
  assert.deepEqual(out.reputation,[{track:'GALLANTRY',state:'ESTABLISHED',stage:2},
    {track:'CRUELTY',state:'UNESTABLISHED',stage:null},{track:'CHIVALRY',state:'PENDING',stage:null}]);
  assert.deepEqual(out.relationships,[{track:'RIVALRY',direction:'INCOMING',otherPlayerId:'p2',state:'ESTABLISHED',stage:2}]);
  assert.doesNotMatch(JSON.stringify(out),/careerUnits|upBank|reasonCodes|OVERLAP|HOSTILITY/);
  assert.equal(projectRetainerStanding(view([],false)).reputation[0].state,'PENDING','an unread source is never "none"');
});

test('no history is read unless the flag, project, empty request and opening all hold',async()=>{
  for(const over of [{env:{...env,AOF_RETAINER_REVELATION_V1:undefined}},{env:{...env,GCLOUD_PROJECT:'production'}},{request:{playerId:'p2'}}]){
    const t=input([open],undefined,over);
    await assert.rejects(readMyRetainerStanding(t.value));
    assert.deepEqual(t.calls,{opening:0,history:0});
  }
  const veiled=input([undefined]);
  await assert.rejects(readMyRetainerStanding(veiled.value),e=>e.code==='failed-precondition');
  assert.equal(veiled.calls.history,0);
});

test('an opening withdrawn or replaced during the read returns nothing',async()=>{
  for(const after of [undefined,{...open,revision:2}]){
    const t=input([open,after]);
    await assert.rejects(readMyRetainerStanding(t.value),e=>e.code==='failed-precondition');
  }
  const t=input([open]);
  assert.equal((await readMyRetainerStanding(t.value)).reputation[0].stage,2);
});

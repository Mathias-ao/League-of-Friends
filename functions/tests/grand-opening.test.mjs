import test from 'node:test';
import assert from 'node:assert/strict';
import {grandOpening} from '../lib/domain/grandOpening.js';

const at=ms=>({toMillis:()=>ms});
const record=(over={})=>({version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,
  authorizationRef:'emperor-decision-1',openedAt:at(1000),...over});

test('only the exact current Emperor-authorized opening record lifts the veil',()=>{
  assert.deepEqual(grandOpening(record(),2000),{open:true,openedAt:new Date(1000).toISOString()});
  for(const bad of [undefined,null,{},{status:'OPEN'},record({version:'x'}),record({status:'PENDING'}),record({revision:0}),
    record({authorizationRef:''}),record({authorizationRef:'PENDING'}),record({openedAt:null}),record({openedAt:at(3000)})])
    assert.deepEqual(grandOpening(bad,2000),{open:false,openedAt:null},JSON.stringify(bad));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import {reconcileDeclaration,reconcileReplay,eventOrder,replayDigest} from '../lib/services/evidenceReconciliation.js';

test('pre-3a rollback reconstructs a bound predecessor without invented approval',()=>{
  const prior={matchId:'m',gameId:'g',sourceHash:'a'.repeat(64),state:'READY',
    statistics:{path:'facts',sha256:'c'.repeat(64)},playerMapping:[{playerId:'p',replaySlot:1}]};
  const before=structuredClone(prior),record=reconcileReplay('m','g',prior.sourceHash,prior,7);
  assert.equal(record.state,'PENDING');
  assert.equal(record.processorRevision,null);
  assert.equal(record.gameBuild,null);
  assert.equal(record.payloadDigest,replayDigest({...prior,experience:{eligible:true}}));
  assert.notEqual(record.payloadDigest,replayDigest({...prior,playerMapping:[]}));
  assert.throws(()=>reconcileReplay('m','other',prior.sourceHash,prior,7));
  assert.deepEqual(prior,before);
});

test('reconciliation preserves per-author testimony and distinguishes A, B, A commits',()=>{
  const payload={sealed:[{playerId:'p',testimony:'synthetic'}],cutoffAt:new Date(1)};
  const prior=reconcileDeclaration('subject','RECKONING','RESTRICTED',payload);
  assert.equal(prior.actor,null);
  const a={...prior,id:'z',createTime:new Timestamp(9,1)};
  const b={...prior,id:'b',revision:'changed',createTime:new Timestamp(9,2)};
  const c={...prior,id:'a',createTime:new Timestamp(9,3)};
  assert.deepEqual([c,a,b].sort(eventOrder),[a,b,c]);
  assert.equal(reconcileDeclaration('subject','RECKONING','RESTRICTED',
    {...payload,cutoffAt:Timestamp.fromMillis(1)}).revision,a.revision);
});

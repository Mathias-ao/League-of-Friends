import {joinDeclaration} from '../lib/services/evidenceReconciliation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {runDuelLifecycle,seeds} from './support/duel-lifecycle-scenario.mjs';

test('the whole Formal Duel lifecycle over the real evaluator, from reciprocal Rivalry III to invalidation',async()=>{
  const store=memoryFirestore(seeds());
  await runDuelLifecycle({db,get:async path=>store.get(path),seed:async(path,data)=>store.set(path,data),
    merge:async(path,patch)=>store.set(path,{...store.get(path),...patch})});
  const events=[...store.values()].filter(d=>d.kind==='DUEL_CONTRACT');
  assert.ok(events.length>1);
  for(const d of events){
    const current=store.get(d.subject);
    const head=[...store].find(([path,row])=>row.eventId&&row.subject===d.subject)[0];
    const payload=d.revision===current.revision?current:store.get(head+'/history/'+d.payloadDigest).payload;
    assert.equal(d.revision,joinDeclaration(d,payload).payload.revision);
    assert.equal(d.supersedes,d.revision===1?null:d.revision-1);
    assert.equal(d.visibility,'RESTRICTED');
    assert.ok(d.sourceBinding.action);
  }
});

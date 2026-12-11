import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {runDuelLifecycle,seeds} from './support/duel-lifecycle-scenario.mjs';

test('the whole Formal Duel lifecycle over the real evaluator, from reciprocal Rivalry III to invalidation',async()=>{
  const store=memoryFirestore(seeds());
  await runDuelLifecycle({db,get:async path=>store.get(path),seed:async(path,data)=>store.set(path,data),
    merge:async(path,patch)=>store.set(path,{...store.get(path),...patch})});
});

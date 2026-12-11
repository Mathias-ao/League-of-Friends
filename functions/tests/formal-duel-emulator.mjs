/** Formal Duel lifecycle against the Firestore emulator: reciprocal Rivalry III from the real evaluator, then
 * reservation, activation, commencement, settlement, correction, rejection and audited invalidation, with the
 * deployed callables exercised under authenticated and unauthenticated identities.
 * Source envelopes are synthetic post-binding fixtures; this is not genuine-source or hosted proof. */
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {getMyWarRoomDuels,adminInvalidateWarRoomDuel} from '../lib/commands/challenges/formalDuel.js';
import {runDuelLifecycle,seeds} from './support/duel-lifecycle-scenario.mjs';

assert.match(process.env.GCLOUD_PROJECT??'',/^demo-/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
for(const [path,data] of seeds())await db.doc(path).set(data);
await runDuelLifecycle({db,get:async path=>(await db.doc(path).get()).data(),
  seed:(path,data)=>db.doc(path).set(data),merge:(path,patch)=>db.doc(path).set(patch,{merge:true})});

const contracts=(await db.collection('warRoomContracts').get()).docs;
assert.equal(contracts.length,1);
const id=contracts[0].id;
assert.equal(contracts[0].data().status,'INVALIDATED');
// Authenticated callables: a party reads their own Duel, a bystander reads none, anonymous and non-admin are refused.
const read=uid=>getMyWarRoomDuels.run({auth:{uid},data:{}});
assert.ok(JSON.stringify(await read('uid-p1')).includes(id));
assert.ok(!JSON.stringify(await read('uid-p3')).includes(id));
await assert.rejects(getMyWarRoomDuels.run({data:{}}),e=>e.code==='unauthenticated');
await assert.rejects(adminInvalidateWarRoomDuel.run({auth:{uid:'uid-p3'},data:{contractId:id}}),e=>e.code==='permission-denied');
console.log('formal duel emulator lifecycle: ok');

import test from 'node:test';
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {reserveLegacyRecordingIngress,readOwnedRecordingIngress,assertRecordingBattleOpen} from '../lib/services/recordingIngress.js';
import {readEventManagementState} from '../lib/services/eventManagementState.js';
const actor={playerId:'p',authUid:'p',role:'PLAYER'},hash='a'.repeat(64);
function fixture(){return memoryFirestore([
 ['events/e',{status:'PUBLISHED',seasonId:'s'}],['seasons/s',{status:'ACTIVE'}],
 ['matches/m',{eventId:'e',status:'READY',participants:[{playerId:'p'},{playerId:'q'}],playOpensAt:Timestamp.fromMillis(1)}],
 ['matches/m/games/G1',{status:'READY',players:[{playerId:'p'},{playerId:'q'}]}],
 ['authLinks/p',{playerId:'p'}],['players/p',{role:'PLAYER',membershipStatus:'ACTIVE'}]
]);}
test('legacy ingress wins first: preview protects in-flight, timed-out and failed attempts without expiry guesses',async()=>{
 const records=fixture();const ingress=await reserveLegacyRecordingIngress(db,'m','G1',actor,hash);
 let state=await db.runTransaction(tx=>readEventManagementState(tx,'e'));assert.equal(state.battles[0].safe,false);
 const job=records.get(ingress.ref.path);records.set(ingress.ref.path,{...job,state:'FAILED',startedAt:Timestamp.fromMillis(1)});
 state=await db.runTransaction(tx=>readEventManagementState(tx,'e'));assert.equal(state.battles[0].safe,false);
 const retry=await reserveLegacyRecordingIngress(db,'m','G1',actor,hash);assert.notEqual(retry.owner,ingress.owner);
 await db.runTransaction(tx=>readOwnedRecordingIngress(db,tx,'m','G1',actor,retry));
});
test('adjustment wins first: stale original URLs cannot reserve or publish and never target a replacement',async()=>{
 const records=fixture();records.set('matches/m',{...records.get('matches/m'),status:'CANCELLED',supersededByMatchIds:['fresh']});
 await assert.rejects(()=>reserveLegacyRecordingIngress(db,'m','G1',actor,hash),/superseded/);
 assert.equal([...records.keys()].some(key=>key.includes('recordingIngress')),false);
 for(const status of ['CANCELLED','SUPERSEDED','VOID','UNKNOWN'])assert.throws(()=>assertRecordingBattleOpen({status},{status:'READY'}));
});
test('cancellation, starter/config/window change or owner loss during processing rejects final publication',async()=>{
 for(const mutation of [records=>records.set('matches/m',{...records.get('matches/m'),status:'CANCELLED'}),records=>records.set('matches/m',{...records.get('matches/m'),playOpensAt:Timestamp.fromMillis(2)}),records=>records.set('matches/m/games/G1',{...records.get('matches/m/games/G1'),players:[{playerId:'q'}]}),records=>records.set('players/p',{role:'PLAYER',membershipStatus:'SUSPENDED'})]){
  const records=fixture(),ingress=await reserveLegacyRecordingIngress(db,'m','G1',actor,hash);mutation(records);
  await assert.rejects(()=>db.runTransaction(tx=>readOwnedRecordingIngress(db,tx,'m','G1',actor,ingress)));
  assert.equal(records.get(ingress.ref.path).state,'PROCESSING');
 }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {
  beginRecordingSubmission,claimRecordingSubmission,currentRecordingSubmission,failRecordingSubmission,readOwnedRecordingIngress,
} from '../lib/services/recordingIngress.js';
import {assertNativePlayerUploadAllowed,requiresNativeRecording} from '../lib/engines/nativePlayerUpload.js';

const actor={authUid:'uid-a',playerId:'a',role:'PLAYER'};
const opponent={authUid:'uid-b',playerId:'b',role:'PLAYER'};
const outsider={authUid:'uid-c',playerId:'c',role:'PLAYER'};
const sourceHash='a'.repeat(64), matchId='battle', gameId='G1';
const matchPath='matches/'+matchId, gamePath=matchPath+'/games/'+gameId;

function fixture(){
  const participants=[{playerId:'a',slot:1,team:1},{playerId:'b',slot:2,team:2}];
  const match={status:'READY',format:'ONE_V_ONE',participants,recordingPolicy:'NATIVE_PLAYER_UPLOAD'};
  const game={status:'READY',players:participants};
  const entries=[[matchPath,match],[gamePath,game]];
  for(const player of [actor,opponent,outsider]){
    entries.push(['authLinks/'+player.authUid,{playerId:player.playerId}],
      ['players/'+player.playerId,{role:player.role,membershipStatus:'ACTIVE'}]);
  }
  const rows=memoryFirestore(entries);
  const begin=(hash=sourceHash)=>beginRecordingSubmission(db,{matchId,gameId,actor,sourceHash:hash,fileName:'original.aoe2record',
    receivedAt:Date.now(),mode:'NATIVE_UPLOAD_V1',original:{path:'path',sha256:hash,bytes:1024,generation:'1'},
    preflight:{match,game,window:{opensAt:null,closesAt:null}}});
  const ref=id=>db.collection('matches').doc(matchId).collection('games').doc(gameId).collection('recordingIngress').doc(id);
  return {rows,begin,ref};
}

test('durable receipts survive another read, coalesce the same upload and protect a Battle-wide active job',async()=>{
  const {begin,ref}=fixture();
  const {receipt,lease}=await begin();
  assert.equal(lease,null);
  assert.equal(receipt.state,'RECEIVED');
  assert.equal((await currentRecordingSubmission(db,matchId,actor)).uploadId,receipt.uploadId);
  assert.equal((await begin()).receipt.uploadId,receipt.uploadId);
  await assert.rejects(()=>begin('b'.repeat(64)),e=>e.code==='already-exists');
  await assert.rejects(()=>currentRecordingSubmission(db,matchId,outsider),e=>e.code==='permission-denied');
  const claimed=await claimRecordingSubmission(db,ref(receipt.uploadId));
  assert.equal(claimed.record.attempts,1);
  await assert.rejects(()=>claimRecordingSubmission(db,ref(receipt.uploadId)),e=>e.code==='aborted');
  await assert.rejects(()=>currentRecordingSubmission(db,matchId,opponent,receipt.uploadId),e=>e.code==='permission-denied');
  assert.equal((await currentRecordingSubmission(db,matchId,actor,receipt.uploadId)).state,'CANCELLED');
  await assert.rejects(()=>db.runTransaction(tx=>readOwnedRecordingIngress(db,tx,matchId,gameId,actor,claimed.lease)),e=>e.code==='aborted');
  assert.equal(await failRecordingSubmission(db,claimed.lease,'old worker'),false);
  assert.notEqual((await begin()).receipt.uploadId,receipt.uploadId);
});

test('expired and transient work is reclaimed without authorizing the previous lease',async()=>{
  const {rows,begin,ref}=fixture();
  const {receipt}=await begin();
  const row=ref(receipt.uploadId), first=await claimRecordingSubmission(db,row);
  rows.set(row.path,{...rows.get(row.path),leaseUntil:Timestamp.fromMillis(Date.now()-1000)});
  const recovered=await claimRecordingSubmission(db,row);
  assert.notEqual(recovered.lease.owner,first.lease.owner);
  assert.equal(recovered.record.attempts,2);
  assert.equal(await failRecordingSubmission(db,first.lease,'stale'),false);
  assert.equal(await failRecordingSubmission(db,recovered.lease,'retry',true),true);
  const third=await claimRecordingSubmission(db,row);
  assert.equal(third.record.attempts,3);
  assert.equal(await failRecordingSubmission(db,third.lease,'Needs a new attempt'),true);
  assert.equal((await currentRecordingSubmission(db,matchId,actor)).state,'FAILED');
});

test('new human Battles qualify automatically under the separately approved isolated readiness scope',()=>{
  const env={GCLOUD_PROJECT:'demo-aof-e2e',FUNCTIONS_EMULATOR:'true',AOF_NATIVE_REPLAY_PROJECT:'demo-aof-e2e',
    AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_PLAYER_UPLOAD_SCOPE:'eligible-games-v1',
    AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',REPLAY_WORKER_AUTH_TOKEN:'fixture-token',
    AOF_NATIVE_REPLAY_PROCESSOR_REVISION:'f'.repeat(64)};
  assert.equal(requiresNativeRecording({recordingPolicy:'NATIVE_PLAYER_UPLOAD'},{}),true);
  assert.equal(requiresNativeRecording({recordingPolicy:'NATIVE_PLAYER_UPLOAD',opponentKind:'AI'},{}),false);
  assert.equal(assertNativePlayerUploadAllowed(env,matchId,gameId,true),'f'.repeat(64));
  for(const gate of ['AOF_NATIVE_PLAYER_UPLOAD_SCOPE','AOF_ACTIVE_NATIVE_PLAYER_READS','AOF_ACTIVE_NATIVE_SOCIAL_READS','REPLAY_WORKER_AUTH_TOKEN']){
    const disabled={...env,[gate]:undefined};
    assert.throws(()=>assertNativePlayerUploadAllowed(disabled,matchId,gameId,true),error=>error.code==='failed-precondition');
  }
  assert.throws(()=>assertNativePlayerUploadAllowed(env,matchId,gameId,false),error=>error.code==='failed-precondition');
});

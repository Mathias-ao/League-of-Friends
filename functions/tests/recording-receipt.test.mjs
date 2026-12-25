import assert from 'node:assert/strict';
import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {db} from '../lib/config/firebase.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {
  attachRecordingOriginal,beginRecordingSubmission,claimRecordingSubmission,currentRecordingSubmission,failRecordingSubmission,readOwnedRecordingIngress,
} from '../lib/services/recordingIngress.js';
import {assertNativePlayerUploadAllowed,requiresNativeRecording} from '../lib/engines/nativePlayerUpload.js';
import {processRecordingUpload,uploadReplay} from '../lib/commands/statistics/uploadReplay.js';
import {adminAdjustMainEventBattle} from '../lib/commands/events/adjustMainEventBattle.js';
import {decodeRecordingReceiptEvent,decodeResultJobEvent} from '../lib/services/recordingReceiptEvent.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';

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
  const reserve=(hash=sourceHash)=>beginRecordingSubmission(db,{matchId,gameId,actor,sourceHash:hash,fileName:'original.aoe2record',
    receivedAt:Date.now(),mode:'NATIVE_UPLOAD_V1',deferred:true,
    preflight:{match,game,window:{opensAt:null,closesAt:null}}});
  const original=(hash=sourceHash)=>({path:'path',sha256:hash,bytes:1024,generation:'1'});
  const begin=async(hash=sourceHash)=>{
    const begun=await reserve(hash);
    if(!begun.lease)return begun;
    return {receipt:await attachRecordingOriginal(db,begun.lease,actor,original(hash)),lease:null};
  };
  const ref=id=>db.collection('matches').doc(matchId).collection('games').doc(gameId).collection('recordingIngress').doc(id);
  return {rows,begin,reserve,original,ref};
}

test('cancellation concurrent with Storage prevents attaching the saved original or queuing analysis',async()=>{
  const {reserve,original,ref}=fixture();
  const {receipt,lease}=await reserve();
  assert.equal(receipt.state,'RECEIVING');
  assert.equal((await reserve()).receipt.uploadId,receipt.uploadId);
  assert.equal(await claimRecordingSubmission(db,ref(receipt.uploadId)),null);
  await currentRecordingSubmission(db,matchId,actor,receipt.uploadId);
  await assert.rejects(attachRecordingOriginal(db,lease,actor,original()),e=>e.code==='aborted');
  assert.equal(await claimRecordingSubmission(db,ref(receipt.uploadId)),null);
});

test('recording intake reserves the original roster before the Storage write starts',async t=>{
  const {rows}=fixture();
  rows.set(matchPath,{...rows.get(matchPath),eventId:'event',seasonId:'season',recordingPolicy:null,
    scoringSnapshot:seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V1',act:'MAIN',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null})});
  rows.set('events/event',{seasonId:'season',status:'ACTIVE',officialMatchIds:[matchId]});
  rows.set('events/event/participants/a',{rsvp:'YES',signupState:'CONFIRMED'});
  rows.set('events/event/participants/c',{rsvp:'YES',signupState:'CONFIRMED'});
  rows.set('seasons/season/participants/c',{status:'ENTERED'});
  rows.set('events/event/scoringSlots/MAIN_a',{playerId:'a',act:'MAIN',seasonId:'season',matchId});
  rows.set('authLinks/admin',{playerId:'admin'});
  rows.set('players/admin',{membershipStatus:'ACTIVE',role:'ADMIN'});
  let bytes,checked=false;
  t.mock.method(getStorage(),'bucket',()=>({file:()=>({
    save:async value=>{
      assert.equal((await currentRecordingSubmission(db,matchId,actor)).state,'RECEIVING');
      await assert.rejects(adminAdjustMainEventBattle.run({auth:{uid:'admin'},data:{eventId:'event',matchId,
        requestId:'while-saving',removePlayerId:'a',addPlayerId:'c',reason:'Adjust attendance for missing player',confirmUnplayed:true}}),/recording/);
      checked=true;bytes=Buffer.from(value);
    },
    getMetadata:async()=>{if(!bytes)throw Object.assign(new Error('missing'),{code:404});return [{generation:'1'}];},
    download:async()=>[bytes],
  })}));
  const env={FUNCTIONS_EMULATOR:'true',REPLAY_WORKER_URL:'http://127.0.0.1:18765',REPLAY_BUCKET:'demo-receipt.appspot.com'};
  const previous=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
  Object.assign(process.env,env);
  t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;});
  const upload=await uploadReplay.run({auth:{uid:actor.authUid},data:{matchId,gameId,fileName:'original.aoe2record',
    replayBase64:Buffer.from('controlled original').toString('base64'),deferProcessing:true}});
  assert.equal(checked,true);
  assert.equal(upload.state,'RECEIVED');
  assert.deepEqual(rows.get(matchPath).participants.map(row=>row.playerId),['a','b']);
});

test('durable receipts survive another read, coalesce the same upload and protect a Battle-wide active job',async()=>{
  const {begin,ref}=fixture();
  const {receipt,lease}=await begin();
  assert.equal(lease,null);
  assert.equal(receipt.state,'RECEIVED');
  assert.equal((await currentRecordingSubmission(db,matchId,actor)).uploadId,receipt.uploadId);
  assert.equal((await currentRecordingSubmission(db,matchId,actor)).fileName,'original.aoe2record');
  assert.equal((await currentRecordingSubmission(db,matchId,opponent)).fileName,undefined);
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

test('receipt transport restores the scoped Firestore CloudEvent and keeps its protobuf bytes',()=>{
  const project='age-of-friends-staging-eu';
  const env={GCLOUD_PROJECT:project,FUNCTION_REGION:'europe-west1'};
  const document='matches/battle/games/G1/recordingIngress/receipt-1';
  const raw={id:'internal-event',type:'google.cloud.pubsub.topic.v1.messagePublished',data:{message:{
    attributes:{'ce-id':'firestore-event','ce-specversion':'1.0','ce-type':'google.cloud.firestore.document.v1.updated',
      'ce-source':`//firestore.googleapis.com/projects/${project}/databases/(default)`,
      'ce-project':project,'ce-location':'europe-west1','ce-database':'(default)','ce-namespace':'(default)',
      'ce-document':document,'ce-subject':`documents/${document}`,'ce-datacontenttype':'application/protobuf',
      'ce-dataschema':'schema','ce-time':'2026-12-01T00:00:00Z'},
    data:'AAEC/w==',
  }}};
  const restored=decodeRecordingReceiptEvent(raw,env);
  assert.equal(restored.id,'firestore-event');
  assert.equal(restored.document,document);
  assert.equal(restored.dataschema,'schema');
  assert.deepEqual(restored.data,Buffer.from([0,1,2,255]));
  assert.equal(decodeRecordingReceiptEvent(restored,env),restored);
  assert.throws(()=>decodeRecordingReceiptEvent(raw,{...env,GCLOUD_PROJECT:'other'}),/Unrecognized Firestore/);
  const job=structuredClone(raw);
  Object.assign(job.data.message.attributes,{'ce-type':'google.cloud.firestore.document.v1.created',
    'ce-document':'processingJobs/MATCH_RESULT_battle_R1','ce-subject':'documents/processingJobs/MATCH_RESULT_battle_R1'});
  const restoredJob=decodeResultJobEvent(job,env);
  assert.equal(restoredJob.document,'processingJobs/MATCH_RESULT_battle_R1');
  assert.deepEqual(restoredJob.data,restored.data);
  assert.throws(()=>decodeRecordingReceiptEvent(job,env),/Invalid Firestore/);
  assert.throws(()=>decodeResultJobEvent(raw,env),/Invalid Firestore/);
  raw.data.message.attributes['ce-subject']='documents/matches/another';
  assert.throws(()=>decodeRecordingReceiptEvent(raw,env),/Invalid Firestore/);
});

test('a received post-update snapshot is claimed even without the previous receipt state',async t=>{
  const {rows,begin,ref}=fixture();
  const {receipt}=await begin();
  const row=ref(receipt.uploadId);
  t.mock.method(getStorage(),'bucket',()=>({file:()=>({
    getMetadata:async()=>[{generation:'1',size:'1024'}],
    download:async()=>[Buffer.alloc(1024)],
  })}));
  const after={ref:row,data:()=>rows.get(row.path)};
  await processRecordingUpload.run({data:{before:{data:()=>undefined},after}});
  assert.equal(rows.get(row.path).attempts,1);
  assert.equal(rows.get(row.path).state,'FAILED');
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

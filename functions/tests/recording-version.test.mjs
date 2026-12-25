import {lowElo} from './support/recordings.mjs';
import {readOriginalRecording} from '../lib/services/originalRecording.js';
import {Timestamp} from 'firebase-admin/firestore';
import {resolveRecordingResult} from '../lib/services/recordingResult.js';
import {currentSpecialReviewOriginal} from '../lib/services/recordingIngress.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getStorage} from 'firebase-admin/storage';
import {inflateRawSync,deflateRawSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {db} from '../lib/config/firebase.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {uploadReplay,processReceivedRecording,getRecordingUpload} from '../lib/commands/statistics/uploadReplay.js';
import {callNativeWorker} from '../lib/services/nativeRecordingValidation.js';
import {UnsupportedRecordingVersion} from '../lib/services/recordingVersion.js';

const code='UNSUPPORTED_RECORDING_VERSION';
// Keep the DE save version and the complete body. Only the build is unsupported.
const original=readFileSync(lowElo('1v1_arena_elo900.aoe2record'));
const offset=original.readUInt32LE();
const header=inflateRawSync(original.subarray(8,offset));
assert.equal(header.readFloatLE(8),-1);
assert.equal(header.readUInt32LE(16),188329);
header.writeUInt32LE(188330,16);
const packed=deflateRawSync(header);
const bytes=Buffer.concat([original.subarray(0,8),packed,original.subarray(offset)]);
bytes.writeUInt32LE(packed.length+8);
const auth={uid:'p'},data={matchId:'m',gameId:'g',fileName:'game.aoe2record',replayBase64:bytes.toString('base64')};
const url='http://127.0.0.1:8080';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-version',FUNCTIONS_EMULATOR:'true',REPLAY_WORKER_URL:url,REPLAY_WORKER_AUTH_TOKEN:'demo'});

test('native worker accepts only the version signal, and rejects unrelated responses',async()=>{
 for(const [status,payload,expected] of [[422,{code},true],[422,{message:code},false],[400,{code},false],[503,{code},false]]){
   await assert.rejects(callNativeWorker(url,data.fileName,data.replayBase64,{fetcher:async()=>Response.json(payload,{status})}),
     error=>(error instanceof UnsupportedRecordingVersion)===expected);
 }
});

for(const mode of ['version','native','settings','corrupt','outage','sync'])test('recording receipt '+mode,async t=>{
 const records=memoryFirestore([
  ['players/p',{role:'PLAYER',membershipStatus:'ACTIVE'}],['authLinks/p',{playerId:'p'}],
  ['matches/m',{status:'ACTIVE',participants:[{playerId:'p'}]}],
  ['matches/m/games/g',{status:'READY',players:[{playerId:'p'}]}]
 ]);
 if(mode==='native'||mode==='settings'){
   records.set('matches/m',{...records.get('matches/m'),recordingPolicy:'NATIVE_PLAYER_UPLOAD',
     warmupChallenge:{mode:'SPECIAL'},playOpensAt:Timestamp.fromMillis(1),playClosesAt:Timestamp.fromMillis(2)});
   records.set('matches/m/games/g',{status:'READY',players:[{playerId:'p'},{playerId:'q'}]});
   records.set('players/q',{role:'PLAYER',membershipStatus:'ACTIVE'});
   Object.assign(process.env,{AOF_NATIVE_PLAYER_UPLOAD_SCOPE:'eligible-games-v1',AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',
     AOF_NATIVE_REPLAY_PROJECT:'demo-version',AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',
     AOF_NATIVE_REPLAY_PROCESSOR_REVISION:'a'.repeat(64),AOF_REPLAY_UPLOAD_PERF_TRACE:'1'});
 }
 const objects=new Map();
 t.mock.method(getStorage(),'bucket',()=>({file:path=>({
   save:async b=>objects.set(path,b),getMetadata:async()=>{if(!objects.has(path))throw Object.assign(new Error('missing'),{code:404});return [{generation:'123'}];},download:async()=>[objects.get(path)]
 })}));
 const worker=t.mock.method(globalThis,'fetch',async()=>Response.json({code:mode==='corrupt'?'CORRUPT':mode==='settings'?'UNSUPPORTED_GAME_SETTINGS':code},
   {status:mode==='outage'?503:422}));
 const submitted=mode==='settings'?original:bytes;
 const submit=()=>uploadReplay.run({auth,data:{...data,replayBase64:submitted.toString('base64'),deferProcessing:mode!=='sync'}});
 const receipt=await submit();
 const ref=db.doc('matches/m/games/g/recordingIngress/'+receipt.uploadId);
 if(mode==='outage')for(let i=0;i<2;i++)await assert.rejects(processReceivedRecording(ref));
 await processReceivedRecording(ref);
 const held=['native','settings','version','sync'].includes(mode);
 const status=await getRecordingUpload.run({auth,data:{matchId:'m'}});
 assert.equal(status.state,held?'PENDING_VERSION':'FAILED');
 if(held){
   assert.equal(status.status,mode==='settings'?'UNSUPPORTED_GAME_SETTINGS':'UNSUPPORTED_BUILD');
   assert.equal(status.availability,'PENDING');
   assert.deepEqual(await resolveRecordingResult('m','g'),{state:mode==='settings'?'UNSUPPORTED_GAME_SETTINGS':'UNSUPPORTED_BUILD',availability:'PENDING'});
 }
 assert.equal(status.canCancel,false);
 const record=records.get(ref.path);
 assert.ok(record.original.path.endsWith('.gz'));
 assert.deepEqual(await readOriginalRecording(getStorage().bucket(),record.original),submitted);
 assert.equal(record.original.sha256,record.sourceHash);
 assert.equal(records.get('matches/m/games/g').activeReplayStatisticsId,undefined);
 await processReceivedRecording(ref);
 if(held)assert.equal((await submit()).uploadId,receipt.uploadId);
 assert.equal(worker.mock.callCount(),mode==='outage'?3:1);
 if(mode==='native'||mode==='settings'){
   const original=await currentSpecialReviewOriginal(db.collection('matches').doc('m'),'g',records.get('matches/m'),records.get('matches/m/games/g'));
   assert.deepEqual(original.original,record.original);
   assert.equal(original.uploadId,receipt.uploadId);
 }
 if(mode==='version'){
   records.set('players/admin',{role:'ADMIN',membershipStatus:'ACTIVE'});
   records.set('authLinks/admin',{playerId:'admin'});
   const game=records.get('matches/m/games/g');
   game.canonicalResult={revision:1};
   const admin=()=>uploadReplay.run({auth:{uid:'admin'},data:{...data,deferProcessing:true}});
   await assert.rejects(submit(),/correction dispute/);
   await assert.rejects(admin(),/correction dispute/);
   game.activeResultDisputeId='open';
   await assert.rejects(submit(),/correction dispute/);
   const next=await admin();
   assert.notEqual(next.uploadId,receipt.uploadId);
   assert.equal(next.state,'RECEIVED');
   assert.equal(records.get(ref.path).state,'PENDING_VERSION');
   await processReceivedRecording(db.doc('matches/m/games/g/recordingIngress/'+next.uploadId));
   assert.equal(worker.mock.callCount(),2);
 }
});

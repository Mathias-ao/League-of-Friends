import {currentDuel,lowElo} from './support/recordings.mjs';
/** Loopback transport comparison. Use real Firebase Auth, Firestore and Storage
 * emulators, but deliberately no receipt trigger or worker. */
import {readOriginalRecording} from '../lib/services/originalRecording.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import express from 'express';
import {getStorage} from 'firebase-admin/storage';
import {db} from '../lib/config/firebase.js';
import {uploadReplay,uploadReplayGzip} from '../lib/commands/statistics/uploadReplay.js';

const project='demo-aof-gzip';
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.equal(process.env.FUNCTIONS_EMULATOR,'true');
for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])
  assert.match(process.env[key]??'',/^127\.0\.0\.1:\d+$/);
Object.assign(process.env,{REPLAY_WORKER_URL:'http://127.0.0.1:8080',REPLAY_WORKER_AUTH_TOKEN:'demo',
  AOF_NATIVE_REPLAY_PROJECT:project,AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',
  AOF_NATIVE_PLAYER_UPLOAD_SCOPE:'eligible-games-v1',AOF_NATIVE_REPLAY_PROCESSOR_REVISION:'a'.repeat(64)});
const app=express();
app.use('/uploadReplay',express.json({limit:'48mb'}),uploadReplay);
app.use('/uploadReplayGzip',express.raw({type:'application/gzip',limit:'34mb',inflate:false}),
  (req,res)=>{req.rawBody=req.body;return uploadReplayGzip(req,res);});
const server=app.listen(0,'127.0.0.1');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
  const {idToken,localId}=await (await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+
    '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo',{method:'POST',
    headers:{'content-type':'application/json'},body:'{"returnSecureToken":true}'})).json();
  assert.ok(idToken);
  const authorization='Bearer '+idToken,gameId='G1',playerId=localId;
  const url='http://127.0.0.1:'+server.address().port+'/uploadReplay';
  const post=(body,headers={})=>fetch(url+'Gzip',{method:'POST',body,headers:{authorization,
    'content-type':'application/gzip','x-replay-name':'test.aoe2record','x-match-id':'test','x-game-id':gameId,...headers}});
  async function refused(body,status,headers){
    const response=await post(body,headers);
    assert.equal((await response.json()).error.status,status);
  }
  const small=gzipSync('invalid test input');
  await refused(small,'UNAUTHENTICATED',{authorization:''});
  await refused(small,'UNAUTHENTICATED',{authorization:'Bearer invalid'});
  await refused(small,'PERMISSION_DENIED');
  await db.doc('authLinks/'+localId).set({playerId});
  const player=db.doc('players/'+playerId);
  await player.set({role:'PLAYER',membershipStatus:'SUSPENDED'});
  await refused(small,'PERMISSION_DENIED');
  await player.update({membershipStatus:'ACTIVE'});
  process.env.AOF_NATIVE_PLAYER_UPLOAD='paused';
  await refused(small,'FAILED_PRECONDITION');
  process.env.AOF_NATIVE_PLAYER_UPLOAD='recorded-events-v1';
  await refused(small,'INVALID_ARGUMENT',{'x-replay-name':'bad.zip'});
  await refused(small.subarray(0,-1),'INVALID_ARGUMENT');
  await refused(gzipSync(Buffer.alloc(0)),'INVALID_ARGUMENT');
  await refused(gzipSync(Buffer.alloc(32*1024*1024+1)),'INVALID_ARGUMENT');
  await refused(gzipSync(Buffer.alloc(64*1024*1024)),'INVALID_ARGUMENT');
  await db.doc('matches/test').set({status:'ACTIVE'});
  await db.doc('matches/test/games/G1').set({status:'READY',players:[]});
  await refused(small,'PERMISSION_DENIED');
  assert.equal((await db.doc('matches/test/recordingUpload/current').get()).exists,false);
  const samples=[{name:'arena',bytes:await readFile(lowElo('1v1_arena_elo900.aoe2record'))}];
  if(process.argv[2]==='--all'){
    for(const name of ['1v1_arabia_elo900','1v1_arabiandesert_elo900','2v2_arena_elo500-800',
      '2v2_blackforrest_elo400-800','3v3_arabia_elo600-800','3v3_arena_elo700-900',
      '4v4_arena_elo600-900','4v4_arabia_elo600-700']){
      samples.push({name,bytes:await readFile(lowElo(name+'.aoe2record'))});
    }
    samples.push(currentDuel(6),currentDuel(12));
    assert.equal(samples.length,11);
  }else assert.equal(process.argv[2],undefined);
  console.log('file originalBytes [[base64BodyBytes,postMs,totalMs],[gzipBodyBytes,postMs,totalMs]]');
  for(const {name,bytes} of samples){
    const fileName=name+'.aoe2record',expected=hash(bytes);
    const results=[];
    for(const gzip of [false,true]){
      const matchId=randomUUID(),match=db.doc('matches/'+matchId),game=match.collection('games').doc(gameId);
      await match.create({status:'ACTIVE',participants:[{playerId}],recordingPolicy:'NATIVE_PLAYER_UPLOAD'});
      await game.create({status:'READY',players:[{playerId}]});
      const file=new File([bytes],fileName);
      const start=performance.now();
      let replayBase64;
      if(!gzip){
        const original=new Uint8Array(await file.arrayBuffer());
        let binary='';
        for(let i=0;i<original.length;i+=0x8000)binary+=String.fromCharCode(...original.subarray(i,i+0x8000));
        replayBase64=btoa(binary);
      }
      const body=gzip?await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob():
        JSON.stringify({data:{matchId,gameId,fileName,replayBase64,processingMode:'AUTO',deferProcessing:true}});
      const sent=performance.now();
      const response=gzip?await post(body,{'x-match-id':matchId,'x-replay-name':encodeURIComponent(fileName)}):
        await fetch(url,{method:'POST',body,headers:{authorization,'content-type':'application/json'}});
      const {result,error}=await response.json(),end=performance.now();
      assert.equal(result?.state,'RECEIVED',JSON.stringify(error));
      assert.equal(result.fileName,fileName);
      const record=(await game.collection('recordingIngress').doc(result.uploadId).get()).data();
      assert.equal(record.mode,'NATIVE_UPLOAD_V1');
      assert.equal(record.sourceHash,expected);
      assert.equal(record.original.sha256,expected);
      assert.deepEqual(await readOriginalRecording(getStorage().bucket(project+'.appspot.com'),record.original),bytes);
      assert.ok(record.original.storedBytes<bytes.length);
      results.push([gzip?body.size:Buffer.byteLength(body),Math.round(end-sent),Math.round(end-start)]);
    }
    console.log(fileName,bytes.length,JSON.stringify(results));
  }
}finally{server.close();}

import {build,version} from './support/current-evidence.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {db} from '../lib/config/firebase.js';
import {getStorage} from 'firebase-admin/storage';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {uploadReplay} from '../lib/commands/statistics/uploadReplay.js';
import {digest,NATIVE_PACKAGE,NATIVE_DELIVERY} from '../lib/engines/nativeRecordingIntegration.js';
const artifact=(plain,format)=>{const bytes=gzipSync(plain);return {format,compression:'gzip',sha256:digest(bytes),
  bytes:bytes.length,uncompressedSha256:digest(plain),uncompressedBytes:plain.length,base64:bytes.toString('base64')};};
function fixture(){
  const original=Buffer.from('synthetic test recording'),sourceHash=digest(original),revision='11111111-1111-5111-8111-111111111111';
  const players=[{playerId:1,name:'A'},{playerId:2,name:'B'}];
  const header={datasetVersion:'AOF_RECORDED_EVENTS_V1',schemaVersion:'1.0.0',retentionVersion:'AOF_RECORDED_EVENTS_RETENTION_V1',
    layer:'decoded_observations',source:{sha256:sourceHash,bytes:original.length},
    extraction:{revision,extractorCodeSha256:'a'.repeat(64),decoderCodeSha256:'b'.repeat(64),parserVersion:'test'},context:{participants:players}};
  const footer={operationCount:1,initialObjectCount:0,tileCount:0,observedUntilMs:100,operationCounts:{SYNC:1},decodeStatusCounts:{complete:1},framing:'complete'};
  const records=[['header',header],['sync',0,100,'complete',[]],['end',footer]];
  const events={...artifact(Buffer.from(records.map(r=>JSON.stringify(r)+'\n').join('')),'jsonl'),datasetVersion:'AOF_RECORDED_EVENTS_V1'};
  const provenance={replaySha256:sourceHash,recordedEventsSha256:events.sha256,recordedEventsVersion:'AOF_RECORDED_EVENTS_V1',parserVersion:'test'};
  const matchFacts={modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',
    source:{...provenance,extractionRunId:revision},headerFieldCandidates:{'de.build':build},game:{guid:'controlled-authority-regression',recordingVersion:version},map:{},rules:{},diplomacy:{},coverage:{},players,
    result:{qualification:'UNRESOLVED',winnerPlayerIds:null,loserPlayerIds:null},policy:{automaticResultSubmissionEnabled:false,
      rewardsEnabled:false,relationshipScoringEnabled:false,reputationScoringEnabled:false,rawFactsVisibleByDefault:false}};
  const groups={skirmishes:[],battles:[],greatBattles:[],defensiveAssistsGiven:[],cooperativeAttacks:[]};
  const raw={coverage:{commands:'available'},statisticsSchemaVersion:'1.2.0',statisticsProjectionVersion:'AOF_RECORDED_EVENTS_STATISTICS_V1',
    source:{...provenance,extractionRunId:revision},matchFacts,
    participants:players.map(p=>({playerId:p.playerId,replaySlot:p.playerId,military:{engagements:{}}})),
    pairSocialEvidence:{modelVersion:'AOF_PAIR_SOCIAL_EVIDENCE_V1',observations:[],incidents:[],identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',gameScope:provenance,playerIds:[1,2]},
    sharedEpisodeDelivery:{version:NATIVE_DELIVERY,producerGroups:{skirmishes:[],battles:[],reinforcements:[],defensiveAssists:[],cooperativeAttacks:[]},
      playerRefs:players.map(p=>({playerId:p.playerId,replaySlot:p.playerId,groups})),sharedEvidence:{}}};
  const worker={contract:NATIVE_PACKAGE,state:'VERIFIED_UNPUBLISHED',originalRecordingRetentionRequired:true,
    sourceHash,sourceBytes:original.length,sourcePlayers:players.map(p=>({replaySlot:p.playerId,sourceName:p.name})),matchFacts,
    recordedEvents:events,statistics:{...artifact(Buffer.from(JSON.stringify(raw)),'json'),projectionDeliveryVersion:NATIVE_DELIVERY}};
  return {original,worker,raw,records};
}

const revision='a'.repeat(64);
function setup(t,{bound=true,names=['A','B'],race,ordinary=false}={}){
 const {original,worker}=fixture();worker.processorRevision=revision;
 worker.sourcePlayers.forEach((p,i)=>p.sourceName=names[i]);
 const steamIds=['76561198000000001','76561198000000002'];
 const rows=memoryFirestore([
 ['authLinks/operator',{playerId:'operator'}],['authLinks/p1',{playerId:'p1'}],['players/operator',{role:'ADMIN',membershipStatus:'ACTIVE'}],
 ['matches/m',{status:'READY',opponentKind:'HUMAN'}],
 ['matches/m/games/g',{status:'READY',players:[{playerId:'p1',team:1},{playerId:'p2',team:2}],
 ...(bound?{replayParticipantBindings:names.map((n,i)=>({sourceNameNormalized:n.toLowerCase(),playerId:'p'+(i+1)}))}:{})}],
 ...steamIds.flatMap((id,i)=>[['authLinks/steam:'+id,{playerId:'p'+(i+1)}],['players/p'+(i+1),{
 steamId64:id,membershipStatus:'ACTIVE',role:'PLAYER',steamIdentityVersion:'AOF_STEAM_IDENTITY_V1',
 steamPersonaName:'Old '+i,steamNameHistory:[]}]]),
 ]);
 // Serialize this test double like Firestore retries conflicting transactions.
 const transaction=db.runTransaction.bind(db);let pending=Promise.resolve();
 Object.defineProperty(db,'runTransaction',{configurable:true,value:callback=>{
 const next=pending.then(()=>transaction(callback));pending=next.catch(()=>{});return next;
 }});
 const objects=new Map(),calls=[];
 t.mock.method(getStorage(),'bucket',()=>({file:(path)=>({
 save:async bytes=>{if(objects.has(path))throw Object.assign(new Error('exists'),{code:412});objects.set(path,Buffer.from(bytes));},
 getMetadata:async()=>{if(!objects.has(path))throw Object.assign(new Error('missing'),{code:404});return [{generation:'1'}];},download:async()=>[objects.get(path)],
 })}));
 t.mock.method(globalThis,'fetch',async(url)=>{
 calls.push(String(url));
 if(String(url).startsWith('https://steamcommunity.com/')){
 const i=steamIds.findIndex(id=>String(url).includes(id));
 return new Response('<profile><steamID64>'+steamIds[i]+'</steamID64><steamID>'+names[i]+'</steamID></profile>');
 }
 assert.equal(url,'http://127.0.0.1:18765/process-native-v1');race?.(rows);
 return new Response(JSON.stringify(worker));
 });
 const env={AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST:'m/g',AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',FUNCTIONS_EMULATOR:'true',GCLOUD_PROJECT:'demo-aof-native-authority',
 AOF_NATIVE_REPLAY_PROJECT:'demo-aof-native-authority',AOF_NATIVE_REPLAY_INTEGRATION:'validate-v1',
 AOF_NATIVE_REPLAY_GAME_ALLOWLIST:'m/g',AOF_NATIVE_REPLAY_PROCESSOR_REVISION:revision,
 REPLAY_WORKER_AUTH_TOKEN:'test-only',REPLAY_WORKER_URL:'http://127.0.0.1:18765',REPLAY_BUCKET:'demo-aof-native-authority.appspot.com'};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 t.after(()=>{for(const [k,v]of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 return {rows,calls,run:()=>uploadReplay.run({auth:{uid:ordinary?'p1':'operator'},data:{matchId:'m',gameId:'g',fileName:'fixture.aoe2record',
 replayBase64:original.toString('base64'),processingMode:ordinary?'AUTO':'NATIVE_VALIDATION_V1'}})};
}
test('native explicit bindings do not refresh identities or invalidate their own authority',async t=>{
 const f=setup(t),before=structuredClone(f.rows.get('players/p1'));
 const result=await f.run();assert.equal(result.state,'VALIDATED_NOT_READY');
 assert.deepEqual(f.rows.get('players/p1'),before);assert.equal(f.calls.length,1);
 const retry=await f.run();assert.equal(retry.candidateId,result.candidateId);assert.equal(retry.alreadyProcessed,true);assert.equal(f.calls.length,1);
});
test('native Steam resolution refreshes changed aliases before capturing authority',async t=>{
 const f=setup(t,{bound:false});
 assert.equal((await f.run()).state,'VALIDATED_NOT_READY');
 assert.equal(f.rows.get('players/p1').steamPersonaName,'A');
});
for(const [label,change]of [
 ['identity',r=>r.set('players/p1',{...r.get('players/p1'),steamPersonaName:'Concurrent'})],
 ['roster',r=>r.set('matches/m/games/g',{...r.get('matches/m/games/g'),players:[{playerId:'p2'},{playerId:'p1'}]})],
 ['authorization',r=>r.set('players/operator',{role:'PLAYER',membershipStatus:'ACTIVE'})],
 ['bindings',r=>r.set('matches/m/games/g',{...r.get('matches/m/games/g'),replayParticipantBindings:[]})],
 ])test('native rejects concurrent '+label+' change',async t=>{
 const f=setup(t,{race:change});await assert.rejects(f.run());
 assert.equal([...f.rows.keys()].some(k=>k.includes('/nativeReplayValidations/')),false);
});

test('ordinary AUTO manual upload publishes and repeated upload is idempotent',async t=>{
 const f=setup(t,{ordinary:true});const result=await f.run();
 assert.equal(result.state,'READY');assert.equal(f.calls.length,1);
 assert.equal((await f.run()).alreadyProcessed,true);assert.equal(f.calls.length,1);
});

test('unchanged unbound Steam identities retain native validation retry identity',async t=>{
 const f=setup(t,{bound:false});
 for(const [i,name] of ['A','B'].entries())f.rows.set('players/p'+(i+1),{
 ...f.rows.get('players/p'+(i+1)),steamPersonaName:name,avatarUrl:null});
 const first=await f.run(),retry=await f.run();
 assert.equal(retry.candidateId,first.candidateId);assert.equal(retry.alreadyProcessed,true);
 assert.equal(f.calls.filter(url=>url.endsWith('/process-native-v1')).length,1);
});

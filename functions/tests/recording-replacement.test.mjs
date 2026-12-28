import {build,version} from './support/current-evidence.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {getStorage} from 'firebase-admin/storage';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {digest,NATIVE_PACKAGE,NATIVE_DELIVERY} from '../lib/engines/nativeRecordingIntegration.js';
import {uploadReplay,processRecordingUpload,getRecordingUpload} from '../lib/commands/statistics/uploadReplay.js';
import {adminBindReplayParticipants} from '../lib/commands/admin/bindReplayParticipants.js';
import {adminGetRecordingNames} from '../lib/queries/adminGetRecordingNames.js';
import {getMatchDetail} from '../lib/queries/getMatchDetail.js';
import {resolveResultsOnRecordingSource} from '../lib/triggers/recordingResults.js';

// The whole way of an upload with a synthetic worker answer for each invented recording: receipt, reading, names, review.
const revision='a'.repeat(64),game='matches/m/games/g';
const artifact=(plain,format)=>{const bytes=gzipSync(plain);return {format,compression:'gzip',sha256:digest(bytes),bytes:bytes.length,
  uncompressedSha256:digest(plain),uncompressedBytes:plain.length,base64:bytes.toString('base64')};};
function recording(label,names){
  const original=Buffer.from('synthetic recording '+label),sourceHash=digest(original),run='11111111-1111-5111-8111-111111111111';
  const players=names.map((name,i)=>({playerId:i+1,name})),provenance={};
  const header={datasetVersion:'AOF_RECORDED_EVENTS_V1',schemaVersion:'1.0.0',retentionVersion:'AOF_RECORDED_EVENTS_RETENTION_V1',layer:'decoded_observations',source:{sha256:sourceHash,bytes:original.length},
    extraction:{revision:run,extractorCodeSha256:'a'.repeat(64),decoderCodeSha256:'b'.repeat(64),parserVersion:'test'},context:{participants:players}};
  const footer={operationCount:1,initialObjectCount:0,tileCount:0,observedUntilMs:100,operationCounts:{SYNC:1},decodeStatusCounts:{complete:1},framing:'complete'};
  const events={...artifact(Buffer.from([['header',header],['sync',0,100,'complete',[]],['end',footer]].map(row=>JSON.stringify(row)+'\n').join('')),'jsonl'),datasetVersion:'AOF_RECORDED_EVENTS_V1'};
  Object.assign(provenance,{replaySha256:sourceHash,recordedEventsSha256:events.sha256,recordedEventsVersion:'AOF_RECORDED_EVENTS_V1',parserVersion:'test'});
  const matchFacts={modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',source:{...provenance,extractionRunId:run},
    headerFieldCandidates:{'de.build':build},game:{guid:'guid '+label,recordingVersion:version},map:{},rules:{},diplomacy:{},coverage:{},players:players.map(({playerId})=>({playerId})),
    result:{qualification:'UNRESOLVED',winnerPlayerIds:null,loserPlayerIds:null},policy:{automaticResultSubmissionEnabled:false,rewardsEnabled:false,relationshipScoringEnabled:false,reputationScoringEnabled:false,rawFactsVisibleByDefault:false}};
  const groups={skirmishes:[],battles:[],greatBattles:[],defensiveAssistsGiven:[],cooperativeAttacks:[]};
  const raw={coverage:{commands:'available'},statisticsSchemaVersion:'1.2.0',statisticsProjectionVersion:'AOF_RECORDED_EVENTS_STATISTICS_V1',source:{...provenance,extractionRunId:run},matchFacts,
    participants:players.map(p=>({playerId:p.playerId,replaySlot:p.playerId,military:{engagements:{}}})),
    pairSocialEvidence:{modelVersion:'AOF_PAIR_SOCIAL_EVIDENCE_V1',observations:[],incidents:[],identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',gameScope:provenance,playerIds:[1,2]},
    sharedEpisodeDelivery:{version:NATIVE_DELIVERY,producerGroups:{skirmishes:[],battles:[],reinforcements:[],defensiveAssists:[],cooperativeAttacks:[]},playerRefs:players.map(p=>({playerId:p.playerId,replaySlot:p.playerId,groups})),sharedEvidence:{}}};
  return {label,original,sourceHash,answer:{contract:NATIVE_PACKAGE,state:'VERIFIED_UNPUBLISHED',originalRecordingRetentionRequired:true,processorRevision:revision,sourceHash,sourceBytes:original.length,
    sourcePlayers:players.map(p=>({replaySlot:p.playerId,sourceName:p.name})),matchFacts,recordedEvents:events,statistics:{...artifact(Buffer.from(JSON.stringify(raw)),'json'),projectionDeliveryVersion:NATIVE_DELIVERY}}};
}
/** Firestore promises no key order in a stored map, so every document here comes back with another one than written. */
const reordered=value=>Array.isArray(value)?value.map(reordered):value&&Object.getPrototypeOf(value)===Object.prototype
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,reordered(value[key])])):value;
function league(t){
  const players=[{playerId:'ada',team:1},{playerId:'ben',team:2}],person=(id,change={})=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:'PLAYER',leagueAlias:'League '+id,steamIdentityVersion:'v1',...change}]];
  const rows=memoryFirestore([...person('ada',{steamPersonaName:'Steam Ada'}),...person('ben',{steamPersonaName:'Steam Ben'}),...person('emperor',{role:'ADMIN'}),
    ['matches/m',{status:'READY',opponentKind:'HUMAN',format:'ONE_V_ONE',participants:players,participantIds:['ada','ben']}],[game,{gameNumber:1,status:'READY',players}],
    // An earlier Battle in which Ben was seen under a name the Emperor confirmed by hand.
    ['matches/old',{status:'COMPLETED',format:'ONE_V_ONE',participants:players,participantIds:['ada','ben']}],
    ['matches/old/games/g',{gameNumber:1,players,replayParticipantBindings:[{sourceNameNormalized:'raw yara',playerId:'ben'}]}],
    ['matches/old/games/g/replaySources/x',{playerMapping:[{replaySlot:1,playerId:'ben',sourceName:'Raw Yara'},{replaySlot:2,playerId:'ada',sourceName:'Steam Ada'}]}]]);
  const store=rows.set;rows.set=(path,data)=>store(path,reordered(data));
  Object.defineProperty(db,'getAll',{configurable:true,value:(...refs)=>Promise.all(refs.map(ref=>ref.get()))});
  const objects=new Map(),known=new Map();let calls=0;
  t.mock.method(getStorage(),'bucket',()=>({file:path=>({save:async bytes=>{if(objects.has(path))throw Object.assign(new Error('exists'),{code:412});objects.set(path,Buffer.from(bytes));},
    getMetadata:async()=>{if(!objects.has(path))throw Object.assign(new Error('missing'),{code:404});return [{generation:'1',size:String(objects.get(path).length)}];},download:async()=>[objects.get(path)]})}));
  t.mock.method(globalThis,'fetch',async(url,{body})=>{calls++;assert.equal(url,'http://127.0.0.1:18765/process-native-v1');
    return new Response(JSON.stringify(known.get(digest(Buffer.from(JSON.parse(body).replayBase64,'base64')))));});
  const env={AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST:'m/g',AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',FUNCTIONS_EMULATOR:'true',GCLOUD_PROJECT:'demo-aof-native-replace',AOF_NATIVE_REPLAY_PROJECT:'demo-aof-native-replace',
    AOF_NATIVE_REPLAY_PROCESSOR_REVISION:revision,REPLAY_WORKER_AUTH_TOKEN:'test-only',REPLAY_WORKER_URL:'http://127.0.0.1:18765',REPLAY_BUCKET:'demo-aof-native-replace.appspot.com'};
  const before=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));Object.assign(process.env,env);
  t.after(()=>{for(const [key,value] of Object.entries(before))if(value===undefined)delete process.env[key];else process.env[key]=value;});
  const receipt=()=>{const {uploadId}=rows.get('matches/m/recordingUpload/current');return {ref:db.collection('matches').doc('m').collection('games').doc('g').collection('recordingIngress').doc(uploadId),row:rows.get(game+'/recordingIngress/'+uploadId)};};
  /** What the trigger does with a receipt that waits. */
  const work=async()=>{const {ref,row}=receipt();if(row.state!=='RECEIVED')return;await processRecordingUpload.run({data:{before:{data:()=>undefined},after:{ref,data:()=>row}}}).catch(error=>{if(receipt().row.state!=='FAILED')throw error;});};
  return {rows,receipt,work,calls:()=>calls,active:()=>rows.get(game).activeReplayStatisticsId,source:hash=>rows.get(game+'/replaySources/'+hash),
    send:async(file,uid='ada')=>{known.set(file.sourceHash,file.answer);
      const answer=await uploadReplay.run({auth:{uid},data:{matchId:'m',gameId:'g',fileName:file.label+'.aoe2record',replayBase64:file.original.toString('base64'),processingMode:'AUTO',deferProcessing:true}});await work();return answer;},
    confirm:async(names,change={})=>adminBindReplayParticipants.run({auth:{uid:'emperor'},data:{matchId:'m',gameId:'g',reason:'Compared with the lobby.',bindings:Object.entries(names).map(([playerId,sourceName])=>({playerId,sourceName})),...change}}),
    names:(uid='emperor')=>adminGetRecordingNames.run({auth:{uid},data:{matchId:'m',gameId:'g'}}),
    detail:async uid=>(await getMatchDetail.run({auth:{uid},data:{matchId:'m'}})).games[0]};
}
const played=()=>recording('one',['Steam Ada','Steam Ben']),foreign=()=>recording('two',['Raw Xeno','Raw Yára']);
const states=detail=>[detail.recording.state,detail.recording.failedReplacement?.code??null];

test('names that recognise nobody reach the Emperor alone, and confirming them reads the kept original again',async t=>{
  const f=league(t),file=foreign();await f.send(file);
  assert.deepEqual([f.receipt().row.state,f.receipt().row.failureCode],['FAILED','NAMES_UNRESOLVED']);assert.equal(f.active(),undefined);
  const review=await f.names();
  assert.deepEqual([review.revision,review.review,review.editable],[0,null,true]);
  assert.deepEqual(review.recording.names,[{replaySlot:1,recordingName:'Raw Xeno',playerId:null},{replaySlot:2,recordingName:'Raw Yára',playerId:null}]);
  assert.deepEqual(review.starters.map(row=>[row.name,row.confirmedName]),[['League ada',null],['League ben',null]]);
  assert.deepEqual(review.starters[1].seen.map(row=>[row.name,row.matchId,row.confirmedByHand]),[['Raw Yara','old',true]],'a hint only: it did not recognise Ben here');
  await assert.rejects(f.names('ada'),{code:'permission-denied'});
  const member=JSON.stringify([await f.detail('ada'),await getRecordingUpload.run({auth:{uid:'ada'},data:{matchId:'m'}})]);
  assert.doesNotMatch(member,/Raw|recordedNames/);

  const saved=await f.confirm({ada:'  Raw Xeno ',ben:'Raw Yára'});
  assert.deepEqual(saved,{success:true,revision:1,readingAgain:true});
  assert.equal(states(await f.detail('ada'))[0],'PROCESSING');
  await assert.rejects(f.confirm({ada:'Raw Xeno',ben:'Raw Yára'}),/is being read/,'never under a running analysis');
  await f.work();
  assert.equal(f.active(),file.sourceHash);assert.equal(f.receipt().row.state,'READY');
  assert.deepEqual(f.source(file.sourceHash).playerMapping,[{replaySlot:1,sourceName:'Raw Xeno',playerId:'ada'},{replaySlot:2,sourceName:'Raw Yára',playerId:'ben'}]);
  const after=await f.names();
  assert.deepEqual(after.starters.map(row=>row.confirmedName),['Raw Xeno','Raw Yára'],'spelled as confirmed');
  assert.deepEqual([after.review.reviewedBy.name,after.review.reason],['League emperor','Compared with the lobby.']);assert.ok(after.review.reviewedAt);
});

test('a replacement keeps the earlier recording and its review until the new one is read',async t=>{
  const f=league(t),first=played(),second=foreign();
  await f.send(first);assert.equal(f.active(),first.sourceHash);
  const review=f.source(first.sourceHash).outcomeQualification;assert.equal(review.state,'PENDING_ADMIN_REVIEW');
  await f.send(second);
  assert.equal(f.active(),first.sourceHash);assert.deepEqual(f.source(first.sourceHash).outcomeQualification,review);
  assert.equal(f.source(second.sourceHash),undefined);assert.equal((await f.detail('ada')).recording.failedReplacement.code,'NAMES_UNRESOLVED');
  const shown=async()=>{const {recording}=await f.names();return [recording.fileName,...recording.names.map(row=>row.recordingName)];};
  assert.deepEqual(await shown(),['two.aoe2record','Raw Xeno','Raw Yára'],'the names to confirm are those of the new upload');
  // The names of the new recording can be confirmed while the earlier one still counts.
  assert.equal((await f.confirm({ada:'Raw Yára',ben:'Raw Xeno'})).readingAgain,true);assert.equal(f.active(),first.sourceHash);
  assert.deepEqual(await shown(),[null,'Steam Ada','Steam Ben'],'never the new file above the names of the earlier one');
  await f.work();
  assert.deepEqual(await shown(),['two.aoe2record','Raw Xeno','Raw Yára']);
  assert.equal(f.active(),second.sourceHash);assert.equal(f.rows.get(game).replayStatisticsRevision,2);
  assert.deepEqual(f.source(first.sourceHash).outcomeQualification,review,'the earlier recording stays with its review');
  assert.equal(Object.hasOwn((await f.detail('ada')).recording,'failedReplacement'),false);
  assert.equal([...f.rows.keys()].some(key=>/^(processingJobs|leaguePointLedger|goldLedger)\//.test(key)),false,'no result, no points');

  // Going back to the first file evaluates it again instead of failing.
  await f.send(first);
  assert.equal(f.active(),first.sourceHash);assert.equal(f.rows.get(game).replayStatisticsRevision,3);assert.equal(f.receipt().row.state,'READY');
});

test('the same recording is evaluated again only when its names were assigned to others',async t=>{
  const f=league(t),file=foreign();await f.send(file);await f.confirm({ada:'Raw Xeno',ben:'Raw Yára'});await f.work();
  const calls=f.calls(),earlier=structuredClone(f.source(file.sourceHash)),mapped=()=>f.source(file.sourceHash).playerMapping.map(row=>row.playerId);
  // Nothing relevant changed: the same file, the same names.
  await f.send(file);assert.equal((await f.confirm({ada:'raw xeno',ben:'Raw Yára'})).readingAgain,false);
  assert.equal(f.calls(),calls);assert.equal(f.rows.get(game).replayStatisticsRevision,1);
  await assert.rejects(f.confirm({ada:'Raw Yára',ben:'Raw Xeno'},{expectedRevision:1}),{code:'aborted'});
  const swapped=await f.confirm({ada:'Raw Yára',ben:'Raw Xeno'},{expectedRevision:2});
  assert.deepEqual([swapped.revision,swapped.readingAgain],[3,true]);assert.deepEqual(mapped(),['ada','ben'],'the earlier reading counts until then');
  await f.work();
  assert.deepEqual(mapped(),['ben','ada']);assert.equal(f.rows.get(game).replayStatisticsRevision,2);assert.equal(f.calls(),calls+1);
  const journal=f.rows.get(game+'/nativeReplayPublications/'+earlier.nativeValidationCandidateId);
  assert.equal(journal.state,'SUPERSEDED');assert.deepEqual(journal.earlierMapping,earlier.playerMapping);assert.deepEqual(journal.earlierReview,earlier.outcomeQualification);
  const audits=[...f.rows.values()].filter(row=>/^REPLAY_IDENTITIES/.test(row.action??''));
  assert.deepEqual(audits.map(row=>row.action),['REPLAY_IDENTITIES_BOUND','REPLAY_IDENTITIES_REPLACED','REPLAY_IDENTITIES_REPLACED']);
  assert.deepEqual(audits[2].before.map(row=>row.sourceName),['raw xeno','Raw Yára']);
  // The server stopped after publishing and before the review: the trigger makes up for it, as after a first upload.
  const path=game+'/replaySources/'+file.sourceHash,{outcomeQualification,...unreviewed}=f.source(file.sourceHash);
  assert.equal(outcomeQualification.state,'PENDING_ADMIN_REVIEW');f.rows.set(path,unreviewed);
  const written=(before,after)=>resolveResultsOnRecordingSource.run({params:{matchId:'m',gameId:'g'},data:{before:{data:()=>before},after:{data:()=>after}}});
  await written(unreviewed,unreviewed);assert.equal(f.source(file.sourceHash).outcomeQualification,undefined);
  await written(earlier,unreviewed);assert.equal(f.source(file.sourceHash).outcomeQualification?.state,'PENDING_ADMIN_REVIEW');
  // After an accepted result neither names nor recording change this way.
  f.rows.set(game,{...f.rows.get(game),canonicalResult:{revision:1}});
  await assert.rejects(f.confirm({ada:'Raw Xeno',ben:'Raw Yára'}),{code:'failed-precondition'});
  await assert.rejects(f.send(played()),{code:'failed-precondition'});assert.equal(f.active(),file.sourceHash);
});

test('a lost answer never makes a second receipt',async t=>{
  const f=league(t),file=played(),first=await f.send(file);
  // The website did not get the answer and sends the same file once more, or asks.
  const again=await f.send(file),asked=await getRecordingUpload.run({auth:{uid:'ada'},data:{matchId:'m'}});
  assert.equal(again.uploadId,first.uploadId);assert.equal(asked.uploadId,first.uploadId);assert.equal(asked.state,'READY');
  assert.equal([...f.rows.keys()].filter(key=>key.startsWith(game+'/recordingIngress/')).length,1);assert.equal(f.calls(),1);
});

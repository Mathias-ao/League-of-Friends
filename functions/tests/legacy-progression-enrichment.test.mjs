import test from 'node:test';
import {packOriginal,damagedOriginals} from './support/native-ready-fixture.mjs';
import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {fixture,actor} from './support/native-ready-fixture.mjs';
import {euEnv} from './support/eu-test-authority-fixture.mjs';
import {bindingDigest,digest} from '../lib/engines/nativeRecordingIntegration.js';
import {encodeReplayStatistics} from '../lib/services/replayStatisticsStorage.js';
import {AUTOMATIC_PROGRESSION_SHA256} from '../lib/integration/automaticProgressionAuthority.js';
import {selectLegacyProgression,readSelectedLegacyProgression} from '../lib/services/legacyProgressionEnrichment.js';

function isolated(){
 const f=fixture(),{rows,sourceHash,candidate,objects}=f;
 const gamePath='matches/m/games/g';
 f.db.doc=path=>{const parts=path.split('/');let ref=f.db.collection(parts.shift()).doc(parts.shift());
  while(parts.length)ref=ref.collection(parts.shift()).doc(parts.shift());return ref;};
 Object.assign(f.match,{eventId:'e',seasonId:'s',scoringBreakdown:{points:14,gold:3}});
 Object.assign(f.game,{activeReplayStatisticsId:sourceHash,replayStatisticsState:'READY',replayStatisticsRevision:1});
 const event={status:'COMPLETED',seasonId:'s',officialMatchIds:['m']},season={status:'ACTIVE'};
 rows.set('events/e',event);rows.set('seasons/s',season);
 const prior=encodeReplayStatistics({source:{replaySha256:sourceHash}});
 const path='legacy/m/g/stats.json.gz';objects.set(path,prior.bytes);
 const legacy={state:'READY',sourceHash,matchId:'m',gameId:'g',playerMapping:candidate.playerMapping,
   statistics:{...prior.metadata,path,generation:'7'}};
 rows.set(f.sourcePath,legacy);
 rows.set('matches/m/resultJobs/1',{state:'DONE'});
 const original=objects.get(candidate.originalRecording.path);
 const header={datasetVersion:'AOF_RECORDED_EVENTS_V1',schemaVersion:'1.0.0',
   retentionVersion:'AOF_RECORDED_EVENTS_RETENTION_V1',layer:'decoded_observations',source:{sha256:sourceHash,bytes:original.length},
   extraction:{...candidate.extraction,extractorCodeSha256:'a'.repeat(64),decoderCodeSha256:'b'.repeat(64)}};
 const end={operationCount:0,initialObjectCount:0,tileCount:0,observedUntilMs:0,framing:'complete',operationCounts:{},decodeStatusCounts:{}};
 const events=Buffer.from(JSON.stringify(['header',header])+'\n'+JSON.stringify(['end',end])+'\n');
 const compressed=gzipSync(events);
 Object.assign(candidate.recordedEvents,{sha256:digest(compressed),bytes:compressed.length,
   uncompressedSha256:digest(events),uncompressedBytes:events.length});
 objects.set(candidate.recordedEvents.path,compressed);
 const raw=JSON.parse(gunzipSync(objects.get(candidate.statistics.path)));
 for(const row of [raw.source,raw.matchFacts.source,raw.pairSocialEvidence.gameScope])row.recordedEventsSha256=candidate.recordedEvents.sha256;
 raw.matchFacts.game.bodyParseComplete=true;
 candidate.matchFacts=raw.matchFacts;candidate.completeness=end;
 const encoded=encodeReplayStatistics(raw);
 Object.assign(candidate.statistics,encoded.metadata);objects.set(candidate.statistics.path,encoded.bytes);
 const env={...euEnv({AOF_NATIVE_REPLAY_PROCESSOR_REVISION:candidate.processorRevision}),
   AOF_EU_AUTOMATIC_PROGRESSION_SHA256:AUTOMATIC_PROGRESSION_SHA256,AOF_EU_LEGACY_PROGRESSION_SCOPE:`m/g/${sourceHash}`};
 const select=(candidateId,expectedRevision,overrides={})=>selectLegacyProgression({
   db:f.db,bucket:f.storage,actor,env,candidateId,expectedRevision,...overrides});
 const read=()=>f.db.runTransaction(tx=>readSelectedLegacyProgression({db:f.db,tx,gameRef:f.db.doc(gamePath),
   matchId:'m',gameId:'g',env,match:f.match,game:f.game,event,season,legacy,players:[]}));
 const protectedDigest=()=>bindingDigest([...rows].filter(([p])=>!p.includes('/evidenceEnrichment')));
 return {...f,select,read,protectedDigest,env};
}

test('legacy enrichment selects once and revokes without changing active Statistics, result or scoring',async()=>{
 const f=isolated(),before=f.protectedDigest();
 assert.equal(await f.read(),null);
 assert.deepEqual(await f.select(f.candidateId,0),{changed:true,revision:1});
 assert.deepEqual(await f.select(f.candidateId,0),{changed:false,revision:1});
 const evidence=await f.read();
 assert.equal(evidence.evidence.originalRecording.sha256,f.sourceHash);
 assert.deepEqual(await f.read(),evidence);
 await assert.rejects(f.select(null,0),e=>e.code==='aborted');
 assert.deepEqual(await f.select(null,1),{changed:true,revision:2});
 assert.equal(await f.read(),null);
 assert.equal(f.protectedDigest(),before);
 assert.deepEqual(await f.select(f.candidateId,2),{changed:true,revision:3});
 assert.notEqual((await f.read()).revision,evidence.revision);
 assert.equal(f.protectedDigest(),before);
});

test('legacy enrichment refuses production, wrong admin, source drift and a foreign Game GUID claim',async()=>{
 const f=isolated();
 await assert.rejects(f.select(f.candidateId,0,{env:{...f.env,GCLOUD_PROJECT:'production'}}));
 await assert.rejects(f.select(f.candidateId,0,{actor:{playerId:'p1',authUid:'uid'}}),e=>e.code==='permission-denied');
 f.onDownload(()=>{f.game.canonicalResult.revision++;});
 await assert.rejects(f.select(f.candidateId,0),e=>e.code==='aborted');
 f.onDownload(null);
 assert.equal(await f.read(),null);
 const foreign='recordingGameClaims/'+Buffer.from(f.candidate.matchFacts.game.guid).toString('hex');
 f.rows.set(foreign,{matchId:'different',gameId:'g',sourceHash:f.sourceHash});
 await assert.rejects(f.select(f.candidateId,0),e=>e.code==='failed-precondition');
 f.rows.delete(foreign);
 assert.deepEqual(await f.select(f.candidateId,0),{changed:true,revision:1});
 f.game.canonicalResult.revision++;
 await assert.rejects(f.read(),e=>e.code==='failed-precondition');
 assert.deepEqual(await f.select(null,1),{changed:true,revision:2});
});

test('enrichment reads a compressed original and refuses a damaged one',async()=>{
 const f=packOriginal(isolated());assert.deepEqual(await f.select(f.candidateId,0),{changed:true,revision:1});
 assert.equal((await f.read()).evidence.originalRecording.compression,'gzip');
 for(const [name,mutate] of Object.entries(damagedOriginals)){
  const bad=packOriginal(isolated());mutate(bad);await assert.rejects(bad.select(bad.candidateId,0),undefined,name);
 }
});

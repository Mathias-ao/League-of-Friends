/** Full private-history read at mature-career sizes: discovery, Storage retrieval, source verification, evidence
 * projection and revalidation, against the Firestore and Storage emulators. Local engineering measurement only:
 * hosted latency and genuine artifact sizes are not represented, and every source is a clone of the synthetic
 * publication fixture. The profiles variant uses product limits for rebuild and hit. The artifact-only
 * comparison uses a throwaway copy of lib/ with raised limits so that
 * sizes above 64 can be measured, and every raised limit is listed in the output.
 * Usage (repo root, emulators, project demo-native-publication-test):
 *   node functions/tests/support/history-read-measure-full.mjs [sizes=64,65,128,256,512] [padKB=0] [baseline|concurrent|single-fence|profiles] */
import {cpSync,readFileSync,writeFileSync,rmSync,readdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {randomBytes} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Query,DocumentReference,Transaction,Timestamp} from '@google-cloud/firestore';
import {getStorage} from 'firebase-admin/storage';
import {fixture,env as baseEnv} from './native-ready-fixture.mjs';
import {digest} from '../../lib/engines/nativeRecordingIntegration.js';
import {profileEvidence} from '../../lib/services/profileEvidence.js';
import {statisticsBindingKey} from '../../lib/engines/statisticsExperience.js';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):/);
assert.match(process.env.FIREBASE_STORAGE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):/);
assert.equal(process.env.GCLOUD_PROJECT,'demo-native-publication-test');
const sizes=(process.argv[2]??'64,65,128,256,512').split(',').map(Number),padKB=Number(process.argv[3]??0);

// Throwaway build with raised limits. Each replacement must apply, or the run stops.
const root=fileURLToPath(new URL('../../',import.meta.url)),copy=root+'.measure-lib';
rmSync(copy,{recursive:true,force:true});cpSync(root+'lib',copy,{recursive:true});
const raised=[];
const raise=(file,from,to)=>{const path=copy+'/'+file,text=readFileSync(path,'utf8');
  assert.ok(text.includes(from),file+' no longer contains '+from);writeFileSync(path,text.replaceAll(from,to));raised.push(file+': '+from+' -> '+to);};
raise('queries/getMyPersonalityHistory.js','maxMatches: 256, maxOwnGames: 64, maxResponseBytes: 512 * 1024, budgetMs: 100_000',
  'maxMatches: 100000, maxOwnGames: 100000, maxResponseBytes: 512 * 1024 * 1024, budgetMs: 3_600_000');
// Optional prototypes (throwaway copy only, never product behaviour). 'concurrent': source loads in batches of 8 and
// the final per-source fences in batches of 16. 'single-fence' adds: no per-source fences before that final one.
const variant=process.argv[4]??'baseline';
if(variant==='concurrent'||variant==='single-fence'){
  const collector='queries/getMyPersonalityHistory.js';
  raise(collector,'for (const matchDoc of own(initialMatches)) {',`const warm = new Map();
    for (let i = 0, list = own(initialMatches); i < list.length; i += 8)
      await Promise.all(list.slice(i, i + 8).map(async (d) => warm.set(d.id, await loadMyCurrentSocialSource({ db, bucket, actor, env,
        includeLegacyEnrichment: false, request: { matchId: d.id, gameId: 'g' } }))));
    for (const matchDoc of own(initialMatches)) {`);
  raise(collector,'await loadMyCurrentSocialSource({ db, bucket, actor, env, includeLegacyEnrichment,','warm.get(matchDoc.id) ?? await loadMyCurrentSocialSource({ db, bucket, actor, env, includeLegacyEnrichment,');
  raise(collector,'await s.revalidate(tx);',`if (s === loaded[0]) for (let i = 0; i < loaded.length; i += 16)
                    await Promise.all(loaded.slice(i, i + 16).map((x) => x.revalidate(tx)));`);
}
if(variant==='single-fence'){
  raise('queries/getMySocialExperience.js','await loaded?.revalidate();','');
  raise('queries/getMySocialExperience.js','await revalidate();','');
  raise('queries/activeNativeEvidenceRead.js','await revalidate();','');
}

let reads=0,calls=0,downloads=0,bytes=0;
const count=proto=>{const original=proto.get;proto.get=async function(...args){
  const result=await original.apply(this,args);calls++;reads+=result?.docs?result.docs.length:1;return result;};};
count(Query.prototype);count(DocumentReference.prototype);count(Transaction.prototype);
const all=Transaction.prototype.getAll;
Transaction.prototype.getAll=async function(...args){
  const docs=await all.apply(this,args);calls++;reads+=docs.length;return docs;
};

const {db}=await import(pathToFileURL(copy+'/config/firebase.js'));
const {readMyPersonalityHistory,collectMyCurrentBattleHistory}=await import(pathToFileURL(copy+'/queries/getMyPersonalityHistory.js'));
const product=await import('../../lib/queries/getMyPersonalityHistory.js');
const real=getStorage().bucket(process.env.GCLOUD_PROJECT+'.appspot.com');
const bucket={file:(path,options)=>{const file=real.file(path,options);return {
  download:async()=>{const result=await file.download();downloads++;bytes+=result[0].length;return result;},
  getMetadata:()=>file.getMetadata()};}};
const env={...baseEnv,GCLOUD_PROJECT:process.env.GCLOUD_PROJECT,AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1'};

// One genuinely published synthetic Game is the template for every clone.
const f=fixture();await f.run();
const template={source:f.rows.get(f.sourcePath),game:f.rows.get('matches/m/games/g')};
const raw=JSON.parse(gunzipSync(f.objects.get(template.source.statistics.path)));
const plainValue=v=>Array.isArray(v)?v.map(plainValue):v&&typeof v==='object'?
  typeof v.toMillis==='function'?Timestamp.fromMillis(v.toMillis()):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,plainValue(x)])):v;
const padding=padKB?randomBytes(padKB*768).toString('base64'):'';

async function clone(index,writer){
  const matchId='m'+String(index).padStart(5,'0'),sourceHash=digest('measurement original '+index),guid='measure-guid-'+index;
  const game={...structuredClone(plainValue(template.game)),gameNumber:1,activeReplayStatisticsId:sourceHash,replayStatisticsState:'READY',replayStatisticsRevision:1};
  const source=structuredClone(plainValue(template.source)),statistics=structuredClone(raw);
  statistics.source.replaySha256=sourceHash;statistics.matchFacts.source.replaySha256=sourceHash;
  statistics.matchFacts.game.guid=guid;statistics.pairSocialEvidence.gameScope.replaySha256=sourceHash;
  if(padding)statistics.measurementPadding=padding;
  const plain=Buffer.from(JSON.stringify(statistics)),stored=gzipSync(plain),prefix='native-replay-evidence/'+matchId+'/g/'+sourceHash+'/';
  Object.assign(source,{matchId,gameId:'g',sourceHash,matchFacts:statistics.matchFacts,ordinaryUploadVersion:'AOF_NATIVE_PLAYER_UPLOAD_V1'});
  const path=prefix+source.artifactRevision+'/statistics.direct.json.gz';
  await real.file(path).save(stored,{resumable:false});
  const [metadata]=await real.file(path).getMetadata();
  source.originalRecording={...source.originalRecording,path:prefix+'source.aoe2record',sha256:sourceHash};
  source.recordedEvents={...source.recordedEvents,path:prefix+source.artifactRevision+'/events.jsonl.gz'};
  source.statistics={...source.statistics,path,generation:String(metadata.generation),sha256:digest(stored),bytes:stored.length,
    uncompressedSha256:digest(plain),uncompressedBytes:plain.length};
  source.experience.bindingKey=statisticsBindingKey({sourceHash,roster:game.players,mapping:source.playerMapping,opponents:[]});
  const match=writer.doc('matches/'+matchId);
  match.set({status:'COMPLETED',format:'ONE_V_ONE',opponentKind:'HUMAN',eventId:'e',seasonId:'s',
    firstCompletedAt:Timestamp.fromMillis(1000+index*1000),participants:[{playerId:'p1'},{playerId:'p2'}],participantIds:['p1','p2'],
    context:{affectsSeasonStats:true,affectsLifetimeStats:true}});
  writer.doc('matches/'+matchId+'/games/g').set(game);
  writer.doc('matches/'+matchId+'/games/g/replaySources/'+sourceHash).set(source);
  if(variant==='profiles')writer.doc('matches/'+matchId+'/games/g/profileEvidence/'+sourceHash).set(profileEvidence(source,statistics));
  writer.doc('recordingGameClaims/'+Buffer.from(guid).toString('hex')).set({matchId,gameId:'g',sourceHash});
  return matchId;
}

async function seed(size){
  await db.recursiveDelete(db.collection('matches'));await db.recursiveDelete(db.collection('recordingGameClaims'));
  const bulk=db.bulkWriter(),writer={doc:path=>({set:data=>bulk.set(db.doc(path),data)})},ids=[];
  for(let index=0;index<size;index++)ids.push(await clone(index,writer));
  for(const [path,data] of [['players/p1',{membershipStatus:'ACTIVE'}],['players/p2',{membershipStatus:'ACTIVE'}],
    ['authLinks/owner',{playerId:'p1'}],['events/e',{status:'ACTIVE',seasonId:'s',officialMatchIds:ids,warmupMatchIds:[]}],
    ['seasons/s',{status:'ACTIVE'}]])bulk.set(db.doc(path),data);
  await bulk.close();
}

const input={db,bucket,actor:{playerId:'p1',authUid:'owner'},request:{},env};
const measure=async run=>{
  reads=0;calls=0;downloads=0;bytes=0;global.gc?.();
  let peak=process.memoryUsage().rss;const sampler=setInterval(()=>{peak=Math.max(peak,process.memoryUsage().rss);},25);
  const started=performance.now();let value,outcome='OK';
  try{value=await run();}catch(error){outcome=(error.code??'')+' '+error.message;}
  clearInterval(sampler);
  return {value,row:{outcome,ms:Math.round(performance.now()-started),firestoreCalls:calls,docsRead:reads,downloads,
    downloadedKB:Math.round(bytes/1024),peakRssMB:Math.round(peak/1048576)}};
};
// Real Firestore revisions and immutable Storage generation, synthetic history.
async function verifyChanges(cache,first){
  const game=db.doc('matches/m00000/games/g');
  const source=game.collection('replaySources').doc(first.sources[0].sourceHash);
  const summary=game.collection('profileEvidence').doc(source.id);
  const read=()=>product.readMyPersonalityHistory(input);
  const parity=async()=>{
    const result=await read();
    assert.deepEqual(result,await readMyPersonalityHistory({...input,maxOwnGames:100000}));
    return result;
  };
  await game.update({'canonicalResult.revision':2});
  const corrected=await parity();
  assert.notEqual(corrected.inputDigest,first.inputDigest);
  assert.equal(corrected.sources[0].outcome.resultRevision,2);
  assert.deepEqual(await read(),corrected);
  await source.update({state:'WITHDRAWN'});
  const withdrawn=await parity();
  assert.equal(withdrawn.status,'PENDING_INPUTS');
  assert.equal(withdrawn.sources.length,0);
  await source.update({state:'READY'});
  await parity();
  const sibling=db.doc('matches/m00000/games/g2');
  await sibling.set({gameNumber:2,players:[{playerId:'p1'}]});
  assert.equal((await parity()).coverage.ownGames,2);
  await sibling.delete();
  await parity();
  await db.doc('players/p1').update({membershipStatus:'SUSPENDED'});
  await assert.rejects(read(),e=>e.code==='permission-denied');
  await db.doc('players/p1').update({membershipStatus:'ACTIVE'});
  await cache.delete();
  await summary.update({sha256:'bad'});
  // A stale summary forces a verified artifact read. Mutate the Game between
  // download and the final authority fence. No response or cache may escape.
  const racing={file:(...args)=>({download:async()=>{
    const result=await bucket.file(...args).download();
    await game.update({'canonicalResult.revision':3});
    return result;
  }})};
  await assert.rejects(product.readMyPersonalityHistory({...input,bucket:racing}),e=>e.code==='aborted');
  assert.equal((await cache.get()).exists,false);
  assert.equal((await parity()).sources[0].outcome.resultRevision,3);
  console.log('Correction, withdrawal, insertion, deletion, membership and concurrent correction checks passed');
}

const rows=[];
try{
  for(const size of sizes){
    await seed(size);
    if(variant==='profiles'){
      const cache=db.doc('finishedProfiles/p1');
      await cache.delete();
      const cold=await measure(()=>product.readMyPersonalityHistory(input));
      console.log('cold',size,cold.row);
      assert.equal(cold.value?.coverage.currentSources,size,cold.row.outcome);
      assert.ok((await cache.get()).data()?.history);
      const warm=await measure(()=>product.readMyPersonalityHistory(input));
      console.log('warm',size,warm.row);
      assert.deepEqual(warm.value,cold.value);
      assert.equal(warm.row.downloads,0);
      assert.ok(warm.row.docsRead<cold.row.docsRead);
      const old=await measure(()=>readMyPersonalityHistory({...input,maxOwnGames:100000}));
      console.log('original',size,old.row);
      assert.deepEqual(cold.value,old.value);
      const row={ownGames:size,original:old.row,cold:cold.row,warm:warm.row,identical:true};
      rows.push(row);console.log(JSON.stringify(row));
      if(size===1)await verifyChanges(cache,warm.value);
      continue;
    }
    const full=await measure(()=>readMyPersonalityHistory({...input,maxOwnGames:100000}));
    const response=full.value;
    const row={variant,ownGames:size,padKB,...full.row,responseKB:response?Math.round(Buffer.byteLength(JSON.stringify(response))/1024):null};
    if(response&&variant==='baseline'){
      assert.equal(response.coverage.ownGames,size);assert.equal(response.coverage.currentSources,size);
      assert.equal(response.pending.length,0,JSON.stringify(response.pending.slice(0,2)));
      const collected=await collectMyCurrentBattleHistory({...input,includeScheduleOrder:true,includeLegacyEnrichment:true});
      row.revalidation=(await measure(()=>collected.revalidate())).row;
      // Parity: owner-scoped complete-scan discovery returns the identical response.
      const scoped=await measure(()=>readMyPersonalityHistory({...input,maxOwnGames:100000,env:{...env,AOF_PARTICIPANT_HISTORY_DISCOVERY:'complete-scan'}}));
      row.completeScan={...scoped.row,identical:JSON.stringify(scoped.value)===JSON.stringify(response)};
    }
    if(response&&variant!=='baseline'){
      assert.equal(response.coverage.currentSources,size);assert.equal(response.pending.length,0);
      const collected=await measure(()=>collectMyCurrentBattleHistory({...input,includeScheduleOrder:true,includeLegacyEnrichment:true}));
      row.collect=collected.row;row.revalidation=(await measure(()=>collected.value.revalidate())).row;
    }
    rows.push(row);console.log(JSON.stringify(row));
  }
}finally{rmSync(copy,{recursive:true,force:true});}
console.log(JSON.stringify({raisedForMeasurementOnly:raised,rows},null,1));

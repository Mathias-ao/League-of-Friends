// Offline only. Generate both package directories outside the repo with
// prepare_native_upload(original, root / str(i), fast_action_windows=True)
// in manifest order (1-based), on main and on the PR head respectively.
// node tests/verify-evidence-parity.mjs <private checkout> <build> <before> <after> <processor sha>
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {readEvidence} from '../lib/services/evidenceReader.js';
import {publishEvidence} from '../lib/services/evidenceWriter.js';

const [checkout,build,before,after,processor]=process.argv.slice(2);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(root,path)=>readFileSync(join(root,path));
const manifest=JSON.parse(read(checkout,'MANIFEST.json'));
const files=manifest.files.filter(f=>f.path.startsWith('current-'+build+'/')&&f.path.endsWith('.aoe2record'));
assert.ok(files.length>0 && before!==after && /^[a-f0-9]{64}$/.test(processor));

async function compare(file,index){
  const original=read(checkout,file.path);
  assert.equal(digest(original),file.sha256);
  const old=join(before,String(index)),current=join(after,String(index));
  function verified(root){
    const manifest=JSON.parse(read(root,'manifest.json'));
    assert.equal(manifest.source.sha256,file.sha256);
    assert.equal(manifest.source.bytes,original.length);
    for(const entry of [manifest.statistics,manifest.recordedEvents]){
      const stored=read(root,entry.path);
      assert.equal(stored.length,entry.bytes);
      assert.equal(digest(stored),entry.sha256);
      const raw=gunzipSync(stored,{maxOutputLength:entry.uncompressedBytes});
      assert.equal(raw.length,entry.uncompressedBytes);
      assert.equal(digest(raw),entry.uncompressedSha256);
    }
    return manifest;
  }
  const m=verified(current),baseline=verified(old);
  const reordered=m.statistics.sha256!==baseline.statistics.sha256;
  if(reordered){
    const normalized=root=>{
      const stats=JSON.parse(gunzipSync(read(root,m.statistics.path)));
      stats.pairSocialEvidence.deeds.sort((a,b)=>a.deedId.localeCompare(b.deedId));
      return digest(JSON.stringify(stats));
    };
    assert.equal(normalized(old),normalized(current));
    for(const k of ['bytes','uncompressedBytes','sha256','uncompressedSha256'])
      baseline.statistics[k]=m.statistics[k];
  }
  assert.ok(JSON.stringify(m)===JSON.stringify(baseline),'package manifest differs');
  // Inspect the complete offline projection even for packages above the
  // callable's detail budget. Never change that budget or admit a source.
  const facts=JSON.parse(gunzipSync(read(current,m.statistics.path)));
  assert.equal(facts.source.replaySha256,file.sha256);
  assert.equal(facts.source.recordedEventsSha256,m.recordedEvents.sha256);
  assert.ok(JSON.stringify(facts.matchFacts)===JSON.stringify(m.matchFacts));
  const source={matchId:'match',gameId:String(index),state:'READY',sourceHash:file.sha256,
    processorRevision:processor,layer2Revision:1,replayStatisticsRevision:1,matchFacts:m.matchFacts,
    playerMapping:m.sourcePlayers.map(({replaySlot})=>({replaySlot,playerId:'slot-'+replaySlot})),
    statistics:{...m.statistics,generation:'1'},recordedEvents:{...m.recordedEvents,generation:'2'},
    originalRecording:{...m.source,generation:'3',path:'source'},extraction:{revision:facts.source.extractionRunId}};
  const rows=memoryFirestore();
  const game=db.collection('matches').doc(source.matchId).collection('games').doc(source.gameId);
  rows.set(game.path+'/replaySources/'+file.sha256,source);
  await db.runTransaction(async tx=>publishEvidence(tx,db,source,facts.coverage,processor));
  const {binding:evidence}=await readEvidence(game,file.sha256);
  assert.equal(evidence.state,'READY');
  assert.equal(evidence.fingerprint,file.sha256+':'+processor);
  assert.equal(evidence.gameBuild,Number(build));
  assert.equal(evidence.saveVersion,m.matchFacts.game.recordingVersion.save_version);
  assert.ok(evidence.gameGuid===m.matchFacts.game.guid);
  assert.deepEqual(evidence.slotMapping,source.playerMapping);
  assert.deepEqual(evidence.factsRef,source.statistics);
  assert.deepEqual(evidence.extraction,source.extraction);
  assert.deepEqual(evidence.recordedEvents,source.recordedEvents);
  assert.deepEqual(evidence.original,source.originalRecording);
  assert.ok(JSON.stringify(evidence.coverage)===JSON.stringify(facts.coverage));
  console.log(index,file.sha256,reordered?'identical after matching deeds by ID':'identical');
}
for(const [i,file] of files.entries()) await compare(file,i+1);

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
  const bytes=read(current,'manifest.json');
  assert.ok(bytes.equals(read(old,'manifest.json')),'package manifest differs');
  const m=JSON.parse(bytes);
  assert.equal(m.source.sha256,file.sha256);
  assert.equal(m.source.bytes,original.length);
  for(const entry of [m.statistics,m.recordedEvents]){
    const stored=read(current,entry.path);
    assert.ok(stored.equals(read(old,entry.path)),'artifact differs');
    assert.equal(stored.length,entry.bytes);
    assert.equal(digest(stored),entry.sha256);
    const raw=gunzipSync(stored,{maxOutputLength:entry.uncompressedBytes});
    assert.equal(raw.length,entry.uncompressedBytes);
    assert.equal(digest(raw),entry.uncompressedSha256);
  }
  // Inspect the complete offline projection even for packages above the
  // callable's detail budget. Never change that budget or admit a source.
  const facts=JSON.parse(gunzipSync(read(current,m.statistics.path)));
  assert.equal(facts.source.replaySha256,file.sha256);
  assert.equal(facts.source.recordedEventsSha256,m.recordedEvents.sha256);
  assert.ok(JSON.stringify(facts.matchFacts)===JSON.stringify(m.matchFacts));
  const source={matchId:'match',gameId:String(index),state:'READY',sourceHash:file.sha256,
    processorRevision:processor,replayStatisticsRevision:1,matchFacts:m.matchFacts,
    playerMapping:m.sourcePlayers.map(({replaySlot})=>({replaySlot,playerId:'slot-'+replaySlot})),
    statistics:{...m.statistics,generation:'1'},recordedEvents:{...m.recordedEvents,generation:'2'},
    originalRecording:{...m.source,generation:'3',path:'source'},extraction:{revision:facts.source.extractionRunId}};
  const rows=memoryFirestore();
  await db.runTransaction(async tx=>publishEvidence(tx,db,source,facts.coverage,processor));
  const [[key,head]]=[...rows].filter(([k])=>k.split('/').length===2);
  const evidence=rows.get(key+'/revisions/R'+head.activeRevision);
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
  assert.ok(read(current,evidence.factsRef.path).equals(read(old,m.statistics.path)));
  console.log(index,file.sha256,'identical');
}
for(const [i,file] of files.entries()) await compare(file,i+1);

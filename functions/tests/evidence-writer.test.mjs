import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {readFileSync} from 'node:fs';
import {db} from '../lib/config/firebase.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {declarations} from '../lib/services/evidenceReader.js';
import {declare,holdEvidence,publishEvidence,restoreEvidence,selectSupplement,importEvidence} from '../lib/services/evidenceWriter.js';

const sha='a'.repeat(64),processor='b'.repeat(64);
const source={matchId:'m',gameId:'g',sourceHash:sha,state:'READY',replayStatisticsRevision:1,
  processorRevision:processor,originalRecording:{sha256:sha,generation:'2',path:'source',bytes:5},
  matchFacts:{game:{guid:'guid',recordingVersion:{save_version:68.9}},headerFieldCandidates:{'de.build':188329}},
  statistics:{path:'facts',bytes:3,generation:'1',sha256:'c'.repeat(64)},playerMapping:[{playerId:'a',replaySlot:1}]};
const coverage={one:'available',two:'insufficient_evidence'};
const games=rows=>[...rows].filter(([key])=>key.startsWith('gameEvidence/')&&key.split('/').length===2);

test('one shared build policy is packaged for Functions',()=>{
  const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
  assert.deepEqual(read('../lib/services/supported-builds.json'),read('../../replay-tools/supported-builds.json').supportedBuilds);
});

test('one active binding per Game, independent slots, immutable corrections and rollback',async()=>{
  const rows=memoryFirestore();
  await db.runTransaction(async tx=>publishEvidence(tx,db,source,coverage,processor));
  const [[key]]=games(rows);
  const first=rows.get(key+'/revisions/R1');
  assert.equal(first.fingerprint,sha+':'+processor);
  assert.deepEqual(first.coverage,coverage);
  assert.deepEqual(first.factsRef,source.statistics);
  assert.deepEqual(first.slotMapping,source.playerMapping);
  const change={...source,playerMapping:[{playerId:'b',replaySlot:1}]};
  await db.runTransaction(async tx=>publishEvidence(tx,db,{...change,gameId:'g2'},coverage,processor));
  const second=games(rows).find(([k])=>k!==key)[0];
  assert.equal(rows.get(second+'/revisions/R1').fingerprint,first.fingerprint);
  assert.deepEqual(rows.get(second+'/revisions/R1').slotMapping,change.playerMapping);
  await db.runTransaction(async tx=>publishEvidence(tx,db,{...change,replayStatisticsRevision:2},coverage,processor));
  assert.equal(rows.get(key).activeRevision,2);
  await db.runTransaction(async tx=>restoreEvidence(tx,db,'m','g',3,source));
  assert.equal(rows.get(key).activeRevision,1);
  assert.equal(rows.get(key+'/revisions/R1'),first);
  await db.runTransaction(async tx=>restoreEvidence(tx,db,'m','g',4,undefined));
  assert.equal(rows.get(key).activeRevision,null);
});

test('missing version, coverage, generation or approval never produces a fact or measured zero',async()=>{
  for(const [row,proof,pin] of [[{...source,matchFacts:null},coverage,processor],
    [source,null,processor],[{...source,statistics:{...source.statistics,generation:null}},coverage,processor],
    [source,coverage,undefined]]) {
    const rows=memoryFirestore();
    await db.runTransaction(async tx=>publishEvidence(tx,db,row,proof,pin));
    const [[key]]=games(rows);
    const pending=rows.get(key+'/revisions/R1');
    assert.equal(pending.state,'PENDING');
    assert.equal(pending.factsRef,undefined);
    assert.equal(pending.coverage,undefined);
    assert.deepEqual(pending.original,source.originalRecording);
  }
  const rows=memoryFirestore();
  await db.runTransaction(async tx=>holdEvidence(tx,db,source,source.originalRecording));
  assert.equal(games(rows).length,0);
  assert.deepEqual([...rows.values()][0].original,source.originalRecording);
});

test('all declaration kinds preserve payload, attribution, visibility and prior revision on withdrawal',async()=>{
  for(const [key,descriptor] of Object.entries(declarations)){
    const {kind,visibility}=descriptor.from({data:()=>null});
    const rows=memoryFirestore(),ref=db.collection('old').doc(key);
    const first={status:'OPEN',at:new Date(100),revision:1,privateNote:'synthetic'};
    await db.runTransaction(async tx=>declare(tx,db,key,'p').create(ref,first));
    const head=[...rows.keys()].find(k=>k.startsWith('declarationEvidence/')&&k.split('/').length===2);
    const event=()=>rows.get(head+'/revisions/'+rows.get(head).eventId);
    const before=event();
    assert.equal(before.supersedes,null);
    assert.equal(before.actor,'p');
    assert.equal(before.kind,kind);
    assert.equal(before.visibility,visibility);
    assert.deepEqual(before.payload,rows.get(ref.path));
    const prior={...first,at:Timestamp.fromDate(first.at)};
    await db.runTransaction(async tx=>declare(tx,db,key,'p',prior).update(ref,{withdrawnAt:new Date(200),revision:2}));
    assert.equal(event().supersedes,before.revision);
    assert.equal(event().state,'WITHDRAWN');
    assert.equal(event().subject,ref.path);
    assert.equal(event().payload.privateNote,first.privateNote);
    assert.equal(before.payload.withdrawnAt,undefined);
    assert.ok([...rows.values()].includes(before));
  }
});

test('a shadow write failure aborts the original command too',async()=>{
  const rows=memoryFirestore(),ref=db.collection('old').doc('subject');
  await assert.rejects(db.runTransaction(async tx=>{
    declare({...tx,create(){throw Error('shadow failed');}},db,'seal','p').set(ref,{answer:true});
  }),/shadow failed/);
  assert.equal(rows.size,0);
});

test('supplement selection and revocation leave the published Game intact, imports stay separate',async()=>{
  const rows=memoryFirestore();
  await db.runTransaction(async tx=>publishEvidence(tx,db,source,coverage,processor));
  const [[key,head]]=games(rows);
  const scope={matchId:'m',gameId:'g',sourceHash:sha,revision:1,selectedPackageId:'package'};
  const ref=key+'/evidenceEnrichmentSelections/'+sha;
  await db.runTransaction(async tx=>selectSupplement(tx,db,scope,{...source,extractionRevision:'r'},coverage,processor));
  assert.equal(rows.get(ref+'/selections/R1').record.fingerprint,sha+':'+processor);
  await db.runTransaction(async tx=>selectSupplement(tx,db,{...scope,revision:2,selectedPackageId:null},null,null,processor));
  assert.equal(rows.get(ref).selectedPackageId,null);
  assert.equal(rows.get(ref+'/selections/R2').record,null);
  const imported={matchId:'m',gameId:'g',payload:{synthetic:true}};
  await db.runTransaction(async tx=>importEvidence(tx,db,'i',imported));
  assert.equal(rows.get(key+'/imports/i').state,'PENDING');
  assert.deepEqual(rows.get(key+'/imports/i').payload,imported);
  assert.equal(rows.get(key),head);
});

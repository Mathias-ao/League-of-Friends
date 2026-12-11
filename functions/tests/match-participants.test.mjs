import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {canonicalParticipantIds,classifyParticipantIndex,participantIdsOrThrow} from '../lib/domain/matchParticipants.js';
import {auditMatchParticipantIndex} from '../lib/commands/admin/auditMatchParticipantIndex.js';

const roster=(...ids)=>ids.map((playerId,i)=>({playerId,team:i+1,slot:i+1}));

test('the index is sorted, unique, valid and derived only from participants',()=>{
  assert.deepEqual(canonicalParticipantIds(roster('b','a','c')),['a','b','c']);
  assert.equal(canonicalParticipantIds([]),null);
  assert.equal(canonicalParticipantIds(roster('a','a')),null,'a duplicate player is not a roster');
  assert.equal(canonicalParticipantIds([{playerId:'bad id'}]),null);
  assert.equal(canonicalParticipantIds([{playerId:7}]),null);
  assert.equal(canonicalParticipantIds(Array.from({length:9},(_,i)=>({playerId:'p'+i}))),null);
  assert.throws(()=>participantIdsOrThrow(null),/NOT_INDEXABLE/);
});

test('every stored shape is classified, never silently accepted',()=>{
  const participants=roster('b','a');
  const state=participantIds=>classifyParticipantIndex({participants,participantIds});
  assert.equal(state(['a','b']),'CORRECT');
  assert.equal(classifyParticipantIndex({participants}),'MISSING');
  assert.equal(state('a,b'),'MALFORMED');
  assert.equal(state(['a',7]),'MALFORMED');
  assert.equal(state(['a','a']),'DUPLICATE');
  assert.equal(state(['b','a']),'STALE','order is part of the canonical form');
  assert.equal(state(['a']),'STALE');
  assert.equal(state(['a','b','c']),'STALE');
  assert.equal(classifyParticipantIndex({participants:[],participantIds:[]}),'NO_PARTICIPANTS');
  assert.equal(classifyParticipantIndex(undefined),'NO_PARTICIPANTS');
});

const seed=rows=>memoryFirestore(rows.map(([id,data])=>['matches/'+id,data]));
const env={AOF_PARTICIPANT_INDEX_AUDIT:'v1'};

test('the audit is read-only, bounded, paginated and reports each class with bounded examples',async()=>{
  const rows=[['m01',{participants:roster('a','b'),participantIds:['a','b']}],
    ['m02',{participants:roster('a','b')}],['m03',{participants:roster('a','b'),participantIds:['a']}],
    ['m04',{participants:roster('a','b'),participantIds:'a,b'}],['m05',{participants:roster('a','b'),participantIds:['a','a']}],
    ['m06',{}],...Array.from({length:7},(_,i)=>['n0'+i,{participants:roster('c','d'),participantIds:['c','d']}])];
  seed(rows);
  const first=await auditMatchParticipantIndex(db,env,{pageSize:5});
  assert.equal(first.scanned,5);assert.equal(first.done,false);assert.equal(first.nextCursor,'m05');
  const counts={};let after=null,pages=0,scanned=0;
  for(;;){
    const page=await auditMatchParticipantIndex(db,env,{pageSize:5,after});
    pages++;scanned+=page.scanned;
    for(const [k,v] of Object.entries(page.counts))counts[k]=(counts[k]??0)+v;
    assert.equal(page.proof,'PAGE_SNAPSHOT_ONLY');
    if(page.done)break;after=page.nextCursor;
  }
  assert.equal(scanned,rows.length,'every Match is read exactly once across pages');
  assert.deepEqual(counts,{CORRECT:8,MISSING:1,MALFORMED:1,DUPLICATE:1,STALE:1,NO_PARTICIPANTS:1});
  assert.ok(pages>=3);
  // Nothing was written.
  assert.equal((await db.collection('matches').doc('m02').get()).data().participantIds,undefined);
});

test('the audit is default off and refuses unknown options and oversized pages',async()=>{
  seed([['m01',{participants:roster('a','b')}]]);
  await assert.rejects(auditMatchParticipantIndex(db,{},{}),e=>e.code==='failed-precondition');
  await assert.rejects(auditMatchParticipantIndex(db,env,{repair:true}),e=>e.code==='invalid-argument');
  await assert.rejects(auditMatchParticipantIndex(db,env,{pageSize:201}),e=>e.code==='invalid-argument');
  await assert.rejects(auditMatchParticipantIndex(db,env,{after:'../x'}),e=>e.code==='invalid-argument');
});

test('no source file writes a Match roster without maintaining its index',()=>{
  const files=[];
  const walk=dir=>{for(const name of readdirSync(dir)){const path=join(dir,name);
    if(statSync(path).isDirectory())walk(path);else if(path.endsWith('.ts'))files.push(path);}};
  walk(new URL('../src',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'));
  const offenders=[];
  for(const file of files){
    const source=readFileSync(file,'utf8');
    for(const call of source.matchAll(/(?:tx|transaction)\.(?:create|update)\((matchRef|matchDocumentRef)\s*,\s*\{([^]{0,900})/g)){
      if(/[{,\s]participants\s*[,:]/.test(call[2])&&!/participantIds\s*:/.test(call[2]))offenders.push(file);
    }
    if(/transaction\.create\(matchRef,\s*matchDocument\)/.test(source)&&!/participantIds:\s*participantIdsOrThrow/.test(source))offenders.push(file);
  }
  assert.deepEqual([...new Set(offenders)],[]);
});

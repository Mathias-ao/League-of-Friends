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

/** LIMIT: this is a guard against the direct patterns, not a proof. It does not see indirect documents
 * (`const doc={participants}; tx.set(ref,doc)`), spread patches, `data.participants=`, or `'participants'` path
 * strings; the seven writers and the audit, not this scan, are the completeness mechanism.
 * Every `.create/.set/.update(` call in a source text whose argument list (balanced, string-aware) carries a
 * `participants` property but no `participantIds` one. Receiver-agnostic, so tx/transaction/batch/ref.update and
 * merge variants are all seen. */
function rosterWritesWithoutIndex(source){
  const found=[];
  for(const call of source.matchAll(/\.(?:create|set|update)\(/g)){
    let depth=1,i=call.index+call[0].length,quote=null;
    const start=i;
    for(;i<source.length&&depth>0;i++){
      const c=source[i];
      if(quote){if(c==='\\')i++;else if(c===quote)quote=null;continue;}
      if(c==='"'||c==="'"||c==='`')quote=c;
      else if(c==='('||c==='{'||c==='[')depth++;
      else if(c===')'||c==='}'||c===']')depth--;
    }
    const raw=source.slice(start,i);
    const quotedKey=/["'`]participants["'`]\s*:/.test(raw)&&!/participantIds\s*:/.test(raw);
    const args=raw.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g,'""');
    if(quotedKey||/(?<![.\w])participants\s*(?=[:,}])/.test(args)&&!/participantIds\s*:/.test(args))found.push(raw.slice(0,60));
  }
  return found;
}
test('the guard sees every write variant (each fixture must be flagged, the indexed forms must not)',()=>{
  for(const variant of [
    "tx.set(matchRef,{participants},{merge:true});",
    "tx.create(battleRef,{participants});",
    "batch.create(ref,{seasonId:1,participants:roster});",
    "matchRef.update({participants:next});",
    "match.ref.update({participants:next});",
    "tx.update(matchRef,{'participants':next});",
    "transaction.update(matchRef,{"+"x:'"+'y'.repeat(1200)+"',participants:next});",
  ])assert.equal(rosterWritesWithoutIndex(variant).length,1,variant.slice(0,50));
  for(const fine of [
    "tx.create(matchRef,{participants,participantIds:participantIdsOrThrow(participants)});",
    "tx.update(game.ref,{players:match.participants});",
    "tx.set(ref,{label:'participants: none'});",
  ])assert.deepEqual(rosterWritesWithoutIndex(fine),[],fine);
});

// Files that write a `participants` property to something other than a Match document, with the reason.
const NOT_MATCH_WRITERS={
  'commands/events/playerWarmupChallenges.ts':'warm-up challenge invitations and reservations',
  'commands/events/mercenaryWarmups.ts':'mercenary warm-up invitations',
};
const WRITERS=['commands/challenges/respondToWarRoomChallenge.ts','commands/events/approveMatchPlan.ts',
  'commands/events/createEventWarmups.ts','commands/events/adjustMainEventBattle.ts','commands/events/confirmMatchStarters.ts',
  'services/warmupLifecycle.ts','services/formalDuel.ts'];

test('no source file writes a Match roster without maintaining its index; the seven writers are the explicit set',()=>{
  const root=new URL('../src',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');
  const files=[];
  const walk=dir=>{for(const name of readdirSync(dir)){const path=join(dir,name);
    if(statSync(path).isDirectory())walk(path);else if(path.endsWith('.ts'))files.push(path);}};
  walk(root);
  const offenders=[];
  for(const file of files){
    const relative=file.slice(root.length+1).replaceAll('\\','/');
    const source=readFileSync(file,'utf8');
    if(rosterWritesWithoutIndex(source).length&&!NOT_MATCH_WRITERS[relative])offenders.push(relative);
  }
  assert.deepEqual(offenders,[],'a write with participants and no participantIds, outside the reviewed non-Match writers');
  for(const writer of WRITERS)assert.match(readFileSync(join(root,writer),'utf8'),/participantIds\s*[:=]?\s*[^;\n]*participantIdsOrThrow|participantIdsOrThrow/,writer);
  // The approved plan writer builds its Match document in a variable; the index must be in that document.
  assert.match(readFileSync(join(root,'commands/events/approveMatchPlan.ts'),'utf8'),/participantIds:\s*participantIdsOrThrow\(proposedMatch\.participants\)/);
});

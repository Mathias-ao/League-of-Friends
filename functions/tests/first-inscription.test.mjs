/** First Inscription (design 11 section 3): catalogue, resumable owner-private progress, declared
 * Personality separate from measured Personality, deterministic attributed opening passage. Synthetic
 * fixtures; no hosted proof, runtime activation or UI is implied. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_INSCRIPTION_PROMPTS,FIRST_INSCRIPTION_PROMPT_IDS,firstInscriptionCatalogue,withAnswer,isComplete,unanswered,
  declaredPersonality,composeOpeningPassage,inscriptionName,validAnswer,FIRST_INSCRIPTION_VERSION}
  from '../lib/engines/firstInscription.js';
import {readMyFirstInscription,saveMyFirstInscriptionAnswer,completeMyFirstInscription}
  from '../lib/queries/firstInscriptionService.js';
import {V3_EDITION} from '../lib/engines/firstInscriptionV3.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import * as functionsIndex from '../lib/index.js';

const first=id=>FIRST_INSCRIPTION_PROMPTS.find(p=>p.id===id).answers;
const pick=(id,index)=>first(id)[index].id;
const full=(i=0)=>Object.fromEntries(FIRST_INSCRIPTION_PROMPT_IDS.map(id=>[id,pick(id,i)]));

test('the catalogue has six prompts, an uncertain answer for each, and exposes no mapping',()=>{
  assert.equal(FIRST_INSCRIPTION_PROMPTS.length,6);
  for(const p of FIRST_INSCRIPTION_PROMPTS)assert.ok(p.answers.some(a=>a.uncertain),p.id+' offers a valid uncertain answer');
  assert.equal(declaredPersonality(full(0)).axes.length,4,'the first four map to declared dimensions; the last two enrich the narrative only');
  const wire=JSON.stringify(firstInscriptionCatalogue());
  for(const hidden of ['leaning','FIRST_POLE','SECOND_POLE','axis','PROSPEROUS_MILITARIST','phrase'])assert.ok(!wire.includes(hidden),hidden+' never reaches the client');
});

test('answers are validated, one per prompt, and re-answerable before completion',()=>{
  assert.equal(validAnswer('priorities','PROSPERITY_FIRST'),true);
  assert.equal(validAnswer('priorities','FELLOWSHIP'),false,'an answer belongs to its own prompt');
  assert.equal(validAnswer('nope','PROSPERITY_FIRST'),false);
  assert.throws(()=>withAnswer({},'priorities','FELLOWSHIP'),/INVALID_ANSWER/);
  let a=withAnswer({},'priorities','PROSPERITY_FIRST');a=withAnswer(a,'priorities','MILITARY_INITIATIVE');
  assert.deepEqual(a,{priorities:'MILITARY_INITIATIVE'});
  assert.equal(isComplete(a),false);assert.equal(unanswered(a).length,5);assert.equal(isComplete(full()),true);
});

test('declared Personality is attributed self-description: uncertainty is never a midpoint and no score exists',()=>{
  const declared=declaredPersonality(full(0));
  assert.equal(declared.kind,'DECLARED');
  assert.deepEqual(declared.axes.map(a=>a.leaning),['FIRST_POLE','FIRST_POLE','FIRST_POLE','FIRST_POLE']);
  const uncertain=declaredPersonality(full(3));
  assert.ok(uncertain.axes.every(a=>a.leaning==='UNSETTLED'),'no settled preference stays UNSETTLED, not BALANCED');
  const balanced=declaredPersonality(full(1));
  assert.ok(balanced.axes.every(a=>a.leaning==='BALANCED'));
  assert.notEqual('UNSETTLED','BALANCED');
  assert.ok(!/\d/.test(JSON.stringify(declared).replace(/V1/g,'')),'no numeric score, slider or percentage');
  for(const forbidden of ['measured','honour','gold','rating','reputation','score'])assert.ok(!JSON.stringify(declared).toLowerCase().includes(forbidden));
});

test('the opening passage is deterministic, attributed, pronoun-free and never a trait claim',()=>{
  const text=composeOpeningPassage('Aldric',{priorities:'PROSPERITY_FIRST',beyondSettlements:'SECURE_EXISTING_HOLDINGS',forces:'FAMILIAR_PROVEN_ARMIES',
    domain:'DEPENDS_ON_BATTLEFIELD',acquaintance:'LET_DEEDS_ANSWER',draw:'FELLOWSHIP'});
  assert.equal(text,'At the First Inscription, Aldric professed a preference for prosperity, secure settlements and familiar armies. '+
    'Of the founding of a domain, Aldric professed no settled preference. Of the art of war, Aldric professed to be content to let deeds answer. '+
    'Of the field, Aldric spoke most fondly of fellowship. What follows shall be written by your deeds.');
  assert.equal(composeOpeningPassage('Aldric',full(0)),composeOpeningPassage('Aldric',{...full(0)}),'same inputs, same text');
  const everything=[0,1,2,3].flatMap(i=>FIRST_INSCRIPTION_PROMPT_IDS.map(id=>composeOpeningPassage('Name',{...full(0),[id]:pick(id,Math.min(i,first(id).length-1))})));
  for(const t of everything)assert.ok(!/\b(he|she|his|her|him|they|their|them)\b/i.test(t),'no pronoun is assumed');
  assert.match(composeOpeningPassage('Name',full(3)),/professed no settled preference\./);
  assert.throws(()=>composeOpeningPassage('Name',{priorities:'PROSPERITY_FIRST'}),/INCOMPLETE/);
  assert.equal(inscriptionName('  <b>Al\u0000dric</b>\n  II '),'bAldric/b II','markup characters and controls are stripped');
  assert.equal(inscriptionName('A‮B​C'),'ABC','bidi overrides and zero-width characters are stripped');
  assert.equal(inscriptionName('\u{1F600}'.repeat(70)),'\u{1F600}'.repeat(64),'sliced by code point, never inside a surrogate pair');
  assert.equal(inscriptionName(''),'The Retainer');assert.equal(inscriptionName('x'.repeat(200)).length,64);
});

// ---- Service: a new inscription, so V3. Older drafts and sealed V2 are in first-inscription-v3.test.mjs ----
const given=(id,index)=>id+'ABCDU'[index],all=Object.fromEntries(V3_EDITION.ids.map(id=>[id,given(id,0)]));
const env={AOF_FIRST_INSCRIPTION_V1:'enabled'};
async function context(){
  const {db}=await import('../lib/config/firebase.js');
  const records=memoryFirestore([['players/p1',{membershipStatus:'ACTIVE',steamName:'Aldric'}],['authLinks/u1',{playerId:'p1'}],
    ['players/p2',{membershipStatus:'ACTIVE',steamName:'Baldwin'}],['authLinks/u2',{playerId:'p2'}]]);
  const actor={playerId:'p1',authUid:'u1'},now=()=>new Date('2026-12-10T10:00:00Z');
  const call=(fn,request,over={})=>fn({db,actor,request,env,now,...over});
  return {records,call,db,actor};
}

test('disabled by default, only the three owner callables are exported, and no player or identity argument is accepted',async()=>{
  const {call}=await context();
  await assert.rejects(call(readMyFirstInscription,{},{env:{}}),e=>e.code==='failed-precondition');
  assert.deepEqual(Object.keys(functionsIndex).filter(n=>/inscription/i.test(n)).sort(),['completeMyFirstInscription','getMyFirstInscription','saveMyFirstInscriptionAnswer'],'only the three owner callables are exported');
  await assert.rejects(call(readMyFirstInscription,{playerId:'p2'}),e=>e.code==='invalid-argument');
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q1A',expectedRevision:0,playerId:'p2'}),e=>e.code==='invalid-argument');
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q2A',expectedRevision:0}),e=>e.code==='invalid-argument');
  await assert.rejects(call(readMyFirstInscription,{},{actor:{playerId:'p1',authUid:'u2'}}),e=>e.code==='permission-denied');
});

test('progress is saved, resumable across devices, revision-fenced, and the book stays locked until completion',async()=>{
  const {call,records}=await context();
  const start=await call(readMyFirstInscription,{});
  assert.equal(start.status,'NOT_STARTED');assert.equal(start.bookLocked,true);assert.equal(start.remaining.length,10);assert.equal(start.declaration,null);
  const one=await call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q1A',expectedRevision:0});
  assert.equal(one.status,'IN_PROGRESS');assert.equal(one.revision,1);assert.equal(one.remaining.length,9);
  // A second device holding the stale revision cannot overwrite.
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q5',answerId:'Q5D',expectedRevision:0}),e=>e.code==='aborted');
  // Resuming reads the saved progress; a changed answer replaces, never duplicates.
  const resumed=await call(readMyFirstInscription,{});assert.deepEqual(resumed.answered,[{promptId:'Q1',answerId:'Q1A'}]);
  const changed=await call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q1D',expectedRevision:1});
  assert.equal(changed.answered.length,1);assert.equal(changed.revision,2);
  // Incomplete answers cannot complete.
  await assert.rejects(call(completeMyFirstInscription,{expectedRevision:2}),e=>e.code==='failed-precondition');
  assert.equal(records.get('chronicleInscriptions/p1').status,'IN_PROGRESS');
  assert.equal(records.has('chronicleInscriptions/p2'),false,'another Retainer is untouched');
});

test('completion is one-time, deterministic, immutable and idempotent; it grants nothing else',async()=>{
  const {call,records}=await context();
  let rev=0;
  for(const id of V3_EDITION.ids){const r=await call(saveMyFirstInscriptionAnswer,{promptId:id,answerId:given(id,0),expectedRevision:rev});rev=r.revision;}
  assert.equal(rev,10);
  const done=await call(completeMyFirstInscription,{expectedRevision:rev});
  assert.equal(done.status,'COMPLETED');assert.equal(done.bookLocked,false);assert.equal(done.revision,11);
  assert.equal(done.declaration.openingPassage,V3_EDITION.compose('Aldric',all));
  assert.ok(!('declared' in done.declaration),'declared leanings are never returned to the client');
  assert.ok(!/FIRST_POLE|SECOND_POLE|UNSETTLED|"leaning"|sourceDigest/.test(JSON.stringify(done)));
  assert.deepEqual(records.get('chronicleInscriptions/p1').answers,all);assert.equal(done.declaration.inscribedAtMs,Date.parse('2026-12-10T10:00:00Z'));
  const stored=records.get('chronicleInscriptions/p1');
  assert.equal(stored.declaration.nameAtInscription,'Aldric');
  // Idempotent: completing again returns the stored inscription without rewriting; saving is refused.
  const again=await call(completeMyFirstInscription,{expectedRevision:rev});
  assert.deepEqual(again,done);assert.equal(records.get('chronicleInscriptions/p1'),stored);
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q10',answerId:'Q10B',expectedRevision:11}),e=>e.code==='failed-precondition');
  // The declaration touches no progression, rating, Personality or eligibility state anywhere.
  const written=[...records.keys()].filter(k=>k.includes('p1')&&!k.startsWith('authLinks'));
  assert.deepEqual(written.sort(),['chronicleInscriptions/p1','players/p1']);
  assert.equal(records.get('players/p1').steamName,'Aldric');assert.deepEqual(Object.keys(records.get('players/p1')).sort(),['membershipStatus','steamName']);
  assert.equal(done.version,V3_EDITION.version);
});

test('an existing member without an inscription starts from NOT_STARTED; nothing is fabricated or reset',async()=>{
  const {call,records}=await context();
  records.set('players/p1/stats/career',{battles:12});
  const state=await call(readMyFirstInscription,{});
  assert.equal(state.status,'NOT_STARTED');assert.equal(state.declaration,null);
  assert.equal(records.has('chronicleInscriptions/p1'),false,'reading never invents an admission answer');
  assert.deepEqual(records.get('players/p1/stats/career'),{battles:12},'existing gameplay history is preserved');
});

test('the book lock is inert when the gate is off, locks every Chronicle read until completion, and the Leaf shows only passage and date',async()=>{
  const {call,records,db,actor}=await context();
  const {assertBookUnlocked,readInscriptionLeaf}=await import('../lib/queries/firstInscriptionService.js');
  const {readMyPrivateChronicle}=await import('../lib/queries/getMyPrivateChronicle.js');
  await assertBookUnlocked({db,actor,env:{}});assert.equal(await readInscriptionLeaf({db,actor,env:{}}),null,'gate off: no change');
  await assert.rejects(assertBookUnlocked({db,actor,env}),e=>e.code==='failed-precondition'&&e.message==='FIRST_INSCRIPTION_REQUIRED');
  const gated={...env,AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',GCLOUD_PROJECT:'demo-aof-native-player',FUNCTIONS_EMULATOR:'true'};
  await assert.rejects(readMyPrivateChronicle({db,actor,request:{},env:gated,readFactual:async()=>{throw new Error('must not read history while locked')}}),
    e=>e.message==='FIRST_INSCRIPTION_REQUIRED');
  let rev=0;
  for(const id of V3_EDITION.ids)rev=(await call(saveMyFirstInscriptionAnswer,{promptId:id,answerId:given(id,0),expectedRevision:rev})).revision;
  await assert.rejects(assertBookUnlocked({db,actor,env}),e=>e.message==='FIRST_INSCRIPTION_REQUIRED','answers alone do not unlock');
  await call(completeMyFirstInscription,{expectedRevision:rev});
  await assertBookUnlocked({db,actor,env});
  const {readInscriptionLeaf:leaf}=await import('../lib/queries/firstInscriptionService.js');
  const projected=await leaf({db,actor,env});
  assert.deepEqual(Object.keys(projected).sort(),['inscribedAtMs','openingPassage']);
  assert.ok(!JSON.stringify(projected).match(/leaning|POLE|UNSETTLED|"answers"|sourceDigest/));
  assert.equal(records.get('chronicleInscriptions/p1').status,'COMPLETED');
  // The book lock is re-applied after the optional reads: relocking during the remembrance read yields no response.
  const factual=async owner=>({success:true,status:'AVAILABLE',names:{[owner]:'Owner'},coverage:{},chronicle:{ownerPlayerId:owner,pages:[]}});
  const {readMyPrivateChronicle:readBook}=await import('../lib/queries/getMyPrivateChronicle.js');
  const gatedEnv={...env,AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',GCLOUD_PROJECT:'demo-aof-native-player',FUNCTIONS_EMULATOR:'true'};
  const original=records.get('chronicleInscriptions/p1');
  await assert.rejects(readBook({db,actor,request:{},env:gatedEnv,readFactual:factual,
    readUnbroken:async()=>{records.set('chronicleInscriptions/p1',{...original,status:'IN_PROGRESS'});return {version:'v',state:'AVAILABLE',remembrances:[]};}}),
    e=>e.message==='FIRST_INSCRIPTION_REQUIRED');
  records.set('chronicleInscriptions/p1',original);
});

test('the web-importable catalogue module carries no mechanical mapping and nothing in web imports the server mapping',async()=>{
  const {readFileSync,readdirSync,statSync}=await import('node:fs');
  const catalogue=['firstInscriptionCatalogue','firstInscriptionV3'].map(name=>readFileSync(new URL('../src/engines/'+name+'.ts',import.meta.url),'utf8')).join();
  assert.ok(!/FIRST_POLE|SECOND_POLE|PROSPEROUS_MILITARIST|CAUTIOUS_DARING|TRADITIONALIST_INNOVATOR|SETTLER_EXPANSIONIST|leaning|axis/i.test(catalogue),
    'the leaning table and axis names live only in the server module');
  const walk=dir=>readdirSync(dir).flatMap(n=>{const p=dir+'/'+n;return statSync(p).isDirectory()?walk(p):[p];});
  const web=new URL('../../web/src',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');
  for(const file of walk(web).filter(f=>/\.(ts|tsx)$/.test(f)))
    assert.ok(!/engines\/firstInscription['"]|publishedPersonality|livingHistoryConfig/.test(readFileSync(file,'utf8')),file+' must import the catalogue module, never the server mapping');
});

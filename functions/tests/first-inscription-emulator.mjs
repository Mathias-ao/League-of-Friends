/** First Inscription against the isolated Firestore emulator: real transactions, concurrent saves, idempotent
 * completion, direct SDK/REST access restrictions (including administrators), cross-player isolation and the book
 * lock. Synthetic membership only; no hosted proof, activation or UI is implied. */
import assert from 'node:assert/strict';
process.env.AOF_FIRST_INSCRIPTION_V1='enabled';
const {db}=await import('../lib/config/firebase.js');
const {getMyFirstInscription,saveMyFirstInscriptionAnswer,completeMyFirstInscription}=await import('../lib/queries/firstInscriptionCallables.js');
const {assertBookUnlocked,readInscriptionLeaf}=await import('../lib/queries/firstInscriptionService.js');
const {FIRST_INSCRIPTION_PROMPTS}=await import('../lib/engines/firstInscription.js');
const {V3_EDITION}=await import('../lib/engines/firstInscriptionV3.js');
const FIRST_INSCRIPTION_PROMPT_IDS=V3_EDITION.ids;

const project='demo-aof-native-player',host=process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.match(host,/^(127\.0\.0\.1|localhost):[0-9]+$/,'Use an isolated local Firestore emulator.');
const pid=role=>'inscription-'+role;
for(const role of ['a','b','admin','existing']){
  await db.collection('players').doc(pid(role)).set({membershipStatus:'ACTIVE',role:role==='admin'?'ADMIN':'PLAYER',steamName:'Player '+role});
  await db.collection('authLinks').doc(pid(role)).set({playerId:pid(role)});
}
// An existing member with gameplay history must be untouched by reading or completing the inscription.
await db.collection('players').doc(pid('existing')).collection('stats').doc('career').set({battles:12});

const call=(fn,role,data={})=>fn.run({auth:{uid:pid(role)},data});
const answer=(id,index)=>id+'ABCDU'[index];
const save=(role,id,expectedRevision,index=0)=>call(saveMyFirstInscriptionAnswer,role,{promptId:id,answerId:answer(id,index),expectedRevision});

// Callable boundary: unauthenticated, unlinked and argument-bearing requests fail.
await assert.rejects(getMyFirstInscription.run({data:{}}),()=>true);
await assert.rejects(call(getMyFirstInscription,'a',{playerId:pid('b')}),e=>e.code==='invalid-argument');
const start=await call(getMyFirstInscription,'a');
assert.equal(start.status,'NOT_STARTED');assert.equal(start.bookLocked,true);assert.equal(start.declaration,null);

// Concurrent saves from two devices at the same revision: exactly one commits, the other is told to resume.
const [r1,r2]=await Promise.allSettled([save('a','Q1',0,0),save('a','Q1',0,2)]);
assert.deepEqual([r1.status,r2.status].sort(),['fulfilled','rejected']);
assert.equal([r1,r2].find(r=>r.status==='rejected').reason.code,'aborted');
const afterRace=await call(getMyFirstInscription,'a');
assert.equal(afterRace.revision,1);assert.equal(afterRace.answered.length,1,'one answer, never duplicated or merged');
// Ten simultaneous saves to the same revision still commit exactly once.
const storm=await Promise.allSettled(FIRST_INSCRIPTION_PROMPT_IDS.slice(1).map(id=>save('a',id,1)));
assert.equal(storm.filter(r=>r.status==='fulfilled').length,1);
assert.ok(storm.filter(r=>r.status==='rejected').every(r=>r.reason.code==='aborted'));
// Resume: sequential saves finish the remaining prompts from the stored revision.
let state=await call(getMyFirstInscription,'a');
for(const id of state.remaining)state=await save('a',id,state.revision);
assert.equal(state.remaining.length,0);assert.equal(state.status,'IN_PROGRESS');assert.equal(state.bookLocked,true);

// Book lock holds until completion; answers alone do not unlock.
await assert.rejects(assertBookUnlocked({db,actor:{playerId:pid('a')},env:process.env}),e=>e.message==='FIRST_INSCRIPTION_REQUIRED');

// Idempotent, concurrent completion: both succeed with the identical stored inscription, written once.
const [c1,c2]=await Promise.all([call(completeMyFirstInscription,'a',{expectedRevision:state.revision}),call(completeMyFirstInscription,'a',{expectedRevision:state.revision})]);
assert.deepEqual(c1,c2);assert.equal(c1.status,'COMPLETED');assert.equal(c1.bookLocked,false);
assert.match(c1.declaration.openingPassage,/^Before the Emperor’s seal, Player a /);
assert.ok(!/leaning|POLE|UNSETTLED|sourceDigest|"declared"/.test(JSON.stringify(c1)),'no mechanical mapping reaches the client');
const stored=(await db.collection('chronicleInscriptions').doc(pid('a')).get()).data();
assert.equal(stored.revision,state.revision+1,'completion committed exactly once');
await assert.rejects(save('a','Q10',stored.revision,1),e=>e.code==='failed-precondition');
assert.deepEqual(await call(completeMyFirstInscription,'a',{expectedRevision:0}),c1,'completing again returns the stored inscription');
await assertBookUnlocked({db,actor:{playerId:pid('a')},env:process.env});
assert.deepEqual(Object.keys(await readInscriptionLeaf({db,actor:{playerId:pid('a')},env:process.env})).sort(),['inscribedAtMs','openingPassage']);

// Cross-player isolation: B is untouched and has no access to A's inscription through any callable.
const b=await call(getMyFirstInscription,'b');
assert.equal(b.status,'NOT_STARTED');assert.equal((await db.collection('chronicleInscriptions').doc(pid('b')).get()).exists,false);
await assert.rejects(assertBookUnlocked({db,actor:{playerId:pid('b')},env:process.env}),e=>e.message==='FIRST_INSCRIPTION_REQUIRED');
await assert.rejects(call(getMyFirstInscription,'b',{playerId:pid('a')}),e=>e.code==='invalid-argument');
await assert.rejects(call(saveMyFirstInscriptionAnswer,'b',{promptId:'Q10',answerId:answer('Q10',0),expectedRevision:0,playerId:pid('a')}),e=>e.code==='invalid-argument');

// A draft begun under the six older questions resumes and seals as it was begun, and mixes with nothing newer.
await db.collection('players').doc(pid('older')).set({membershipStatus:'ACTIVE',role:'PLAYER',steamName:'Player older'});
await db.collection('authLinks').doc(pid('older')).set({playerId:pid('older')});
await db.collection('chronicleInscriptions').doc(pid('older')).set({version:'AOF_FIRST_INSCRIPTION_V2',status:'IN_PROGRESS',revision:1,
  answers:{priorities:'PROSPERITY_FIRST'},createdAt:new Date(),updatedAt:new Date()});
let older=await call(getMyFirstInscription,'older');assert.equal(older.prompts.length,6);assert.equal(older.answered.length,1);
await assert.rejects(call(saveMyFirstInscriptionAnswer,'older',{promptId:'Q1',answerId:'Q1A',expectedRevision:1}),e=>e.code==='aborted');
for(const id of older.remaining)older=await call(saveMyFirstInscriptionAnswer,'older',{promptId:id,
  answerId:FIRST_INSCRIPTION_PROMPTS.find(p=>p.id===id).answers[0].id,expectedRevision:older.revision});
assert.match((await call(completeMyFirstInscription,'older',{expectedRevision:older.revision})).declaration.openingPassage,
  /^At the First Inscription, Player older professed a preference for prosperity/);

// Existing member: reading creates nothing, gameplay history is preserved, and completing grants nothing else.
assert.equal((await call(getMyFirstInscription,'existing')).status,'NOT_STARTED');
assert.equal((await db.collection('chronicleInscriptions').doc(pid('existing')).get()).exists,false);
let e=await call(getMyFirstInscription,'existing');
for(const id of e.remaining)e=await save('existing',id,e.revision,3);
await call(completeMyFirstInscription,'existing',{expectedRevision:e.revision});
assert.deepEqual((await db.collection('players').doc(pid('existing')).collection('stats').doc('career').get()).data(),{battles:12});
assert.deepEqual(Object.keys((await db.collection('players').doc(pid('existing')).get()).data()).sort(),['membershipStatus','role','steamName']);

// Season-entry enforcement: an un-inscribed Retainer cannot newly enter a Season; an inscribed one can; a participant who
// had already entered keeps access and history; with the gate off nothing changes.
const {enterSeason}=await import('../lib/commands/seasons/enterSeason.js');
const {Timestamp}=await import('firebase-admin/firestore');
await db.collection('seasons').doc('inscription-season').set({status:'ACTIVE',endsAt:Timestamp.fromMillis(Date.now()+86400000)});
await db.collection('seasons').doc('inscription-season').collection('participants').doc(pid('admin')).set({playerId:pid('admin'),status:'ENTERED'});
await db.doc('leagueState/singleton').set({activeSeasonId:'inscription-season'},{merge:true});
const enter=role=>enterSeason.run({auth:{uid:pid(role)},data:{seasonId:'inscription-season'}});
await assert.rejects(enter('b'),x=>x.code==='failed-precondition'&&x.message==='FIRST_INSCRIPTION_REQUIRED');
assert.equal((await db.collection('seasons').doc('inscription-season').collection('participants').doc(pid('b')).get()).exists,false,'a refused entry writes nothing');
assert.equal((await enter('a')).status,'ENTERED');
assert.equal((await enter('admin')).status,'ENTERED','an existing participant is not re-checked');
process.env.AOF_FIRST_INSCRIPTION_V1='disabled';
assert.equal((await enter('b')).status,'ENTERED','gate off: season entry is unchanged');
process.env.AOF_FIRST_INSCRIPTION_V1='enabled';

// Direct SDK/REST access: no client, owner or administrator can read or write the stored declaration.
const endpoint='http://'+host+'/v1/projects/'+project+'/databases/(default)/documents/';
const base64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
function request(path,role,init={}){
  const uid=role&&pid(role),epoch=Math.floor(Date.now()/1000);
  const claims={sub:uid,user_id:uid,iat:epoch,exp:epoch+3600,aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'custom'}};
  const token=base64({alg:'none',typ:'JWT'})+'.'+base64(claims)+'.';
  return fetch(endpoint+path,{...init,headers:{...(init.headers??{}),...(uid?{authorization:'Bearer '+token}:{})}});
}
for(const role of ['a','b','admin',null]){
  assert.equal((await request('chronicleInscriptions/'+pid('a'),role)).status,403,'read '+role);
  assert.equal((await request('chronicleInscriptions',role)).status,403,'list '+role);
  assert.equal((await request('chronicleInscriptions/'+pid('a'),role,{method:'PATCH',headers:{'content-type':'application/json'},
    body:JSON.stringify({fields:{status:{stringValue:'COMPLETED'}}})})).status,403,'write '+role);
}
assert.equal((await request('chronicleInscriptions/'+pid('a'),'a',{method:'DELETE'})).status,403);
assert.equal((await db.collection('chronicleInscriptions').doc(pid('a')).get()).data().status,'COMPLETED','direct writes changed nothing');
assert.equal((await request('players/'+pid('admin'),'admin')).status,200,'positive control: the administrator is authenticated and keeps its own player read, so the 403 above is the rule and not a blanket denial');
assert.equal((await request('players/'+pid('a'),'admin')).status,403,'administrators have no direct client read of another player');
assert.equal((await request('players/'+pid('a'),'a')).status,200,'the owner keeps ordinary access to the player document');
assert.equal((await request('players/'+pid('a'),'b')).status,403);
console.log('first inscription emulator: ok');

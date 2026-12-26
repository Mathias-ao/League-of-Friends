/** First Inscription V3 (11 §3) and its small declared part in a published Personality value (08 §10.3, §10.5). Synthetic. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_INSCRIPTION_PROMPT_IDS,FIRST_INSCRIPTION_VERSION,composeOpeningPassage} from '../lib/engines/firstInscriptionCatalogue.js';
import {V3_EDITION,composeFirstLeaf,editionOf} from '../lib/engines/firstInscriptionV3.js';
import {LIVING_AXES,LIVING_HISTORY_BALANCE as config,LIVING_HISTORY_BALANCE_DIGEST,PERSONALITY_BALANCE} from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {personalitySeries,prosperousMilitarist} from '../lib/engines/personalityV1/livingHistoryMeasures.js';
import {declaredOn,publishPersonality,reflectOnLaterPlay} from '../lib/integration/publishedPersonality.js';
import {completeMyFirstInscription,readMyFirstInscription,readSealedV3,saveMyFirstInscriptionAnswer}
  from '../lib/queries/firstInscriptionService.js';
import {readMyLivingHistory} from '../lib/queries/getMyLivingHistory.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {ready} from './support/private-history-fixture.mjs';

/** One letter per question, Q1 to Q10. */
const answers=letters=>Object.fromEntries(V3_EDITION.ids.map((id,i)=>[id,id+letters[i]]));
const words=text=>text.split(/\s+/).length;
const env={AOF_FIRST_INSCRIPTION_V1:'enabled'};
async function context(rows=[]){
  const {db}=await import('../lib/config/firebase.js');
  const records=memoryFirestore([['players/p1',{membershipStatus:'ACTIVE',steamName:'Aldric'}],['authLinks/u1',{playerId:'p1'}],...rows]);
  const input={db,actor:{playerId:'p1',authUid:'u1'},env,now:()=>new Date('2026-12-26T10:00:00Z')};
  return {db,records,call:(fn,request={})=>fn({...input,request})};
}
async function fill(call,ids,answer){
  let state=await call(readMyFirstInscription);
  for(const id of ids)state=await call(saveMyFirstInscriptionAnswer,{promptId:id,answerId:answer(id),expectedRevision:state.revision});
  return state;
}

test('ten decisions with four answers and an uncertain one, stable ids, and nothing about scores',()=>{
  const prompts=V3_EDITION.prompts();
  assert.deepEqual(prompts.map(p=>p.id),['Q1','Q2','Q3','Q4','Q5','Q6','Q7','Q8','Q9','Q10']);
  for(const p of prompts){
    assert.deepEqual(p.answers.map(a=>a.id),['A','B','C','D','U'].map(letter=>p.id+letter));
    assert.deepEqual(p.answers.map(a=>!!a.uncertain),[false,false,false,false,true]);
    assert.ok(p.title&&p.text&&p.chapter);
  }
  assert.equal(prompts[3].chapter,'II · The Frontier');assert.equal(prompts[3].answers[0].label,'Strike immediately');
  assert.equal(prompts[3].answers[3].line,'An exposed enemy may be setting a trap.');
  assert.doesNotMatch(JSON.stringify(prompts),/phrase|also|farFirst|anchor|axis|MILITARIST|DARING|INNOVATOR|EXPANSIONIST/);
  for(const [question,answer] of [['Q1','Q2A'],['Q1','Q10A'],['Q1','Q1E'],['Q1','Q1'],['Q11','Q11A'],['priorities','PROSPERITY_FIRST'],[1,'Q1A']])
    assert.equal(V3_EDITION.valid(question,answer),false,question+' '+answer);
});

test('the First Leaf is deterministic, 90 to 140 words, professed and without pronouns or results',()=>{
  const leaves=new Set();let seed=7;
  const letter=()=>'ABCDU'[(seed=seed*48271%2147483647)%5];
  const all=[...'ABCDU'].map(x=>x.repeat(10));
  for(let i=0;i<20_000;i++)all.push(Array.from({length:10},letter).join(''));
  // The shortest and longest leaves, found by trying every state of the four themes.
  for(const letters of [...all,'UBUUDCDAAA','DABABDADCD']){
    const text=composeFirstLeaf('Aldric',answers(letters)),count=words(text);
    assert.ok(count>=90&&count<=140,letters+': '+count);
    assert.doesNotMatch(text,/\b(he|she|his|her|him|they|them|their|undefined|null)\b|\d|  |\.\./i,letters);
    assert.match(text,/^Before the Emperor’s seal, Aldric .*What follows shall be written by your deeds\.$/);
    leaves.add(text);
  }
  assert.ok(leaves.size>15_000,'the answers show in the leaf');
  assert.equal(composeFirstLeaf('Aldric',answers('AAAAAAAAAA')),composeFirstLeaf('Aldric',answers('AAAAAAAAAA')));
});

test('contrary answers stay a tension, an uncertain one is no middle, and names are made safe',()=>{
  // Q4 lists its daring answers first: D then A are of one mind, D then D pull apart.
  const bold=composeFirstLeaf('Aldric',answers('AADAAAAAAA')),torn=composeFirstLeaf('Aldric',answers('AADDAAAAAA'));
  assert.doesNotMatch(bold,/yet praised/);assert.match(torn,/strongholds planted close beneath the enemy’s eyes, yet praised the safety of home/);
  const open=composeFirstLeaf('Aldric',answers('AAUUAAAAUU'));
  assert.match(open,/Of the frontier the Retainer professed no settled course/);assert.match(open,/would promise nothing before the hour came/);
  assert.match(composeFirstLeaf('Aldric',answers('U'.repeat(10))),/claimed no settled habit of rule/);
  assert.doesNotMatch(composeFirstLeaf('Aldric',answers('U'.repeat(10))),/balance|middle|both/i);
  assert.match(composeFirstLeaf('<b>Al\u0000dric</b>',answers('AAAAAAAAAA')),/seal, bAldric\/b spoke/);
  assert.ok(composeFirstLeaf('x'.repeat(500),answers('AAAAAAAAAA')).includes('x'.repeat(64))&&!composeFirstLeaf('x'.repeat(500),answers('AAAAAAAAAA')).includes('x'.repeat(65)));
  assert.throws(()=>composeFirstLeaf('Aldric',{Q1:'Q1A'}),/INCOMPLETE/);
});

test('a new inscription is V3: ten answers saved, sealed once and dated; the answers and their weight never return',async()=>{
  const {call,records,db}=await context(),given=answers('ABDACBDDBB');
  const begun=await call(readMyFirstInscription);assert.equal(begun.version,V3_EDITION.version);assert.equal(begun.prompts.length,10);
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q2A',expectedRevision:0}),e=>e.code==='invalid-argument');
  // A page that still shows the six older questions is asked to reload. Nothing is stored under the wrong catalogue.
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'priorities',answerId:'PROSPERITY_FIRST',expectedRevision:0}),e=>e.code==='aborted');
  assert.equal(records.has('chronicleInscriptions/p1'),false);
  const nine=await fill(call,V3_EDITION.ids.slice(0,9),id=>given[id]);assert.deepEqual(nine.remaining,['Q10']);
  await assert.rejects(call(completeMyFirstInscription,{expectedRevision:nine.revision}),e=>e.code==='failed-precondition');
  assert.equal(await db.runTransaction(tx=>readSealedV3(tx,db,'p1',env)),null,'a draft carries no weight');
  const full=await fill(call,['Q10'],id=>given[id]),sealed=await call(completeMyFirstInscription,{expectedRevision:full.revision});
  assert.deepEqual(sealed.declaration,{openingPassage:composeFirstLeaf('Aldric',given),inscribedAtMs:Date.parse('2026-12-26T10:00:00Z')});
  assert.doesNotMatch(JSON.stringify({...sealed,prompts:[],declaration:null}),/declared|digest|anchor|weight|leaning/i);
  const stored=records.get('chronicleInscriptions/p1');
  assert.deepEqual([stored.version,stored.answers,'declared' in stored.declaration],[V3_EDITION.version,given,false]);
  assert.deepEqual(await call(completeMyFirstInscription,{expectedRevision:0}),sealed);
  await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q1D',expectedRevision:sealed.revision}),e=>e.code==='failed-precondition');
  assert.equal(records.get('chronicleInscriptions/p1'),stored);
  assert.deepEqual(await db.runTransaction(tx=>readSealedV3(tx,db,'p1',env)),{answers:given,name:'Aldric',atMs:Date.parse('2026-12-26T10:00:00Z')});
  assert.equal(await db.runTransaction(tx=>readSealedV3(tx,db,'p1',{})),null,'nothing while the feature is off');
});

test('older drafts resume and seal as V2 with their answers; sealed V1 and V2 stay as they are and carry no weight',async()=>{
  for(const version of ['AOF_FIRST_INSCRIPTION_V1',FIRST_INSCRIPTION_VERSION]){
    const draft={version,status:'IN_PROGRESS',revision:2,answers:{priorities:'PROSPERITY_FIRST',forces:'EXPERIMENT'},createdAt:new Date(0),updatedAt:new Date(0)};
    const {call,records,db}=await context([['chronicleInscriptions/p1',draft]]);
    const resumed=await call(readMyFirstInscription);
    assert.deepEqual([resumed.version,resumed.prompts.length,resumed.answered.length,resumed.remaining.length],[FIRST_INSCRIPTION_VERSION,6,2,4]);
    await assert.rejects(call(saveMyFirstInscriptionAnswer,{promptId:'Q1',answerId:'Q1A',expectedRevision:2}),e=>e.code==='aborted','the catalogues never mix');
    const rest=Object.fromEntries(resumed.prompts.filter(p=>resumed.remaining.includes(p.id)).map(p=>[p.id,p.answers[0].id]));
    const state=await fill(call,resumed.remaining,id=>rest[id]),sealed=await call(completeMyFirstInscription,{expectedRevision:state.revision});
    assert.equal(sealed.version,FIRST_INSCRIPTION_VERSION);
    assert.equal(sealed.declaration.openingPassage,composeOpeningPassage('Aldric',{...draft.answers,...rest}));
    assert.equal(records.get('chronicleInscriptions/p1').declaration.declared.kind,'DECLARED');
    assert.equal(await db.runTransaction(tx=>readSealedV3(tx,db,'p1',env)),null);
  }
  const old={version:'AOF_FIRST_INSCRIPTION_V1',status:'COMPLETED',revision:7,answers:Object.fromEntries(FIRST_INSCRIPTION_PROMPT_IDS.map(id=>[id,'x'])),
    completedAt:new Date(5),declaration:{openingPassage:'Words of that day.'}};
  const {call,records}=await context([['chronicleInscriptions/p1',old]]),state=await call(readMyFirstInscription);
  assert.deepEqual([state.status,state.bookLocked,state.declaration],['COMPLETED',false,{openingPassage:'Words of that day.',inscribedAtMs:5}]);
  await call(completeMyFirstInscription,{expectedRevision:7});assert.equal(records.get('chronicleInscriptions/p1'),old);
  assert.equal(editionOf(undefined),V3_EDITION);
});

const series=(axis,values)=>personalitySeries(axis,values.map(value=>({context:'c',value})),true,config);
const shown=(axis,values,given)=>publishPersonality([series(axis,values)],given).sliders[0];
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' is not '+expected);

test('each answer has its place on its own axis, the fourth question reversed, and uncertainty has none',()=>{
  const place=(axis,letters)=>declaredOn(axis,answers(letters));
  assert.deepEqual([...'ABCD'].map(x=>place('PROSPEROUS_MILITARIST',x+x+'UUUUUUUU').value),[10,35,65,90]);
  assert.deepEqual([...'ABCD'].map(x=>place('CAUTIOUS_DARING','UUU'+x+'UUUUUU').value),[90,65,35,10]);
  assert.deepEqual([...'ABCD'].map(x=>place('CAUTIOUS_DARING','UU'+x+'UUUUUUU').value),[10,35,65,90]);
  assert.deepEqual(place('TRADITIONALIST_INNOVATOR','UUUUADUUUU'),{value:50,settled:2});
  assert.deepEqual(place('SETTLER_EXPANSIONIST','UUUUUUUCUU'),{value:65,settled:1});
  for(const axis of Object.keys(LIVING_AXES)){
    assert.equal(place(axis,'UUUUUUUUAD'),null,'the last two never weigh');assert.equal(declaredOn(axis,null),null);
  }
});

test('the declared part starts at a tenth, halves with one answer, fades by ten Battles and never opens a value',()=>{
  const at=(n,letters='DDUUUUUUUU',value=40)=>shown('PROSPEROUS_MILITARIST',Array(n).fill(value),answers(letters));
  for(const [n,weight] of [[3,.1],[4,.6/7],[5,.5/7],[7,.3/7],[9,.1/7]]){
    near(at(n).value,40+weight*50);near(at(n,'DUUUUUUUUU').value,40+weight/2*50);
  }
  for(const n of [10,11,30])assert.equal(at(n).value,40);
  assert.equal(at(3,'UUDDDDDDDD').value,40,'answers for other axes and uncertainty change nothing');
  for(const n of [0,1,2]){
    const row=at(n);
    assert.deepEqual([row.status,row.value,row.tendency,row.maturity,row.variable],['DEVELOPING',null,null,'DEVELOPING',false]);
    assert.deepEqual(row,shown('PROSPEROUS_MILITARIST',Array(n).fill(40),null),'nothing hints at the declaration');
  }
  // The band follows the published value; the evidence words follow the Battles alone.
  assert.equal(at(3,'DDUUUUUUUU',19).tendency,'LEANING_LEFT');assert.equal(at(3,'AAUUUUUUUU',20).tendency,'STRONG_LEFT');
  const mixed=[0,0,100,100,50,100];
  const plain=series('PROSPEROUS_MILITARIST',mixed),published=shown('PROSPEROUS_MILITARIST',mixed,answers('DDUUUUUUUU'));
  assert.deepEqual([published.maturity,published.variable,published.comparableBattles],[plain.maturity,plain.variable,plain.comparableBattles]);
  const measured=series('PROSPEROUS_MILITARIST',[40,40,40]),before=structuredClone(measured);
  const outcome=publishPersonality([measured],answers('DDUUUUUUUU'));
  assert.deepEqual(measured,before,'the measurement is untouched');assert.equal(outcome.includesDeclaration,true);
  assert.equal(publishPersonality([series('PROSPEROUS_MILITARIST',Array(10).fill(40))],answers('DDUUUUUUUU')).includesDeclaration,false);
  assert.doesNotMatch(JSON.stringify(outcome),/declared"|settled|weight|anchor|"Q\d/,'no answer, place, count or weight leaves');
});

test('a correction below three Battles hides the value again; one axis never opens another',()=>{
  const given=answers('DDDDDDDDDD');
  assert.notEqual(shown('CAUTIOUS_DARING',[80,80,80],given).value,null);assert.equal(shown('CAUTIOUS_DARING',[80,80],given).value,null);
  const {sliders}=publishPersonality([series('CAUTIOUS_DARING',[80,80]),series('SETTLER_EXPANSIONIST',[80,80,80])],given);
  assert.deepEqual(sliders.map(row=>row.value===null),[true,false]);
});

test('the owner’s leaf sets words beside deeds only when both lean clearly and every Battle came later',()=>{
  const sealedAt=1000,axis='CAUTIOUS_DARING';
  const later=(values,{letters='UUDAUUUUUU',from=2000,name='Aldric',on=axis}={})=>{
    const measured=personalitySeries(on,values.map((value,i)=>({context:'c',value,atMs:from+i})),true,config);
    return reflectOnLaterPlay([measured],letters&&{answers:answers(letters),name,atMs:sealedAt});
  };
  const same=[80,80,80,80,80],other=[20,20,20,20,20];
  assert.deepEqual(later(same),[{axis,throughMs:2004,text:'Aldric spoke readily of venture; in the Battles since, some strategic works have often been set forward, beyond home ground.'}]);
  assert.equal(later(other)[0].text,'Aldric spoke readily of venture; yet in the Battles since, the strategic works have more often risen on guarded home ground.');
  assert.match(later(other,{letters:'UUADUUUUUU'})[0].text,/spoke for guarded ground; in the Battles since/);
  for(const [label,values,options] of [['four Battles',same.slice(1)],['mixed play',[50,50,50,50,50]],['just inside the middle',Array(5).fill(64.9)],
    ['variable play',[80,80,80,20,20,80]],['mixed words',same,{letters:'UUAAUUUUUU'}],['uncertain words',same,{letters:'UUUUUUUUUU'}],
    ['words on another axis',same,{letters:'DDUUUUUUUU'}],['no inscription',same,{letters:null}],['a Battle before the sealing',same,{from:999}]])
    assert.deepEqual(later(values,options),[],label);
  // The declared part alone can never make its own confirmation: 64.5 is published above 65 but measured below it.
  const near=personalitySeries(axis,Array.from({length:5},(_,i)=>({context:'c',value:64.5,atMs:2000+i})),true,config);
  assert.ok(publishPersonality([near],answers('UUDAUUUUUU')).sliders[0].value>65);
  assert.deepEqual(reflectOnLaterPlay([near],{answers:answers('UUDAUUUUUU'),name:'Aldric',atMs:sealedAt}),[]);
  for(const on of Object.keys(LIVING_AXES))for(const letters of ['AAADAAAAAA','DDDADDDDDD'])for(const values of [same,other]){
    const [note]=later(values,{on,letters});assert.ok(note,on);
    assert.doesNotMatch(note.text,/\b(he|she|his|her|they|their|them|brave|courage|coward|won|lost|victor\w*|always|never|because)\b|\d/i);
  }
  assert.equal('playedMs' in publishPersonality([near],null).sliders[0],false,'no date leaves with the value');
  assert.deepEqual(reflectOnLaterPlay([series(axis,same)],{answers:answers('UUDAUUUUUU'),name:'Aldric',atMs:sealedAt}),[],'no dates, nothing said');
  // Each sentence against the share that a value at the very limit stands for (08 §§5, 6 and 8).
  const {leftUpTo,rightFrom}=PERSONALITY_BALANCE.presentation.laterPlay;
  const seen=(on,value)=>later(Array(5).fill(value),{on,letters:'AAADAAAAAA'})[0].text.split('Battles since, ')[1];
  const forward=value=>value/100/config.forwardShareMultiplier;
  assert.ok(forward(rightFrom)<.2);assert.match(seen('CAUTIOUS_DARING',rightFrom),/^some /,'a sixth forward is not most');
  assert.ok(1-forward(leftUpTo)>.9);assert.match(seen('CAUTIOUS_DARING',leftUpTo),/more often .* home ground/);
  const arms=value=>{let share=0;while(prosperousMilitarist(share,share,config)<value)share+=.001;return share;};
  assert.ok(arms(rightFrom)>1/3&&arms(rightFrom)<.5);assert.match(seen('PROSPEROUS_MILITARIST',rightFrom),/a good share/);
  assert.ok(arms(leftUpTo)<=.26);assert.match(seen('PROSPEROUS_MILITARIST',leftUpTo),/only a modest share/);
  // Settler and Expansionist is the plain share away from home, so both limits are a clear majority.
  assert.ok(rightFrom>50&&leftUpTo<50);assert.match(seen('SETTLER_EXPANSIONIST',rightFrom),/more often .* far from home/);
  assert.match(seen('SETTLER_EXPANSIONIST',leftUpTo),/more often .* close to home/);
});

test('the profile reads the inscription in its closing transaction, and one that fails its own check says nothing',async()=>{
  const f=await ready(),input={...f.input,env:{...f.input.env,...env,AOF_LIVING_HISTORY_PERSONALITY:'v1'}},read=[];
  f.rows.set('privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1',{version:'AOF_LIVING_HISTORY_RUNTIME_V1',project:input.env.GCLOUD_PROJECT,
    status:'APPROVED',authorizationRef:'owner-1',revision:1,configuration:config,configurationDigest:LIVING_HISTORY_BALANCE_DIGEST});
  const transaction=f.db.runTransaction;
  f.db.runTransaction=fn=>transaction(tx=>fn({...tx,get:target=>{read.push(target.path);return tx.get(target);}}));
  const without=await readMyLivingHistory(input);
  assert.ok(read.includes('chronicleInscriptions/p1'));
  f.rows.set('chronicleInscriptions/p1',{version:V3_EDITION.version,status:'COMPLETED',revision:11,answers:answers('DDDDDDDDDD')});
  assert.deepEqual(await readMyLivingHistory(input),without,'one Battle: a sealed inscription shows nowhere');
  const {call,records,db}=await context(),given=answers('DDDDDDDDDD'),full=await fill(call,V3_EDITION.ids,id=>given[id]);
  await call(completeMyFirstInscription,{expectedRevision:full.revision});
  records.set('chronicleInscriptions/p1',{...records.get('chronicleInscriptions/p1'),answers:answers('AAAAAAAAAA')});
  assert.equal(await db.runTransaction(tx=>readSealedV3(tx,db,'p1',env)),null,'altered after sealing');
});

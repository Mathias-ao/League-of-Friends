/** Silver March preview: fixture isolation, production exclusion and the pre-revelation veil. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,relative} from 'node:path';
import {data,visibleTo,retainerByKey} from './silver-march/model';

const web=new URL('..',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1');
const read=(p:string)=>readFileSync(join(web,p),'utf8');
function walk(dir:string):string[]{return readdirSync(dir).flatMap(f=>{const p=join(dir,f);return statSync(p).isDirectory()?walk(p):[p];});}

test('before the Grand Opening Personality, Reputation and Relationships are absent from the payload',()=>{
  for(const r of data.retainers){
    const v=visibleTo(r,'pre');
    assert.equal(v.revealed,false);
    assert.deepEqual(Object.keys(v).sort(),['achievements','career','gold','identities','key','name','playerId','provenance','rating','revealed','selectedIdentityId']);
    const text=JSON.stringify(v);
    for(const hidden of ['sliders','PROSPEROUS','RIVALRY','BOND','CHIVALRY','GALLANTRY','CRUELTY','HOSTILITY','stage','INCOMING','OUTGOING','progression','view','presentationOnly'])
      assert.ok(!text.includes(hidden),hidden+' leaked before revelation for '+r.name);
    // Identity portraits and accomplishments remain; they must not carry concealed data.
    assert.ok(v.identities.some(i=>i.id==='RETAINER'));
  }
});

test('after the fictional revelation only owner-relative, player-facing fields are present',()=>{
  const v=visibleTo(retainerByKey('D'),'post');
  assert.equal(v.revealed,true);
  const text=JSON.stringify(v).toLowerCase();
  for(const secret of ['upbank','careerunits','reciprocity','threshold','receipt','claimid'])assert.ok(!text.includes(secret));
  assert.ok(visibleTo(retainerByKey('A'),'post').revealed&&'presentationOnly' in visibleTo(retainerByKey('A'),'post'));
});

test('the preview is excluded from production: separate config, tests/ only, never imported by src',()=>{
  const tsconfig=JSON.parse(read('tsconfig.json'));
  assert.ok(!tsconfig.include.some((p:string)=>p.includes('tests')),'tests/ is outside the typechecked production program');
  assert.equal(JSON.parse(read('package.json')).scripts.build,'tsc -b && vite build');
  assert.ok(!/silver|tests\//i.test(read('index.html')),'the production entry does not reference the preview');
  assert.ok(!/silver/i.test(read('vite.config.ts')),'the production Vite config does not reference the preview');
  for(const file of walk(join(web,'src')).filter(f=>/\.(tsx?|css)$/.test(f))){
    const text=readFileSync(file,'utf8');
    assert.ok(!/silver-march|\.\.\/tests\/|\.\.\/\.\.\/tests\//.test(text),relative(web,file)+' must not import preview or test code');
  }
  const config=read('vite.silver-march.config.ts');
  assert.match(config,/demo-silver-march/);
  assert.ok(!/age-of-friends-staging|europe-west1|firebaseapp|--mode production/.test(config),'the preview never names a hosted project');
});

test('the harness is fixture-only: no Firebase repository, no network client, no administrative bypass',()=>{
  const files=walk(join(web,'tests/silver-march')).filter(f=>/\.tsx?$/.test(f));
  assert.ok(files.length>=2);
  for(const file of files){
    const text=readFileSync(file,'utf8');
    for(const banned of ['FirebaseLeagueRepository','firebase/','fetch(','XMLHttpRequest','httpsCallable','localStorage','sessionStorage','requireAdmin'])
      assert.ok(!text.includes(banned),relative(web,file)+' must not use '+banned);
  }
});

test('the preview holds a new, a developing and a mature book, written from visible history alone',()=>{
  type Book={chronicle:{pages:{entries:{significance:string}[]}[]}};
  const books=data.chronicles as Record<string,Book>;
  assert.equal(books.H,undefined,'the new Retainer has nothing written yet');
  const entries=(key:string)=>books[key].chronicle.pages.flatMap(page=>page.entries);
  assert.equal(entries('B').length,3);
  for(const significance of ['ORDINARY','NOTEWORTHY','DEVELOPMENT','TURNING'])
    assert.ok(entries('A').some(entry=>entry.significance===significance),significance);
  const text=JSON.stringify(books).toLowerCase();
  for(const secret of ['reciprocity','careerunits','threshold','stage','relationshipmarks','reputationmarks'])assert.ok(!text.includes(secret),secret);
});

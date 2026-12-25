/** The fresh start of EU staging knows every collection the code uses, and refuses every other project. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {globSync,readFileSync} from 'node:fs';
import test from 'node:test';
import {collections} from '../lib/domain/collections.js';
import {declarations} from '../lib/services/evidenceReader.js';
import {DELETE,KEEP,PART,RESET,STAGING,assertStaging,exportProblem} from '../scripts/fresh-start-staging.mjs';

test('every collection named in the code is sorted, and each into one place',()=>{
  const used=new Set([...Object.values(collections),...Object.values(declarations).map(row=>row.store)]);
  for(const file of globSync('src/**/*.ts',{cwd:new URL('..',import.meta.url)})){
    const code=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    for(const pattern of [/\.collection(?:Group)?\(\s*['"`](\w+)['"`]/g,/\.doc\(\s*['"`](\w+)\//g,/['"`]\/(\w+)\/?['"`]\s*\+/g,/(?:LOCKS|claims)\s*=\s*'(\w+)'/g,
      /_PATH\s*=\s*'(\w+)\//g,/(?:validation|publication|supplements|selection):'([a-z]\w+)'/g])
      for(const [,name] of code.matchAll(pattern))used.add(name);
  }
  assert.ok(used.size>70);
  const lists=[KEEP,RESET,DELETE,PART];
  assert.deepEqual([...used].filter(name=>!lists.some(list=>list.has(name))),[],'sort each new collection in fresh-start-staging.mjs');
  const roots=[...KEEP,...RESET,...DELETE];assert.equal(new Set(roots).size,roots.length);
  for(const name of ['authLinks','players','adminAudit','privatePilotApprovals','emperorFavors'])assert.ok(!DELETE.has(name),name);
});

test('it refuses every other project',()=>{
  const env={...process.env,FIRESTORE_EMULATOR_HOST:''};
  const run=(args,more={})=>spawnSync(process.execPath,[new URL('../scripts/fresh-start-staging.mjs',import.meta.url).pathname,...args],{encoding:'utf8',env:{...env,...more}});
  for(const args of [[],['--project','age-of-friends-staging'],['--project','age-of-friends-production','--list','x']])
    assert.match(run(args).stderr,/No other project is accepted/);
  assert.match(run(['--project',STAGING,'--list','x'],{FIRESTORE_EMULATOR_HOST:'127.0.0.1:1'}).stderr,/Unset it/);
  assert.match(run(['--project',STAGING,'--list','x','--approved','y']).stderr,/--export/);
  const host=process.env.FIRESTORE_EMULATOR_HOST;delete process.env.FIRESTORE_EMULATOR_HOST;
  try{assert.throws(()=>assertStaging({projectId:'demo-aof'}));assert.equal(assertStaging({projectId:STAGING}),STAGING);}
  finally{if(host)process.env.FIRESTORE_EMULATOR_HOST=host;}
});

test('only a finished, complete export that began after the list is accepted',()=>{
  const listed='2026-12-26T10:00:00.000Z',uri='gs://backup/fresh';
  const operation=(changes={},rest={})=>({done:true,...rest,metadata:{'@type':'type.googleapis.com/google.firestore.admin.v1.ExportDocumentsMetadata',
    operationState:'SUCCESSFUL',outputUriPrefix:uri,startTime:'2026-12-26T10:01:00Z',endTime:'2026-12-26T10:02:00Z',...changes}});
  const problem=(...args)=>exportProblem([operation(...args)],uri,listed);
  assert.equal(problem(),null);
  assert.match(exportProblem([],uri,listed),/No Firestore export/);
  assert.match(problem({outputUriPrefix:uri+'-2'}),/No Firestore export/);
  for(const args of [[{operationState:'PROCESSING'}],[{},{done:false}],[{},{error:{code:7}}]])assert.match(problem(...args),/not finished/);
  assert.match(problem({collectionIds:['matches']}),/whole database/);
  assert.match(problem({startTime:'2026-12-26T09:59:00Z'}),/older/);
  assert.match(problem({snapshotTime:'2026-12-26T09:59:00Z'}),/older/);
});

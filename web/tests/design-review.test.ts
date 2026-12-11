import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const read=(path:string)=>readFileSync(fileURLToPath(new URL('../'+path,import.meta.url)),'utf8');

test('design review uses separate build inputs and strips inherited environment',()=>{
  const config=read('vite.design-review.config.ts');
  assert.match(config,/envDir:false/);
  assert.match(config,/delete process\.env\[name\]/);
  assert.match(config,/demo-silver-march/);
  assert.match(config,/VITE_AOF_REPOSITORY_MODE:'preview'/);
  assert.doesNotMatch(read('vite.config.ts'),/design-review/);
  assert.doesNotMatch(read('index.html'),/design-review/);
});

test('launcher only serves the review build on loopback with a closed network policy',()=>{
  const launcher=read('../scripts/review-aof.mjs');
  assert.match(launcher,/const host = '127\.0\.0\.1'/);
  assert.match(launcher,/connect-src 'none'/);
  assert.match(launcher,/frame-src 'self'/);
  assert.match(launcher,/error\.code !== 'EADDRINUSE'/);
  assert.match(launcher,/port = await listen\(server, 0\)/);
  assert.match(launcher,/files\.get\(key\)/);
});

test('navigator uses only local fixture pages and preserves the three Chronicle entry points',()=>{
  const navigator=read('tests/design-review/main.ts');
  assert.doesNotMatch(navigator,/https?:\/\//);
  for(const key of ['H','B','A'])assert.match(navigator,new RegExp('retainer='+key+'&state=pre&chronicle=1'));
  const ceremony=read('tests/design-review/first-inscription.tsx');
  assert.match(ceremony,/new PreviewLeagueRepository\(\{firstInscription:true\}\)/);
  assert.doesNotMatch(ceremony,/FirebaseLeagueRepository|https?:\/\//);
});

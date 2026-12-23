import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {CURRENT_SEASON_POINTS_VERSION,SEASON_POINTS,approvedSeasonPointsBalance,loadSeasonPointsConfiguration,
  prepareSeasonPointsBalance,prepareSeasonPointsConfiguration} from '../lib/engines/seasonPointsBalance.js';
import {seasonScoringSnapshot,storedSeasonPoints} from '../lib/engines/seasonPoints.js';

const functions=fileURLToPath(new URL('..',import.meta.url));
const text=readFileSync(join(functions,'config/season-points.json'),'utf8');
const file=()=>JSON.parse(text);
const raw=(index=0)=>file().versions[index];

test('version 1 keeps its approved numbers and fingerprint',()=>{
  const {fingerprint,...balance}=loadSeasonPointsConfiguration().versions.AOF_SEASON_POINTS_V1;
  assert.deepEqual(balance,{version:'AOF_SEASON_POINTS_V1',warmup:{participation:1,victory:2},
    mainEvent:{participation:4,victory:{duelOrTeam:6,ffa:6,diplomaticFfaPool:6},againstEmperor:2},
    placement:{second:{minimumStarters:3,points:2},third:{minimumStarters:5,points:1}}});
  assert.equal(fingerprint,'e9074ac9f796b90827851df177e311dd57661197e0c6c275ddd57090ad05332e');
  assert.ok(Object.isFrozen(SEASON_POINTS)&&Object.isFrozen(SEASON_POINTS.AOF_SEASON_POINTS_V1.placement.second));
});

test('version 2 is current and changes only the two FFA victories',()=>{
  const {versions:{AOF_SEASON_POINTS_V1:first,AOF_SEASON_POINTS_V2:second},current}=loadSeasonPointsConfiguration();
  assert.equal(current,'AOF_SEASON_POINTS_V2');assert.equal(CURRENT_SEASON_POINTS_VERSION,current);
  const expected=structuredClone(first);
  Object.assign(expected,{version:'AOF_SEASON_POINTS_V2',fingerprint:second.fingerprint});
  Object.assign(expected.mainEvent.victory,{ffa:9,diplomaticFfaPool:9});
  assert.deepEqual(second,expected);
});

test('stored rules select their own version and unknown versions are refused',()=>{
  for(const version of Object.keys(SEASON_POINTS))assert.equal(storedSeasonPoints({modelVersion:version}),SEASON_POINTS[version]);
  for(const rules of [undefined,null,{},{matchWinPoints:6}])assert.equal(storedSeasonPoints(rules),SEASON_POINTS.AOF_SEASON_POINTS_V1);
  for(const modelVersion of ['AOF_SEASON_POINTS_V3','constructor',2])assert.throws(()=>storedSeasonPoints({modelVersion}),/Unsupported/);
});

test('every approved version must stay in the file exactly once',()=>{
  for(const [update,expected] of [
    [input=>{input.versions.shift();},/V1 must stay/],[input=>{input.versions.pop();},/V2 must stay/],
    [input=>{input.versions.push(input.versions[0]);},/unique/],[input=>{input.versions={};},/list/],
    [input=>{input.versions[0].mainEvent.victory.ffa=9;},/differ from the approved/],
    [input=>{input.current='AOF_SEASON_POINTS_V3';},/current version is not approved/],[input=>{delete input.current;},/missing/],
    [input=>{input.active=true;},/unsupported/],[input=>{input.$comment=1;},/text/],
  ]) {
    const input=file();update(input);
    assert.throws(()=>prepareSeasonPointsConfiguration(input),expected);
  }
});

test('stored scoring snapshots keep their exact fields',()=>{
  const input={diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null};
  for(const [act,matchCompletionPoints,matchWinPoints] of [['MAIN',4,6],['WARMUP',1,2]]) {
    assert.equal(JSON.stringify(seasonScoringSnapshot({act,...input,modelVersion:'AOF_SEASON_POINTS_V1'})),JSON.stringify({profileId:'AOF_SEASON_POINTS_V1',profileVersion:1,
      rules:{act,...input,modelVersion:'AOF_SEASON_POINTS_V1',matchCompletionPoints,matchWinPoints}}));
    // One amount cannot describe a victory that depends on the format, so later versions store none.
    assert.deepEqual(seasonScoringSnapshot({act,...input,modelVersion:'AOF_SEASON_POINTS_V2'}),{profileId:'AOF_SEASON_POINTS_V2',profileVersion:1,
      rules:{act,...input,modelVersion:'AOF_SEASON_POINTS_V2'}});
  }
  for(const modelVersion of [undefined,null,'AOF_SEASON_POINTS_V3'])assert.throws(()=>seasonScoringSnapshot({act:'MAIN',...input,modelVersion}),/Unsupported/);
});

test('comments and field order do not change the fingerprint',()=>{
  const input=Object.fromEntries(Object.entries(raw()).reverse());
  input.mainEvent=Object.fromEntries(Object.entries(input.mainEvent).reverse());
  input.$comment='An editorial change';
  assert.equal(approvedSeasonPointsBalance(input).fingerprint,SEASON_POINTS.AOF_SEASON_POINTS_V1.fingerprint);
});

test('missing, unsupported and invalid values fail validation',()=>{
  for(const [update,expected] of [
    [input=>{delete input.version;},/missing/],[input=>{input.version='';},/version/],
    [input=>{delete input.placement.third;},/missing/],[input=>{delete input.mainEvent.againstEmperor;},/missing/],
    [input=>{input.mainEvent.victory=6;},/object/],[input=>{delete input.mainEvent.victory.ffa;},/missing/],
    [input=>{input.warmup.bonus=1;},/unsupported/],[input=>{input.active=true;},/unsupported/],
    [input=>{input.warmup=null;},/object/],[input=>{input.placement=[];},/object/],[input=>{input.$comment=1;},/text/],
    [input=>{input.warmup.participation=0;},/whole number/],[input=>{input.mainEvent.victory.ffa='6';},/whole number/],
    [input=>{input.mainEvent.victory.diplomaticFfaPool=4.5;},/whole number/],[input=>{input.mainEvent.againstEmperor=-1;},/whole number/],
    [input=>{input.placement.second.minimumStarters=1;},/at least 2/],[input=>{input.placement.third.minimumStarters=9;},/at most 8/],
  ]) {
    const input=raw();update(input);
    assert.throws(()=>prepareSeasonPointsBalance(input),expected);
  }
  for(const input of [null,undefined,[],'AOF_SEASON_POINTS_V1'])assert.throws(()=>prepareSeasonPointsBalance(input),/object/);
});

test('unapproved versions and changed approved numbers are refused',()=>{
  const next=raw();next.version='AOF_SEASON_POINTS_V3';
  assert.throws(()=>approvedSeasonPointsBalance(next),/V3 is not approved/);
  next.version='constructor';assert.throws(()=>approvedSeasonPointsBalance(next),/version/);
  const changed=raw();changed.mainEvent.victory.ffa=7;
  assert.throws(()=>approvedSeasonPointsBalance(changed),/differ from the approved numbers/);
});

test('a bad file stops the settlement code from loading at all',()=>{
  const root=mkdtempSync(join(tmpdir(),'season-points-'));
  try {
    cpSync(join(functions,'lib/engines'),join(root,'lib/engines'),{recursive:true});
    cpSync(join(functions,'lib/domain'),join(root,'lib/domain'),{recursive:true});
    cpSync(join(functions,'package.json'),join(root,'package.json'));
    cpSync(join(functions,'config'),join(root,'config'),{recursive:true});
    symlinkSync(join(functions,'node_modules'),join(root,'node_modules'));
    const load=content=>{
      if(content===null)rmSync(join(root,'config/season-points.json'));else writeFileSync(join(root,'config/season-points.json'),content);
      return spawnSync(process.execPath,['lib/engines/rewardEngine.js'],{cwd:root,encoding:'utf8'});
    };
    const good=load(text);assert.equal(good.status,0,good.stderr);
    for(const [content,expected] of [[text.replace('"ffa": 6','"ffa": 7'),/differ from the approved/],[text.replace('"ffa": 9','"ffa": 8'),/differ from the approved/],
      [text.replaceAll('POINTS_V1','POINTS_V3'),/not approved/],['{}',/missing/],['{',/JSON/],[null,/ENOENT/]]) {
      const result=load(content);assert.notEqual(result.status,0);assert.match(result.stderr,expected);
    }
  } finally {rmSync(root,{recursive:true,force:true});}
});

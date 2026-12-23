import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {approvedPowerRatingBalance,loadPowerRatingBalance,preparePowerRatingBalance} from '../lib/engines/powerRatingBalance.js';
import {DEFAULT_POWER_RATING_CONFIG} from '../lib/engines/powerRatingEngine.js';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';

const functions=fileURLToPath(new URL('..',import.meta.url));
const text=readFileSync(join(functions,'config/power-rating.json'),'utf8');
const raw=()=>JSON.parse(text);

test('the rating configuration keeps the exact contents that stored generations are bound to',()=>{
  const expected={baseRating:1000,provisionalMatchCount:5,provisionalK:48,establishedK:24,ratingScale:400,
    teamSizeBonus:200,minimumRating:null,rounding:'NEAREST_INTEGER',ffaMode:'WINNER_VS_FIELD_ZERO_SUM'};
  assert.deepEqual(DEFAULT_POWER_RATING_CONFIG,expected);
  assert.equal(bindingDigest(DEFAULT_POWER_RATING_CONFIG),bindingDigest(expected));
  assert.ok(Object.isFrozen(DEFAULT_POWER_RATING_CONFIG));
  assert.equal(loadPowerRatingBalance().version,'AOF_POWER_RATING_V1');
});

test('comments and field order do not change the fingerprint',()=>{
  const input=Object.fromEntries(Object.entries(raw()).reverse());
  input.$comment='An editorial change';
  assert.equal(approvedPowerRatingBalance(input).fingerprint,loadPowerRatingBalance().fingerprint);
});

test('missing, unsupported and invalid values fail validation',()=>{
  for(const field of Object.keys(raw()).filter(field=>field!=='$comment')) {
    const input=raw();delete input[field];
    assert.throws(()=>preparePowerRatingBalance(input),/missing/,field);
  }
  for(const [update,expected] of [
    [input=>{input.ffaMode='WINNER_VS_FIELD_ZERO_SUM';},/unsupported/],[input=>{input.active=true;},/unsupported/],
    [input=>{input.version='';},/version/],[input=>{input.$comment=1;},/text/],
    [input=>{input.baseRating='1000';},/baseRating/],[input=>{input.baseRating=-1;},/baseRating/],
    [input=>{input.provisionalMatchCount=2.5;},/provisionalMatchCount/],[input=>{input.provisionalK=null;},/provisionalK/],
    [input=>{input.establishedK=501;},/establishedK/],[input=>{input.ratingScale=0;},/ratingScale/],
    [input=>{input.teamSizeBonus=2001;},/teamSizeBonus/],[input=>{input.minimumRating='none';},/minimumRating/],
  ]) {
    const input=raw();update(input);
    assert.throws(()=>preparePowerRatingBalance(input),expected);
  }
  for(const input of [null,undefined,[],'AOF_POWER_RATING_V1'])assert.throws(()=>preparePowerRatingBalance(input),/object/);
});

test('unapproved versions and changed numbers are refused',()=>{
  assert.throws(()=>approvedPowerRatingBalance({...raw(),version:'AOF_POWER_RATING_V2'}),/V2 is not approved/);
  for(const field of ['baseRating','provisionalMatchCount','provisionalK','establishedK','ratingScale','teamSizeBonus'])
    assert.throws(()=>approvedPowerRatingBalance({...raw(),[field]:raw()[field]+1}),/differs from the approved numbers/,field);
  assert.throws(()=>approvedPowerRatingBalance({...raw(),minimumRating:0}),/differs from the approved numbers/);
});

test('a bad file stops rating and matchmaking code from loading at all',()=>{
  const root=mkdtempSync(join(tmpdir(),'power-rating-'));
  try {
    for(const path of ['lib/engines','lib/domain','config','package.json'])cpSync(join(functions,path),join(root,path),{recursive:true});
    symlinkSync(join(functions,'node_modules'),join(root,'node_modules'));
    const load=(content,module)=>{
      if(content===null)rmSync(join(root,'config/power-rating.json'));else writeFileSync(join(root,'config/power-rating.json'),content);
      return spawnSync(process.execPath,['lib/engines/'+module],{cwd:root,encoding:'utf8'});
    };
    for(const module of ['powerRatingEngine.js','matchPlanner.js']) {
      const good=load(text,module);assert.equal(good.status,0,good.stderr);
    }
    for(const [content,expected] of [[text.replace('400','401'),/differs from the approved/],['{}',/missing/],['{',/JSON/],[null,/ENOENT/]]) {
      const result=load(content,'matchPlanner.js');assert.notEqual(result.status,0);assert.match(result.stderr,expected);
    }
  } finally {rmSync(root,{recursive:true,force:true});}
});

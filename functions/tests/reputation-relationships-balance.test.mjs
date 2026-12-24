import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {approvedSocialEventCalibration,loadSocialEventCalibration,prepareSocialEventCalibration} from '../lib/integration/socialEventCalibration.js';
import {SOCIAL_V1_SEMANTICS,SOCIAL_V1_SEMANTICS_SHA256} from '../lib/integration/socialV1Semantics.js';

const functions=fileURLToPath(new URL('..',import.meta.url));
const text=readFileSync(join(functions,'config/reputation-relationships.json'),'utf8');
const raw=()=>JSON.parse(text);

test('the file reproduces the calibration that the existing approval pins',()=>{
  const calibration=loadSocialEventCalibration();
  assert.equal(bindingDigest(calibration),'7e29902d5126e90a78650d65b1d3a37b68cf0134d791fee02d046911f46a490d');
  assert.equal(bindingDigest({...SOCIAL_V1_SEMANTICS,calibration}),SOCIAL_V1_SEMANTICS_SHA256);
  assert.equal(SOCIAL_V1_SEMANTICS_SHA256,'7185ec72dc81dfd3fca77b8b03e6eb4f7a674de581435e1f1547030f0a3c5ca0');
  assert.ok(Object.isFrozen(calibration.rules.R1.bands)&&Object.isFrozen(calibration.stages.RELATIONSHIP.BOND.up));
});

test('comments and field order change nothing',()=>{
  const input=Object.fromEntries(Object.entries(raw()).reverse());
  input.grades=Object.fromEntries(Object.entries(input.grades).reverse());
  input.$comment='An editorial change';
  assert.equal(JSON.stringify(approvedSocialEventCalibration(input)),JSON.stringify(loadSocialEventCalibration()));
});

test('every single number is pinned',()=>{
  let changed=0;
  const walk=(node,input)=>{for(const [key,value] of Object.entries(node)){
    if(typeof value==='number'){
      node[key]=value+1;changed++;
      assert.throws(()=>approvedSocialEventCalibration(input),undefined,key);
      node[key]=value;
    }else if(value&&typeof value==='object')walk(value,input);
  }};
  const input=raw();walk(input,input);
  assert.ok(changed>90,String(changed));
  assert.doesNotThrow(()=>approvedSocialEventCalibration(input));
});

test('missing, unsupported and invalid values fail validation',()=>{
  for(const [update,expected] of [
    [input=>{delete input.version;},/missing/],[input=>{input.version='AOF_LIVING_HISTORY_SOCIAL_CALIBRATION_V2';},/not approved/],
    [input=>{input.status='APPROVED';},/unsupported/],[input=>{input.$comment=1;},/text/],
    [input=>{delete input.stages.REPUTATION.CRUELTY;},/missing/],[input=>{delete input.stages.RELATIONSHIP.BOND.reciprocity['4'];},/missing/],
    [input=>{input.stages.REPUTATION.CRUELTY.up=[];},/positive/],[input=>{input.stages.REPUTATION.CRUELTY.up[0]='4';},/positive/],
    [input=>{input.stages.RELATIONSHIP.RIVALRY.down.pop();},/CALIBRATION_RIVALRY/],
    [input=>{input.budgets.relationshipEvent.BOND.WEAKEN=-1;},/negative/],[input=>{input.budgets.reputationEvent.CHIVALRY=0;},/positive/],
    [input=>{delete input.grades.H2;},/Grades H2/],[input=>{delete input.grades.R1['0.5'];},/missing/],
    [input=>{input.grades.X9={'1':1};},/X9/],[input=>{input.grades.R3['1']=1;},/unsupported/],[input=>{input.grades=null;},/object/],
    [input=>{input.grades.G1['2']=null;},/positive/],[input=>{input.treachery.maximumStage=6;},/TREACHERY/],
  ]) {
    const input=raw();update(input);
    assert.throws(()=>prepareSocialEventCalibration(input),expected);
  }
  for(const input of [null,undefined,[],'x'])assert.throws(()=>prepareSocialEventCalibration(input),/object/);
});

test('a bad file stops the social history code from loading, and the approval pin stands on its own',()=>{
  const root=mkdtempSync(join(tmpdir(),'reputation-relationships-'));
  try {
    for(const path of ['lib','config','package.json'])cpSync(join(functions,path),join(root,path),{recursive:true});
    symlinkSync(join(functions,'node_modules'),join(root,'node_modules'));
    const file=join(root,'config/reputation-relationships.json');
    const load=module=>spawnSync(process.execPath,['lib/integration/'+module],{cwd:root,encoding:'utf8'});
    const good=load('socialEventProgression.js');assert.equal(good.status,0,good.stderr);
    const changed=text.replace('"consumptionUnits": 2','"consumptionUnits": 1');
    for(const [content,expected] of [[changed,/differ from the numbers in use/],['{}',/missing/],['{',/JSON/],[null,/ENOENT/]]) {
      if(content===null)rmSync(file);else writeFileSync(file,content);
      const result=load('socialEventProgression.js');assert.notEqual(result.status,0);assert.match(result.stderr,expected);
    }
    // Even with the file's own fingerprint updated, the numbers the owner approved are still required.
    const module=join(root,'lib/integration/socialEventCalibration.js'),pin=bindingDigest(prepareSocialEventCalibration(JSON.parse(changed)));
    writeFileSync(file,changed);
    writeFileSync(module,readFileSync(module,'utf8').replace(bindingDigest(loadSocialEventCalibration()),pin));
    const result=load('euTestSocialPolicy.js');assert.notEqual(result.status,0);assert.match(result.stderr,/SOCIAL_V1_SEMANTICS_INTEGRITY/);
  } finally {rmSync(root,{recursive:true,force:true});}
});

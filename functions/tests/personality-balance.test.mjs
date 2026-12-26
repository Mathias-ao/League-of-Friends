import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LIVING_HISTORY_BALANCE,LIVING_HISTORY_BALANCE_DIGEST,PERSONALITY_BALANCE,approvedPersonalityBalance,
  preparePersonalityBalance} from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {identitySeries,measured,personalitySeries} from '../lib/engines/personalityV1/livingHistoryMeasures.js';
import {PRACTICAL_POLICY_SHA256} from '../lib/engines/personalityV1/practicalPolicyResource.js';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {AUTOMATIC_PROGRESSION_SHA256} from '../lib/integration/automaticProgressionAuthority.js';
import {loadLivingHistoryRuntime} from '../lib/queries/getMyLivingHistory.js';

const functions=fileURLToPath(new URL('..',import.meta.url));
const text=readFileSync(join(functions,'config/personality.json'),'utf8');
const raw=()=>JSON.parse(text);

test('the file holds exactly the approved numbers and changes no pin',()=>{
  assert.equal(PERSONALITY_BALANCE.version,'AOF_PERSONALITY_V4');
  assert.equal(LIVING_HISTORY_BALANCE_DIGEST,'f11cded08f577a5a385b9055c5087b27b925a54c407d9a8e0fed3fc0a2c04a90');
  assert.equal(AUTOMATIC_PROGRESSION_SHA256,'a5925a24f815e9eac92087b2cb32bfbc630a49a2c9380e56bde61232b9916a7d');
  assert.equal(PRACTICAL_POLICY_SHA256,'7ec5d2dce94eb6e04e0a5f3a1130b54fc0b890489ffa7bb652996e136e32083c');
  assert.deepEqual(LIVING_HISTORY_BALANCE,raw().configuration);
  assert.ok(Object.isFrozen(PERSONALITY_BALANCE.bands.tendency)&&Object.isFrozen(LIVING_HISTORY_BALANCE.economy[0]));
});

test('the approval record, not the file, decides the configuration players get',async()=>{
  const env={AOF_LIVING_HISTORY_PERSONALITY:'v1',GCLOUD_PROJECT:'demo-aof',FUNCTIONS_EMULATOR:'true'};
  const load=record=>loadLivingHistoryRuntime({env,db:{doc:()=>({get:async()=>({data:()=>record})})}});
  const configuration={...raw().configuration,minimumEconomicPlacements:7};
  const record={version:'AOF_LIVING_HISTORY_RUNTIME_V1',project:'demo-aof',status:'APPROVED',authorizationRef:'owner-1',revision:1,
    configuration,configurationDigest:bindingDigest(configuration)};
  assert.equal((await load(record)).config.minimumEconomicPlacements,7);
  // Numbers from the file under a record that approved others stay unavailable.
  await assert.rejects(load({...record,configuration:raw().configuration}),/unavailable/);
  await assert.rejects(load(undefined),/unavailable/);
});

test('every band keeps its exact limits',()=>{
  const series=(count,value)=>personalitySeries('CAUTIOUS_DARING',Array.from({length:count},()=>({context:'c',value})),true,LIVING_HISTORY_BALANCE);
  assert.deepEqual([1,2,4,5,11,12,24,25].map(count=>series(count,50).maturity),
    ['DEVELOPING','EARLY_TENDENCY','EARLY_TENDENCY','EMERGING','EMERGING','ESTABLISHED','ESTABLISHED','MATURE']);
  assert.deepEqual([19.9,20,39.9,40,60,60.1,80,80.1].map(value=>series(3,value).tendency),
    ['STRONG_LEFT','LEANING_LEFT','LEANING_LEFT','MIXED','MIXED','LEANING_RIGHT','LEANING_RIGHT','STRONG_RIGHT']);
  const variable=count=>personalitySeries('CAUTIOUS_DARING',Array.from({length:count},(_,i)=>({context:'c',value:i%2*100})),true,LIVING_HISTORY_BALANCE).variable;
  assert.deepEqual([4,5].map(variable),[false,true]);
  const affinity=mark=>identitySeries('CAVALRY',[mark,mark,mark].map(measured),LIVING_HISTORY_BALANCE).affinityBand;
  assert.deepEqual([.124,.125,.374,.375,.624,.625].map(affinity),['DORMANT','OCCASIONAL','OCCASIONAL','PRACTISED','PRACTISED','FAVOURED']);
});

test('three comparable Battles and the declared part are release settings: the approval record needs neither',()=>{
  const {minimumComparableBattles,declaredPrior}=PERSONALITY_BALANCE.presentation;
  assert.deepEqual([minimumComparableBattles,declaredPrior.anchors,declaredPrior.largestWeight,declaredPrior.goneFromBattles,declaredPrior.reversed],
    [3,[10,35,65,90],.1,10,['Q4']]);
  assert.equal('presentation' in LIVING_HISTORY_BALANCE,false);
  for(const update of [p=>{p.minimumComparableBattles=2;},p=>{p.declaredPrior.largestWeight=.11;},p=>{p.declaredPrior.goneFromBattles=3;},
    p=>{p.declaredPrior.anchors=[35,10,65,90];},p=>{p.declaredPrior.axes.CAUTIOUS_DARING=['Q1','Q4'];},p=>{p.declaredPrior.axes.CAUTIOUS_DARING=['Q3','Q9'];},
    p=>{p.declaredPrior.reversed=['Q9'];},p=>{p.declaredPrior.inscription='AOF_FIRST_INSCRIPTION_V2';},p=>{p.laterPlay.fromBattles=4;},p=>{p.laterPlay.leftUpTo=50;},p=>{p.laterPlay.rightFrom=50;},p=>{delete p.declaredPrior;}]){
    const input=raw();update(input.presentation);assert.throws(()=>preparePersonalityBalance(input),/presentation/);
  }
});

test('missing, unsupported and invalid values fail validation',()=>{
  for(const [update,expected] of [
    [input=>{delete input.bands;},/missing/],[input=>{input.active=true;},/unsupported/],[input=>{input.version='';},/version/],
    [input=>{input.$comment=1;},/text/],[input=>{delete input.configuration.military.SIEGE;},/BALANCE_INVALID/],
    [input=>{input.configuration.careerWeight=2;},/BALANCE_INVALID/],[input=>{delete input.bands.affinity.favouredFrom;},/missing/],
    [input=>{input.bands.tendency.mixedUpTo=30;},/increase/],[input=>{input.bands.maturity.matureFrom=25.5;},/increase/],
    [input=>{input.bands.affinity.favouredFrom=101;},/increase/],[input=>{input.bands.variableFromBattles=0;},/whole number/],
    [input=>{input.minimumObservedMinutes.prosperousMilitarist=19;},/measured 20 and 30/],[input=>{input.minimumObservedMinutes.economy=29;},/measured 20 and 30/],
  ]) {
    const input=raw();update(input);
    assert.throws(()=>preparePersonalityBalance(input),expected);
  }
  for(const input of [null,[],'AOF_PERSONALITY_V2'])assert.throws(()=>preparePersonalityBalance(input),/object/);
});

test('comments and field order keep the approval; any other change is refused',()=>{
  const reordered=Object.fromEntries(Object.entries(raw()).reverse());reordered.$comment='An editorial change';
  assert.equal(approvedPersonalityBalance(reordered).fingerprint,PERSONALITY_BALANCE.fingerprint);
  for(const update of [input=>{input.configuration.tierMarks[0]=4;},input=>{input.bands.tendency.mixedUpTo=61;},input=>{input.minimumObservedMinutes.economy=31;}]){
    const input=raw();update(input);assert.throws(()=>approvedPersonalityBalance(input),/differs from the approved numbers/);
  }
  assert.throws(()=>approvedPersonalityBalance({...raw(),version:'AOF_PERSONALITY_V5'}),/V5 is not approved/);
});

test('a bad file stops the Personality code from loading',()=>{
  const root=mkdtempSync(join(tmpdir(),'personality-balance-'));
  try {
    for(const name of ['lib','config','package.json'])cpSync(join(functions,name),join(root,name),{recursive:true});
    symlinkSync(join(functions,'node_modules'),join(root,'node_modules'));
    const load=content=>{
      if(content===null)rmSync(join(root,'config/personality.json'));else writeFileSync(join(root,'config/personality.json'),content);
      return spawnSync(process.execPath,['lib/engines/personalityV1/livingHistoryMeasures.js'],{cwd:root,encoding:'utf8'});
    };
    const good=load(text);assert.equal(good.status,0,good.stderr);
    for(const [content,expected] of [[text.replace('"mixedUpTo": 60','"mixedUpTo": 61'),/differs from the approved/],['{}',/missing/],['{',/JSON/],[null,/ENOENT/]]) {
      const result=load(content);assert.notEqual(result.status,0);assert.match(result.stderr,expected);
    }
  } finally {rmSync(root,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {listedProcessors} from '../lib/integration/approvedProcessors.js';
import {declaredFunctions,INVOKER,invokerProblems,parseServices,parseSettings,plainValue,processorProblems,readPolicies,triggeredServices,verifyRelease,WORKER} from '../scripts/verify-release-settings.mjs';

const sha='a'.repeat(40);
const settings=parseSettings(`# prepared\nAOF_DEPLOY_GIT_SHA=${sha}\nAOF_NATIVE_REPLAY_PROCESSOR_REVISION=${'b'.repeat(64)}\n`+
  'AOF_NATIVE_PLAYER_UPLOAD=recorded-events-v1\nAOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST=\n');
const declared=declaredFunctions(await import('../lib/index.js'));
function service(name,env){
  const revision=name+'-00001-abc';
  return {metadata:{name,generation:2},spec:{template:{spec:{containers:[{env}]}}},
    status:{observedGeneration:2,latestReadyRevisionName:revision,latestCreatedRevisionName:revision,conditions:[{type:'Ready',status:'True'}],
      traffic:[{revisionName:revision,percent:100}]}};
}
const plain=()=>Object.entries(settings).map(([name,value])=>value?{name,value}:{name});
const release=()=>[service(WORKER,[{name:'AOF_DEPLOY_GIT_SHA',value:sha}]),...declared.map(({name,secrets})=>
  service(name.toLowerCase(),[...plain(),...secrets.map(key=>({name:key,valueFrom:{secretKeyRef:{name:key,key:'1'}}}))]))];
const check=change=>{
  const services=release();
  change?.(new Map(services.map(s=>[s.metadata.name,s])),services);
  return verifyRelease({settings,declared,services});
};
const env=(live,name)=>live.get(name).spec.template.spec.containers[0].env;

test('a complete release is verified',()=>{
  assert.ok(declared.length>100);
  assert.deepEqual(check(),[]);
});

test('restoring the upload setting on uploadReplay alone is refused',()=>{
  const problems=check(live=>{env(live,'processrecordingupload').find(e=>e.name==='AOF_NATIVE_PLAYER_UPLOAD').value='paused';});
  assert.deepEqual(problems,['processRecordingUpload: AOF_NATIVE_PLAYER_UPLOAD differs']);
});

test('a missing setting on any single Function is found without a list of consumers',()=>{
  const services=release(),live=new Map(services.map(s=>[s.metadata.name,s]));
  for(const {name} of declared)for(const key of Object.keys(settings)){
    const container=live.get(name.toLowerCase()).spec.template.spec.containers[0],kept=container.env;
    container.env=kept.filter(e=>e.name!==key);
    assert.deepEqual(verifyRelease({settings,declared,services}),[`${name}: ${key} is missing`]);
    container.env=kept;
  }
});

test('missing, extra, stale or partly served services and unbound secrets are refused',()=>{
  const upload='uploadreplay',secret=declared.find(f=>f.name==='uploadReplay').secrets[0];
  assert.ok(secret);
  const cases=[
    [(live,services)=>services.splice(services.indexOf(live.get(upload)),1),/^uploadReplay: not deployed/],
    [(live,services)=>services.push(service('leftover',[])),/^leftover: deployed but not part/],
    [live=>{live.get(upload).status.latestCreatedRevisionName='newer';},/^uploadReplay: the latest revision is not ready/],
    [live=>{live.get(upload).status.observedGeneration=1;},/^uploadReplay: the latest change is not yet serving/],
    [live=>{live.get(WORKER).status.observedGeneration=1;},/^aof-replay-worker-eu: the latest change is not yet serving/],
    [live=>{live.get(upload).status.traffic[0].percent=50;},/^uploadReplay: the latest revision does not serve 100%/],
    [live=>{live.get(upload).status.traffic[0].revisionName='older';},/^uploadReplay: the latest revision does not serve 100%/],
    [live=>{env(live,upload).push({name:'AOF_UNPREPARED',value:'private-value'});},/AOF_UNPREPARED is not in the prepared settings/],
    [live=>{const list=env(live,upload);list.splice(list.findIndex(e=>e.name===secret),1);},/^uploadReplay: secret .* is not bound/],
    [live=>{env(live,WORKER)[0].value='c'.repeat(40);},/^aof-replay-worker-eu: wrong AOF_DEPLOY_GIT_SHA/],
    [(live,services)=>services.splice(services.indexOf(live.get(WORKER)),1),/^aof-replay-worker-eu: missing/],
  ];
  for(const [change,expected] of cases){
    const problems=check(change);
    assert.equal(problems.length,1,String(expected));
    assert.match(problems[0],expected);
    assert.doesNotMatch(problems[0],/private-value/);
  }
  assert.ok(verifyRelease({settings,declared:[],services:release()}).length);
});

test('an unreadable service list never reveals its contents',()=>{
  const text=JSON.stringify(release()).replaceAll('recorded-events-v1','private-value');
  assert.equal(parseServices(text).length,declared.length+1);
  for(const broken of [text.slice(0,-1),text.slice(0,text.indexOf('private-value')+9),'private-value','['+text,'{"private-value":1}','["private-value"]','[null]',''])
    assert.throws(()=>parseServices(broken),error=>error.message==='Unreadable service list.'&&!error.cause);
});

test('an incomplete or ambiguous settings file is refused',()=>{
  assert.throws(()=>parseSettings('AOF_NATIVE_PLAYER_UPLOAD=recorded-events-v1'),/does not pin AOF_DEPLOY_GIT_SHA/);
  assert.throws(()=>parseSettings(`AOF_DEPLOY_GIT_SHA=${sha}`),/does not pin AOF_NATIVE_REPLAY_PROCESSOR_REVISION/);
  assert.throws(()=>parseSettings('A=1\nA=2'),/Duplicate setting A/);
  for(const line of ['not a setting','private value=1'])assert.throws(()=>parseSettings(line),{message:'Unreadable settings line.'});
});

test('a release is not finished until its processor is on the approved list',()=>{
  const processor=settings.AOF_NATIVE_REPLAY_PROCESSOR_REVISION,approvalRef='https://github.com/Mathias-ao/League-of-Friends/issues/269#issuecomment-5';
  const list=(...revisions)=>plainValue({mapValue:{fields:{version:{stringValue:'AOF_APPROVED_PROCESSORS_1'},status:{stringValue:'APPROVED'},
    project:{stringValue:'age-of-friends-staging-eu'},processors:{arrayValue:{values:revisions.map(value=>
      ({mapValue:{fields:{processorRevision:{stringValue:value},approvalRef:{stringValue:approvalRef}}}}))}}}}});
  const problems=record=>processorProblems(record,processor,listedProcessors);
  assert.deepEqual(problems(list('c'.repeat(64),processor)),[]);
  assert.match(problems(list('c'.repeat(64)))[0],/not on the approved list/);
  assert.match(problems(list(processor,'typo'))[0],/invalid or repeated/);
  assert.match(problems(null)[0],/missing/);
  assert.match(problems({...list(processor),status:'DRAFT'})[0],/not a valid approval/);
});

test('an event or scheduled Function that its trigger may not start is refused',()=>{
  const names=triggeredServices(declared,release());
  for(const name of ['buildStoredPage','scheduleEventWarmups','processRecordingUpload'])assert.ok(names.includes(name),name);
  assert.ok(!names.includes('uploadReplay'));
  const grant=()=>({bindings:[{role:'roles/run.invoker',members:[INVOKER]}]});
  const check=(target,policy)=>invokerProblems(names,{...Object.fromEntries(names.map(name=>[name.toLowerCase(),grant()])),[target.toLowerCase()]:policy});
  for(const target of ['buildStoredPage','scheduleEventWarmups']){
    assert.deepEqual(check(target,grant()),[]);
    for(const policy of [{etag:'ACAB'},{bindings:[]},{bindings:[{role:'roles/run.viewer',members:[INVOKER]}]},
      {bindings:[{role:'roles/run.invoker',members:['serviceAccount:other@example.com']}]},
      {bindings:[{...grant().bindings[0],condition:{expression:'false'}}]}]){
      const problems=check(target,policy);
      assert.equal(problems.length,1);
      assert.ok(problems[0].startsWith(target+': its trigger may not start it'));
    }
    assert.deepEqual(check(target,undefined),[target+': its permissions could not be read']);
  }
  assert.equal(invokerProblems(names,null).length,names.length);
});

test('a triggered Function that is not deployed is reported once, as not deployed',()=>{
  const services=release().filter(s=>s.metadata.name!=='buildstoredpage');
  assert.ok(!triggeredServices(declared,services).includes('buildStoredPage'));
  assert.deepEqual(verifyRelease({settings,declared,services}),['buildStoredPage: not deployed']);
});

test('permissions are read a few at a time, and a failed read is a problem',async()=>{
  let running=0,most=0;
  const names=Array.from({length:20},(_,i)=>'fn'+i);
  const policies=await readPolicies(names,async id=>{
    most=Math.max(most,++running);
    await new Promise(resolve=>setTimeout(resolve,1));
    running--;
    if(id==='fn7')throw Error('refused');
    return {bindings:[{role:'roles/run.invoker',members:[INVOKER]}]};
  },4);
  assert.equal(most,4);
  assert.deepEqual(invokerProblems(names,policies),['fn7: its permissions could not be read']);
});

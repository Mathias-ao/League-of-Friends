#!/usr/bin/env node
/**
 * Read-only release gate: every live Function must carry the complete prepared settings.
 *
 * A release once restored a setting on `uploadReplay` while `processRecordingUpload`, which reads the same setting,
 * stayed paused. So this compares every Function with every setting instead of relying on a list of consumers.
 *
 *   npm run build
 *   node scripts/verify-release-settings.mjs <settings file> [services.json processors.json policies.json]
 *
 * It also checks that the owner's list of approved processors names this release's processor. Without that, new Games stay
 * Pending and hide the standing of their players.
 *
 * And it checks that every Function started by an event or a schedule may be started by its trigger. Firebase does not grant
 * that to a new Function: a release once passed while every call of its 11 new event Functions was refused.
 *
 * Without the saved files it reads the live services, permissions and the list through gcloud. policies.json holds the IAM
 * policy of each such service under its Cloud Run name. It writes nothing and never prints setting values.
 * Exit code 0 means verified. Anything else means the release is not finished.
 */
import {exec,execSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';

export const PROJECT='age-of-friends-staging-eu';
export const REGION='europe-west1';
export const WORKER='aof-replay-worker-eu';
/** The account that Eventarc and Cloud Scheduler use to start Functions. */
export const INVOKER=`serviceAccount:aof-functions-eu@${PROJECT}.iam.gserviceaccount.com`;
const SHA='AOF_DEPLOY_GIT_SHA',PROCESSOR='AOF_NATIVE_REPLAY_PROCESSOR_REVISION';

export function parseSettings(text){
  const settings={};
  for(const line of text.split(/\r?\n/)){
    if(!line.trim()||line.trim().startsWith('#'))continue;
    const at=line.indexOf('=');
    if(at<1)throw Error('Unreadable settings line.');
    const key=line.slice(0,at).trim();
    if(!/^[A-Z][A-Z0-9_]*$/.test(key))throw Error('Unreadable settings line.');
    if(key in settings)throw Error('Duplicate setting '+key+'.');
    settings[key]=line.slice(at+1).trim().replace(/^(["'])(.*)\1$/,'$2');
  }
  if(!/^[0-9a-f]{40}$/.test(settings[SHA]??''))throw Error('The settings file does not pin '+SHA+'.');
  if(!/^[0-9a-f]{64}$/.test(settings[PROCESSOR]??''))throw Error('The settings file does not pin '+PROCESSOR+'.');
  return settings;
}

/** Function names, required secrets and whether an event or a schedule starts them, from the built exports. */
export function declaredFunctions(exports){
  return Object.entries(exports).filter(([,value])=>value?.__endpoint).map(([name,value])=>({name,
    secrets:(value.__endpoint.secretEnvironmentVariables??[]).map(secret=>secret.key),
    triggered:!!(value.__endpoint.eventTrigger||value.__endpoint.scheduleTrigger)}));
}

const environment=service=>new Map((service.spec?.template?.spec?.containers?.[0]?.env??[]).map(entry=>[entry.name,entry]));
function servingProblems(name,service){
  const status=service.status??{},ready=status.latestReadyRevisionName,problems=[];
  // Until these match, the status still describes the revision before the latest change to the settings.
  if(!service.metadata.generation||status.observedGeneration!==service.metadata.generation)
    problems.push(name+': the latest change is not yet serving');
  if(!status.conditions?.some(c=>c.type==='Ready'&&c.status==='True')||!ready||ready!==status.latestCreatedRevisionName)
    problems.push(name+': the latest revision is not ready');
  const traffic=(status.traffic??[]).filter(t=>t.percent>0);
  if(traffic.length!==1||traffic[0].percent!==100||traffic[0].revisionName!==ready)
    problems.push(name+': the latest revision does not serve 100% of traffic');
  return problems;
}

/** A parser error quotes its input, which holds every setting value. */
export function parseServices(text){
  let services;
  try{services=JSON.parse(text);}catch{throw Error('Unreadable service list.');}
  if(!Array.isArray(services)||!services.every(service=>typeof service?.metadata?.name==='string'))throw Error('Unreadable service list.');
  return services;
}

export function verifyRelease({settings,declared,services}){
  const live=new Map(services.map(service=>[service.metadata.name,service])),problems=[];
  if(!declared.length)problems.push('No built Functions found');
  const worker=live.get(WORKER);
  if(!worker)problems.push(WORKER+': missing');
  else {
    problems.push(...servingProblems(WORKER,worker));
    if(environment(worker).get(SHA)?.value!==settings[SHA])problems.push(WORKER+': wrong '+SHA);
  }
  const expected=new Set([WORKER]);
  for(const {name,secrets} of declared){
    const id=name.toLowerCase(),service=live.get(id);
    expected.add(id);
    if(!service){problems.push(name+': not deployed');continue;}
    problems.push(...servingProblems(name,service));
    const env=environment(service);
    for(const [key,value] of Object.entries(settings)){
      // Cloud Run omits the value of an empty setting.
      const entry=env.get(key);
      if(!entry||entry.valueFrom||(entry.value??'')!==value)problems.push(name+': '+key+(entry?' differs':' is missing'));
    }
    for(const key of env.keys())if(key.startsWith('AOF_')&&!(key in settings))problems.push(name+': '+key+' is not in the prepared settings');
    for(const key of secrets)if(!env.get(key)?.valueFrom?.secretKeyRef)problems.push(name+': secret '+key+' is not bound');
  }
  for(const name of live.keys())if(!expected.has(name))problems.push(name+': deployed but not part of this release');
  return problems;
}

/** Triggered Functions that are live. verifyRelease reports the ones that are not. */
export function triggeredServices(declared,services){
  const live=new Set(services.map(service=>service.metadata.name));
  return declared.filter(({name,triggered})=>triggered&&live.has(name.toLowerCase())).map(({name})=>name);
}
/** `policies` maps a Cloud Run name to its IAM policy. Without one, the permission counts as unknown, never as present. */
export function invokerProblems(names,policies){
  return names.flatMap(name=>{
    const policy=policies?.[name.toLowerCase()];
    if(!policy||typeof policy!=='object')return [name+': its permissions could not be read'];
    // A conditional grant may not apply to the trigger's call.
    const granted=(policy.bindings??[]).some(b=>b.role==='roles/run.invoker'&&!b.condition&&b.members?.includes(INVOKER));
    return granted?[]:[name+': its trigger may not start it (roles/run.invoker is missing for '+INVOKER+')'];
  });
}
/** Reads several policies at a time, because each gcloud call takes seconds. A failed read leaves its policy out. */
export async function readPolicies(names,read=livePolicy,parallel=8){
  const policies={},waiting=names.map(name=>name.toLowerCase());
  await Promise.all(Array.from({length:parallel},async()=>{
    for(let id;(id=waiting.shift());)try{policies[id]=await read(id);}catch{/* reported by invokerProblems */}
  }));
  return policies;
}
async function livePolicy(id){
  const {stdout}=await promisify(exec)(`gcloud run services get-iam-policy ${id} --project ${PROJECT} --region ${REGION} --format=json`);
  return JSON.parse(stdout);
}
function savedPolicies(file){
  // As in parseServices: the wrong file may hold setting values.
  try{return JSON.parse(readFileSync(file,'utf8'));}catch{throw Error('Unreadable permissions file.');}
}

/** The part of Firestore's REST form that the list uses. */
export function plainValue(value){
  if(value?.mapValue)return Object.fromEntries(Object.entries(value.mapValue.fields??{}).map(([key,v])=>[key,plainValue(v)]));
  if(value?.arrayValue)return (value.arrayValue.values??[]).map(plainValue);
  return value?.stringValue;
}
export function processorProblems(record,processor,listedProcessors){
  const listed=record===null?null:listedProcessors(record);
  if(!listed)return ['The list of approved processors is '+(record===null?'missing':'not a valid approval record')];
  return [...(listed.has(processor)?[]:['This release’s processor is not on the approved list']),
    ...(listed.size===record.processors.length?[]:['The approved list has an entry that is invalid or repeated'])];
}
async function liveProcessors(path){
  const token=execSync('gcloud auth print-access-token',{encoding:'utf8'}).trim();
  const response=await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${path}`,
    {headers:{authorization:'Bearer '+token}});
  if(response.status===404)return null;
  if(!response.ok)throw Error('The list of approved processors could not be read ('+response.status+').');
  return plainValue({mapValue:{fields:(await response.json()).fields}});
}

async function main([settingsFile,servicesFile,processorsFile,policiesFile]){
  if(!settingsFile||!!servicesFile!==!!policiesFile)
    throw Error('Usage: verify-release-settings.mjs <settings file> [services.json processors.json policies.json]');
  const settings=parseSettings(readFileSync(settingsFile,'utf8'));
  const raw=servicesFile?readFileSync(servicesFile,'utf8'):
    execSync(`gcloud run services list --project ${PROJECT} --region ${REGION} --format=json`,{encoding:'utf8',maxBuffer:1<<28});
  const declared=declaredFunctions(await import('../lib/index.js'));
  const {APPROVED_PROCESSORS_PATH,listedProcessors}=await import('../lib/integration/approvedProcessors.js');
  const record=processorsFile?JSON.parse(readFileSync(processorsFile,'utf8')):await liveProcessors(APPROVED_PROCESSORS_PATH);
  const services=parseServices(raw),triggered=triggeredServices(declared,services);
  const policies=policiesFile?savedPolicies(policiesFile):await readPolicies(triggered);
  const problems=[...verifyRelease({settings,declared,services}),...invokerProblems(triggered,policies),
    ...processorProblems(record,settings[PROCESSOR],listedProcessors)];
  // For the operator to read: a valid entry that nobody meant to add is not an error.
  for(const processor of record===null?[]:listedProcessors(record)??[])console.log('Approved processor: '+processor+(processor===settings[PROCESSOR]?' (this release)':''));
  if(problems.length){
    console.error('RELEASE NOT VERIFIED: '+problems.length+' problem(s)');
    for(const problem of problems)console.error('- '+problem);
    process.exitCode=1;
  }else console.log(`VERIFIED: ${declared.length} Functions and the worker match the prepared settings, and triggers may start all ${triggered.length} event and scheduled Functions${servicesFile?' in the saved files':' on '+PROJECT}.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2)).catch(error=>{console.error('RELEASE NOT VERIFIED: '+error.message);process.exitCode=1;});

#!/usr/bin/env node
/**
 * Read-only release gate: every live Function must carry the complete prepared settings.
 *
 * A release once restored a setting on `uploadReplay` while `processRecordingUpload`, which reads the same setting,
 * stayed paused. So this compares every Function with every setting instead of relying on a list of consumers.
 *
 *   npm run build
 *   node scripts/verify-release-settings.mjs <settings file> [services.json processors.json]
 *
 * It also checks that the owner's list of approved processors names this release's processor. Without that, new Games stay
 * Pending and hide the standing of their players.
 *
 * Without services.json it reads the live services and the list through gcloud. It writes nothing and never prints setting values.
 * Exit code 0 means verified. Anything else means the release is not finished.
 */
import {execSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const PROJECT='age-of-friends-staging-eu';
export const REGION='europe-west1';
export const WORKER='aof-replay-worker-eu';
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

/** Function names and required secrets, from the built exports. */
export function declaredFunctions(exports){
  return Object.entries(exports).filter(([,value])=>value?.__endpoint).map(([name,value])=>({name,
    secrets:(value.__endpoint.secretEnvironmentVariables??[]).map(secret=>secret.key)}));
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

async function main([settingsFile,servicesFile,processorsFile]){
  if(!settingsFile||!!servicesFile!==!!processorsFile)
    throw Error('Usage: verify-release-settings.mjs <settings file> [services.json processors.json]');
  const settings=parseSettings(readFileSync(settingsFile,'utf8'));
  const raw=servicesFile?readFileSync(servicesFile,'utf8'):
    execSync(`gcloud run services list --project ${PROJECT} --region ${REGION} --format=json`,{encoding:'utf8',maxBuffer:1<<28});
  const declared=declaredFunctions(await import('../lib/index.js'));
  const {APPROVED_PROCESSORS_PATH,listedProcessors}=await import('../lib/integration/approvedProcessors.js');
  const record=processorsFile?JSON.parse(readFileSync(processorsFile,'utf8')):await liveProcessors(APPROVED_PROCESSORS_PATH);
  const problems=[...verifyRelease({settings,declared,services:parseServices(raw)}),...processorProblems(record,settings[PROCESSOR],listedProcessors)];
  // For the operator to read: a valid entry that nobody meant to add is not an error.
  for(const processor of record===null?[]:listedProcessors(record)??[])console.log('Approved processor: '+processor+(processor===settings[PROCESSOR]?' (this release)':''));
  if(problems.length){
    console.error('RELEASE NOT VERIFIED: '+problems.length+' problem(s)');
    for(const problem of problems)console.error('- '+problem);
    process.exitCode=1;
  }else console.log(`VERIFIED: ${declared.length} Functions and the worker match the prepared settings${servicesFile?' in '+servicesFile:' on '+PROJECT}.`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2)).catch(error=>{console.error('RELEASE NOT VERIFIED: '+error.message);process.exitCode=1;});

import {HttpsError} from 'firebase-functions/v2/https';
import {EU_STAGING_PROJECT,isolatedStagingProject} from '../config/stagingProject.js';
import {SOCIAL_V1_CONTRACT,type SourceSnapshot} from '../domain/socialV1.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {PRACTICAL_POLICY_SHA256} from '../engines/personalityV1/practicalPolicyResource.js';
import {PRACTICAL_BUILD_RULES} from '../engines/personalityV1/buildQualification.js';
import type {ApprovedProcessors} from './approvedProcessors.js';
import {HOSTED_POLICY_SHA256} from './hostedSocialPolicy.js';

const sha=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export const AUTOMATIC_PROGRESSION_VERSION='AOF_EU_AUTOMATIC_PROGRESSION_1';
export const AUTOMATIC_PROGRESSION_SHA256=bindingDigest({
  version:AUTOMATIC_PROGRESSION_VERSION,
  project:EU_STAGING_PROJECT,region:'europe-west1',visibility:'OWNER_ONLY',
  personalityMethod:PRACTICAL_POLICY_SHA256,socialMethod:HOSTED_POLICY_SHA256,
  personalityBuildApplicability:PRACTICAL_BUILD_RULES,
  sourceAuthority:'CURRENT_VERIFIED_READY_RECORDING_AND_APPROVED_PRODUCER',
  officialWrites:false,entitlementGrants:false,publicPublication:false,
});

/** Activation pins the authority contract independently of the older pilot mode.
 * Read callers still load their centrally approved, immutable methodology. */
export function automaticProgressionEnabled(env:NodeJS.ProcessEnv):boolean {
  const pin=env.AOF_EU_AUTOMATIC_PROGRESSION_SHA256;
  if(!pin)return false;
  if(pin!==AUTOMATIC_PROGRESSION_SHA256||isolatedStagingProject(env,false)!==EU_STAGING_PROJECT||
    !sha(env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION))
    throw new HttpsError('failed-precondition','Automatic private progression authorization is unavailable.');
  return true;
}

/** This accepts only the snapshot made by the fenced server source reader.
 * The grade worker and claim binder still verify immutable bodies and methods. */
export function currentProgressionEvidence(source:SourceSnapshot,producer:unknown,
  sourceRevision:unknown,approves:ApprovedProcessors['approves']):string|null {
  const refs=source.artifactRefs;
  if(!approves(producer)||!sha(sourceRevision)||
    source.contract!==SOCIAL_V1_CONTRACT||!sha(source.sourceHash)||!sha(source.mappingDigest)||
    !sha(source.eventAdmissionDigest)||!source.gameGuid||!Number.isSafeInteger(source.statisticsRevision)||
    source.statisticsRevision<1||refs.length!==3||
    !['ORIGINAL','RECORDED_EVENTS','STATISTICS'].every(kind=>refs.filter(ref=>ref.kind===kind).length===1)||
    refs.some(ref=>!sha(ref.digest)||!ref.generation||!/^[1-9][0-9]*$/.test(ref.generation))||
    refs.find(ref=>ref.kind==='ORIGINAL')?.digest!==source.sourceHash)return null;
  const {authorityRevision:_ownerReadRevision,...current}=source;
  return bindingDigest([AUTOMATIC_PROGRESSION_SHA256,producer,current,sourceRevision]);
}

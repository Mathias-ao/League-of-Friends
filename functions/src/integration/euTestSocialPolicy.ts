/** EU authority only; #139's immutable internal PROPOSED rules are unchanged.
 * loadEuTestSocialPolicy: the historical #256 pilot preview only (pilot numbers).
 * loadEuTestSocialPolicyV1: every V1 Living History consumer (specs 09 and 10). */
import {HttpsError} from 'firebase-functions/v2/https';
import {loadEuTestAuthority,euTestSourceReview} from './euTestAuthority.js';
import {HOSTED_POLICY_SPEC} from './hostedSocialPolicy.js';
import {SOCIAL_EVENT_CALIBRATION} from './socialEventCalibration.js';
import {SOCIAL_V1_BINDER} from './socialV1Semantics.js';
import type {CalibratedSocialHistoryRules} from '../engines/socialV1History/history.js';
import type {SourceSnapshot} from '../domain/socialV1.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {AUTOMATIC_PROGRESSION_SHA256,automaticProgressionEnabled,currentProgressionEvidence} from './automaticProgressionAuthority.js';
export async function loadEuTestSocialPolicy(db:any,env:NodeJS.ProcessEnv){
  return loadSocialAuthority(db,env,'R');
}
/** V1 rules: SOCIAL_EVENT_CALIBRATION for evaluation, SOCIAL_V1_BINDER for source method rows. */
export async function loadEuTestSocialPolicyV1(db:any,env:NodeJS.ProcessEnv){
  const policy=await loadSocialAuthority(db,env,'R_V1');
  return {...policy,calibration:structuredClone(SOCIAL_EVENT_CALIBRATION) as CalibratedSocialHistoryRules,
    binder:structuredClone(SOCIAL_V1_BINDER) as CalibratedSocialHistoryRules};
}
async function loadSocialAuthority(db:any,env:NodeJS.ProcessEnv,kind:'R'|'R_V1'){
  if(env.AOF_HOSTED_SOCIAL_PRIVATE!=='v1a')
    throw new HttpsError('failed-precondition','Private social policy is not enabled or approved.');
  const authority=await loadEuTestAuthority(db,env,kind);
  const automatic=automaticProgressionEnabled(env);
  const revision=automatic?bindingDigest([authority.revision,AUTOMATIC_PROGRESSION_SHA256]):authority.revision;
  return {...authority,revision,calibration:structuredClone(HOSTED_POLICY_SPEC.calibration) as CalibratedSocialHistoryRules,
    sourceQualified:(source:SourceSnapshot,producerRevision:unknown,sourceAttestationRevision:unknown)=>automatic?
      !!currentProgressionEvidence(source,producerRevision,sourceAttestationRevision,authority.processorRevision):
      !!euTestSourceReview(authority,source,producerRevision,sourceAttestationRevision)};
}

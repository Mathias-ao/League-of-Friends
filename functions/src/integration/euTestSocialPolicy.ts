/** EU authority only; #139's immutable internal PROPOSED rules are unchanged. */
import {HttpsError} from 'firebase-functions/v2/https';
import {loadEuTestAuthority,euTestSourceReview} from './euTestAuthority.js';
import {HOSTED_POLICY_SPEC} from './hostedSocialPolicy.js';
import type {CalibratedSocialHistoryRules} from '../engines/socialV1History/history.js';
import type {SourceSnapshot} from '../domain/socialV1.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {AUTOMATIC_PROGRESSION_SHA256,automaticProgressionEnabled,currentProgressionEvidence} from './automaticProgressionAuthority.js';
export async function loadEuTestSocialPolicy(db:any,env:NodeJS.ProcessEnv){
  if(env.AOF_HOSTED_SOCIAL_PRIVATE!=='v1a')
    throw new HttpsError('failed-precondition','Private social policy is not enabled or approved.');
  const authority=await loadEuTestAuthority(db,env,'R');
  const automatic=automaticProgressionEnabled(env);
  const revision=automatic?bindingDigest([authority.revision,AUTOMATIC_PROGRESSION_SHA256]):authority.revision;
  return {...authority,revision,calibration:structuredClone(HOSTED_POLICY_SPEC.calibration) as CalibratedSocialHistoryRules,
    sourceQualified:(source:SourceSnapshot,producerRevision:unknown,sourceAttestationRevision:unknown)=>automatic?
      !!currentProgressionEvidence(source,producerRevision,sourceAttestationRevision,authority.processorRevision):
      !!euTestSourceReview(authority,source,producerRevision,sourceAttestationRevision)};
}

/** The approved V1 Reputation/Relationships rules that the EU V1 authority binds:
 * the common evaluator calibration (specs 09 and 10), the recording routes it
 * admits, and the method rows the source binder accepts. The #256 pilot payload
 * (HOSTED_POLICY_SPEC) is not V1 policy; it supplies only the unchanged binder
 * method rows, which are pinned here by value. */
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {SOCIAL_EVENT_CALIBRATION} from './socialEventCalibration.js';
import {RECORDING_COMPETITION_ROUTES} from './recordingCompetition.js';
import {HOSTED_POLICY_SPEC,hostedBinderCalibration} from './hostedSocialPolicy.js';
import type {CalibratedSocialHistoryRules} from '../engines/socialV1History/history.js';

const freeze=(v:any):any=>{if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
/** Source-binder method admission only (ORDINARY rows). Never used for stages, caps or reciprocity. */
export const SOCIAL_V1_BINDER:CalibratedSocialHistoryRules=freeze(hostedBinderCalibration(HOSTED_POLICY_SPEC.calibration));
export const SOCIAL_V1_SEMANTICS=freeze({calibration:SOCIAL_EVENT_CALIBRATION,
  recordingRoutes:RECORDING_COMPETITION_ROUTES,binderRules:SOCIAL_V1_BINDER.rules});
export const SOCIAL_V1_SEMANTICS_SHA256='7ba15cc10ccf92a67023b0794a7cbc114a2c30e87b0b646e6effcedd0b54b49b';
if(bindingDigest(SOCIAL_V1_SEMANTICS)!==SOCIAL_V1_SEMANTICS_SHA256)throw new Error('SOCIAL_V1_SEMANTICS_INTEGRITY');

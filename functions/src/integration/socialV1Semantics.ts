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
export const SOCIAL_V1_BINDER:CalibratedSocialHistoryRules=freeze((()=>{
  const binder=hostedBinderCalibration(HOSTED_POLICY_SPEC.calibration);
  // H1 invasive persistence, owner-approved initial V1 calibration (2026-12-16): ORDINARY only.
  binder.rules.E2E_DISTINCT_RUPTURE_ANTAGONISM={system:'RELATIONSHIP',track:'HOSTILITY',effect:'STRENGTHEN',bands:{ORDINARY:1}};
  return binder;
})());
export const SOCIAL_V1_SEMANTICS=freeze({calibration:SOCIAL_EVENT_CALIBRATION,
  recordingRoutes:RECORDING_COMPETITION_ROUTES,binderRules:SOCIAL_V1_BINDER.rules});
export const SOCIAL_V1_SEMANTICS_SHA256='7185ec72dc81dfd3fca77b8b03e6eb4f7a674de581435e1f1547030f0a3c5ca0';
if(bindingDigest(SOCIAL_V1_SEMANTICS)!==SOCIAL_V1_SEMANTICS_SHA256)throw new Error('SOCIAL_V1_SEMANTICS_INTEGRITY');

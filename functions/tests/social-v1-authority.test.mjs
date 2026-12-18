/** The EU V1 Reputation/Relationships authority binds the approved V1 rules, not the #256 pilot. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {EU_TEST_R,EU_TEST_R_V1} from '../lib/integration/euTestPolicyResource.js';
import {SOCIAL_V1_SEMANTICS,SOCIAL_V1_SEMANTICS_SHA256,SOCIAL_V1_BINDER} from '../lib/integration/socialV1Semantics.js';
import {SOCIAL_EVENT_CALIBRATION} from '../lib/integration/socialEventCalibration.js';
import {HOSTED_POLICY_SPEC,hostedBinderCalibration} from '../lib/integration/hostedSocialPolicy.js';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {loadEuTestSocialPolicy,loadEuTestSocialPolicyV1} from '../lib/integration/euTestSocialPolicy.js';
import {euEnv,installAuthority} from './support/eu-test-authority-fixture.mjs';

const db=rows=>({doc:path=>({path,get:async()=>({data:()=>structuredClone(rows.get(path)),updateTime:'t'})})});

test('V1 semantics are the approved calibration, pinned by digest, and differ from the pilot',()=>{
  assert.equal(bindingDigest(SOCIAL_V1_SEMANTICS),SOCIAL_V1_SEMANTICS_SHA256);
  assert.equal(EU_TEST_R_V1.spec.semantics.sha256,SOCIAL_V1_SEMANTICS_SHA256);
  assert.equal(createHash('sha256').update(EU_TEST_R_V1.bytes,'utf8').digest('hex'),EU_TEST_R_V1.sha256);
  assert.equal(bindingDigest(SOCIAL_V1_SEMANTICS.calibration),bindingDigest(SOCIAL_EVENT_CALIBRATION));
  assert.notEqual(bindingDigest(SOCIAL_EVENT_CALIBRATION),bindingDigest(HOSTED_POLICY_SPEC.calibration));
  assert.notEqual(EU_TEST_R_V1.sha256,EU_TEST_R.sha256);
  assert.notEqual(EU_TEST_R_V1.policyPath,EU_TEST_R.policyPath);
  // The V1 binder admits H1 (owner-approved 2026-12-16) at ORDINARY. The pilot binder admits the
  // same method rows (so a genuine H1 never breaks the pilot reader); its pinned numeric spec
  // has no H1 rule, so the pilot preview withholds it.
  const pilotBinder=hostedBinderCalibration(HOSTED_POLICY_SPEC.calibration);
  assert.deepEqual(SOCIAL_V1_BINDER.rules.E2E_DISTINCT_RUPTURE_ANTAGONISM,
    {system:'RELATIONSHIP',track:'HOSTILITY',effect:'STRENGTHEN',bands:{ORDINARY:1}});
  assert.deepEqual(SOCIAL_V1_BINDER.rules,pilotBinder.rules);
  assert.ok(!('E2E_DISTINCT_RUPTURE_ANTAGONISM' in HOSTED_POLICY_SPEC.calibration.rules));
  assert.deepEqual({...SOCIAL_V1_BINDER,rules:null},{...pilotBinder,rules:null});
  assert.deepEqual(SOCIAL_V1_SEMANTICS.recordingRoutes.HOSTILITY,
    {system:'RELATIONSHIP',pilotRuleId:'E2E_DISTINCT_RUPTURE_ANTAGONISM',methodVersion:'AOF_SV1E_INVASIVE_PERSISTENCE_1',ruleId:'H1'});
  for(const key of ['publicPublication','officialWrites','entitlementGrants','production'])
    assert.equal(EU_TEST_R_V1.spec.effects[key],false);
  assert.equal(EU_TEST_R_V1.spec.project,'age-of-friends-staging-eu');
});

test('V1 consumers require the V1 approval; a pilot approval alone never authorizes them',async()=>{
  const env=euEnv({});
  const pilotOnly=new Map();installAuthority(pilotOnly,EU_TEST_R,env);
  await assert.rejects(loadEuTestSocialPolicyV1(db(pilotOnly),env),e=>e.code==='failed-precondition');
  const v1Only=new Map();installAuthority(v1Only,EU_TEST_R_V1,env);
  await assert.rejects(loadEuTestSocialPolicy(db(v1Only),env),e=>e.code==='failed-precondition');
  const policy=await loadEuTestSocialPolicyV1(db(v1Only),env);
  assert.equal(bindingDigest(policy.calibration),bindingDigest(SOCIAL_EVENT_CALIBRATION));
  assert.equal(bindingDigest(policy.binder),bindingDigest(SOCIAL_V1_BINDER));
  await assert.rejects(loadEuTestSocialPolicyV1(db(v1Only),{...env,AOF_HOSTED_SOCIAL_PRIVATE:undefined}),
    e=>e.code==='failed-precondition');
});

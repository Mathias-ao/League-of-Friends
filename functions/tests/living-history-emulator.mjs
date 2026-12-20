/** Living History approval record against the isolated Firestore emulator: the record must be storable, must
 * read back as the exact approved configuration, must be consumed by the authorized reader, and everything
 * else must stay veiled or fail closed. Recording artifacts are synthetic; no hosted proof or activation. */
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
const host=process.env.FIRESTORE_EMULATOR_HOST,project='demo-native-publication-test';
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.match(host??'',/^(127\.0\.0\.1|localhost):[0-9]+$/,'Use an isolated local Firestore emulator.');

const {db}=await import('../lib/config/firebase.js');
const {LIVING_HISTORY_BALANCE:balance,LIVING_HISTORY_BALANCE_DIGEST:digest}=
  await import('../lib/engines/personalityV1/livingHistoryConfig.js');
const {economyMark}=await import('../lib/engines/personalityV1/livingHistoryMeasures.js');
const {readMyLivingHistory,loadLivingHistoryRuntime,getMyLivingHistory}=await import('../lib/queries/getMyLivingHistory.js');
const {EU_TEST_D2}=await import('../lib/integration/euTestPolicyResource.js');
const {EU_STAGING_PROJECT}=await import('../lib/config/stagingProject.js');
const {ready}=await import('./support/private-history-fixture.mjs');

const hydrate=v=>Buffer.isBuffer(v)?v:Array.isArray(v)?v.map(hydrate):v&&typeof v==='object'?
  typeof v.toMillis==='function'?Timestamp.fromMillis(v.toMillis()):
  Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,hydrate(x)])):v;
const unavailable=e=>e.code==='failed-precondition';
const path='privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1';
const approval=(target,extra={})=>({version:'AOF_LIVING_HISTORY_RUNTIME_V1',project:target,status:'APPROVED',
  authorizationRef:'emulator-only-reference',revision:1,configuration:balance,configurationDigest:digest,...extra});

// The same synthetic recorded Battle the unit tests use, persisted in the emulator.
const fixture=await ready();
for(const [key,data] of fixture.rows)await db.doc(key).set(hydrate(data));
const env={...fixture.input.env,AOF_LIVING_HISTORY_PERSONALITY:'v1'};
const input={...fixture.input,db,env};

// No record: nothing is served.
await assert.rejects(readMyLivingHistory(input),unavailable);
// The former tuple representation cannot be persisted at all, which is why the rows are maps.
await assert.rejects(db.doc(path).set(approval(project,{configuration:{...balance,
  economy:balance.economy.map(rule=>Object.values(rule))}})),/array value/i);
assert.equal((await db.doc(path).get()).exists,false);

// Persistence, retrieval and validation: the stored record is the approved configuration.
await db.doc(path).set(approval(project));
const stored=(await db.doc(path).get()).data();
assert.deepEqual(stored.configuration,JSON.parse(JSON.stringify(balance)));
const runtime=await loadLivingHistoryRuntime({db,env});
assert.deepEqual(runtime.config,balance);
assert.equal('revealed' in runtime,false,'the runtime carries no veil of its own');
// The thresholds read back from Firestore still decide the approved economy marks.
for(const [args,expected] of [[[50,null,6,.45],1],[[48,2,5,.7],1],[[38,0,6,.7],.5],[[34,null,9,.7],0]])
  assert.equal(economyMark(...args,runtime.config).value,expected,String(args));
assert.equal(economyMark(48,null,6,.7,runtime.config).status,'PENDING');

// Authorized consumption before the opening: owner-only, Personality shown (design 00 §4), nothing unearned.
const before=await readMyLivingHistory(input);
assert.equal(before.ownerPlayerId,'p1');
assert.ok((await db.doc('finishedProfiles/p1').get()).data()?.living);
assert.deepEqual(await readMyLivingHistory(input),before);
assert.equal(before.personality.status,'REVEALED');
assert.equal(before.personality.sliders.length,4);
assert.ok(before.personality.sliders.every(axis=>axis.value===null),'no Battles, no values');
assert.deepEqual(before.identities.map(row=>row.id),['RETAINER']);
await assert.rejects(readMyLivingHistory(input,'ARCHERS_1'),unavailable);
await readMyLivingHistory(input,'RETAINER');
// League state neither opens nor closes it.
await db.doc('leagueState/singleton').set({warRoom:{status:'OPEN'}});
assert.deepEqual((await readMyLivingHistory(input)).personality,before.personality);

// Invalid records fail closed.
for(const [label,record] of Object.entries({
  status:approval(project,{status:'PENDING'}),
  project:approval('demo-another-project'),
  reference:approval(project,{authorizationRef:'PLACEHOLDER'}),
  revision:approval(project,{revision:0}),
  digest:approval(project,{configurationDigest:'0'.repeat(64)}),
  tampered:approval(project,{configuration:{...balance,minimumEconomicPlacements:1}}),
  row:approval(project,{configuration:{...balance,economy:balance.economy.map(rule=>({...rule,extra:1}))}}),
})){
  await db.doc(path).set(record);
  await assert.rejects(readMyLivingHistory(input),unavailable,label);
}

// The hosted gate: exact EU identity, Living History plus the separate D2 policy and runtime records.
const hosted={...env,GCLOUD_PROJECT:EU_STAGING_PROJECT,GOOGLE_CLOUD_PROJECT:EU_STAGING_PROJECT,
  FUNCTION_REGION:'europe-west1',FUNCTIONS_EMULATOR:undefined,AOF_NATIVE_REPLAY_PROJECT:EU_STAGING_PROJECT,
  AOF_EU_TEST_PROGRESSION:'v1',AOF_PERSONALITY_PRIVATE_POLICY:'practical-v1'};
await db.doc(path).set(approval(EU_STAGING_PROJECT));
await assert.rejects(loadLivingHistoryRuntime({db,env:hosted}),unavailable,'no D2 records');
const common={resourceId:EU_TEST_D2.spec.id,resourceSha256:EU_TEST_D2.sha256,status:'APPROVED',
  project:EU_STAGING_PROJECT,region:'europe-west1',purpose:EU_TEST_D2.spec.purpose,visibility:'OWNER_ONLY',
  publicPublicationAllowed:false,officialWritesAllowed:false,entitlementGrantsAllowed:false};
const policyRef='https://github.com/Mathias-ao/League-of-Friends/issues/269#issuecomment-1';
await db.doc(EU_TEST_D2.policyPath).set({...common,version:'AOF_EU_TEST_POLICY_APPROVAL_1',
  approvalRef:policyRef,revision:1});
await assert.rejects(loadLivingHistoryRuntime({db,env:hosted}),unavailable,'no D2 runtime record');
const d2Runtime={...common,version:'AOF_EU_TEST_RUNTIME_APPROVAL_1',policyApprovalRef:policyRef,policyRevision:1,
  processorRevision:hosted.AOF_NATIVE_REPLAY_PROCESSOR_REVISION,
  runtimeApprovalRef:'https://github.com/Mathias-ao/League-of-Friends/issues/264#issuecomment-2',
  revision:2,sourceReviews:{}};
await db.doc(EU_TEST_D2.runtimePath).set({...d2Runtime,processorRevision:'d'.repeat(64)});
await assert.rejects(loadLivingHistoryRuntime({db,env:hosted}),unavailable,'stale processor revision');
await db.doc(EU_TEST_D2.runtimePath).set(d2Runtime);
const authorized=await loadLivingHistoryRuntime({db,env:hosted});
assert.deepEqual(authorized.config,balance);
assert.ok(authorized.pinned);
await assert.rejects(loadLivingHistoryRuntime({db,env:{...hosted,AOF_LIVING_HISTORY_PERSONALITY:undefined}}),
  unavailable,'setting off');

// Callable boundary.
await assert.rejects(getMyLivingHistory.run({data:{}}),e=>e.code==='unauthenticated');
await assert.rejects(getMyLivingHistory.run({auth:{uid:'unlinked'},data:{}}),e=>e.code==='permission-denied');

console.log('living-history emulator: PASS');

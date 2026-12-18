import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {authorityRecords,euEnv,EU_TEST_D2,EU_TEST_R_V1} from './support/eu-test-authority-fixture.mjs';
import {db} from '../lib/config/firebase.js';
import {LIVING_HISTORY_BALANCE,LIVING_HISTORY_BALANCE_DIGEST} from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {loadPersonalityAuthority,loadSocialAuthority} from '../lib/services/disclosureAuthorities.js';

const env=euEnv({AOF_LIVING_HISTORY_PERSONALITY:'v1'});
const path='privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1';
const living={version:'AOF_LIVING_HISTORY_RUNTIME_V1',project:env.GCLOUD_PROJECT,status:'APPROVED',
  authorizationRef:'owner-living-1',revision:1,configuration:LIVING_HISTORY_BALANCE,configurationDigest:LIVING_HISTORY_BALANCE_DIGEST};
function world(override={}){
  const records=[[path,{...living,...override}],['leagueState/singleton',{}]];
  for(const resource of [EU_TEST_D2,EU_TEST_R_V1]){
    const {policy,runtime}=authorityRecords(resource,env);
    records.push([resource.policyPath,policy],[resource.runtimePath,runtime]);
  }
  const store=memoryFirestore(records);
  Object.defineProperty(db,'doc',{configurable:true,value:full=>{const at=full.lastIndexOf('/');
    return db.collection(full.slice(0,at)).doc(full.slice(at+1));}});
  return store;
}

test('the real loaders name approved live authorities and are revalidated in a transaction',async()=>{
  world();
  const social=await loadSocialAuthority(db,env),personality=await loadPersonalityAuthority(db,env);
  assert.match(social.names.socialPolicyRevision,/^[a-f0-9]{64}$/);
  assert.equal(personality.names.personalityConfigurationDigest,LIVING_HISTORY_BALANCE_DIGEST);
  assert.notEqual(personality.names.personalityRuntimeRevision,'NONE');
  await db.runTransaction(async tx=>{await social.revalidate(tx);await personality.revalidate(tx);});
});

test('a revoked, other-project or switched-off authority is unavailable, not merely unnamed',async()=>{
  for(const override of [{status:'REVOKED'},{project:'other'},{authorizationRef:'PENDING'},{configurationDigest:'x'}]){
    world(override);
    assert.equal(await loadPersonalityAuthority(db,env),null,JSON.stringify(override));
  }
  world();
  assert.equal(await loadPersonalityAuthority(db,{...env,AOF_LIVING_HISTORY_PERSONALITY:undefined}),null);
  assert.equal(await loadSocialAuthority(db,{...env,AOF_HOSTED_SOCIAL_PRIVATE:undefined}),null);
});

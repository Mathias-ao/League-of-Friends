import test from 'node:test';
import assert from 'node:assert/strict';
import {chronicleOccasionAllows,assertChronicleInteractionEmulator,
 CHRONICLE_EVENT_INVITATION_CAP} from '../lib/queries/chronicleInteractionService.js';
test('one Event is one occasion: a single discretionary question, strict judgments up to three, never a fourth',()=>{
 assert.equal(CHRONICLE_EVENT_INVITATION_CAP,3);
 for(const family of ['SKILL_ACKNOWLEDGMENT','ASSISTANCE','SITUATED_GRIEVANCE'])
  assert.deepEqual([0,1,2].map(n=>chronicleOccasionAllows(n,family)),[true,false,false]);
 assert.deepEqual([0,1,2,3,4].map(n=>chronicleOccasionAllows(n,'TREACHERY_VICTIM')),[true,true,true,false,false]);
 assert.throws(()=>chronicleOccasionAllows(-1,'ASSISTANCE'),/ambiguous/);
});

test('all new Chronicle interactions are hard disabled in production and non-demo emulator projects',()=>{
 for(const env of [
  {},{GCLOUD_PROJECT:'age-of-friends-prod',FUNCTIONS_EMULATOR:'true',AOF_CHRONICLE_INTERACTIONS_V1E:'emulator-only'},
  {GCLOUD_PROJECT:'demo-aof',FUNCTIONS_EMULATOR:'false',AOF_CHRONICLE_INTERACTIONS_V1E:'emulator-only'},
  {GCLOUD_PROJECT:'demo-aof',FUNCTIONS_EMULATOR:'true'}
 ])assert.throws(()=>assertChronicleInteractionEmulator(env),/inactive/);
 assert.doesNotThrow(()=>assertChronicleInteractionEmulator({
  GCLOUD_PROJECT:'demo-aof',FUNCTIONS_EMULATOR:'true',AOF_CHRONICLE_INTERACTIONS_V1E:'emulator-only'}));
});

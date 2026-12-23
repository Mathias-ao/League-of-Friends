import test from 'node:test';
import assert from 'node:assert/strict';
import {profileStatistics} from '../lib/integration/profileStatistics.js';
import {bindSourceGrades} from '../lib/integration/privateProgression.js';
import {binder,raw} from './support/recording-history-fixture.mjs';

test('the social projection binds the same claims from the statistics a stored profile keeps in memory',()=>{
  const {f,output}=raw(),{snapshot,statistics}=f.input,kept=profileStatistics(statistics,1,'SOCIAL');
  const bind=input=>bindSourceGrades(structuredClone(output),snapshot,input,output.compatibility.legacy.processorRevision,undefined,1,binder());
  assert.ok(bind(statistics).cards.length>0);
  assert.deepEqual(bind(kept),bind(statistics));
  assert.equal(kept.participants,undefined);
});

test('missing or malformed statistics stay missing, never an empty measurement',()=>{
  for(const projection of ['PERSONALITY','LIVING_HISTORY','SOCIAL'])
    for(const row of [{},{participants:null,sharedEpisodeDelivery:{producerGroups:null},pairSocialEvidence:null}])
      assert.ok(Object.values(profileStatistics(row,1,projection)).every(value=>!Array.isArray(value)));
  const delivery={version:'v',producerGroups:{battles:'broken'},sharedEvidence:{}};
  assert.equal(profileStatistics({sharedEpisodeDelivery:delivery},1,'PERSONALITY').sharedEpisodeDelivery,delivery);
});

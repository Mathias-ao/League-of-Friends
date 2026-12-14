/** EU staging progression source exclusion: a recording that is valid league evidence
 * but not the bound players' own play contributes nothing to personal progression,
 * while the Battle's genuine Event deeds still bind to it. Synthetic demo fixtures;
 * no hosted proof, provisioning or activation is implied. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {progressionExcludedSources,assertProgressionSource,PROGRESSION_EXCLUSION_SETTING}
  from '../lib/integration/progressionSourceExclusion.js';
import {collectMyCurrentBattleHistory} from '../lib/queries/getMyPersonalityHistory.js';
import {readMySocialExperience} from '../lib/queries/getMySocialExperience.js';
import {readMyHonoursPreview} from '../lib/queries/getMyHonoursPreview.js';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';
import {ready} from './support/private-history-fixture.mjs';
import {bound,bind,world,initiative,directed} from './support/recording-history-fixture.mjs';

const A='a'.repeat(64),B='b'.repeat(64);
const eu={GCLOUD_PROJECT:'age-of-friends-staging-eu',GOOGLE_CLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1'};
const excluding=(f,hashes)=>({...f.input,env:{...f.input.env,[PROGRESSION_EXCLUSION_SETTING]:hashes.join(',')}});
const hashOf=async f=>(await collectMyCurrentBattleHistory(f.input)).loaded[0].source.sourceHash;

test('the setting is EU staging only, exact and fails closed',()=>{
  assert.equal(progressionExcludedSources(eu).size,0);
  assert.deepEqual([...progressionExcludedSources({...eu,[PROGRESSION_EXCLUSION_SETTING]:A+','+B})],[A,B]);
  for(const bad of [A+',',A.toUpperCase(),A+','+A,'abc',Array(65).fill(0).map((_,i)=>i.toString(16).padStart(64,'0')).join(',')])
    assert.throws(()=>progressionExcludedSources({...eu,[PROGRESSION_EXCLUSION_SETTING]:bad}),e=>e.code==='failed-precondition',bad);
  for(const project of ['league-of-friends-cc274','age-of-friends-staging'])
    assert.throws(()=>progressionExcludedSources({GCLOUD_PROJECT:project,FUNCTION_REGION:'europe-west1',[PROGRESSION_EXCLUSION_SETTING]:A}),
      e=>e.code==='failed-precondition',project);
  assert.throws(()=>assertProgressionSource({...eu,[PROGRESSION_EXCLUSION_SETTING]:A},A),e=>e.code==='failed-precondition');
  assert.doesNotThrow(()=>assertProgressionSource({...eu,[PROGRESSION_EXCLUSION_SETTING]:A},B));
});

test('the shared history reader withholds the excluded Battle from every progression input',async()=>{
  const f=await ready(),hash=await hashOf(f);
  const unrelated=await collectMyCurrentBattleHistory(excluding(f,[A]));
  assert.equal(unrelated.battles.length,1);assert.equal(unrelated.loaded.length,1);
  const current=await collectMyCurrentBattleHistory({...excluding(f,[hash]),includeScheduleOrder:true});
  assert.deepEqual([current.battles,current.loaded,current.pending],[[],[],[]]);
  assert.deepEqual(current.progressionExcludedBattles.map(b=>[b.battleId,b.sources.map(s=>s.source.sourceHash)]),[['m',[hash]]]);
  assert.deepEqual([current.coverage.ownBattles,current.coverage.ownGames,current.coverage.currentSources],[0,0,0]);
  // Schedule/occurrence metadata (competitive results and order) is unchanged.
  assert.deepEqual(current.occurrenceBattles.map(b=>b.battleId),['m']);
  // The excluded source is still fenced: a correction to it aborts the read.
  f.onFinal(()=>{f.rows.get(f.sourcePath).state='WITHDRAWN';});
  await assert.rejects(collectMyCurrentBattleHistory(excluding(f,[hash])));
});

test('downstream readers inherit the exclusion: profile history, honours and single-recording evidence',async()=>{
  const f=await ready(),hash=await hashOf(f);
  const before=await f.read();assert.equal(before.coverage.currentSources,1);
  const {readMyPersonalityHistory}=await import('../lib/queries/getMyPersonalityHistory.js');
  const after=await readMyPersonalityHistory(excluding(f,[hash]));
  assert.deepEqual([after.coverage.ownBattles,after.coverage.currentSources,after.sources.length],[0,0,0]);
  const honours=await readMyHonoursPreview(excluding(f,[hash])).catch(e=>e);
  if(!(honours instanceof Error))assert.ok(!JSON.stringify(honours).includes(hash),'no honour derives from the excluded recording');
  const single={...excluding(f,[hash]),request:{matchId:'m',gameId:'g'}};
  await assert.rejects(readMySocialExperience(single),e=>e.code==='failed-precondition'&&/not admitted/.test(e.message));
  assert.ok(await readMySocialExperience({...f.input,request:{matchId:'m',gameId:'g'}}));
});

test('a genuine Event deed in an excluded Battle is credited; its recording effects are not',()=>{
  const inputs=[bound(1)],current=world(inputs,{official:true});
  const deed=initiative('b1','e1',.5);
  const normal=projectSocialEventProgression('p1',current,[deed],true,bind(inputs));
  const excluded={battles:[],progressionExcludedBattles:current.battles,occurrenceBattles:current.occurrenceBattles};
  // The collector never hands an excluded Battle's recording to grading, so no recording input exists.
  const kept=projectSocialEventProgression('p1',excluded,[deed],true,bind([]));
  const eventOnly=projectSocialEventProgression('p1',current,[deed],true,bind([]));
  assert.equal(directed(kept,'p1','p2').status,'VERIFIED');
  assert.deepEqual(directed(kept,'p1','p2'),directed(eventOnly,'p1','p2'),'Event deed credited exactly as without recordings');
  assert.ok(directed(normal,'p1','p2'),'control: the same Battle normally projects');
  // Even if a recording effect were supplied for an excluded Battle, it has no chapter.
  const leaked=projectSocialEventProgression('p1',excluded,[],true,bind(inputs));
  assert.ok(leaked.every(g=>g.history.projections.every(p=>p.upBank===0&&p.careerUnits!==1)));
  const withheld=leaked.flatMap(g=>g.withheldRecording);
  assert.ok(withheld.length>0&&withheld.every(w=>w.reason==='SOURCE_NOT_CURRENT'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {projectPrivatePersonalityHistory} from '../lib/integration/personalityHistory.js';
import {admitPersonalityContext,PERSONALITY_CONTEXT_PROOF_VERSION}
  from '../lib/engines/personalityV1/contextAdmission.js';
import {privatePersonalityE2EEnabled,privatePersonalityPolicy,PRIVATE_PERSONALITY_E2E_VERSION}
  from '../lib/engines/personalityV1/privateE2EPolicy.js';
import {qualifyPersonalityGameUnlock}
  from '../lib/engines/personalityV1/gameUnlock.js';
import {validateSharedRecord} from '../lib/domain/socialV1Validation.js';
import {ready} from './support/private-history-fixture.mjs';
import {readMyPersonalityHistory} from '../lib/queries/getMyPersonalityHistory.js';
import {deriveSocialScheduleOrders} from '../lib/integration/socialScheduleOrder.js';

const hex=n=>createHash('sha256').update(String(n)).digest('hex');
const actor='p1';
const statistic=(slot=1)=>({
  replaySlot:slot,playerId:slot,
  economy:{resourceCommitment:{modelVersion:'AOF_RESOURCE_COMMITMENT_V1',
    resourcesCommitted:{total:1000},coverage:{unpricedRequestCommands:0}}},
  military:{modelVersion:'AOF_MILITARY_STATISTICS_V5',
    militarySpend:{resources:300,unpricedMilitaryCommandAmount:0},
    militaryUnitsTrained:{positiveQueueAmount:10,unknownAmountCommands:0},
    composition:{infantry:10,archers:0,cavalry:0},
    engagements:{engagementModelVersion:'AOF_ENGAGEMENT_STATISTICS_V4',
      raidEvidence:{initiatedEpisodes:[
        {modelVersion:'AOF_RAID_DETECTION_V3',attackerPlayerId:slot,victimPlayerId:2,
          startedAtMs:500000,sourceEventIds:['raid-one']},
        {modelVersion:'AOF_RAID_DETECTION_V3',attackerPlayerId:slot,victimPlayerId:2,
          startedAtMs:900000,sourceEventIds:['raid-two']}
      ]},engagementEvidence:{battles:[]}}
  },
  mapPresence:{modelVersion:'AOF_MAP_PRESENCE_V8',
    homeAnchor:{method:'initial_town_center'},
    buildingSectors:{classifiedPlacementCount:2,evidence:[
      {buildingId:80,sector:'home',sourceEventId:'home-placement'},
      {buildingId:80,sector:'forward',sourceEventId:'forward-placement'}
    ]},
    expansionZones:{status:'ok',count:1,eligibleRemoteBuildingCount:2,
      eligibleBuildingPlacementsInsideHomeRadius:2,zones:[{zoneId:'remote',
        buildings:[{sourceEventId:'remote-1'},{sourceEventId:'remote-2'}]}]}}
});
function game(battleId,gameId,ordinal){
  const hash=hex(battleId+'/'+gameId), roster=[
    {playerId:'p1',replaySlot:1,teamId:'1'},
    {playerId:'p2',replaySlot:2,teamId:'2'}];
  const source={contract:'AOF_SOCIAL_V1_SHARED_1',battleId,matchId:battleId,
    gameId,roster,sourceHash:hash,authorityRevision:hex('revision-'+hash),
    mappingDigest:hex('mapping-'+hash),statisticsRevision:1,
    outcome:{qualification:'OFFICIAL',resultRevision:1,winningPlayerIds:['p1']}};
  const statistics={scope:{observedUntilMs:2400000},
    matchFacts:{modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',
      identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',
      source:{replaySha256:hash,gameBuild:185872},
      game:{observedDurationMs:2400000,durationMeaning:'observed_recording_interval_not_proven_full_game'},
      map:{id:9},rules:{mapId:{status:'DECODED',value:9},
        startingAgeId:{status:'DECODED',value:0},startingResourcesId:{status:'DECODED',value:0}},
      players:[{playerId:1,replaySlot:1,civilization:{rawId:2}},
        {playerId:2,replaySlot:2,civilization:{rawId:4}}],
      diplomacy:{effectiveRuntimeStateQualified:false}},
    participants:[statistic(),{playerId:2,replaySlot:2}],
    sharedEpisodeDelivery:{version:'AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL',
      sourceMode:'producer_unique_episodes',producerGroups:{battles:[],skirmishes:[],reinforcements:[]},
      playerRefs:[{replaySlot:1,playerId:1,groups:{battles:[]}}]}};
  return {source,statistics,match:{id:battleId,format:'ONE_V_ONE',opponentKind:'HUMAN',
      firstCompletedAt:{toMillis:()=>10000}},
    game:{id:gameId,matchId:battleId,gameNumber:ordinal,players:[
      {playerId:'p1',team:1},{playerId:'p2',team:2}]}};
}
const proof=x=>({version:PERSONALITY_CONTEXT_PROOF_VERSION,
  status:'REVIEWED_SOURCE_CLASSIFICATION',referenceId:'CONTROLLED_ONLY_NOT_GENUINE',
  sourceHash:x.source.sourceHash,gameBuild:185872,mapId:9,startingAgeId:0,startingResourcesId:0,
  mapFamily:'LAND',startFamily:'STANDARD',durationBucket:{
    id:'CONTROLLED_OBSERVED_INTERVAL',lowerObservedMs:0,upperObservedMsExclusive:3600000,
    meaning:'OBSERVED_RECORDING_INTERVAL_ONLY'}});
const taxonomy=(sources)=>{
  const sourceProofs=Object.fromEntries(sources.map(x=>[x.source.sourceHash,proof(x)]));
  return {sourceProofs,strategicBuildingsByBuild:{185872:[80]},
    militaryFamiliesByExactCiv:{BUILD_185872_CIV_2:['infantry','archers','cavalry']}};
};
const grouped=(sources)=>[...new Set(sources.map(s=>s.source.battleId))].map(battleId=>({
  battleId,gameIds:sources.filter(s=>s.source.battleId===battleId).map(s=>s.source.gameId),
  sources:sources.filter(s=>s.source.battleId===battleId)}));
const project=(sources,tax=taxonomy(sources))=>{
  const p=privatePersonalityPolicy(actor,sources,tax);
  return {policy:p,view:projectPrivatePersonalityHistory(actor,grouped(sources),
    bindingDigest([sources.map(s=>s.source),p.calibration]),p.context,p.calibration)};
};
const axes=['BOOMER_AGGRESSOR','CAUTIOUS_BOLD','GUERRILLA_FRONTLINE',
  'SPECIALIST_IMPROVISER','COMPACT_EXPANSIVE'];

test('two distinct controlled source-admitted Battles provide 5 numeric private proposed axes',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  const {view,policy}=project([a,b]);
  assert.equal(policy.calibration.minimumIndependentBattles,2);
  assert.equal(policy.calibration.status,'PROPOSED');
  assert.equal(view.publication,'PRIVATE_PREVIEW_ONLY');
  assert.equal(view.calibration,'PROPOSED');
  assert.equal(view.contextAdmission,'SOURCE_QUALIFIED');
  assert.equal(view.personalityProfile.policy.status,'PROPOSED');
  assert.equal(view.battleFeatures.length,10);
  assert.deepEqual(view.personalityProfile.sliders.map(x=>x.axis),axes);
  for(const slider of view.personalityProfile.sliders){
    assert.equal(slider.status,'READY',slider.axis);
    assert.equal(slider.independentBattles,2,slider.axis);
    assert.equal(typeof slider.value,'number',slider.axis);
    assert.ok(slider.value>=0&&slider.value<=100);
  }
  const amounts=Object.fromEntries(view.personalityProfile.sliders.map(x=>[x.axis,x.value]));
  assert.equal(amounts.BOOMER_AGGRESSOR,30);
  assert.equal(amounts.CAUTIOUS_BOLD,50);
  assert.equal(amounts.GUERRILLA_FRONTLINE,0);
  assert.equal(amounts.SPECIALIST_IMPROVISER,0);
  assert.equal(amounts.COMPACT_EXPANSIVE,33.33);
  view.battleFeatures.forEach(f=>validateSharedRecord('BattleFeature',f));
  validateSharedRecord('PersonalityProfile',view.personalityProfile);
  assert.deepEqual(project([a,b]).view,view);
});
test('two Games in one Battle, duplicated POV and retry are only one independent Battle',()=>{
  const a=game('battle-A','g1',1),sibling=game('battle-A','g2',2);
  const {view}=project([a,sibling]);
  assert.equal(view.battleFeatures.length,5);
  assert.ok(view.personalityProfile.sliders.every(s=>s.status==='DEVELOPING'&&
    s.value===null&&s.independentBattles===1));
  const next=game('battle-B','g1',1);
  const qualified=project([a,sibling,next]).view;
  assert.equal(qualified.battleFeatures.length,10);
  assert.ok(qualified.personalityProfile.sliders.every(s=>s.status==='READY'&&
    s.independentBattles===2));
});
test('corrected source, missing sibling and missing opportunity remove evidence, not create midpoint',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  const approved=taxonomy([a,b]),initial=project([a,b],approved).view;
  const changed=game('battle-A','g1-revision',1);
  const correction=project([changed,b],approved).view;
  // The replacement source lacks reviewed spatial classification, but its
  // authenticated complete cost commitment still supports the economic axis.
  for(const slider of correction.personalityProfile.sliders){
    if(slider.axis==='BOOMER_AGGRESSOR'){
      assert.equal(slider.status,'READY');
      assert.equal(slider.value,30);
      assert.equal(slider.independentBattles,2);
    }else{
      assert.equal(slider.status,'DEVELOPING',slider.axis);
      assert.equal(slider.value,null,slider.axis);
      assert.equal(slider.independentBattles,1,slider.axis);
    }
  }
  assert.notEqual(correction.personalityProfile.projectionRevision,initial.personalityProfile.projectionRevision);
  const missingCivilization=game('battle-B','g1',1);
  delete missingCivilization.statistics.matchFacts.players[0].civilization.rawId;
  const civGap=project([a,missingCivilization],approved).view;
  assert.equal(civGap.personalityProfile.sliders.find(s=>s.axis==='SPECIALIST_IMPROVISER').value,null);
  for(const axis of ['BOOMER_AGGRESSOR','CAUTIOUS_BOLD','COMPACT_EXPANSIVE'])
    assert.equal(civGap.personalityProfile.sliders.find(s=>s.axis===axis).status,'READY',axis);
  const missingSector=game('battle-B','g1',1);
  delete missingSector.statistics.participants[0].mapPresence.buildingSectors;
  const partial=project([a,missingSector],approved).view;
  assert.equal(partial.personalityProfile.sliders.find(s=>s.axis==='CAUTIOUS_BOLD').value,null);
  assert.equal(partial.personalityProfile.sliders.find(s=>s.axis==='BOOMER_AGGRESSOR').status,'READY');
  const newGame=game('battle-A','g2',2);
  const incomplete=grouped([a,b]);incomplete[0].gameIds.push(newGame.source.gameId);
  const policy=privatePersonalityPolicy(actor,[a,b],approved);
  const result=projectPrivatePersonalityHistory(actor,incomplete,'incomplete',policy.context,policy.calibration);
  assert.ok(result.personalityProfile.sliders.every(x=>x.value===null));
});
test('forged reviewed proof, wrong patch, map, start and subject aliases fail closed',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  const known=taxonomy([a,b]);
  const forged=structuredClone(known);
  forged.sourceProofs[a.source.sourceHash].sourceHash=hex('unrelated');
  assert.equal(privatePersonalityPolicy(actor,[a,b],forged).diagnostics.acceptedGameSources,1);
  for(const mutation of [
    x=>x.statistics.matchFacts.source.gameBuild=180059,
    x=>x.statistics.matchFacts.map.id=17,
    x=>x.statistics.matchFacts.rules.startingAgeId.value=1,
    x=>x.source.roster[0].playerId='outsider',
    x=>x.source.outcome.qualification='UNKNOWN_NOT_IN_CANONICAL_CONTRACT'
  ]){
    const changed=game('battle-A','g1',1);mutation(changed);
    const response=project([changed,b],known).view;
    assert.ok(response.personalityProfile.sliders.every(x=>x.value===null));
  }
  // An invalid source civilization remains unqualified. A genuine DIFFERENT
  // civilization is not a cross-Game comparison failure (covered separately).
  const invalidCivilization=game('battle-B','g1',1);
  invalidCivilization.statistics.matchFacts.players[0].civilization.rawId=0;
  const out=project([a,invalidCivilization],known).view;
  assert.equal(out.personalityProfile.sliders.find(x=>x.axis==='SPECIALIST_IMPROVISER').value,null);
  assert.equal(out.personalityProfile.sliders.find(x=>x.axis==='BOOMER_AGGRESSOR').status,'READY');
  assert.equal(admitPersonalityContext(a,'not-the-owner',proof(a)).context,null);
});
test('unreviewed military taxonomy and compact chronology leave only their axes Developing',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  const noFamily=taxonomy([a,b]);noFamily.militaryFamiliesByExactCiv={};
  const d=project([a,b],noFamily).view;
  assert.equal(d.personalityProfile.sliders.find(s=>s.axis==='SPECIALIST_IMPROVISER').value,null);
  const noChronology=game('battle-B','g1',1);
  delete noChronology.statistics.sharedEpisodeDelivery;
  const result=project([a,noChronology]).view;
  assert.equal(result.personalityProfile.sliders.find(s=>s.axis==='GUERRILLA_FRONTLINE').value,null);
});
test('production and normal private history cannot activate provisional numerical policy',async()=>{
  assert.equal(privatePersonalityE2EEnabled({FUNCTIONS_EMULATOR:'true',
    GCLOUD_PROJECT:'demo-example',AOF_PERSONALITY_PRIVATE_E2E:'source-proposed-v1'}),true);
  assert.equal(privatePersonalityE2EEnabled({FUNCTIONS_EMULATOR:'true',
    GCLOUD_PROJECT:'league-of-friends-production',AOF_PERSONALITY_PRIVATE_E2E:'source-proposed-v1'}),false);
  assert.equal(privatePersonalityE2EEnabled({GCLOUD_PROJECT:'demo-example',
    AOF_PERSONALITY_PRIVATE_E2E:'source-proposed-v1'}),false);
  const fixture=await ready();
  const defaultRead=await fixture.read();
  assert.ok(defaultRead.personality.personalityProfile.sliders.every(x=>x.value===null));
  const enabled={...fixture.input,env:{...fixture.input.env,AOF_PERSONALITY_PRIVATE_E2E:'source-proposed-v1'}};
  const pending=await readMyPersonalityHistory(enabled);
  assert.ok(pending.personality.personalityProfile.sliders.every(x=>x.value===null));
  assert.equal(pending.personality.calibration,'UNCONFIGURED','No historical review registry remains');
  const controlled=await readMyPersonalityHistory({...enabled,personalityTaxonomy:taxonomy([])});
  assert.equal(controlled.personality.calibration,'PROPOSED');
  await assert.rejects(readMyPersonalityHistory({...fixture.input,personalityTaxonomy:taxonomy([])}),
    e=>e.code==='failed-precondition');
  await assert.rejects(readMyPersonalityHistory({...enabled,request:{calibration:'forged'}}),
    e=>e.code==='invalid-argument');
});

test('reviewed STANDARD-start source contexts compare across ordinary map, civ and observed interval',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  b.statistics.matchFacts.map.id=140;
  b.statistics.matchFacts.rules.mapId.value=140;
  b.statistics.matchFacts.players[0].civilization.rawId=3;
  b.statistics.scope.observedUntilMs=960000;
  b.statistics.matchFacts.game.observedDurationMs=960000;
  const tax=taxonomy([a,b]);
  tax.sourceProofs[b.source.sourceHash].mapId=140;
  tax.sourceProofs[b.source.sourceHash].durationBucket={
    id:'TEST_REVIEWED_UNDER_30',lowerObservedMs:0,upperObservedMsExclusive:1800000,
    meaning:'OBSERVED_RECORDING_INTERVAL_ONLY'};
  tax.militaryFamiliesByExactCiv.BUILD_185872_CIV_3=['infantry','archers','cavalry'];
  const {view,policy}=project([a,b],tax);
  assert.equal(policy.diagnostics.acceptedGameSources,2);
  assert.equal(new Set(Object.keys(policy.calibration.anchors)).size,2);
  assert.equal(new Set(Object.values(policy.calibration.anchors)
    .map(x=>x.BOOMER_AGGRESSOR.comparisonGroup)).size,1);
  for(const axis of axes){
    const slider=view.personalityProfile.sliders.find(x=>x.axis===axis);
    assert.equal(slider.status,'READY',axis);
    assert.equal(slider.independentBattles,2,axis);
  }
  assert.equal(view.publication,'PRIVATE_PREVIEW_ONLY');
  // The exact civilization family can be withheld independently of every
  // other source-admitted axis; no fabricated civ opportunity is assumed.
  delete tax.militaryFamiliesByExactCiv.BUILD_185872_CIV_3;
  const incomplete=project([a,b],tax).view;
  assert.equal(incomplete.personalityProfile.sliders
    .find(x=>x.axis==='SPECIALIST_IMPROVISER').value,null);
  assert.equal(incomplete.personalityProfile.sliders
    .find(x=>x.axis==='BOOMER_AGGRESSOR').status,'READY');
});

test('unresolved winner does not invalidate source-qualified behavior if Battle history is ordered',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  b.source.outcome={qualification:'UNRESOLVED',resultRevision:null,winningPlayerIds:null};
  const {policy,view}=project([a,b]);
  assert.equal(policy.diagnostics.acceptedGameSources,2);
  assert.equal(view.battleFeatures.length,10);
  for(const slider of view.personalityProfile.sliders){
    assert.equal(slider.status,'READY',slider.axis);
    assert.equal(slider.independentBattles,2,slider.axis);
  }
  const removedClock=game('battle-B','g1',1);
  removedClock.source.outcome={qualification:'UNRESOLVED',resultRevision:null,winningPlayerIds:null};
  removedClock.match.firstCompletedAt=null;
  const notHistoricallyOrdered=project([a,removedClock]).view;
  assert.ok(notHistoricallyOrdered.personalityProfile.sliders.every(x=>x.value===null));
  // Unresolved without exactly canonical null winner/revision cannot forge admission.
  const forged=game('battle-B','g1',1);
  forged.source.outcome={qualification:'UNRESOLVED',resultRevision:1,winningPlayerIds:['p1']};
  assert.equal(privatePersonalityPolicy(actor,[a,forged],taxonomy([a,forged]))
    .diagnostics.acceptedGameSources,1);
});


const tick=n=>({toMillis:()=>n});
function approvedPersonalitySchedule(sources, override=()=>{}){
  // Two Battles in one Event. Their IDs are deliberately reverse-alphabetic:
  // chronological order must follow APPROVED match-plan slots, not IDs.
  const ids=sources.map(s=>s.source.battleId);
  const event={seasonId:'test-season',startsAt:tick(1000000),
    approvedMatchPlanId:'approved-plan',matchPlanStatus:'APPROVED',
    officialMatchIds:ids,warmupMatchIds:[]};
  const plan={status:'APPROVED',officialMatchIds:ids,matches:ids.map(()=>({}))};
  const sourceBattles=sources.map((s,i)=>{
    s.source.eventId='approved-event';s.source.seasonId='test-season';
    s.match.eventId='approved-event';s.match.seasonId='test-season';
    s.match.sourceMatchPlanId='approved-plan';s.match.matchNumber=i+1;
    return {battleId:s.source.battleId,match:s.match,event,planId:'approved-plan',
      plan,games:[{gameId:s.source.gameId,game:s.game}]};
  });
  override({sourceBattles,event,plan});
  return deriveSocialScheduleOrders(sourceBattles);
}
const scheduleProject=(sources,orders)=>{
  const policy=privatePersonalityPolicy(actor,sources,taxonomy(sources));
  return projectPrivatePersonalityHistory(actor,grouped(sources),
    bindingDigest([sources.map(s=>s.source),policy.calibration,orders]),
    policy.context,policy.calibration,orders);
};
test('Sol #203 exact positive: two genuine-shaped READY UNRESOLVED Battles without firstCompletedAt are source-behavior READY with approved schedule',()=>{
  const a=game('z-earlier','g1',1),b=game('a-later','g1',1);
  for(const x of [a,b]){
    x.match.firstCompletedAt=null;
    x.source.outcome={qualification:'UNRESOLVED',resultRevision:null,winningPlayerIds:null};
  }
  const orders=approvedPersonalitySchedule([a,b]);
  assert.ok(orders.every(x=>x.status==='ORDERED'&&x.order));
  assert.deepEqual(orders.map(x=>x.order.battle),[1,2]);
  const {personalityProfile,battleFeatures}=scheduleProject([b,a],orders);
  assert.equal(battleFeatures.length,10);
  const actual=Object.fromEntries(personalityProfile.sliders.map(x=>[x.axis,x.value]));
  assert.deepEqual(actual,{
    BOOMER_AGGRESSOR:30,CAUTIOUS_BOLD:50,GUERRILLA_FRONTLINE:0,
    SPECIALIST_IMPROVISER:0,COMPACT_EXPANSIVE:33.33
  });
  assert.ok(personalityProfile.sliders.every(x=>x.status==='READY'&&x.independentBattles===2));
  assert.equal(personalityProfile.policy.status,'PROPOSED');
  // Wrong alpha/order or timestamp cannot influence approved plan chronology.
  a.match.uploadedAt=tick(9000000);b.match.uploadedAt=tick(500);
  b.match.createdAt=tick(100);a.match.createdAt=tick(9999999);
  const repeated=scheduleProject([a,b],orders);
  assert.deepEqual(repeated.personalityProfile.sliders.map(x=>x.value),
    personalityProfile.sliders.map(x=>x.value));
});
test('Sol #203 nearest negatives: missing, wrong, revoked or ambiguous approved schedule cannot replace missing completion',()=>{
  const cases=[
    ({event})=>{event.matchPlanStatus='PROPOSED';},
    ({plan})=>{plan.status='REVOKED';},
    ({sourceBattles})=>{sourceBattles[0].match.matchNumber=2;},
    ({sourceBattles})=>{sourceBattles[1].match.sourceMatchPlanId='unapproved';},
    ({event})=>{delete event.startsAt;},
    ({event})=>{event.warmupMatchIds.push('z-earlier');}
  ];
  for(let i=0;i<cases.length;i++){
    const a=game('z-earlier','g1',1),b=game('a-later','g1',1);
    for(const x of [a,b]){
      x.match.firstCompletedAt=null;
      x.source.outcome={qualification:'UNRESOLVED',resultRevision:null,winningPlayerIds:null};
    }
    const orders=approvedPersonalitySchedule([a,b],cases[i]);
    assert.ok(orders.some(x=>x.status==='PENDING'),String(i));
    const view=scheduleProject([a,b],orders);
    assert.ok(view.personalityProfile.sliders.every(x=>x.value===null),String(i));
  }
  const a=game('z-earlier','g1',1),b=game('a-later','g1',1);
  for(const x of [a,b]){
    x.match.firstCompletedAt=null;
    x.source.outcome={qualification:'UNRESOLVED',resultRevision:null,winningPlayerIds:null};
  }
  const good=approvedPersonalitySchedule([a,b]);
  for(const corrupt of [
    order=>{order[1].eventId='wrong-event';},
    order=>{order[1].seasonId='wrong-season';},
    order=>{order[1].gameId='different-game';},
    order=>{order[1].order.game=2;},
    order=>{order[1].revision='untrusted';}
  ]){
    const modified=structuredClone(good);corrupt(modified);
    assert.ok(scheduleProject([a,b],modified).personalityProfile.sliders.every(x=>x.value===null));
  }
  const fraudulent=structuredClone(b);
  fraudulent.source.roster[0].playerId='somebody-else';
  assert.ok(scheduleProject([a,fraudulent],good).personalityProfile.sliders.every(x=>x.value===null));
});


test('Sol #203 axis isolation: source-proven observation without reviewed duration bucket or civ family keeps unrelated axes',()=>{
  const a=game('battle-A','g1',1),b=game('battle-B','g1',1);
  const tax=taxonomy([a,b]);
  // A true recorded clock does not become false simply because its exact
  // REVIEWED duration bucket no longer covers it.
  tax.sourceProofs[b.source.sourceHash].durationBucket.lowerObservedMs=3600000;
  delete b.statistics.matchFacts.players[0].civilization.rawId;
  const context=admitPersonalityContext(b,actor,tax.sourceProofs[b.source.sourceHash]);
  assert.equal(context.context,null);
  assert.equal(context.status,'PENDING');
  assert.equal(context.behaviorContext.startFamily,'STANDARD');
  assert.equal(context.behaviorContext.mapFamily,'LAND');
  assert.equal(context.behaviorContext.civilizationOpportunityKey,null);
  assert.equal(context.behaviorContext.durationFamily,null);
  assert.equal(context.behaviorContext.observedUntilMs,2400000);
  const view=project([a,b],tax).view;
  for(const axis of ['BOOMER_AGGRESSOR','CAUTIOUS_BOLD','GUERRILLA_FRONTLINE','COMPACT_EXPANSIVE']){
    const s=view.personalityProfile.sliders.find(v=>v.axis===axis);
    assert.equal(s.status,'READY',axis);
    assert.equal(s.independentBattles,2,axis);
  }
  assert.equal(view.personalityProfile.sliders.find(v=>v.axis==='SPECIALIST_IMPROVISER').value,null);
  // A *missing reviewed start* is categorically different: raw source
  // commitment remains visible but no READY cohort may be manufactured.
  tax.sourceProofs[b.source.sourceHash].startFamily='INVALID_NOT_REVIEWED';
  const pending=project([a,b],tax).view;
  // Only the source-supported resource-commitment axis remains comparable;
  // the unknown start must not be called STANDARD for tactical/army axes.
  assert.equal(pending.personalityProfile.sliders.find(v=>v.axis==='BOOMER_AGGRESSOR').status,'READY');
  for(const axis of ['CAUTIOUS_BOLD','GUERRILLA_FRONTLINE','SPECIALIST_IMPROVISER','COMPACT_EXPANSIVE'])
    assert.equal(pending.personalityProfile.sliders.find(v=>v.axis===axis).value,null,axis);
  const raw=admitPersonalityContext(b,actor,tax.sourceProofs[b.source.sourceHash]);
  assert.equal(raw.behaviorContext.startFamily,null);
  assert.equal(raw.behaviorContext.mapFamily,'LAND');
  // A forged roster is not a partial opportunity; it destroys source binding.
  b.source.roster[0].playerId='forged-subject';
  assert.equal(admitPersonalityContext(b,actor,tax.sourceProofs[b.source.sourceHash]).behaviorContext,null);
});

test('three distinct current Games inside BO3 unlock visibility but remain one Battle, five axes Developing',()=>{
  const games=[game('series-battle','g1',1),game('series-battle','g2',2),
    game('series-battle','g3',3)];
  // The fixture's source adapter omits the real GUID field because old
  // longitudinal engine tests didn't need it. Bind a distinct test-only GUID
  // here; the authenticated reader uses the original source GUID.
  const milestone=qualifyPersonalityGameUnlock(actor,games.map((g,i)=>({
    ...g.source,gameGuid:'CONTROLLED_BO3_GUID_'+(i+1)})));
  assert.equal(milestone.eligibleGames,3);
  assert.equal(milestone.status,'UNLOCKED');
  const {view}=project(games);
  assert.equal(view.battleFeatures.length,5);
  assert.ok(view.personalityProfile.sliders.every(s=>
    s.status==='DEVELOPING'&&s.value===null&&s.independentBattles===1));
  assert.equal(new Set(view.battleFeatures.map(f=>f.battleId)).size,1);
});

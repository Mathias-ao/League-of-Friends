import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSharedEconomicEvidence,readCurrentSharedEconomicEvidence} from '../lib/integration/sharedEconomicEvidence.js';
import {projectPrivatePersonalityHistory,projectPrivateSettlerExpansionistHistory} from '../lib/integration/personalityHistory.js';
import {qualifyPracticalBuild} from '../lib/engines/personalityV1/buildQualification.js';
import {standard} from './support/game-conditions.mjs';
import {ready} from './support/private-history-fixture.mjs';

function fixture(){
  const replay='a'.repeat(64), events='b'.repeat(64), stats='c'.repeat(64);
  const roster=[{playerId:'owner',replaySlot:1},{playerId:'other',replaySlot:2}];
  const game={id:'g1',gameNumber:1,players:roster.map(p=>({playerId:p.playerId})),matchId:'battle'};
  const scope={observedUntilMs:1_900_000,clock:'sum_of_observed_sync_increments'};
  const q=(value,id)=>({status:'QUALIFIED',value,reason:null,sourceEventIds:[id]});
  const bound={source:{contract:'AOF_SOCIAL_V1_SHARED_1',matchId:'battle',battleId:'battle',gameId:'g1',
    gameGuid:'original-guid',roster,sourceHash:replay,authorityRevision:'d'.repeat(64),mappingDigest:'e'.repeat(64),
    statisticsRevision:1,outcome:{qualification:'OFFICIAL'},artifactRefs:[
      {kind:'STATISTICS',digest:stats,generation:'5'},{kind:'RECORDED_EVENTS',digest:events,generation:'4'}]},
  match:{id:'battle',format:'ONE_V_ONE',opponentKind:'HUMAN'},game,statisticsArtifact:{sha256:stats,generation:'5'},
  statistics:{scope,source:{replaySha256:replay,recordedEventsSha256:events},
    matchFacts:{modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',
      source:{replaySha256:replay,gameBuild:188329},map:{id:9,width:120,height:120},
      game:{observedDurationMs:scope.observedUntilMs,bodyParseComplete:true,
        durationMeaning:'observed_recording_interval_not_proven_full_game'},
      headerFieldCandidates:{'map.restore_time':0},
      rules:{mapId:{status:'DECODED',value:9},startingAgeId:{status:'DECODED',value:0},
        startingResourcesId:{status:'DECODED',value:0}},
      players:roster.map(({replaySlot})=>({replaySlot,playerId:replaySlot,civilization:{rawId:4}}))},
    participants:roster.map(({replaySlot})=>({replaySlot,mapPresence:{homeAnchor:{method:'initial_town_center'}}})),
    sharedEconomicEvidence:{version:'AOF_SHARED_ECONOMIC_EVIDENCE_V1',windowMs:1_800_000,observedUntilMs:scope.observedUntilMs,
      participants:[{replaySlot:1,civilizationRawId:4,measures:{startingTownCenter:q({x:10,y:15},'initial'),
        additionalTownCenterSites:q(2,'build'),nominalAdditionalHousingCapacity:q(50,'house'),
        remoteEconomicClusters:q(3,'remote'),startingVillagers:{status:'PENDING',value:null,
          reason:'STARTING_VILLAGER_HEADER_COVERAGE'},plausibleNetVillagerRequests:q(65,'queue')}},
      {replaySlot:2,civilizationRawId:4,measures:{plausibleNetVillagerRequests:q(113,'other-private')}}]}}};
  const proof={version:'AOF_PERSONALITY_CONTEXT_PROOF_V1',status:'REVIEWED_SOURCE_CLASSIFICATION',
    referenceId:'controlled-test',sourceHash:replay,gameBuild:188329,mapId:9,
    startingAgeId:0,startingResourcesId:0,mapFamily:'LAND',startFamily:'STANDARD'};
  return {bound,proof};
}

test('independent source-bound measures select only the authenticated subject slot',()=>{
  const {bound,proof}=fixture(),out=projectSharedEconomicEvidence(bound,'owner',proof);
  assert.equal(out.measures.startingVillagers.value,null);
  assert.equal(out.measures.plausibleNetVillagerRequests.value,65);
  assert.equal(out.measures.remoteEconomicClusters.value,3);
  assert.doesNotMatch(JSON.stringify(out),/other-private/);
  assert.throws(()=>projectSharedEconomicEvidence(bound,'outsider',proof),/participant/);
});

test('a home chosen among several starting Town Centers stays Pending until a genuine recording confirms it',()=>{
  const {bound,proof}=fixture(),map=bound.statistics.participants[0].mapPresence;
  const read=count=>{map.startingTownCenters={observedCount:count};return projectSharedEconomicEvidence(bound,'owner',proof).measures;};
  assert.deepEqual(read(1).startingTownCenter.value,{x:10,y:15});
  for(const field of ['startingTownCenter','remoteEconomicClusters','additionalTownCenterSites'])
    assert.equal(read(2)[field].reason,'INITIAL_TOWN_CENTER_ANCHOR_UNVERIFIED');
});

test('missing old layer, corrected generation or unsupported comparable context stays Pending',()=>{
  const {bound,proof}=fixture();
  bound.statisticsArtifact.generation='8';
  assert.equal(projectSharedEconomicEvidence(bound,'owner',proof).measures.startingTownCenter.reason,
    'STATISTICS_REVISION_UNVERIFIED');
  bound.statisticsArtifact.generation='5';
  assert.equal(projectSharedEconomicEvidence(bound,'owner',{...proof,mapFamily:'HYBRID'}).measures.startingTownCenter.value,null);
  delete bound.statistics.sharedEconomicEvidence;
  assert.equal(projectSharedEconomicEvidence(bound,'owner',proof).measures.startingTownCenter.reason,
    'PRODUCER_LAYER_UNAVAILABLE');
});

test('clock mismatch leaves starting context and Game identities independent',()=>{
  const {bound,proof}=fixture();
  bound.statistics.sharedEconomicEvidence.observedUntilMs=1_800_001;
  const first=projectSharedEconomicEvidence(bound,'owner',proof);
  assert.equal(first.measures.remoteEconomicClusters.value,null);
  assert.deepEqual(first.measures.startingTownCenter.value,{x:10,y:15});
  bound.source.gameId=bound.game.id='g2';
  bound.game.gameNumber=2;
  const second=projectSharedEconomicEvidence(bound,'owner',proof);
  assert.equal(first.battleId,second.battleId);
  assert.notEqual(first.gameId,second.gameId);
});

test('private reader aborts if the verified active source is withdrawn while loading',async()=>{
  const f=await ready();
  const input={...f.input,request:{matchId:'m',gameId:'g'}};
  const previous=await readCurrentSharedEconomicEvidence(input);
  assert.equal(previous.measures.startingTownCenter.reason,'PRODUCER_LAYER_UNAVAILABLE');
  f.onDownload(()=>{f.rows.get(f.sourcePath).state='WITHDRAWN';});
  await assert.rejects(readCurrentSharedEconomicEvidence(input),error=>error.code==='aborted');
});

function settlementGame(id,number,home,remote,placements=6){
  const {bound}=fixture();
  bound.game.id=bound.source.gameId=id;
  bound.game.gameNumber=number;
  bound.source.gameGuid=id+'-guid';
  bound.source.sourceHash=bound.statistics.source.replaySha256=
    bound.statistics.matchFacts.source.replaySha256=String(number).repeat(64);
  bound.match.firstCompletedAt={toMillis:()=>1000+number};
  const facts=bound.statistics.matchFacts;
  bound.statistics.gameConditions=standard();
  for(const [key,value] of Object.entries({gameTypeId:0,multiplayer:true,lockTeams:true}))
    facts.rules[key]={status:'DECODED',value};
  for(const participant of bound.statistics.participants)participant.playerId=participant.replaySlot;
  const measures=bound.statistics.sharedEconomicEvidence.participants[0].measures;
  for(const [key,value] of Object.entries({homeEconomicClusters:home,remoteEconomicClusters:remote,
    uniqueEconomicPlacements:placements}))measures[key]={status:'QUALIFIED',value,reason:null,sourceEventIds:[key]};
  measures.plausibleNetVillagerRequests={status:'PENDING',value:null,reason:'QUEUE_COMMAND_COVERAGE'};
  return bound;
}

const battle=(...sources)=>({battleId:'battle',gameIds:['g1','g2'],sources});
const project=(...sources)=>projectPrivateSettlerExpansionistHistory('owner',[battle(...sources)],'test').battles[0];

test('one Battle averages the symmetric Game scores with Villager evidence Pending',()=>{
  const a=settlementGame('g1',1,1,1),b=settlementGame('g2',2,2,0);
  assert.equal(project(a,b).score,25);
  const legacy=projectPrivatePersonalityHistory('owner',[battle(a,b)],'test',
    game=>qualifyPracticalBuild(game,'owner').context);
  assert.equal(legacy.battleFeatures.find(row=>row.featureId==='COMPACT_EXPANSIVE').numerator,null);
});

test('missing Game, insufficient unique placements and unverified relocation each hold the Battle Pending',()=>{
  const a=settlementGame('g1',1,1,1);
  assert.equal(project(a).status,'PENDING');
  for(const [b,reason] of [[settlementGame('g2',2,2,2,5),'INSUFFICIENT_UNIQUE_ECONOMIC_PLACEMENTS'],
    [settlementGame('g2',2,0,2),'HOME_DEVELOPMENT_OR_RELOCATION_UNVERIFIED']]){
    const result=project(a,b);
    assert.equal(result.score,null);
    assert.ok(result.reasons.includes(reason),JSON.stringify(result));
  }
});

test('current revision recomputes or retracts the Battle and older evidence never supplies a fallback',()=>{
  const a=settlementGame('g1',1,1,1),b=settlementGame('g2',2,1,3);
  const original=project(a,b);
  assert.equal(original.score,62.5);
  b.source.statisticsRevision++;
  b.statistics.sharedEconomicEvidence.participants[0].measures.remoteEconomicClusters.value=0;
  const corrected=project(a,b);
  assert.equal(corrected.score,25);
  assert.notEqual(corrected.inputDigest,original.inputDigest);
  b.statisticsArtifact.generation='8';
  assert.equal(project(a,b).score,null);
  b.statisticsArtifact.generation='5';
  delete b.statistics.sharedEconomicEvidence.participants[0].measures.homeEconomicClusters;
  assert.equal(project(a,b).score,null);
});

// Owner decision, 23 December 2026 (08 section 9): every civilization counts together.
test('a different civilization in a required Game counts, but an unknown one holds the Battle Pending',()=>{
  const a=settlementGame('g1',1,1,1),b=settlementGame('g2',2,1,3);
  const play=id=>{
    b.statistics.matchFacts.players[0].civilization.rawId=id;
    b.statistics.sharedEconomicEvidence.participants[0].civilizationRawId=id;
  };
  play(7);
  assert.equal(project(a,b).score,62.5);
  play(null);
  assert.equal(project(a,b).score,null);
});

test('bounded Villager evidence is validated, subject-bound and fails closed',()=>{
  const b={status:'QUALIFIED',version:'AOF_VILLAGER_REQUEST_BOUNDS_V1',lower:44,upper:52,reason:null,sourceEventIds:['v1','v2']};
  const run=(mutate=()=>{})=>{const {bound,proof}=fixture();
    bound.statistics.sharedEconomicEvidence.participants[0].villagerRequestBounds=structuredClone(b);
    bound.statistics.sharedEconomicEvidence.participants[1].villagerRequestBounds={...b,sourceEventIds:['other-private']};
    mutate(bound);return projectSharedEconomicEvidence(bound,'owner',proof).villagerRequestBounds;};
  assert.deepEqual(run(),{lower:44,upper:52,sourceEventIds:['v1','v2']});
  const own=bound=>bound.statistics.sharedEconomicEvidence.participants[0].villagerRequestBounds;
  for(const [name,mutate] of Object.entries({
    inverted:x=>Object.assign(own(x),{lower:53}),
    version:x=>Object.assign(own(x),{version:'OTHER'}),
    pending:x=>Object.assign(own(x),{status:'PENDING'}),
    fraction:x=>Object.assign(own(x),{upper:52.5}),
    duplicateIds:x=>Object.assign(own(x),{sourceEventIds:['v1','v1']}),
    noIds:x=>Object.assign(own(x),{sourceEventIds:[]}),
    civ:x=>{x.statistics.sharedEconomicEvidence.participants[0].civilizationRawId=5;},
    shortClock:x=>{x.statistics.sharedEconomicEvidence.observedUntilMs=1_000;},
    provenance:x=>{x.statisticsArtifact.generation='6';},
  }))assert.equal(run(mutate),null,name);
});

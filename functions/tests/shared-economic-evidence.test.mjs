import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSharedEconomicEvidence,readCurrentSharedEconomicEvidence} from '../lib/integration/sharedEconomicEvidence.js';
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

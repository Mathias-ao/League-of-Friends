import test from 'node:test';
import assert from 'node:assert/strict';
import {attestedCostCoverage} from '../lib/integration/livingHistoryEvidence.js';
import {livingCatalogSha256} from '../lib/engines/personalityV1/livingMilitaryTaxonomy.js';

const build=188329,pin=livingCatalogSha256(build),V='AOF_ENTITY_CATALOG_V1_2';
const window=(total,n=10)=>({status:'COMPLETE_OBSERVED_POSITIVE_REQUEST_COVERAGE',positiveRequests:n,covered:n,
  unknownCost:0,invalid:0,coveredTotal:total,unknownCostEntities:[]});
const fixture=()=>({
  layer:{catalogSha256:pin,catalogSelection:{mode:'BUILD_EXACT',sourceGameBuild:build,sha256:pin},
    row:{costAttestation:{early:window(1200,8),whole:window(5400,20)}}},
  early:{total:1200,military:300},
  whole:{resourcesCommitted:{total:5400},coverage:{pricedRequestCommands:20}}});
const ok=f=>attestedCostCoverage(f.layer,build,V,f.early,f.whole);

test('automatic cost attestation requires producer selection, pinned digest and reconciled complete windows',()=>{
  assert.equal(ok(fixture()),true);
  const cases={
    override:f=>{f.layer.catalogSelection.mode='EXPLICIT_OVERRIDE';},
    fallback:f=>{f.layer.catalogSelection.mode='HISTORICAL_FALLBACK';},
    selectionBuild:f=>{f.layer.catalogSelection.sourceGameBuild=185872;},
    selectionDigest:f=>{f.layer.catalogSelection.sha256=livingCatalogSha256(185872);},
    layerDigest:f=>{f.layer.catalogSha256='0'.repeat(64);},
    missingSelection:f=>{delete f.layer.catalogSelection;},
    missingAttestation:f=>{delete f.layer.row.costAttestation;},
    incomplete:f=>{f.layer.row.costAttestation.whole.status='INCOMPLETE';},
    unknownCost:f=>{f.layer.row.costAttestation.early.unknownCost=1;},
    invalid:f=>{f.layer.row.costAttestation.whole.invalid=1;},
    uncovered:f=>{f.layer.row.costAttestation.whole.covered=19;},
    noRequests:f=>{Object.assign(f.layer.row.costAttestation.early,{positiveRequests:0,covered:0});},
    earlyTotalMismatch:f=>{f.early.total=1199;},
    wholeTotalMismatch:f=>{f.whole.resourcesCommitted.total=5401;},
    pricedCountMismatch:f=>{f.whole.coverage.pricedRequestCommands=21;},
  };
  for(const [name,mutate] of Object.entries(cases)){
    const f=fixture();mutate(f);
    assert.equal(ok(f),false,name);
  }
  const f=fixture();
  assert.equal(attestedCostCoverage(f.layer,185872,V,f.early,f.whole),false,'other build pin');
  assert.equal(attestedCostCoverage(f.layer,180059,V,f.early,f.whole),false,'unpinned build');
  assert.equal(attestedCostCoverage(f.layer,build,'AOF_ENTITY_CATALOG_V1_1',f.early,f.whole),false,'catalogue version');
});

// Measurement- and reader-level regressions on a controlled 188329 source (NOT genuine replay bytes).
import {standard} from './support/game-conditions.mjs';
import {livingGameMeasurements} from '../lib/integration/livingHistoryEvidence.js';
import {LIVING_HISTORY_BALANCE as config} from '../lib/engines/personalityV1/livingHistoryConfig.js';
import {automaticSourceProof} from '../lib/queries/getMyLivingHistory.js';
import {sourceItem,hash,owner} from './support/practical-personality-fixture.mjs';

const producer=hash('pinned-producer');
function controlled(){
  const item=sourceItem(1),{source,statistics:s}=item,clock=2_400_000;
  source.artifactRefs=[{kind:'ORIGINAL',digest:source.sourceHash,generation:'7'},
    {kind:'RECORDED_EVENTS',digest:hash('events'),generation:'7'},{kind:'STATISTICS',digest:hash('stats'),generation:'7'}];
  item.statisticsArtifact={sha256:hash('stats'),generation:7};
  item.producerRevision=producer;item.sourceAttestationRevision=hash('current');
  s.entityCatalogVersion=V;
  s.gameConditions=standard();
  s.source={replaySha256:source.sourceHash,recordedEventsSha256:hash('events')};
  s.scope.clock='sum_of_observed_sync_increments';
  const f=s.matchFacts;
  f.source.gameBuild=build;f.game.bodyParseComplete=true;f.headerFieldCandidates={'de.mod':'','map.restore_time':0};
  Object.assign(f.map,{width:120,height:120});
  for(const [k,value] of Object.entries({gameTypeId:0,multiplayer:true,lockTeams:true}))
    f.rules[k]={status:'DECODED',value};
  f.result={postgameEvidence:[{timestampMs:clock,decoded:{world_time:clock},sourceEventId:'post',operationOrdinal:9}],
    resignationEvidence:[{atMs:clock,disconnected:false,sourceEventId:'resign',operationOrdinal:8,replaySlot:2}]};
  const p=s.participants[0];
  p.economy.resourceCommitment={modelVersion:'AOF_RESOURCE_COMMITMENT_V1',resourcesCommitted:{total:5400},
    coverage:{unpricedRequestCommands:0,pricedRequestCommands:20}};
  p.military.militarySpend={resources:1800,unpricedMilitaryCommandAmount:0};
  const row=slot=>({replaySlot:slot,earlyCommitment:{total:1200,military:300},
    costAttestation:{early:window(1200,8),whole:window(5400,20)}});
  s.livingHistoryEvidence={version:'AOF_LIVING_HISTORY_STATISTICS_V1',observedUntilMs:clock,catalogSha256:pin,
    catalogSelection:{mode:'BUILD_EXACT',sourceGameBuild:build,sha256:pin},participants:[row(1),row(2)]};
  return item;
}
const pm=(item,proof)=>livingGameMeasurements(item,owner,config,proof).axes.PROSPEROUS_MILITARIST.observation.status;

test('automatic Prosperous–Militarist qualifies only on the pinned 188329 catalogue digest and selection',()=>{
  const auto={automaticCostProducer:true};
  assert.equal(pm(controlled(),auto),'QUALIFIED');
  assert.equal(pm(controlled(),undefined),'PENDING','no producer proof');
  const mismatches={
    layerDigest:i=>{i.statistics.livingHistoryEvidence.catalogSha256=livingCatalogSha256(185872);},
    selectionDigest:i=>{i.statistics.livingHistoryEvidence.catalogSelection.sha256=livingCatalogSha256(185872);},
    otherBuildSource:i=>{i.statistics.matchFacts.source.gameBuild=185872;},
    fallback:i=>{i.statistics.livingHistoryEvidence.catalogSelection.mode='HISTORICAL_FALLBACK';},
  };
  for(const [name,mutate] of Object.entries(mismatches)){
    const item=controlled();mutate(item);
    assert.equal(pm(item,auto),'PENDING',name);
  }
  // A reviewed proof for another catalogue cannot qualify this source either.
  assert.equal(pm(controlled(),{costCatalogSha256:livingCatalogSha256(185872)}),'PENDING','reviewed other digest');
});

test('the reader offers the producer proof only for a current source of the exact pinned automatic producer',()=>{
  const runtime={automatic:true,processorRevision:producer};
  assert.deepEqual(automaticSourceProof(runtime,controlled()),{automaticCostProducer:true,automaticOpportunityProducer:true});
  const cases={
    reviewedMode:[{...runtime,automatic:false},null],
    missingRuntime:[null,null],
    noProcessor:[{automatic:true},null],
    otherProcessor:[{...runtime,processorRevision:hash('other')},null],
    staleProducer:[runtime,i=>{i.producerRevision=hash('old-producer');}],
    missingAttestation:[runtime,i=>{delete i.sourceAttestationRevision;}],
    missingOriginal:[runtime,i=>{i.source.artifactRefs=i.source.artifactRefs.filter(r=>r.kind!=='ORIGINAL');}],
  };
  for(const [name,[pinned,mutate]] of Object.entries(cases)){
    const item=controlled();mutate?.(item);
    assert.equal(automaticSourceProof(pinned,item),null,name);
  }
});

test('the Economy mark uses Villager bounds only when both bounds reach the same mark',()=>{
  const q=(value,id)=>({status:'QUALIFIED',value,reason:null,sourceEventIds:[id]});
  const economy=(bounds,exact,nominal)=>{
    const item=controlled(),s=item.statistics;
    for(const row of s.livingHistoryEvidence.participants)Object.assign(row,{requestCoverage30:true,militaryRequests:[]});
    const measures=slot=>({uniqueEconomicPlacements:q(6,'place'+slot),additionalTownCenterSites:q(2,'tc'+slot),
      plausibleNetVillagerRequests:exact===undefined?{status:'PENDING',value:null,reason:'COMPETING_TOWN_CENTER_WORKLOAD_UNVERIFIED',sourceEventIds:[]}:q(exact,'v'+slot)});
    s.sharedEconomicEvidence={version:'AOF_SHARED_ECONOMIC_EVIDENCE_V1',windowMs:1_800_000,
      observedUntilMs:s.scope.observedUntilMs,participants:[1,2].map(slot=>({replaySlot:slot,civilizationRawId:slot+1,
        measures:measures(slot),villagerRequestBounds:bounds&&{status:'QUALIFIED',version:'AOF_VILLAGER_REQUEST_BOUNDS_V1',
          ...bounds,reason:null,sourceEventIds:['b'+slot]},
        villagerRequestNominalWorkloadBounds:nominal&&{status:'QUALIFIED',
          version:'AOF_VILLAGER_REQUEST_BOUNDS_NOMINAL_WORKLOAD_V1',...nominal,reason:null,sourceEventIds:['n'+slot]}}))};
    return livingGameMeasurements(item,owner,config,{automaticCostProducer:true}).marks.ECONOMY;
  };
  // Approved rows: 45 Villagers with 2 additional TCs -> 1; 35 -> 0.5.
  assert.deepEqual(economy({lower:46,upper:60}),{status:'QUALIFIED',value:1});
  assert.deepEqual(economy({lower:36,upper:44}),{status:'QUALIFIED',value:.5});
  assert.equal(economy({lower:40,upper:60}).status,'PENDING','bounds straddle a threshold');
  assert.equal(economy(null).status,'PENDING','no bounds and no exact measure');
  assert.deepEqual(economy({lower:10,upper:20},50),{status:'QUALIFIED',value:1},'exact measure takes precedence');
  // Nominal-workload model: used only when the conservative bounds straddle.
  assert.deepEqual(economy({lower:0,upper:60},undefined,{lower:46,upper:60}),{status:'QUALIFIED',value:1});
  assert.equal(economy({lower:0,upper:60},undefined,{lower:40,upper:60}).status,'PENDING','nominal bounds straddle');
  assert.deepEqual(economy({lower:0,upper:30},undefined,{lower:46,upper:60}),{status:'QUALIFIED',value:0},
    'conservative agreement wins');
  assert.deepEqual(economy(null,undefined,{lower:46,upper:60}),{status:'QUALIFIED',value:1});
});

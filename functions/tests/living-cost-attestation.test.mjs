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

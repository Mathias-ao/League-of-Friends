import test from 'node:test';
import assert from 'node:assert/strict';

process.env.GCLOUD_PROJECT||='demo-profile-veil';
const {veiledPairs}=await import('../lib/queries/getPlayerProfile.js');

const stage={status:'ACTIVE',state:'ESTABLISHED',stageId:'ARCHRIVAL',historicalPeakStageId:'ARCHRIVAL'};
const pair={pairId:'a:b',relationshipEngineVersion:'1',relationshipRulesConfigured:true,
  tracks:{rivalry:stage,hostility:stage,bond:stage},chronicle:[{entryId:'e',title:'First meeting',tracksTouched:['hostility']}]};

test('no track, stage or peak leaves the profile read, and another Retainer\'s pairs never do',()=>{
  assert.deepEqual(veiledPairs([pair],false),[]);
  const own=veiledPairs([pair],true);
  assert.equal(own[0].chronicle[0].title,'First meeting','shared Battle facts remain the owner\'s');
  assert.doesNotMatch(JSON.stringify(own),/ARCHRIVAL|"ESTABLISHED"|"ACTIVE"|"hostility"\]/);
  assert.equal(own[0].relationshipRulesConfigured,false);
});

const {SEALED_WAR_ROOM}=await import('../lib/domain/grandOpening.js');

test('the legacy War Room block carries no rivalry-derived state at all',()=>{
  assert.deepEqual({...SEALED_WAR_ROOM},{visible:false,status:'CLOSED',openedAt:null,openedByRivalryId:null,
    canChallenge:false,qualifiedRivals:[],viewerRivalries:[],pendingIncomingChallenge:null});
});

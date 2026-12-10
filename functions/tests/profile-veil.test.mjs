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

const {veiledWarRoom}=await import('../lib/domain/grandOpening.js');

test('before the opening the whole War Room block carries nothing derived from rivalries',()=>{
  const rival={pairId:'a:b',rivalryScore:40,encounters:9,status:'QUALIFIED'};
  const season={visible:true,status:'OPEN',openedAt:'2026-01-01T00:00:00.000Z'};
  const qualified={...season,openedByRivalryId:'a:b',canChallenge:true,qualifiedRivals:[rival],viewerRivalries:[rival],
    pendingIncomingChallenge:{sourceRivalryId:'a:b'}};
  assert.deepEqual(veiledWarRoom(qualified,false),{...season,openedByRivalryId:null,canChallenge:false,
    qualifiedRivals:[],viewerRivalries:[],pendingIncomingChallenge:null});
  assert.deepEqual(veiledWarRoom(qualified,true),qualified);
});

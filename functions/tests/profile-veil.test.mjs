import test from 'node:test';
import assert from 'node:assert/strict';

process.env.GCLOUD_PROJECT||='demo-profile-veil';
const {memoryFirestore}=await import('./support/memory-firestore.mjs');
const {db}=await import('../lib/config/firebase.js');
const {getPlayerProfile}=await import('../lib/queries/getPlayerProfile.js');
const {buildPlayerPage}=await import('../lib/pages/playerPage.js');

const stage={status:'ACTIVE',state:'ESTABLISHED',stageId:'ARCHRIVAL',historicalPeakStageId:'ARCHRIVAL'};
const pair={pairId:'a:b',playerOneId:'a',playerTwoId:'b',relationshipEngineVersion:'1',relationshipRulesConfigured:true,
  relationship:{rivalry:stage,hostility:stage,bond:stage},chronicle:[{entryId:'e',title:'First meeting',tracksTouched:['hostility']}]};

test('no track, stage or peak leaves the profile read or its stored page, and another Retainer\'s pairs never do',async()=>{
  const rows=memoryFirestore([['leagueState/singleton',{activeSeasonId:null}],['relationships/a:b',pair],
    ...['a','b'].flatMap(id=>[['players/'+id,{steamName:id,role:'PLAYER',membershipStatus:'ACTIVE'}],['authLinks/'+id,{playerId:id}]])]);
  const read=async(uid,playerId)=>(await getPlayerProfile.run({auth:{uid},data:{playerId}})).relationships;
  assert.deepEqual(await read('b','a'),[]);
  const own=await read('a','a');
  assert.equal(own[0].chronicle[0].title,'First meeting','shared Battle facts remain the owner\'s');
  assert.equal(own[0].otherPlayer.playerId,'b');
  const hidden=/ARCHRIVAL|"ESTABLISHED"|"ACTIVE"|hostility"\]/;
  assert.doesNotMatch(JSON.stringify(own),hidden);
  assert.equal(own[0].relationshipRulesConfigured,false);
  const page=await db.runTransaction(tx=>buildPlayerPage(tx,'a'));
  assert.doesNotMatch(JSON.stringify(page),hidden);
  assert.doesNotMatch(JSON.stringify(page.shared),/First meeting|a:b/);
  assert.ok(rows.has('relationships/a:b'));
});

const {SEALED_WAR_ROOM}=await import('../lib/domain/grandOpening.js');

test('the legacy War Room block carries no rivalry-derived state at all',()=>{
  assert.deepEqual({...SEALED_WAR_ROOM},{visible:false,status:'CLOSED',openedAt:null,openedByRivalryId:null,
    canChallenge:false,qualifiedRivals:[],viewerRivalries:[],pendingIncomingChallenge:null});
});

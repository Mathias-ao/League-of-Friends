/** The Unbroken over the real occurrence authority on the Firestore emulator: no injected order. The same five
 * decided Games end the streak or not depending only on the approved occurrence records, and Battles without a
 * proven order never invent a streak. Source envelopes are synthetic post-binding fixtures, not genuine-source proof. */
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {readCurrentBattleOccurrenceInputs} from '../lib/commands/results/battleOccurrence.js';
import {BATTLE_OCCURRENCE_VERSION,occurrenceSourceBinding} from '../lib/integration/battleOccurrence.js';
import {readMyUnbroken} from '../lib/queries/getMyUnbroken.js';

assert.match(process.env.GCLOUD_PROJECT??'',/^demo-/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
const season='S1',env={AOF_UNBROKEN_V1:'v1'};
await db.doc('leagueState/singleton').set({activeSeasonId:season});
await db.doc('seasons/'+season).set({status:'ACTIVE'});

const players=['a','b'].map((playerId,i)=>({playerId,team:i+1}));
const ids=['w1','w2','w3','w4','loss'];
async function seed(id,index,winner){
  const eventId=id+'-event',sourceHash=String(index+1).padStart(64,'0'),gameId='G1',guid='unbroken-guid-'+id;
  const result={type:'TEAM_WIN',winnerTeam:players.find(p=>p.playerId===winner).team,winningPlayerIds:[winner],
    losingPlayerIds:[winner==='a'?'b':'a'],source:'RECORDING_VERIFIED',sourceGameId:gameId,revision:1};
  const mr=db.doc('matches/'+id);
  await Promise.all([
    db.doc('events/'+eventId).set({seasonId:season,officialMatchIds:[],warmupMatchIds:[id]}),
    mr.set({eventId,seasonId:season,format:'ONE_V_ONE',participants:players,status:'COMPLETED',matchNumber:0,
      scoringSnapshot:{rules:{act:'WARMUP'}},canonicalResult:result,seriesRule:{maxGames:1,gamesRequiredToWin:1}}),
    mr.collection('games').doc(gameId).set({players,gameNumber:1,status:'COMPLETED',canonicalResult:result,
      activeReplayStatisticsId:sourceHash,replayStatisticsRevision:1,recordingResultBinding:{sourceHash}}),
    db.doc('matches/'+id+'/games/'+gameId+'/replaySources/'+sourceHash).set({state:'READY',matchId:id,gameId,sourceHash,
      originalRecording:{sha256:sourceHash,generation:'7'},recordedEvents:{sha256:'c'.repeat(64),generation:'7'},
      statistics:{sha256:'d'.repeat(64),generation:'7'},processorRevision:'e'.repeat(64),
      playerMapping:players.map((p,i)=>({playerId:p.playerId,replaySlot:i+1})),matchFacts:{game:{guid}},
      ordinaryUploadVersion:'AOF_NATIVE_PLAYER_UPLOAD_V1',uploadedAt:Timestamp.fromMillis(100000)}),
    db.doc('recordingGameClaims/'+Buffer.from(guid).toString('hex')).set({matchId:id,gameId,sourceHash})]);
}
async function prove(id,position){
  const gameId='G1';
  const sourceBinding=await db.runTransaction(async tx=>occurrenceSourceBinding(await readCurrentBattleOccurrenceInputs(tx,id)));
  assert.ok(sourceBinding,'the real reader binds '+id);
  await db.doc('matches/'+id+'/occurrence/current').set({version:BATTLE_OCCURRENCE_VERSION,battleId:id,status:'APPROVED',
    revision:1,sourceBinding,bounds:[{gameId,notBeforeMs:position*100+10,notAfterMs:position*100+80}],precedes:[],
    proof:{kind:'ADMIN_REVIEWED'}});
}
for(const [index,id] of ids.entries())await seed(id,index,id==='loss'?'b':'a');

const read=async()=>{
  const current=(await readMyUnbroken(db,'a',env)).current;
  return [current.state,current.wins,current.commemoration?.streak??null,current.commemoration?.status??null];
};
// Nothing proven: five decided Games, but no order, so no streak and no claim either way.
const unproven=await read();
assert.equal(unproven[2],null);assert.notEqual(unproven[0],'EARNED');

// Proven order, the defeat last: four wins, then the loss.
const prove5=async order=>{for(const [position,id] of order.entries())await prove(id,position);};
await prove5(['w1','w2','w3','w4','loss']);
assert.deepEqual(await read(),['ENDED',4,4,'ENDED_BY_DEFEAT'],'earned, then ended by the later defeat');

// The same Games, the defeat third: the fourth win never completes an undefeated run.
await prove5(['w1','w2','loss','w3','w4']);
assert.deepEqual(await read(),['ENDED',4,null,null],'a defeat before the fourth win ends it unearned, with no streak to commemorate');

// Four wins proven in order but the defeat unproven: it cannot be placed, so nothing is claimed either way.
await prove5(['w1','w2','w3','w4']);
await db.doc('matches/loss/occurrence/current').delete();
assert.deepEqual(await read(),['PENDING_ORDER',4,null,null],'an unproven Battle never invents a streak');
console.log('unbroken emulator: real occurrence order proven');

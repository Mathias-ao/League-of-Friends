import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {attachRecordingOriginal,beginRecordingSubmission} from '../lib/services/recordingIngress.js';
import {matchPlayWindow} from '../lib/services/eventTiming.js';
import {getBattleReckoning,submitBattleReckoning,requestBattleReckoningReview} from '../lib/commands/events/battleReckoning.js';

const project='demo-aof-native-player';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.match(host,/^(127\.0\.0\.1|localhost):[0-9]+$/,'Use an isolated local Firestore emulator.');

test('authorized participants can seal concurrently, reveal once and suspend the reveal on source withdrawal',async()=>{
  process.env.AOF_RECKONING_V1='enabled';
  const eventId='test-reckoning',matchId=eventId+'-1';
  const roster=['a','b','c'].map(key=>eventId+'-'+key);
  const outsider=eventId+'-other';
  const match=db.collection('matches').doc(matchId);
  const game=match.collection('games').doc('g1');
  const hash='1'.repeat(64);
  const source=game.collection('replaySources').doc(hash);
  const kickoff=Timestamp.fromMillis(Date.now()-1000);
  const players=roster.map(playerId=>({playerId}));
  await Promise.all([...roster,outsider].flatMap(playerId=>[
    db.collection('players').doc(playerId).set({membershipStatus:'ACTIVE',role:playerId===outsider?'ADMIN':'PLAYER'}),
    db.collection('authLinks').doc(playerId).set({playerId}),
  ]));
  await db.collection('events').doc(eventId).set({status:'ACTIVE', startsAt:kickoff});
  await match.set({seasonId:eventId,eventId,format:'FFA',status:'READY',participants:players,
    scoringSnapshot:{rules:{act:'MAIN'}},playOpensAt:kickoff});
  const auth=uid=>({uid});
  const submit=(uid,kind,eliminatorPlayerId)=>submitBattleReckoning.run({auth:auth(uid),data:{matchId,kind,eliminatorPlayerId}});
  const get=uid=>getBattleReckoning.run({auth:auth(uid),data:{matchId}});
  await assert.rejects(getBattleReckoning.run({data:{matchId}}),error=>error.code==='unauthenticated');
  await assert.rejects(get(outsider),error=>error.code==='not-found');
  await assert.rejects(submit(roster[0],'ELIMINATED_BY',roster[0]),error=>error.code==='invalid-argument');
  await game.set({players,status:'READY'});
  const round=(await game.get()).data();
  const battle=(await match.get()).data();
  const actor={playerId:roster[0],authUid:roster[0],role:'PLAYER'};
  const beforeReceipt=await get(roster[0]);
  assert.equal(beforeReceipt.phase,'PENDING');
  assert.equal(beforeReceipt.canSubmit,false);
  await assert.rejects(submit(roster[0],'UNATTRIBUTED'),error=>error.code==='failed-precondition');
  const ingress=await beginRecordingSubmission(db,{
    matchId,gameId:game.id,actor,fileName:'test.aoe2record',sourceHash:hash,receivedAt:Date.now(),
    mode:'NATIVE_UPLOAD_V1',deferred:true,preflight:{match:battle,game:round,window:matchPlayWindow(battle)},
  });
  assert.equal((await get(roster[0])).canSubmit,false,'a reservation is not a durable receipt');
  await attachRecordingOriginal(db,ingress.lease,actor,{
    sha256:hash,bytes:100,generation:'1',path:'native-replay-evidence/'+matchId+'/'+game.id+'/'+hash+'/source.aoe2record',
  });
  assert.equal((await get(roster[0])).canSubmit,true);
  const results=await Promise.all([
    submit(roster[0],'ELIMINATED_BY',roster[1]),
    submit(roster[1],'SURVIVED'),
    submit(roster[2],'STANDING_DEFEAT'),
  ]);
  assert.deepEqual(results.map(view=>view.phase),['COLLECTING','COLLECTING','COLLECTING']);
  assert.ok((await get(roster[1])).participants.every(row=>row.submitted && !row.testimony));
  const result={revision:1,source:'RECORDING_VERIFIED',type:'PLAYER_WIN',winningPlayerIds:[roster[1]]};
  await game.set({players,status:'COMPLETED',canonicalResult:result,recordingResultBinding:{sourceHash:hash},activeReplayStatisticsId:hash});
  await source.set({state:'READY',sourceHash:hash,matchId,gameId:'g1'});
  // Battle canonical result is the aggregate, whose accepted Game carries the recording binding.
  await match.update({status:'COMPLETED',canonicalResult:{...result,source:'ADMIN_RESOLVED',sourceGameId:'g1'}});
  const revealed=await Promise.all([get(roster[0]),get(roster[2])]);
  assert.deepEqual(revealed.map(view=>view.phase),['REVEALED','REVEALED']);
  assert.equal(revealed[0].participants[0].testimony.eliminatorPlayerId,roster[1]);
  assert.equal(revealed[0].participants[1].officialWinner,true);
  assert.equal(revealed[0].participants[1].survival,'UNKNOWN');
  await assert.rejects(submit(roster[0],'RESIGNED'),error=>error.code==='failed-precondition');
  const dispute=uid=>requestBattleReckoningReview.run({auth:auth(uid),data:{matchId,fallenPlayerId:roster[0]}});
  await assert.rejects(dispute(roster[2]),error=>error.code==='failed-precondition');
  assert.equal((await dispute(roster[1])).participants[0].attributionDisputed,true);
  assert.equal((await dispute(roster[1])).participants[0].attributionDisputed,true);
  const stored=(await db.collection('battleReckonings').where('matchId','==',matchId).get()).docs;
  assert.equal(stored.length,1);
  assert.ok(stored[0].data().revealedAt instanceof Timestamp);
  const base64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const now=Math.floor(Date.now()/1000);
  for(const uid of [roster[0],outsider,null]){
    const claims={sub:uid,user_id:uid,iat:now,exp:now+3600,aud:project,
      iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'custom'}};
    const token=base64({alg:'none',typ:'JWT'})+'.'+base64(claims)+'.';
    const response=await fetch('http://'+host+'/v1/projects/'+project+'/databases/(default)/documents/'+stored[0].ref.path,
      uid?{headers:{authorization:'Bearer '+token}}:undefined);
    assert.equal(response.status,403);
  }
  await source.update({state:'WITHDRAWN'});
  const withdrawn=await get(roster[2]);
  assert.equal(withdrawn.phase,'PENDING');
  assert.equal(withdrawn.canSubmit,false);
  assert.ok(withdrawn.participants.every(row=>!row.testimony && row.officialWinner===null));
  await source.update({state:'READY'});
  assert.equal((await get(roster[0])).phase,'REVEALED');
});

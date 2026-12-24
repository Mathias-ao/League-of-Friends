import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {FFA_RESIGNATION_ORDER,QUALIFIED_FFA_ELIMINATION_ADAPTERS,produceFFAPlacements} from '../lib/engines/ffaPlacementProducer.js';
import {verifiedFFAPlacements,verifiedPlacementPolicy} from '../lib/engines/ffaPlacements.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {computeMatchRewards} from '../lib/engines/rewardEngine.js';
import {reconcileFFAPlacementEvidence} from '../lib/triggers/ffaPlacements.js';
// Synthetic evidence in the worker's shape. It tests the wiring and never qualifies the adapter.
const ENABLED=[FFA_RESIGNATION_ORDER];
const HASH='a'.repeat(64),OTHER='b'.repeat(64),ids=['p1','p2','p3','p4','p5'];
/** Slot 1 wins; `out` lists the others as they left, first to last. */
function facts(hash=HASH,out=[5,4,3,2],over={}) {
  const eliminations=out.map((n,i)=>({replayPlayerId:n,atMs:(i+1)*1000,operationOrdinal:i,sourceEventId:'op-'+i,outcome:'ELIMINATED'}));
  return {source:{replaySha256:hash},players:[1,2,3,4,5].map(n=>({playerId:n,replaySlot:n})),game:{observedDurationMs:out.length*1000},
    result:{eliminationOutcomeEvidence:{adapterVersion:FFA_RESIGNATION_ORDER,sourceHash:hash,coverage:'COMPLETE',limits:[],
      diplomacyEnabled:false,restoredGame:false,eliminations,...over}}};
}
const binding={policy:'ELIMINATION_ORDER',sourceStatisticsId:HASH,replaySha256:HASH,resultRevision:1,rosterIds:ids,winnerIds:['p1'],
  replayPlayerMapping:ids.map((playerId,i)=>({playerId,replayPlayerId:i+1}))};
const order=result=>[...result.qualifiedFFAPlacements.ranks].sort((a,b)=>a.rank-b.rank).map(r=>r.playerId+':'+r.rank);

test('the resignation order stays off until genuine standard FFA recordings confirm it',()=>{
  assert.deepEqual([...QUALIFIED_FFA_ELIMINATION_ADAPTERS],[]);
  assert.equal(produceFFAPlacements(facts(),binding).state,'PENDING');
});
test('a proven order becomes places behind the official winner',()=>{
  assert.deepEqual(order(produceFFAPlacements(facts(),binding,ENABLED)),['p1:1','p2:2','p3:3','p4:4','p5:5']);
  const tied=facts();tied.result.eliminationOutcomeEvidence.eliminations[2].atMs=4000;
  assert.deepEqual(order(produceFFAPlacements(tied,binding,ENABLED)),['p1:1','p2:2','p3:2','p4:4','p5:5']);
});
test('a doubtful order is Pending with the most fundamental reason, never a guess',()=>{
  const reason=(limits,over={})=>{
    const result=produceFFAPlacements(facts(HASH,undefined,{coverage:'INCOMPLETE',limits,...over}),binding,ENABLED);
    assert.equal(result.state,'PENDING');assert.equal(result.qualifiedFFAPlacements,null);return result.reason;
  };
  assert.match(reason(['ORDER_NOT_PROVEN']),/so close together/);
  assert.match(reason(['ORDER_NOT_PROVEN','RESIGNATION_MISSING']),/no recorded resignation/);
  assert.match(reason(['DIPLOMACY_NOT_EXCLUDED']),/teams were not locked/);
  assert.match(reason(['DISCONNECTED_OR_UNREAD_DEPARTURE']),/disconnected/);
  assert.match(reason(['A_LATER_LIMIT']),/incompatible coverage/);assert.match(reason(undefined),/incompatible coverage/);
  assert.match(reason([],{coverage:'COMPLETE',restoredGame:true}),/incompatible coverage/);
  assert.match(reason([],{coverage:'COMPLETE',diplomacyEnabled:true}),/incompatible coverage/);
});
test('the official winner decides: a conflict or a shared win gives no places',()=>{
  assert.match(produceFFAPlacements(facts(),{...binding,winnerIds:['p2']},ENABLED).reason,/conflicts with the official winner/);
  assert.match(produceFFAPlacements(facts(),{...binding,winnerIds:['p1','p2']},ENABLED).reason,/exactly one official winner/);
});

const rules=(act,diplomacyEnabled=false)=>seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V2',act,diplomacyEnabled,
  placementPolicy:act==='MAIN'&&!diplomacyEnabled?'ELIMINATION_ORDER':'NONE',emperorPlayerId:null});
test('Warmups verify the order although their stored scoring gives no places',()=>{
  assert.equal(verifiedPlacementPolicy({format:'FFA',scoringSnapshot:rules('WARMUP')}),'ELIMINATION_ORDER');
  assert.equal(verifiedPlacementPolicy({format:'FFA',scoringSnapshot:rules('MAIN')}),'ELIMINATION_ORDER');
  assert.equal(verifiedPlacementPolicy({format:'FFA',scoringSnapshot:{rules:{...rules('MAIN').rules,placementPolicy:'OBJECTIVE_RANK'}}}),'OBJECTIVE_RANK');
  for(const match of [{format:'FFA',scoringSnapshot:rules('WARMUP',true)},{format:'FFA',scoringSnapshot:rules('MAIN',true)},
    {format:'FFA',scoringSnapshot:{rules:{...rules('WARMUP').rules,diplomacyEnabled:null}}},{format:'TWO_V_TWO',scoringSnapshot:rules('MAIN')},
    {format:'FFA'},null])assert.equal(verifiedPlacementPolicy(match),'NONE');
});

function league(act,{diplomacy=false}={}) {
  const players=ids.map((playerId,i)=>({playerId,slot:i+1,team:null}));
  const result={revision:1,winningPlayerIds:['p1'],sourceGameId:'G1'},scoringSnapshot=rules(act,diplomacy);
  const source=(hash,matchFacts)=>({state:'READY',matchId:'m',gameId:'G1',sourceHash:hash,matchFacts,
    playerMapping:ids.map((playerId,i)=>({playerId,replaySlot:i+1}))});
  const db=memoryFirestore([['matches/m',{format:'FFA',status:'COMPLETED',participants:players,canonicalResult:result,scoringSnapshot,createdAt:Timestamp.now()}],
    ['matches/m/games/G1',{status:'COMPLETED',players,canonicalResult:result,activeReplayStatisticsId:HASH}],
    ['matches/m/games/G1/replaySources/'+HASH,source(HASH,facts())],
    ['matches/m/games/G1/replaySources/'+OTHER,source(OTHER,facts(OTHER,[2,3,4,5]))]]);
  const merge=(path,change)=>db.set(path,{...db.get(path),...change});
  return {db,merge,scoringSnapshot,row:(hash=HASH)=>db.get('matches/m/games/G1/replaySources/'+hash),
    settle:adapters=>reconcileFFAPlacementEvidence('m','G1',adapters??ENABLED)};
}
for(const act of ['MAIN','WARMUP'])test(act+': corrections, disputes, withdrawal and replacement rebuild the places',async()=>{
  const {db,merge,row,settle,scoringSnapshot}=league(act),frozen=structuredClone(scoringSnapshot);
  const gamePath='matches/m/games/G1',correct=change=>{const canonicalResult={...db.get(gamePath).canonicalResult,...change};
    merge(gamePath,{canonicalResult});merge('matches/m',{canonicalResult});};
  await settle();const first=structuredClone(row().qualifiedFFAPlacements);
  assert.deepEqual(order(row()),['p1:1','p2:2','p3:3','p4:4','p5:5']);
  const written=row();await settle();assert.equal(row(),written,'a repeated delivery writes nothing');

  merge(gamePath,{activeResultDisputeId:'d1'});await settle();assert.equal(row().qualifiedFFAPlacements,null);
  merge(gamePath,{activeResultDisputeId:null});correct({revision:2,winningPlayerIds:['p2']});
  await settle();assert.equal(row().qualifiedFFAPlacements,null);assert.match(row().placementQualification.reason,/conflicts/);
  correct({revision:3,winningPlayerIds:['p1']});await settle();
  assert.deepEqual(row().qualifiedFFAPlacements,{...first,resultRevision:3});

  // Another recording of the same Game takes over. Places come from the active recording only.
  merge(gamePath,{activeReplayStatisticsId:OTHER});await settle();
  assert.deepEqual(order(row(OTHER)),['p1:1','p5:2','p4:3','p3:4','p2:5']);
  const read=(hash,active)=>verifiedFFAPlacements(row(hash).qualifiedFFAPlacements,{...binding,resultRevision:3,sourceStatisticsId:active,replaySha256:active});
  assert.equal(read(HASH,OTHER),null);assert.ok(read(OTHER,OTHER));
  // A withdrawn recording leaves no active source for a reader to bind to.
  merge(gamePath,{activeReplayStatisticsId:null});await settle();assert.equal(read(OTHER,null),null);
  merge(gamePath,{activeReplayStatisticsId:HASH});await settle();assert.deepEqual(row().qualifiedFFAPlacements,{...first,resultRevision:3});
  assert.deepEqual(db.get('matches/m').scoringSnapshot,frozen);
});
test('diplomatic FFAs never get places, and the released list keeps everything Pending',async()=>{
  const diplomatic=league('MAIN',{diplomacy:true});await diplomatic.settle();
  assert.equal(diplomatic.row().placementQualification,undefined);
  const released=league('WARMUP');await reconcileFFAPlacementEvidence('m','G1');
  assert.equal(released.row().placementQualification.state,'PENDING');assert.equal(released.row().qualifiedFFAPlacements,null);
});
test('verified Warmup places change no Season Points',()=>{
  const {qualifiedFFAPlacements}=produceFFAPlacements(facts(),binding,ENABLED);
  const rewards=placementEvidence=>computeMatchRewards({format:'FFA',mutualWarmup:true,participants:ids.map((playerId,i)=>({playerId,slot:i+1,team:null})),
    canonicalResult:{revision:1,winningPlayerIds:['p1']},context:{affectsLeaguePoints:true},scoringSnapshot:rules('WARMUP'),
    placementEvidence,placementSourceBinding:{...binding,policy:'NONE'}});
  assert.deepEqual(rewards(qualifiedFFAPlacements),rewards(null));
  assert.ok(rewards(qualifiedFFAPlacements).every(row=>row.leaguePoints.placement===0&&row.placementState==='NOT_APPLICABLE'));
});

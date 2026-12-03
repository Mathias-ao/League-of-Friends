import assert from 'node:assert/strict';
import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {rebuildPowerRatings, DEFAULT_POWER_RATING_CONFIG} from '../lib/engines/powerRatingEngine.js';
import {processPowerRatings,POWER_RATING_REBUILD_LIMITS} from '../lib/commands/processing/processPowerRatings.js';
import {SYSTEM_RESULT_PROCESSING_ACTOR as actor} from '../lib/services/resultProcessingActor.js';
import {memoryFirestore} from './support/memory-firestore.mjs';

const participants=[{playerId:'a',team:1},{playerId:'b',team:2}];
const result=(winner='a',revision=1)=>({type:'TEAM_WIN',winnerTeam:winner==='a'?1:2,winnerPlayerId:null,
  winningPlayerIds:[winner],losingPlayerIds:[winner==='a'?'b':'a'],revision});
const battle=(canonicalResult=result())=>({matchId:'m',format:'ONE_V_ONE',participants,canonicalResult,orderAtMs:10});

test('legacy PLAYER_WIN 1v1 normalizes to the same Elo result without rewriting canonical input',()=>{
  const single={...result(),type:'PLAYER_WIN',winnerTeam:null,winnerPlayerId:'a'};
  assert.deepEqual(rebuildPowerRatings([battle(single)]),rebuildPowerRatings([battle()]));
  assert.equal(single.type,'PLAYER_WIN');
  const asymmetric={...battle(),format:'ASYMMETRIC_TEAM',
    participants:[...participants,{playerId:'c',team:2}],canonicalResult:{...result(),losingPlayerIds:['b','c']}};
  assert.equal(rebuildPowerRatings([asymmetric]).history.length,3);
});

test('contradictory rating winners, loser sets and participant identities fail closed',()=>{
  for(const broken of [{...result(),winnerTeam:3},{...result(),winningPlayerIds:['b']},
    {...result(),losingPlayerIds:['a']},{...result(),winningPlayerIds:['a','a']},
    {...result(),type:'PLAYER_WIN',winnerPlayerId:'b',winnerTeam:null}]){
    assert.throws(()=>rebuildPowerRatings([battle(broken)]),/contradictory rating outcome/);
  }
  assert.throws(()=>rebuildPowerRatings([{...battle(),participants:[participants[0],{...participants[1],playerId:'a'}]}]),/contradictory/);
});

const input={matchId:'m',requestId:'rating-system'};
const ledger='leagueState/singleton';
const job=(id,rev)=>`processingJobs/MATCH_RESULT_${id}_R${rev}`;
const completed=(id,canonicalResult=result())=>({...battle(canonicalResult),matchId:id,status:'COMPLETED',
  context:{affectsPowerRating:true},firstCompletedAt:Timestamp.fromMillis(id==='m'?10:20)});
const pending=revision=>({status:'PENDING',resultRevision:revision,pendingSteps:['POWER_RATING'],completedSteps:[]});
function fixture(){
  return memoryFirestore([[ledger,{}],['players/a',{goldBalance:7}],['players/b',{goldBalance:2}],
    ['matches/m',completed('m')],['matches/n',completed('n')],[job('m',1),pending(1)]]);
}

test('superseded, missing and stale jobs cannot publish any rating writes',async()=>{
  const rows=fixture();
  await assert.rejects(processPowerRatings(input,actor,2),/older result revision/);
  rows.set(job('m',1),{...pending(1),status:'SUPERSEDED'});
  await assert.rejects(processPowerRatings(input,actor),/current result processing job/);
  rows.delete(job('m',1));
  await assert.rejects(processPowerRatings(input,actor),/No processing job/);
  assert.equal(rows.get('players/a').currentPowerRating,undefined);
  assert.equal(rows.get(ledger).powerRatingProjection,undefined);
  assert.equal(rows.has('players/a/ratingHistory/m'),false);
});

test('a manual rebuild cannot publish after its administrator link changes',async()=>{
  const rows=fixture();
  rows.set('players/operator',{role:'ADMIN',membershipStatus:'ACTIVE'});
  rows.set('authLinks/uid',{playerId:'a'});
  await assert.rejects(processPowerRatings(input,{source:'ADMIN',playerId:'operator',authUid:'uid'}),
    error=>error.code==='permission-denied');
  assert.equal(rows.get(ledger).powerRatingProjection,undefined);
  assert.equal(rows.get(job('m',1)).status,'PENDING');
  rows.set('authLinks/uid',{playerId:'operator'});
  await processPowerRatings(input,{source:'ADMIN',playerId:'operator',authUid:'uid'});
  const previous=rows.get('players/a/ratingHistory/m');
  await assert.rejects(processPowerRatings(input,{source:'ADMIN',playerId:'operator',authUid:'uid'}),
    error=>error.code==='already-exists');
  assert.equal(rows.get('players/a/ratingHistory/m'),previous);
});

test('a complete-read or atomic-write overflow leaves the previous generation and job untouched',async()=>{
  const rows=fixture();
  await processPowerRatings(input,actor,1);
  const prior=rows.get(ledger).powerRatingProjection;
  rows.set(job('m',1),pending(1));
  const assertUnchanged=()=>{
    assert.equal(rows.get(ledger).powerRatingProjection,prior);
    assert.equal(rows.get(job('m',1)).status,'PENDING');
    assert.equal(rows.get('players/a').goldBalance,7);
  };
  const playerPaths=Array.from({length:POWER_RATING_REBUILD_LIMITS.players},(_,i)=>'players/extra'+i);
  for(const path of playerPaths)rows.set(path,{});
  await assert.rejects(processPowerRatings(input,actor,1),/complete player read budget/);
  assertUnchanged();
  for(const path of playerPaths)rows.delete(path);
  const historyPaths=Array.from({length:POWER_RATING_REBUILD_LIMITS.transactionWrites},(_,i)=>'players/a/ratingHistory/stale'+i);
  for(const path of historyPaths) rows.set(path,{sourceRevision:1});
  await assert.rejects(processPowerRatings(input,actor,1),/complete atomic write budget/);
  assert(historyPaths.every(path=>rows.has(path)));
  assertUnchanged();
});

test('transaction retry rebuilds from the latest profile and a corrected non-trigger Battle',async()=>{
  const rows=fixture();
  const runTransaction=db.runTransaction;
  const retry=Symbol('transaction conflict');
  const config={...DEFAULT_POWER_RATING_CONFIG,baseRating:1200};
  let conflicted=false;
  Object.defineProperty(db,'runTransaction',{configurable:true,value:async callback=>{
    try { return await runTransaction(tx=>callback({...tx,update:(ref,data)=>{
      if(!conflicted){
        conflicted=true;
        rows.set('matches/n',completed('n',result('b',2)));
        rows.set('powerRatingProfiles/new',{profileVersion:1,engineVersion:'POWER_RATING_ENGINE_V1',config});
        rows.set(ledger,{powerRatingProfileId:'new'});
        throw retry;
      }
      return tx.update(ref,data);
    }})); }
    catch(error){if(error!==retry)throw error;return runTransaction(callback);}
  }});
  const response=await processPowerRatings(input,actor,1);
  const expected=rebuildPowerRatings([battle(),{...battle(result('b',2)),matchId:'n',orderAtMs:20}],config);
  assert.equal(conflicted,true);
  assert.equal(response.powerRatingProfile.id,'new');
  assert.equal(rows.get('players/a').currentPowerRating,expected.projections[0].currentPowerRating);
  assert.equal(rows.get('players/a/ratingHistory/n').sourceRevision,2);
  assert.equal(rows.get('matches/n').canonicalResult.winnerTeam,2);
  assert.equal(rows.get('players/a').goldBalance,7);
  assert.equal(rows.get(job('m',1)).status,'COMPLETED');
  const generation=rows.get(ledger).powerRatingProjection.generation;
  const {committedPowerRatingBinding}=await import('../lib/engines/powerRatingBinding.js');
  const persisted=rows.get('players/a');
  assert.equal(rows.get(ledger).powerRatingProjection.playerBindings.a,
    committedPowerRatingBinding(generation,'a',persisted.currentPowerRating,persisted.powerRatingGames,persisted.provisionalRating));
  const previousHistory=rows.get('players/a/ratingHistory/n');
  await processPowerRatings(input,actor,1);
  assert.equal(rows.get(ledger).powerRatingProjection.generation,generation);
  assert.equal(rows.get('players/a/ratingHistory/n'),previousHistory);
});

// Synthetic Battles on the Firestore emulator: Statistics, awards and records change in one step or not at all.
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {queueResultProcessingJob} from '../lib/commands/results/resultSupport.js';
import {processAchievements} from '../lib/commands/processing/processAchievements.js';
import {processRecords} from '../lib/commands/processing/processRecords.js';
import {processStatistics} from '../lib/commands/processing/processStatistics.js';
import {ACHIEVEMENT_ENGINE_VERSION} from '../lib/engines/achievementEngine.js';
import {REPLAY_PLAYER_AGGREGATES_VERSION} from '../lib/engines/replayPlayerAggregates.js';
import {interceptTransactions} from './support/intercept-transactions.mjs';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
const actor={source:'SYSTEM',authUid:'SYSTEM',playerId:null},start=1_700_000_000_000;
const input=matchId=>({requestId:'statistics-'+matchId,matchId});
const reset=()=>fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`,{method:'DELETE'});
const participants=(...teams)=>teams.flatMap((ids,i)=>ids.map(playerId=>({playerId,team:i+1})));
function match(order,winners,losers,seasonId='S'){
  const at=Timestamp.fromMillis(start+order*3_600_000);
  return {status:'COMPLETED',format:winners.length===1?'ONE_V_ONE':winners.length===2?'TWO_V_TWO':winners.length===3?'THREE_V_THREE':'FOUR_V_FOUR',
    seasonId,participants:participants(winners,losers),processingState:'PENDING',completedAt:at,firstCompletedAt:at,
    canonicalResult:{type:'TEAM_WIN',winnerTeam:1,winnerPlayerId:null,revision:1,winningPlayerIds:winners,losingPlayerIds:losers,source:'PLAYER_CONFIRMED',acceptedAt:at},
    context:{affectsPowerRating:true,affectsLifetimeStats:true,affectsSeasonStats:true}};
}
async function battle(id,data){
  await db.doc('matches/'+id).set(data);
  await db.runTransaction(async tx=>queueResultProcessingJob(tx,{matchId:id,gameId:'g',seasonId:'S',eventId:null,revision:1,previousRevision:null,correctionCaseId:null}));
}
const job=async id=>(await db.doc(`processingJobs/MATCH_RESULT_${id}_R1`).get()).data();
/** Every stored row with its commit time, so an untouched row can be told from an identical rewrite. */
async function rows(...groups){
  const found=(await Promise.all(groups.map(group=>db.collectionGroup(group).get()))).flatMap(result=>result.docs);
  return new Map(found.map(row=>[row.ref.path,{data:row.data(),written:row.updateTime.valueOf()}]));
}
const statistics=()=>rows('statistics','opponentStats','teammateStats');
const values=map=>Object.fromEntries([...map].map(([path,{data:{rebuiltAt:_,...data}}])=>[path,data]).sort(([a],[b])=>a<b?-1:1));
const players=async ids=>Promise.all(ids.map(id=>db.doc('players/'+id).set({role:'PLAYER',membershipStatus:'ACTIVE',goldBalance:0})));

await reset();
await db.doc('seasons/S').set({status:'ACTIVE'});await players(['a','b','c','d','e','f']);
await battle('m1',match(1,['a','b'],['c','d']));await processStatistics(input('m1'),actor);
const first=await statistics();
assert.equal(first.size,4+4+8+4);

// Only the players of the new Battle are written.
await battle('m2',match(2,['e'],['a']));await processStatistics(input('m2'),actor);
const second=await statistics();
for(const [path,row] of second){
  const touched=/^players\/[ae]\/(statistics|opponentStats\/[ae]$)|^seasons\/S\/statistics\/[ae]$/.test(path);
  assert.equal(first.get(path)?.written===row.written,!touched,path);
}
assert.equal(second.get('players/a/statistics/lifetime').data.matchesPlayed,2);
await processStatistics(input('m2'),actor);
assert.deepEqual(await statistics(),second,'a duplicate run writes no statistics');

// Fail after the first of many writes. Everything stays as it was, and the retry completes it.
await battle('m3',match(3,['a','c','e'],['b','d','f']));
let writes=0,restore=interceptTransactions(db,name=>{if(name==='set'&&++writes===2)throw new Error('Injected outage.');});
await assert.rejects(processStatistics(input('m3'),actor),/Injected outage/);restore();
assert.equal(writes,2);
assert.deepEqual(await statistics(),second);assert.ok((await job('m3')).pendingSteps.includes('STATISTICS'));
await processStatistics(input('m3'),actor);

// An older rebuild that started first and commits last still includes the newer Battle.
await battle('m4',match(4,['b'],['c']));
let release,arrived;const gate=new Promise(resolve=>{release=resolve;}),reading=new Promise(resolve=>{arrived=resolve;});
let held=false;
restore=interceptTransactions(db,async(name,ref)=>{if(name==='get'&&ref.path==='players/f/teammateStats'&&!held){held=true;arrived();await gate;}});
const older=processStatistics(input('m4'),actor);await reading;restore();
const newer=(async()=>{await battle('m5',match(5,['d'],['f']));await processStatistics(input('m5'),actor);})();
await new Promise(resolve=>setTimeout(resolve,500));release();
await Promise.all([older,newer]);
const overlapped=await statistics();
assert.equal(overlapped.get('players/f/statistics/lifetime').data.matchesPlayed,2);
assert.equal(overlapped.get('players/b/statistics/lifetime').data.matchesPlayed,3);

// Any order of processing gives the same rows as one rebuild from nothing.
for(const path of overlapped.keys())await db.doc(path).delete();
await processStatistics(input('m1'),actor);
assert.deepEqual(values(await statistics()),values(overlapped));

// A withdrawn Battle leaves no row behind.
await db.doc('matches/m2').update({status:'VOID'});await processStatistics(input('m1'),actor);
assert.equal((await statistics()).get('players/e/statistics/lifetime').data.matchesPlayed,1);
assert.equal((await statistics()).get('players/a/opponentStats/e'),undefined);

// Awards and records.
const definition=(achievementId,metric,threshold)=>db.doc('achievementDefinitions/'+achievementId).set({achievementId,name:achievementId,description:'A test award.',
  status:'ACTIVE',scope:'LIFETIME',definitionVersion:1,engineVersion:ACHIEVEMENT_ENGINE_VERSION,rule:{metric,operator:'GTE',threshold}});
await definition('PLAYED','MATCHES_PLAYED',1);await definition('WON','MATCHES_WON',1);
restore=interceptTransactions(db,(()=>{let sets=0;return name=>{if(name==='set'&&++sets===3)throw new Error('Injected outage.');};})());
await assert.rejects(processAchievements(input('m1'),actor),/Injected outage/);restore();
assert.equal((await rows('achievements')).size,0);
await processAchievements(input('m1'),actor);
const awards=await rows('achievements');assert.ok(awards.size>6);
await processAchievements(input('m3'),actor);
assert.deepEqual(await rows('achievements'),awards,'an unchanged award is left alone');
await db.doc('achievementDefinitions/WON').update({status:'INACTIVE'});await processAchievements(input('m4'),actor);
const revoked=await rows('achievements');assert.equal(revoked.size,awards.size);
for(const [path,row] of revoked)assert.equal(row.data.status,path.includes('WON')?'REVOKED':'ACTIVE');

const aggregate=(playerId,value)=>({schemaVersion:REPLAY_PLAYER_AGGREGATES_VERSION,playerId,gamesAnalyzed:1,totalActions:1,totalDurationSeconds:1,weightedAverageRawApm:value,strategyCounts:{},
  ageResearch:Object.fromEntries(['feudal','castle','imperial'].map(age=>[age,{samples:0,averageResearchStartSeconds:null,fastestResearchStart:null}])),
 
  highestPeak30sRawApm:{value,matchId:'m1',gameId:'g'},highestPeak60sRawApm:{value,matchId:'m1',gameId:'g'}});
await db.doc('players/a/statistics/replayLifetime').set(aggregate('a',200));
await processRecords(input('m1'),actor);
const records=await rows('leagueRecords');assert.ok(records.size>0);
await db.doc('players/b/statistics/replayLifetime').set(aggregate('b',300));
restore=interceptTransactions(db,name=>{if(name==='set')throw new Error('Injected outage.');});
await assert.rejects(processRecords(input('m3'),actor),/Injected outage/);restore();
assert.deepEqual(await rows('leagueRecords'),records,'the standing records stay');
await processRecords(input('m3'),actor);
assert.notDeepEqual(await rows('leagueRecords'),records);

// The largest league: 64 players who have all met, over 2,000 Battles. Rewriting every row is the worst case.
await reset();
const ids=Array.from({length:64},(_,i)=>'retainer-with-a-long-id-'+String(i).padStart(3,'0'));
await db.doc('seasons/S').set({status:'ACTIVE'});await db.doc('seasons/T').set({status:'ACTIVE'});await players(ids);
const writer=db.bulkWriter();
for(let i=0;i<2000;i++){
  // A different stride and offset each time, so that everyone meets everyone.
  const order=ids.map((_,k)=>ids[(i%64+k*(1+Math.floor(i/64)*2))%64]),size=1+i%4;
  writer.set(db.doc('matches/large-'+String(i).padStart(5,'0')),match(i,order.slice(0,size),order.slice(size,2*size),i%2?'S':'T'));
}
await writer.close();
await battle('last',match(3000,[ids[0]],[ids[1]]));
let commits=0;restore=interceptTransactions(db,name=>{if(name==='set')commits++;});
const began=Date.now(),full=await processStatistics(input('last'),actor);
const elapsed=Date.now()-began;
const megabytes=[...await statistics()].reduce((sum,[path,row])=>sum+path.length+JSON.stringify(row.data).length,0)/1024/1024;
console.log(JSON.stringify({battles:full.canonicalMatches,rowsWritten:commits,megabytes:Number(megabytes.toFixed(1)),fullRewriteMs:elapsed}));
assert.ok(megabytes<6,'the worst case fits one commit');
assert.equal(full.lifetimePlayers,64);assert.ok(commits>6000);
commits=0;await battle('next',match(3001,ids.slice(0,4),ids.slice(4,8)));
commits=0;await processStatistics(input('next'),actor);restore();
console.log(JSON.stringify({rowsWrittenForOneBattle:commits}));
assert.ok(commits<100);
console.log('Statistics rebuild passed.');
process.exit(0);

// Synthetic Battles on the Firestore emulator: Statistics, awards and records change in one step or not at all.
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {queueResultProcessingJob} from '../lib/commands/results/resultSupport.js';
import {processRecords} from '../lib/commands/processing/processRecords.js';
import {processStatistics} from '../lib/commands/processing/processStatistics.js';
import {getStorage} from 'firebase-admin/storage';
import {HONOUR_FACTS_VERSION,projectHonourFacts} from '../lib/engines/honourFacts.js';
import {SEASON_SHOWCASE_VERSION} from '../lib/engines/seasonShowcaseProjection.js';
import {EXPERIENCE_VERSION,statisticsBindingKey} from '../lib/engines/statisticsExperience.js';
import {competitiveRecordsChanged,refreshCompetitiveRecords,oweSeasonRecords,readTrophies} from '../lib/services/competitiveRecordsProjection.js';
import {statisticsMetadata} from '../lib/services/statisticsExperienceProjection.js';
import {interceptTransactions} from './support/intercept-transactions.mjs';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
// No Storage here: a file that has to be read is a failed connection, never a call to a real bucket.
process.env.FIREBASE_STORAGE_EMULATOR_HOST='127.0.0.1:1';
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

// Records. The Statistics and the measures are written by hand; reading a real file is proven in the upload suite.
const conditions={version:1,mapId:{value:9,source:'t'},moddedMap:{value:false,source:'t'},waterPercent:{value:0,source:'t'},waterPercentMax:{value:0,source:'t'},
  sharedLandmass:{value:true,source:'t'},...Object.fromEntries(Object.entries({startingAge:0,endingAge:3,resources:0,population:200,speed:1.7,visibility:0,treaty:0,
    customScenario:false,dataMod:false,cheats:false,empireWars:false,turbo:false,suddenDeath:false,allTechnologies:false}).map(([key,value])=>[key,{value,source:'t'}])),
  players:[1,2].map(replaySlot=>({replaySlot,...Object.fromEntries(Object.entries({townCenters:1,villagers:3,usualVillagers:3,militaryBuildings:0}).map(([key,value])=>[key,{value,source:'t'}]))}))};
async function recorded(id,sourceHash,apm,measure=true){
  const battle=(await db.doc('matches/'+id).get()).data(),ref=db.doc(`matches/${id}/games/g`);
  const players=battle.participants,playerMapping=players.map((player,i)=>({replaySlot:i+1,playerId:player.playerId}));
  const game={status:'COMPLETED',canonicalResult:battle.canonicalResult,players,completedAt:battle.completedAt,activeReplayStatisticsId:sourceHash,replayStatisticsRevision:1};
  const metadata=statisticsMetadata(id,'g',battle,game,{sourceHash,playerMapping}),bindingKey=statisticsBindingKey(metadata);
  await ref.collection('replaySources').doc(sourceHash).set({state:'READY',sourceHash,matchId:id,gameId:'g',playerMapping,
    experience:{version:EXPERIENCE_VERSION,seasonShowcaseVersion:SEASON_SHOWCASE_VERSION,bindingKey,gameConditions:conditions,durationMs:1_800_000,warnings:[],episodes:[],evidenceTruncated:false,
      players:players.map(({playerId},i)=>({playerId,values:{apm:apm-i,army20:40*(apm-i)},models:{apm:'v1',army20:'v1'},unavailable:{},responseTimes:[],details:[]}))}});
  await ref.set(game);
  // Everything else in this Game is unread.
  const unread=projectHonourFacts({participants:[]},playerMapping);
  if(measure)await db.doc(`honourFacts/${id}__g`).set({version:HONOUR_FACTS_VERSION,sourceHash,revision:1,bindingKey,
    facts:{...unread,methods:{PLACEMENTS:'v1',HONOUR:'v1',OPENING:'v1',REQUESTS:'v1'},players:unread.players.map(own=>({...own,handicapPercent:100}))}});
}
const apm=async(path='leagueRecords')=>(await db.doc(path+'/AR2_REC_APM').get()).data();
const holder=async path=>{const row=await apm(path);return row&&[row.holders.map(own=>own.playerId).join(),row.value];};
await db.doc('leagueRecords/HIGHEST_PEAK_30S_RAW_APM').set({code:'HIGHEST_PEAK_30S_RAW_APM'});
await db.doc('players/a/achievements/OLD').set({name:'An award of the old engine',status:'ACTIVE'});
const distinctions=async()=>Object.fromEntries([...await rows('achievements')].map(([path,row])=>[path.split('/')[1]+' '+path.split('/')[3],row.data.rankName]));
await battle('r1',match(20,['a'],['b']));await battle('r2',match(21,['c'],['d']));
await recorded('r1','1'.repeat(64),50);await recorded('r2','2'.repeat(64),70);
await processRecords(input('r1'),actor);assert.equal(await holder(),undefined,'the job asks for a rebuild and is done');
assert.ok(!(await job('r1')).pendingSteps.includes('RECORDS'));
await refreshCompetitiveRecords();
assert.deepEqual(await holder(),['c',70]);assert.deepEqual(await holder('seasons/S/replayRecords'),['c',70]);
assert.equal((await db.doc('leagueRecords/HIGHEST_PEAK_30S_RAW_APM').get()).exists,false,'records of the old import are gone');
assert.deepEqual(await distinctions(),{'a AR2_ACH_MILITARY_INVESTMENT_20':'Initiate','c AR2_ACH_MILITARY_INVESTMENT_20':'Practiced','d AR2_ACH_MILITARY_INVESTMENT_20':'Practiced'},'and so are the old awards');
const awards=await rows('achievements');
assert.ok((await db.doc('leagueRecords/AR2_REC_WIN_STREAK').get()).data().value>=2);
const records=await rows('leagueRecords');
await processRecords(input('r2'),actor);await refreshCompetitiveRecords();assert.deepEqual(await rows('leagueRecords'),records,'a repeat writes no record');assert.deepEqual(await rows('achievements'),awards);

// A better Game whose recording cannot be reached just now: its result is done, and the standing records stay.
await battle('r3',{...match(22,['e'],['f']),eventId:'E'});await recorded('r3','3'.repeat(64),90,false);
await db.doc('matches/r3/games/g/replaySources/'+'3'.repeat(64)).update({statistics:{path:'none',sha256:'0'.repeat(64)}});
await processRecords(input('r3'),actor);assert.ok(!(await job('r3')).pendingSteps.includes('RECORDS'));
await assert.rejects(refreshCompetitiveRecords());assert.deepEqual(await rows('leagueRecords'),records);
// A Season that ends meanwhile gets its records once they can be rebuilt.
await db.runTransaction(async tx=>oweSeasonRecords(tx,'S'));await db.doc('seasons/S').update({status:'COMPLETED'});
await recorded('r3','3'.repeat(64),90);
restore=interceptTransactions(db,(()=>{let sets=0;return name=>{if(name==='set'&&++sets===2)throw new Error('Injected outage.');};})());
await assert.rejects(refreshCompetitiveRecords(),/Injected outage/);restore();
assert.deepEqual(await rows('leagueRecords'),records,'a rebuild that fails half-way changes nothing');assert.deepEqual(await rows('achievements'),awards);
await refreshCompetitiveRecords();assert.deepEqual(await holder('seasons/S/replayRecords'),['e',90]);
await db.doc('seasons/S').update({status:'ACTIVE'});
assert.equal((await distinctions())['e AR2_ACH_MILITARY_INVESTMENT_20'],'Expert');
// Its Event broke both records, for its Commendations. Nobody played three Games before.
const broken=async()=>(await db.doc('brokenRecords/E').get()).data()?.records.map(row=>[row.scope,row.recordId,row.previous,row.value,row.playerIds.join(),row.previousGame.matchId]);
assert.deepEqual(await broken(),['LEAGUE','SEASON'].map(scope=>[scope,'AR2_REC_APM',70,90,'e','r2']));
assert.deepEqual(await holder(),['e',90]);

// Measures of a replaced recording never count, and a withdrawal gives the record back. The mark alone is enough.
await refreshCompetitiveRecords();assert.deepEqual(await holder(),['e',90]);
await db.doc('matches/r3/games/g/replaySources/'+'3'.repeat(64)).update({state:'WITHDRAWN'});
await refreshCompetitiveRecords();assert.deepEqual(await holder(),['e',90],'nothing marked, nothing rebuilt');
await competitiveRecordsChanged();await refreshCompetitiveRecords();assert.deepEqual(await holder(),['c',70]);assert.equal(await broken(),undefined);assert.deepEqual(await rows('achievements'),awards,'the withdrawal takes its Distinctions back');
// A dispute leaves the Battle out until it ends.
await db.doc('matches/r2').update({activeResultDisputeId:'d'});await competitiveRecordsChanged();await refreshCompetitiveRecords();
assert.deepEqual(await holder(),['a',50]);
// A closed Season keeps its records; the league follows the correction.
await db.doc('matches/r2').update({activeResultDisputeId:null});await competitiveRecordsChanged();await refreshCompetitiveRecords();
assert.deepEqual((await readTrophies('S')).map(row=>[row.name,row.possessions]),[['Fast Castle Trophy',[]],['Wonder Trophy',[]]],'nobody holds one yet');
const last=[{playerId:'c',matchId:'r2',gameId:'g',atMs:1,fromMs:2,score:-9}];await db.doc('seasons/S/trophies/AR2_TROPHY_SWIFT_ASCENT').update({possessions:last});
await db.doc('seasons/S').update({status:'COMPLETED'});
await db.doc('matches/r2').update({status:'VOID'});await competitiveRecordsChanged();await refreshCompetitiveRecords();
assert.deepEqual(await holder('seasons/S/replayRecords'),['c',70]);assert.deepEqual(await holder(),['a',50]);
assert.deepEqual((await readTrophies('S'))[0].possessions,last,'and its last holder');
// New numbers or methods rebuild once after a release, without any mark.
const newRelease=()=>db.doc('leagueState/records').update({factsVersion:'older'});
await newRelease();await db.doc('leagueRecords/AR2_REC_APM').delete();await refreshCompetitiveRecords();assert.deepEqual(await holder(),['a',50]);

// After a release every older recording is read again. One whose file is gone leaves out only its own Game.
await battle('r4',match(23,['g'],['h']));await recorded('r4','4'.repeat(64),99);
await db.doc('matches/r4/games/g/replaySources/'+'4'.repeat(64)).update({'experience.seasonShowcaseVersion':'older',statistics:{path:'gone',sha256:'0'.repeat(64)}});
await newRelease();await assert.rejects(refreshCompetitiveRecords(),/ECONNREFUSED/,'trouble that may pass is tried again');
Object.getPrototypeOf(getStorage().bucket('any').file('any')).download=()=>Promise.reject(Object.assign(new Error('No such object'),{code:404}));
await refreshCompetitiveRecords();assert.deepEqual(await holder(),['a',50]);
assert.equal((await db.doc('leagueState/records').get()).data().changed,false);
await battle('r5',match(24,['a'],['b']));await recorded('r5','5'.repeat(64),60);
await processRecords(input('r5'),actor);await refreshCompetitiveRecords();assert.deepEqual(await holder(),['a',60],'later results go on');
// Nor does a recording that never had a file.
await battle('r6',match(25,['c'],['d']));await recorded('r6','6'.repeat(64),95,false);
await processRecords(input('r6'),actor);await refreshCompetitiveRecords();assert.deepEqual(await holder(),['a',60]);
const without=(await db.doc('honourFacts/r6__g').get()).data();assert.equal(without.facts,null);assert.match(without.reason,/no stored statistics/);

// The Last Standard is stored only while it is switched on. Turning the switch asks for a rebuild by itself.
await battle('ffa',{...match(30,['a'],['b','c']),format:'FFA',eventId:'E',canonicalResult:{...match(30,['a'],['b','c']).canonicalResult,type:'PLAYER_WIN',winnerTeam:null}});
await processStatistics(input('ffa'),actor);
const standard=async()=>{const {rank,battles}=(await db.doc('players/a/achievements/AR2_HIGH_LAST_STANDARD').get()).data()??{};return rank&&[rank,battles.map(row=>row.matchId)];};
await competitiveRecordsChanged();await refreshCompetitiveRecords();assert.equal(await standard(),undefined);
process.env.AOF_LAST_STANDARD_V1='v1';await refreshCompetitiveRecords();assert.deepEqual(await standard(),[1,['ffa']]);
delete process.env.AOF_LAST_STANDARD_V1;await refreshCompetitiveRecords();assert.equal(await standard(),undefined);
// Almost every Battle here has no Event. The run of wins also keeps what the Events alone give: nobody has won two in a row.
const run=(await db.doc('leagueRecords/AR2_REC_WIN_STREAK').get()).data();assert.ok(run.value>=2);assert.equal(run.beforeOpening,null);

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

// Synthetic Battles on the Firestore emulator: disputes, lost deliveries, two runners and lasting failures.
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../lib/config/firebase.js';
import {queueResultProcessingJob} from '../lib/commands/results/resultSupport.js';
import {disputeCanonicalGameResult} from '../lib/commands/results/disputeCanonicalGameResult.js';
import {adminResolveCanonicalResultDispute} from '../lib/commands/results/adminResolveCanonicalResultDispute.js';
import {adminRetryResultProcessing} from '../lib/commands/processing/retryResultProcessing.js';
import {interceptTransactions} from './support/intercept-transactions.mjs';
import {applyPowerRatingConfiguration} from '../lib/commands/processing/processPowerRatings.js';
import {resumeResultProcessingJobs,runResultProcessingJob} from '../lib/triggers/processResultJob.js';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
const HOUR=3_600_000,start=Date.now()-1000*HOUR,auth={uid:'uid-a',token:{}};
let requests=0;
const requestId=()=>'recovery-request-'+(++requests);
const jobRef=id=>db.doc(`processingJobs/MATCH_RESULT_${id}_R1`);
const job=async id=>(await jobRef(id).get()).data();
const match=async id=>(await db.doc('matches/'+id).get()).data();
const run=(id,delivery='delivery-'+id)=>runResultProcessingJob(jobRef(id),delivery);
const ago=hours=>Timestamp.fromMillis(Date.now()-hours*HOUR);

async function reset(){
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`,{method:'DELETE'});
  await db.doc('leagueState/singleton').set({activeSeasonId:'S'});
  await db.doc('seasons/S').set({status:'ACTIVE'});
  await db.doc('authLinks/uid-a').set({playerId:'a'});
  for(const id of ['a','b','c','d'])await db.doc('players/'+id).set({role:id==='a'?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',goldBalance:0});
}
async function battle(id,order,winner,loser){
  const at=Timestamp.fromMillis(start+order*HOUR),participants=[winner,loser].map((playerId,i)=>({playerId,team:i+1}));
  const canonicalResult={type:'TEAM_WIN',winnerTeam:1,winnerPlayerId:null,revision:1,winningPlayerIds:[winner],losingPlayerIds:[loser],
    source:'PLAYER_CONFIRMED',acceptedAt:at,sourceGameId:'g'};
  await db.doc('matches/'+id).set({status:'COMPLETED',format:'ONE_V_ONE',seasonId:'S',participants,canonicalResult,processingState:'PENDING',
    seriesRule:{maxGames:1,gamesRequiredToWin:1},completedAt:at,firstCompletedAt:at,
    context:{affectsPowerRating:true,affectsLifetimeStats:true,affectsSeasonStats:true}});
  await db.doc(`matches/${id}/games/g`).set({status:'COMPLETED',canonicalResult,players:participants,gameNumber:1});
  await db.runTransaction(async tx=>queueResultProcessingJob(tx,{matchId:id,gameId:'g',seasonId:'S',eventId:null,revision:1,previousRevision:null,correctionCaseId:null}));
}
const dispute=async id=>(await disputeCanonicalGameResult.run({auth,data:{requestId:requestId(),matchId:id,gameId:'g',category:'WRONG_RESULT',reason:'Check this result.'}})).disputeId;
const uphold=(id,disputeId)=>adminResolveCanonicalResultDispute.run({auth,data:{requestId:requestId(),matchId:id,gameId:'g',disputeId,resolution:'UPHOLD',reason:'The result stands.'}});
const retry=id=>adminRetryResultProcessing.run({auth,data:{matchId:id,reason:'Run it again, please.'}});

/** Everything players see from these jobs, without the times of writing. */
async function league(){
  const strip=value=>Array.isArray(value)?value.map(strip):value instanceof Timestamp?value.toMillis():value&&typeof value==='object'?
    Object.fromEntries(Object.entries(value).filter(([key])=>!/^(rebuiltAt|updatedAt|createdAt|powerRatingUpdatedAt|committedAt)$/.test(key)).map(([key,v])=>[key,strip(v)])):value;
  const out={};
  const add=async collection=>{for(const row of (await collection.get()).docs)out[row.ref.path]=strip(row.data());};
  for(const path of ['relationships','activity','leaguePointLedger','goldLedger','seasons/S/statistics','seasons/S/standings'])await add(db.collection(path));
  for(const id of ['a','b','c','d']){
    out['players/'+id]=strip((await db.doc('players/'+id).get()).data());
    for(const name of ['statistics','opponentStats','teammateStats','ratingHistory','achievements'])await add(db.collection(`players/${id}/${name}`));
  }
  return out;
}
const finished=async id=>{
  const row=await job(id);
  assert.equal(row.status,'COMPLETED');assert.deepEqual(row.pendingSteps,[]);assert.equal(row.automation.status,'COMPLETED');
  assert.equal(row.automation.leaseExpiresAt,null);assert.equal((await match(id)).processingState,'COMPLETE');
};

// The league as it stands when nobody disputes anything.
await reset();
await battle('m1',1,'a','b');await run('m1');await battle('m2',2,'c','d');await run('m2');
const undisputed=await league();
assert.equal(undisputed['players/a'].powerRatingGames,1);

// Upheld after its job finished and after another result was rebuilt without it.
await reset();
await battle('m1',1,'a','b');await run('m1');
let open=await dispute('m1');
await battle('m2',2,'c','d');await run('m2');
assert.equal((await league())['players/a'].powerRatingGames,0,'a disputed Battle is left out');
await uphold('m1',open);
await resumeResultProcessingJobs();
await finished('m1');
assert.deepEqual(await league(),undisputed,'the upheld Battle returns exactly');
const settled=await job('m1');
await resumeResultProcessingJobs();await run('m1','duplicate-delivery');
assert.deepEqual(await job('m1'),settled,'a finished job runs once');
// A job from before the Distinctions with only the old achievement step left.
await jobRef('m1').update({status:'PENDING',pendingSteps:['ACHIEVEMENTS'],automation:{status:'RETRYING',updatedAt:ago(2)}});
await run('m1','old-step');await finished('m1');

// Upheld before its job ever ran. The creation delivery was spent while it was blocked.
await reset();
await battle('m1',1,'a','b');open=await dispute('m1');await run('m1');
assert.equal((await job('m1')).status,'BLOCKED');
await resumeResultProcessingJobs();
assert.equal((await job('m1')).status,'BLOCKED','an open dispute is never processed');
await uphold('m1',open);await resumeResultProcessingJobs();await finished('m1');
await battle('m2',2,'c','d');await run('m2');
assert.deepEqual(await league(),undisputed);

// The Emperor's retry repairs a Battle upheld before this recovery existed.
await db.doc('matches/m1').update({processingState:'PENDING'});
await db.doc('players/a').update({currentPowerRating:null,powerRatingGames:0});
assert.equal((await retry('m1')).success,true);await finished('m1');
assert.deepEqual(await league(),undisputed);

// Two runners: one holds the lease, the other stays out.
await reset();
await battle('m1',1,'a','b');
const both=await Promise.allSettled([run('m1','first'),run('m1','second')]);
assert.ok(both.some(result=>result.status==='fulfilled'));
for(const result of both)if(result.status==='rejected')assert.match(result.reason.message,/already running/);
await finished('m1');assert.equal((await job('m1')).automation.attempts,1);

// A slow run that lost its lease cannot overwrite the state of the run that replaced it.
await reset();
await battle('m1',1,'a','b');
// A failure that no retry can cure, in the middle of the job.
const refuse=()=>{throw new HttpsError('failed-precondition','Injected lasting failure.');};
let replaced=false;
let restore=interceptTransactions(db,async(name,ref)=>{
  if(name!=='get'||ref.path!=='relationships'||replaced)return;
  replaced=true;
  await jobRef('m1').update({'automation.runId':'replacement','automation.leaseExpiresAt':Timestamp.fromMillis(Date.now()+HOUR)});
  refuse();
});
await run('m1');
restore();
assert.equal(replaced,true);
assert.equal((await job('m1')).automation.runId,'replacement');assert.equal((await job('m1')).automation.status,'RUNNING');

// A lasting failure pauses, stays visible and is not repeated. The Emperor can still run it.
await reset();
await battle('m1',1,'a','b');
restore=interceptTransactions(db,(name,ref)=>{if(name==='get'&&ref.path==='relationships')refuse();});
await run('m1');
let failed=await job('m1');
assert.equal(failed.automation.status,'PAUSED');assert.match(failed.lastError,/Injected lasting failure/);
assert.equal((await match('m1')).processingState,'PENDING');
await resumeResultProcessingJobs();
assert.deepEqual(await job('m1'),failed,'the schedule leaves a paused job alone');
const refused=await retry('m1');
assert.equal(refused.success,false);assert.match(refused.lastError,/Injected lasting failure/);
restore();
assert.equal((await retry('m1')).success,true);await finished('m1');

// A dispute that opens and is upheld while a step is failing leaves a temporary failure, not a paused job.
await reset();
await battle('m1',1,'a','b');
let interrupted=false;
restore=interceptTransactions(db,async(name,ref)=>{
  if(name!=='get'||ref.path!=='matches/m1'||interrupted)return;
  interrupted=true;
  await uphold('m1',await dispute('m1'));
  throw new HttpsError('failed-precondition','Result processing is blocked while a correction dispute is open.');
});
await assert.rejects(run('m1'),/correction dispute is open/);restore();
assert.equal((await job('m1')).automation.status,'RETRYING');
await run('m1');await finished('m1');

// A temporary failure is retried by its delivery, then by the schedule, and pauses after three days.
await reset();
await battle('m1',1,'a','b');
restore=interceptTransactions(db,(name,ref)=>{
  if(name==='set'&&ref.path==='players/a/statistics/lifetime')throw new Error('Injected outage.');
});
await assert.rejects(run('m1'),/Injected outage/);
failed=await job('m1');
assert.equal(failed.automation.status,'RETRYING');
await resumeResultProcessingJobs();
assert.deepEqual(await job('m1'),failed,'deliveries are still retrying it');
await jobRef('m1').update({'automation.updatedAt':ago(2)});
await resumeResultProcessingJobs();
assert.equal((await job('m1')).automation.attempts,2);assert.equal((await job('m1')).automation.status,'RETRYING');
assert.ok((await job('m1')).automation.failingSince.isEqual(failed.automation.failingSince),'the first failure is remembered');
await jobRef('m1').update({'automation.updatedAt':ago(2),'automation.failingSince':ago(80)});
await resumeResultProcessingJobs();
assert.equal((await job('m1')).automation.status,'PAUSED');assert.match((await job('m1')).lastError,/Injected outage/);
restore();
assert.equal((await retry('m1')).success,true);await finished('m1');
assert.equal((await job('m1')).automation.failingSince,null);

// A run that was cut off keeps its lease until it expires, resumes, and cannot repeat forever.
await reset();
await battle('m1',1,'a','b');
const cutOff=(expired,failingSince=null)=>jobRef('m1').set({automation:{status:'RUNNING',runId:'lost',leaseExpiresAt:ago(expired),failingSince}},{merge:true});
await cutOff(-0.1);await resumeResultProcessingJobs();assert.equal((await job('m1')).automation.runId,'lost');
await cutOff(2,ago(80));await resumeResultProcessingJobs();
assert.equal((await job('m1')).automation.status,'PAUSED');assert.match((await job('m1')).lastError,/cut off/);
await cutOff(2);await resumeResultProcessingJobs();await finished('m1');

// A creation delivery that never arrived, and a damaged job.
await reset();
await battle('m1',1,'a','b');await resumeResultProcessingJobs();
assert.equal((await job('m1')).automation,undefined,'a new job is left to its trigger');
await jobRef('m1').update({createdAt:ago(2)});await resumeResultProcessingJobs();await finished('m1');
await jobRef('m2').set({type:'MATCH_RESULT_ACCEPTED',status:'PENDING',createdAt:ago(2)});
await resumeResultProcessingJobs();
assert.equal((await job('m2')).automation.status,'PAUSED');assert.match((await job('m2')).lastError,/missing matchId/);

// A closed Season is locked: no dispute, no correction, no processing. Reopening it allows all three.
await reset();
await battle('m1',1,'a','b');await run('m1');await battle('m2',2,'c','d');open=await dispute('m2');await battle('m3',3,'b','c');
await db.doc('seasons/S').update({status:'COMPLETED'});
const closed=await league();
await assert.rejects(dispute('m1'),/Season is closed/);
await assert.rejects(uphold('m2',open),/Season is closed/);
await assert.rejects(retry('m3'),/Season is closed/);
await run('m3');await jobRef('m3').update({createdAt:ago(2)});await resumeResultProcessingJobs();
assert.equal((await job('m3')).automation,undefined);assert.deepEqual(await league(),closed);
await db.doc('matches/m4').set({...(await match('m1')),seasonId:'T',firstCompletedAt:ago(1)});await db.doc('seasons/T').set({status:'ACTIVE'});
await db.runTransaction(async tx=>queueResultProcessingJob(tx,{matchId:'m4',gameId:'g',seasonId:'T',eventId:null,revision:1,previousRevision:null,correctionCaseId:null}));
await run('m4');await finished('m4');
const next=await league();
assert.equal(next['players/a/statistics/lifetime'].matchesPlayed,2,'career values go on');
assert.deepEqual(next['seasons/S/statistics/a'],closed['seasons/S/statistics/a']);assert.equal(next['seasons/S/statistics/b'].matchesPlayed,1);
await db.doc('seasons/S').update({status:'ACTIVE'});
await uphold('m2',open);await resumeResultProcessingJobs();await finished('m2');await finished('m3');
assert.equal((await league())['seasons/S/statistics/b'].matchesPlayed,2);

// Newly approved rating numbers rebuild every rating once, and a failure keeps the old ones.
const rated=await league(),state=db.doc('leagueState/singleton');
const system={source:'SYSTEM',authUid:'SYSTEM',playerId:null};
await state.update({'powerRatingProjection.configuration':{version:'OLDER',fingerprint:'older'}});
await db.doc('players/a').update({currentPowerRating:1});
restore=interceptTransactions(db,(name,ref)=>{if(name==='update'&&ref.path==='players/a')throw new Error('Injected outage.');});
await assert.rejects(applyPowerRatingConfiguration(system),/Injected outage/);restore();
assert.equal((await db.doc('players/a').get()).data().currentPowerRating,1);
await Promise.all([applyPowerRatingConfiguration(system),applyPowerRatingConfiguration(system)]);
assert.deepEqual(await league(),rated);
assert.equal((await state.get()).data().powerRatingProjection.configuration.version,'AOF_POWER_RATING_V1');
assert.equal((await db.collection('adminAudit').where('targetType','==','LEAGUE').get()).size,1,'one rebuild');
console.log('Result job recovery passed.');
process.exit(0);

/** Genuine retained original -> newly managed Event -> private evidence.
 * All identities and scheduling are synthetic local test authority. Auth and
 * administration use actual emulator HTTP; dynamic Game rollout gates are
 * process-local to the unchanged native/private callable handlers, after real
 * Auth token verification. This is neither hosted activation nor real history. */
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {getAuth} from 'firebase-admin/auth';
import {getStorage} from 'firebase-admin/storage';
import {db} from '../lib/config/firebase.js';
import {getRecordingUpload,uploadReplay} from '../lib/commands/statistics/uploadReplay.js';
import {getMySocialProgression} from '../lib/queries/getMySocialProgression.js';
import {getMyPersonalityHistory} from '../lib/queries/getMyPersonalityHistory.js';
import {getMyHostedSocialProgression} from '../lib/queries/getMyHostedSocialProgression.js';
import {digest} from '../lib/engines/nativeRecordingIntegration.js';
import {currentOfficialGameOutcome} from '../lib/engines/recordingMatchFacts.js';
import {getStatisticsExperience} from '../lib/queries/getStatisticsExperience.js';
import {advanceEventWarmups} from '../lib/services/warmupLifecycle.js';

const project='demo-aof-native-player';
assert.equal(process.env.GCLOUD_PROJECT,project);assert.equal(process.env.FUNCTIONS_EMULATOR,'true');
for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])
 assert.match(process.env[key]??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
assert.equal(process.env.REPLAY_BUCKET,project+'.appspot.com');
assert.equal(new URL(process.env.REPLAY_WORKER_URL).hostname,'127.0.0.1');
assert.match(process.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION??'',/^[a-f0-9]{64}$/);
for(const key of ['AOF_NATIVE_PLAYER_UPLOAD','AOF_NATIVE_REPLAY_INTEGRATION','AOF_NATIVE_READY_PUBLICATION',
 'AOF_INT_V1_PRIVATE_READS','AOF_INT_V1_PRIVATE_HISTORY','AOF_SOCIAL_E2E_PRIVATE_PROGRESS','AOF_PERSONALITY_PRIVATE_E2E'])
 assert.ok(!process.env[key],key+' must start OFF');
const corpus=resolve(process.env.AOF_NATIVE_CORPUS),fixture='1v1_t90-deak';
const bytes=await readFile(resolve(corpus,fixture+'.aoe2record'));
assert.equal(digest(bytes),'3f2ee71756017332182620ee9f273e249b3fe6bc61222637df26bb7a84d400ef');
let metadata;try{metadata=JSON.parse(await readFile(resolve(corpus,fixture+'.json'),'utf8'));}
catch(error){if(error.code!=='ENOENT')throw error;metadata=JSON.parse(await readFile(resolve(corpus,'townbell_build-185872',fixture+'.json'),'utf8'));}
assert.equal(metadata.meta.game_build,185872);assert.equal(metadata.meta.players.length,2);
const users=['admin','p0','p1','outsider'],tokens={},verified={},auth=getAuth();
const playerId=name=>'coordinated-native-'+name;
let sequence=0;const requestId=()=>`coordinated-native-${++sequence}`;
async function call(name,data,who='admin',expected){
 const response=await fetch(`http://127.0.0.1:5001/${project}/europe-west1/${name}`,{method:'POST',
  headers:{'content-type':'application/json',...(who?{authorization:'Bearer '+tokens[who]}:{})},body:JSON.stringify({data})});
 const value=await response.json();
 if(expected){assert.equal(value.error?.status,expected,JSON.stringify(value));return value.error;}
 assert.equal(response.status,200,JSON.stringify(value));assert.ok(!value.error,JSON.stringify(value));return value.result;
}
let transientReadRetries=0;
// Live result/statistics triggers may change a revision during a private read.
// Retry only that explicit read fence; never suppress source/policy/auth errors.
// The unchanged genuine recording has one admitted Rivalry for original slot2.
// Slot1 has only Pending candidates; exercise both actual owners without promotion.
const handler=async(callable,data,who='p1')=>{
 const privateRead=[getMySocialProgression,getMyPersonalityHistory,getMyHostedSocialProgression].includes(callable);
 for(let attempt=0;;attempt++)try{return await callable.run({auth:{uid:verified[who].uid,token:verified[who]},data});}
 catch(error){if(!privateRead||error.code!=='aborted'||attempt>=7)throw error;
  transientReadRetries++;await new Promise(resolve=>setTimeout(resolve,Math.min(250*(attempt+1),1000)));}
};
const policyCollections=['privatePilotApprovals','socialProgressionReceipts'];
const policies=()=>Promise.all(policyCollections.map(async name=>[name,
 (await db.collection(name).orderBy('__name__').get()).docs.map(doc=>[doc.id,doc.data()])]));
const policyBefore=await policies();
try{
 for(const name of users){
  const uid=playerId(name),email=uid+'@local.test',password='local-native-journey-only-281';
  await auth.createUser({uid,email,password});await db.doc('authLinks/'+uid).create({playerId:uid});
  const index=['p0','p1'].indexOf(name);
  await db.doc('players/'+uid).create({role:name==='admin'?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',
   steamName:index<0?name:metadata.meta.players[index].name,synthetic:true,goldBalance:0});
  const response=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-demo',
   {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const value=await response.json();assert.equal(response.status,200);assert.ok(value.idToken);
  tokens[name]=value.idToken;verified[name]=await auth.verifyIdToken(value.idToken);assert.equal(verified[name].uid,uid);
 }
 await call('adminGetSeasonSetup',{},'p0','PERMISSION_DENIED');
 await call('getMySocialProgression',{},null,'UNAUTHENTICATED');
 await call('getMySocialProgression',{},'p0','FAILED_PRECONDITION');
 await call('getMyPersonalityHistory',{},'p0','FAILED_PRECONDITION');
 const now=Date.now(),day=86400000,minute=60000,at=delta=>new Date(now+delta).toISOString();
 const playedAt=metadata.meta.played_at_unix*1000;assert.ok(playedAt<now);
 const sourceAt=delta=>new Date(playedAt+delta).toISOString();
 const season=await call('adminCreateSeason',{requestId:requestId(),name:'Genuine coordinated local test',startsAt:sourceAt(-day),endsAt:at(30*day)});
 await call('adminActivateSeason',{seasonId:season.seasonId,requestId:requestId()});
 for(const name of ['p0','p1'])await call('enterSeason',{seasonId:season.seasonId},name);
 const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
 const event=await call('adminCreateEvent',{requestId:requestId(),title:'Genuine warmup coordinated test',
  startsAt:at(3*day),timezone:'Europe/Copenhagen',includeWarmup:true,warmupOpensAt:sourceAt(-60*minute),warmupClosesAt:at(day),
  signupOpensAt:sourceAt(-3*60*minute),signupDeadlineAt:sourceAt(-2*60*minute),checkInOpensAt:at(-minute),checkInClosesAt:at(3*day),
  warmupPolicy:{gameConfig:structuredClone(config),guestAcceptanceDeadlineAt:at(12*60*minute)},
  competitionStyle:'ONE_V_ONE',planningConfig:{pairingMode:'RANDOM',prioritizeLargestTeams:false,preferredTeamSize:2,
   allowAsymmetricTeams:true,philosophy:'BALANCED',balanceWeight:.5},gameConfig:config,
  minParticipants:2,maxParticipants:2,waitingListEnabled:true,signupRosterVisibility:'VISIBLE',goldRewardSnapshot:{matchCompletion:0,matchWin:0}});
 const eventId=event.eventId;
 await call('adminPublishEvent',{eventId,requestId:requestId()});
 for(const name of ['p0','p1'])await call('adminManageEventRoster',{eventId,playerId:playerId(name),rsvp:'YES',consentConfirmed:true,
  reason:'Controlled test player explicitly requests late warmup entry',requestId:requestId()});
 await advanceEventWarmups(eventId);
 let detail=await call('getEventDetail',{eventId,section:'essential'},'p0');
 assert.equal(detail.event.warmupEnabled,true);assert.equal(detail.warmup.configured,true);assert.equal(detail.matches.length,1);
 assert.equal(detail.viewer.attendanceStatus,'NOT_CHECKED');
 await call('adminGenerateMatchPlan',{eventId,requestId:requestId()},'admin','FAILED_PRECONDITION');
 const matchId=detail.matches[0].matchId,gameId='G1',gameRef=db.doc(`matches/${matchId}/games/${gameId}`);
 assert.equal((await call('getMatchDetail',{matchId},'p0')).viewer.canSubmitResult,true);
 const input={matchId,gameId,fileName:fixture+'.aoe2record',replayBase64:bytes.toString('base64'),processingMode:'NATIVE_UPLOAD_V1'};
 await assert.rejects(handler(uploadReplay,input),error=>error.code==='failed-precondition');
 assert.ok(!(await gameRef.get()).data().activeReplayStatisticsId,'Default-OFF attempt cannot activate a source');
 Object.assign(process.env,{AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_REPLAY_PROJECT:project,
  AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST:matchId+'/'+gameId,AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1'});
 await assert.rejects(handler(uploadReplay,input,'outsider'),error=>['permission-denied','failed-precondition'].includes(error.code));
 const receipt=await handler(uploadReplay,{...input,processingMode:'AUTO'});assert.equal(receipt.state,'READY');
 const game=(await gameRef.get()).data(),sourceRef=gameRef.collection('replaySources').doc(game.activeReplayStatisticsId),source=(await sourceRef.get()).data();
 assert.equal(game.activeReplayStatisticsId,digest(bytes));assert.equal(source.originalRecording.permanent,true);
 assert.equal(source.originalRecording.sourceDeletionAuthorized,false);
 const match=(await db.doc('matches/'+matchId).get()).data();
 assert.equal(currentOfficialGameOutcome(game,match).qualification,'OFFICIAL');
 assert.equal(game.canonicalResult.source,'RECORDING_VERIFIED');
 const statistics=await handler(getStatisticsExperience,{matchId});
 assert.equal(statistics.games.length,1);assert.equal(statistics.games[0].eligible,true);
 assert.equal(statistics.games[0].sourceHash,game.activeReplayStatisticsId);
 const [retained]=await getStorage().bucket(process.env.REPLAY_BUCKET).file(source.originalRecording.path,{generation:String(source.originalRecording.generation)}).download();
 assert.equal(digest(retained),digest(bytes));
 // Background processing can legitimately advance the authority between reads.
 // Wait for this exact result's processing before testing an identical retry.
 // Two separate bounds, so a failure says which one happened. Delivery: the emulator hands Firestore events to
 // functions one at a time and cold-starts a worker per function, so the queued job trigger can be tens of seconds
 // away (50 s observed on Windows) with nothing wrong in the pipeline. Processing: once claimed, 30 s as before.
 for(let started=Date.now(),claimedAt=null;;){
  const [battle,jobs]=await Promise.all([db.doc('matches/'+matchId).get(),db.collection('processingJobs').where('matchId','==',matchId).get()]);
  const job=jobs.docs.map(row=>row.data()).find(row=>row.resultRevision===battle.data()?.canonicalResult?.revision);
  if(job?.status==='COMPLETED'&&job.automation?.status==='COMPLETED'&&job.completedSteps?.includes('ACTIVITY'))break;
  if(job?.automation?.startedAt)claimedAt??=Date.now();
  const state=JSON.stringify({status:job?.status,automation:job?.automation?.status,pending:job?.pendingSteps,error:job?.lastError});
  if(claimedAt===null)assert.ok(Date.now()-started<180000,'The result job trigger was never delivered: '+state);
  else assert.ok(Date.now()-claimedAt<30000,'The genuine warmup result and activity must finish: '+state);
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 // A second processing run of the finished result must do nothing: the job is not claimed again, and no ledger or
 // activity document or Gold balance changes. Contents are compared, not only ids.
 const settlement=async()=>{
  const [job]=(await db.collection('processingJobs').where('matchId','==',matchId).get()).docs;
  const rows=await Promise.all(['goldLedger','leaguePointLedger','warRoomPointLedger','activity'].map(async name=>
   [name,(await db.collection(name).orderBy('__name__').get()).docs.map(doc=>[doc.id,doc.data()])]));
  const balances=(await db.collection('players').orderBy('__name__').get()).docs.map(doc=>[doc.id,doc.data().goldBalance]);
  return {job:job.data(),rows:Object.fromEntries(rows),balances};
 };
 const settled=await settlement();
 assert.equal(settled.job.automation.attempts,1,'The finished job was claimed exactly once');
 const retry=await call('adminRetryResultProcessing',{matchId,reason:'Local check of a duplicate processing run'});
 assert.equal(retry.success,true);assert.deepEqual(retry.pendingSteps,[]);
 assert.deepEqual(await settlement(),settled,'A duplicate run cannot claim the job or change ledgers, activity or balances');
 Object.assign(process.env,{AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',
  AOF_SOCIAL_E2E_PRIVATE_PROGRESS:'pilot-v1',AOF_PERSONALITY_PRIVATE_E2E:'source-proposed-v1'});
 const progression=await handler(getMySocialProgression,{});
 assert.equal(progression.coverage.currentSources,1);assert.equal(progression.coverage.ownBattles,1);
 assert.ok(progression.cards.some(card=>card.decision==='SOURCE_ADMITTED'&&card.track==='RIVALRY'),'Original slot2 must retain its genuinely admitted Rivalry');
 const pendingOwner=await handler(getMySocialProgression,{},'p0');
 assert.ok(pendingOwner.cards.length>0);assert.ok(pendingOwner.cards.every(card=>card.decision==='PENDING'),'Original slot1 has no qualified source method and must stay Pending');
 assert.ok(progression.scheduleOrders.length>0);
 assert.ok(progression.scheduleOrders.every(order=>order.status==='PENDING'&&order.reasons.includes('WARMUP_TOTAL_ORDER_NOT_ESTABLISHED')),
  'A warmup must not invent an approved MAIN historical order');
 assert.ok(progression.history.projections.length>0);
 assert.ok(progression.history.projections.every(projection=>projection.currentStage===null));
 assert.equal(progression.history.officialWrites,false);assert.equal(progression.history.publicationAllowed,false);assert.deepEqual(progression.history.receipts,[]);
 const completedReceipt=await handler(getRecordingUpload,{matchId});
 const retried=await handler(uploadReplay,{...input,processingMode:'AUTO',deferProcessing:true});
 assert.equal(retried.state,'READY');
 assert.equal(retried.uploadId,completedReceipt.uploadId,'Same original must reuse the completed receipt');
 assert.equal((await gameRef.get()).data().replayStatisticsRevision,game.replayStatisticsRevision);
 assert.deepEqual(await handler(getMySocialProgression,{}),progression,'Retry cannot duplicate private progression');
 assert.equal((await handler(getMySocialProgression,{},'outsider')).cards.length,0);
 await assert.rejects(handler(getMySocialProgression,{playerId:playerId('p0')}),error=>error.code==='invalid-argument');
 const personality=await handler(getMyPersonalityHistory,{});
 assert.equal(personality.ownerPlayerId,playerId('p1'));assert.equal(personality.coverage.currentSources,1);
 assert.equal(personality.personality.unlock.eligibleGames,1);assert.equal(personality.personality.unlock.status,'LOCKED');
 assert.ok(personality.personality.personalityProfile.sliders.every(slider=>slider.value===null));
 assert.equal(personality.numericalPolicy.runtime,'DISABLED');assert.equal(personality.effects.officialWrites,false);
 await assert.rejects(handler(getMyHostedSocialProgression,{}),error=>error.code==='failed-precondition');
 await sourceRef.update({state:'WITHDRAWN'});
 const withdrawn=await handler(getMySocialProgression,{});assert.equal(withdrawn.coverage.currentSources,0);
 assert.equal(withdrawn.cards.length,0);
 const noPersonality=await handler(getMyPersonalityHistory,{});assert.equal(noPersonality.personality.unlock.eligibleGames,0);
 await sourceRef.set(source);
 // Warmup evidence never silently marks main attendance. Players independently
 // check in and become eligible for a separately approved main Battle.
 detail=await call('getEventDetail',{eventId,section:'essential'},'p0');assert.equal(detail.viewer.attendanceStatus,'NOT_CHECKED');
 assert.ok(['PUBLISHED','ACTIVE'].includes(detail.event.status),'Completed warmup activity must keep the main Event open');
 for(const name of ['p0','p1'])await call('checkInToEvent',{eventId},name);
 const plan=await call('adminGenerateMatchPlan',{eventId,requestId:requestId(),pairingMode:'RANDOM'});
 assert.deepEqual([...plan.eligiblePlayerIds].sort(),[playerId('p0'),playerId('p1')]);
 const approved=await call('adminApproveMatchPlan',{eventId,planId:plan.planId,requestId:requestId()});
 assert.equal(approved.officialMatchIds.length,1);assert.notEqual(approved.officialMatchIds[0],matchId);
 detail=await call('getEventDetail',{eventId,section:'essential'},'p0');assert.equal(detail.viewer.attendanceStatus,'CHECKED_IN');
 assert.deepEqual(await policies(),policyBefore,'No private policy/runtime record may be created or changed');
 for(const forbidden of ['sourceName','replayBase64','native-replay-evidence','authUid'])assert.ok(!JSON.stringify(progression).includes(forbidden));
 // The workflow's separately pinned fixture checkout is not release source.
 // The explicit journey hash also identifies a local untracked test runner.
 const workingTree=execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim();
 const report={status:'PASS',contract:'AOF_COORDINATED_GENUINE_JOURNEY_1',testedCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  exactHead:workingTree.length===0,workingTree:workingTree?'DIRTY_LOCAL_VERIFICATION':'CLEAN',
  trackedDiffSha256:digest(execFileSync('git',['diff','HEAD','--binary'])),journeyTestSha256:digest(await readFile('functions/tests/coordinated-native-journey-emulator.mjs')),project,
  genuineRecordings:1,sourceSha256:digest(bytes),actualAuthUsers:4,adminAndAttendanceCallableHttp:true,nativeHandlerWithVerifiedAuthToken:true,
  nativeCallableHttp:false,managedSeasonEventWarmupAndMainBattle:true,sourceWindowUnmodified:true,mainAttendanceIndependent:true,warmupCompletionKeepsEventOpen:true,
  sourceDefaultOff:true,outsiderDenied:true,retainedOriginalVerified:true,recordingVerifiedOfficialOutcome:true,eligibleStatisticsSameSource:true,realWorkerSourceAdmitted:true,originalSlot2RivalryAdmitted:true,originalSlot1PendingPreserved:true,
  duplicateProcessingSettlesNothing:true,settlementEntries:Object.fromEntries(Object.entries(settled.rows).map(([name,docs])=>[name,docs.length])),privateRetryStable:true,reusedCompletedRecordingReceipt:true,transientReadRetries,warmupHistoricalOrderPending:true,withdrawalClearsEvidence:true,personalityOneGameLocked:true,hostedProgressionDenied:true,
  policyWrites:false,hostedWrites:false,officialProgressionReceipts:0};
 await mkdir('.replay-lab/coordinated-native',{recursive:true});await writeFile('.replay-lab/coordinated-native/report.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}finally{await db.terminate();}

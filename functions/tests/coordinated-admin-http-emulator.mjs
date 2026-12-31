/** Actual Auth tokens and callable HTTP, fixed local demo only. These are
 * synthetic identities and isolated datastore fixtures, never hosted acceptance. */
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {advanceEventWarmups} from '../lib/services/warmupLifecycle.js';
import {db as schedulerDb} from '../lib/config/firebase.js';
const project='demo-aof-e2e';assert.equal(process.env.GCLOUD_PROJECT,project);
for(const key of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])assert.match(process.env[key]??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
assert.equal(process.env.FUNCTIONS_EMULATOR,'true');
const app=initializeApp({projectId:project},'coordinated-http'),db=getFirestore(app),auth=getAuth(app);
const members=['admin','p0','p1','p2','p3'],tokens={};
async function call(name,data,who='admin',expected){
 const response=await fetch(`http://127.0.0.1:5001/${project}/europe-west1/${name}`,{method:'POST',headers:{'content-type':'application/json',...(who?{authorization:'Bearer '+tokens[who]}:{})},body:JSON.stringify({data})});
 const value=await response.json();
 if(expected){assert.equal(value.error?.status,expected,JSON.stringify(value));return value.error;}
 assert.equal(response.status,200,JSON.stringify(value));assert.ok(!value.error,JSON.stringify(value));return value.result;
}
const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
const now=Date.now(),at=delta=>new Date(now+delta).toISOString(),minute=60000,day=86400000;
const planning={pairingMode:'RANDOM',prioritizeLargestTeams:false,preferredTeamSize:2,allowAsymmetricTeams:true,philosophy:'BALANCED',balanceWeight:.5};
let sequence=0;const id=()=>`coordinated-http-${++sequence}`;
try{
 for(const member of members){
  const uid='release-http-'+member,email=uid+'@local.test',password='local-demo-only-281-'+member;
  await auth.createUser({uid,email,password});await db.doc('authLinks/'+uid).create({playerId:uid});
  await db.doc('players/'+uid).create({steamName:member,role:member==='admin'?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',synthetic:true});
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-demo',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  const value=await response.json();assert.ok(value.idToken);tokens[member]=value.idToken;
 }
 await call('adminGetSeasonSetup',{},null,'UNAUTHENTICATED');await call('adminGetSeasonSetup',{},'p0','PERMISSION_DENIED');
 const setup=await call('adminGetSeasonSetup',{});assert.equal(setup.activeSeasonId,null);
 const season=await call('adminCreateSeason',{requestId:id(),name:'Coordinated local campaign',startsAt:at(-day),endsAt:at(30*day)});
 assert.equal((await call('adminGetSeasonSetup',{})).seasons.find(s=>s.seasonId===season.seasonId).status,'DRAFT');
 await call('adminCreateSeason',{requestId:id(),name:'No length',startsAt:at(0),endsAt:at(day),mainEvents:0},'admin','INVALID_ARGUMENT');
 await db.doc('leagueState/singleton').set({currentEmperorPlayerId:'release-http-admin'},{merge:true});
 await call('adminActivateSeason',{requestId:id(),seasonId:season.seasonId});
 for(const member of members.slice(1))await call('enterSeason',{seasonId:season.seasonId},member);
 const create={title:'Coordinated warmup',description:'Original announcement',requestId:id(),startsAt:at(3*day),timezone:'Europe/Copenhagen',includeWarmup:true,signupOpensAt:at(-30*minute),signupDeadlineAt:at(-10*minute),warmupOpensAt:at(-5*minute),checkInOpensAt:at(-minute),checkInClosesAt:at(3*day),competitionStyle:'ONE_V_ONE',planningConfig:planning,gameConfig:config,warmupPolicy:{gameConfig:structuredClone(config)},maxParticipants:4,minParticipants:2,waitingListEnabled:true,signupRosterVisibility:'VISIBLE',goldRewardSnapshot:{matchCompletion:0,matchWin:0}};
 await call('adminCreateEvent',create,'p0','PERMISSION_DENIED');
 const event=await call('adminCreateEvent',create),eventId=event.eventId;
 await call('adminPublishEvent',{eventId,requestId:id()});
 await call('setEventRsvp',{eventId,rsvp:'YES'},'p0','FAILED_PRECONDITION');
 for(const member of ['p0','p1'])await call('adminManageEventRoster',{eventId,playerId:'release-http-'+member,rsvp:'YES',consentConfirmed:true,reason:'Player explicitly requested this late test entry',requestId:id()});
 await advanceEventWarmups(eventId);
 let detail=await call('getEventDetail',{eventId,section:'essential'},'p0');assert.equal(detail.viewer.attendanceStatus,'NOT_CHECKED');assert.equal(detail.matches.length,1);
 const matchId=detail.matches[0].matchId,matchRef=db.doc('matches/'+matchId);
 const battle=await call('getMatchDetail',{matchId},'p0');assert.equal(battle.viewer.canSubmitResult,true,'warmup remains independent of main check-in');
 const changes={warmupGameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}};
 let preview=await call('adminManageEvent',{eventId,changes});assert.deepEqual(preview.affectedBattles,[matchId]);
 await call('adminManageEvent',{eventId,changes,confirm:true,previewToken:preview.previewToken,requestId:id(),reason:'Review a separately announced warmup map',offlineUnplayed:true});
 assert.equal((await matchRef.get()).data().gameConfigSnapshot.maps.pool[0],'Arena');
 preview=await call('adminManageEvent',{eventId,changes:{description:'Fresh briefing'}});
 await matchRef.collection('games').doc('G1').collection('nativeReplayValidationJobs').doc('pending-test').create({state:'PROCESSING',synthetic:true,createdAt:Timestamp.now()});
 await call('adminManageEvent',{eventId,changes:{description:'Fresh briefing'},confirm:true,previewToken:preview.previewToken,requestId:id(),reason:'Stale preview must fail',offlineUnplayed:true},'admin','ABORTED');
 const protectedMatch=JSON.stringify((await matchRef.get()).data());
 for(const member of ['p2','p3'])await call('adminManageEventRoster',{eventId,playerId:'release-http-'+member,rsvp:'YES',consentConfirmed:true,reason:'Two players explicitly request late test entry',requestId:id()});
 let adjustment=await call('adminAdjustWarmupPairings',{eventId});assert.deepEqual(adjustment.pairs,[['release-http-p2','release-http-p3']]);assert.deepEqual(adjustment.protectedIds,[matchId]);
 const commit={eventId,confirm:true,previewToken:adjustment.previewToken,requestId:id(),reason:'Pair the two confirmed late arrivals',offlineUnplayed:true};
 const saved=await call('adminAdjustWarmupPairings',commit);assert.equal((await call('adminAdjustWarmupPairings',commit)).newMatchIds[0],saved.newMatchIds[0]);
 assert.equal(JSON.stringify((await matchRef.get()).data()),protectedMatch);
 await call('adminManageEventRoster',{eventId,playerId:'release-http-p2',rsvp:'NO',consentConfirmed:true,reason:'Player requested cancellation after pairing',requestId:id()});
 adjustment=await call('adminAdjustWarmupPairings',{eventId});assert.deepEqual(adjustment.cancelIds,saved.newMatchIds);assert.equal(adjustment.unpairedPlayerId,'release-http-p3');
 await call('adminAdjustWarmupPairings',{eventId,confirm:true,previewToken:adjustment.previewToken,requestId:id(),reason:'Release only the untouched cancelled pairing',offlineUnplayed:true});
 await call('uploadReplay',{matchId:saved.newMatchIds[0],gameId:'G1',fileName:'old.aoe2record',replayBase64:Buffer.from('old URL transport rejection').toString('base64')},'p3','FAILED_PRECONDITION');
 for(const member of ['p0','p1','p3'])await call('checkInToEvent',{eventId},member);
 await call('adminManageEvent',{eventId,changes:{startsAt:at(4*day)}},'admin','FAILED_PRECONDITION');
 const plan=await call('adminGenerateMatchPlan',{eventId,requestId:id(),pairingMode:'RANDOM'});assert.ok(plan.eligiblePlayerIds.includes('release-http-p3'),'warmup omission is not a main participation gate');
 // Split the offices mid-review. Neither possession of a plan ID nor a previous read conveys authority.
 const review=async who=>(await call('getEventDetail',{eventId,section:'essential'},who)).pairingPlan;
 const old=await review('admin'),approve=draw=>({eventId,planId:draw.planId,reviewRevision:draw.reviewRevision,requestId:id()});
 assert.equal(old.planId,plan.planId);
 await db.doc('leagueState/singleton').update({currentEmperorPlayerId:'release-http-p2'});
 for(const who of ['admin','p0','p1','p3']){
   assert.equal(await review(who),null);
   await call('adminApproveMatchPlan',approve(old),who,'PERMISSION_DENIED');
 }
 const reviewed=await review('p2');
 await call('adminApproveMatchPlan',approve(old),'p2','ABORTED');
 await call('adminGenerateMatchPlan',{...approve(reviewed),pairingMode:'RANDOM'},'p2');
 const replacement=await review('p2');assert.notEqual(replacement.planId,old.planId);
 await call('adminApproveMatchPlan',approve(reviewed),'p2','FAILED_PRECONDITION');
 await call('adminApproveMatchPlan',approve(replacement),'p2');
 assert.equal(await review('admin'),null);
 await db.doc('leagueState/singleton').update({currentEmperorPlayerId:'release-http-admin'});
 const noWarmup=await call('adminCreateEvent',{...create,requestId:id(),title:'No warmup',includeWarmup:false,warmupPolicy:undefined,signupOpensAt:at(-minute),signupDeadlineAt:at(day),warmupOpensAt:null});
 await call('adminPublishEvent',{eventId:noWarmup.eventId,requestId:id()});await advanceEventWarmups(noWarmup.eventId);
 const none=await call('getEventDetail',{eventId:noWarmup.eventId,section:'essential'},'p0');assert.equal(none.event.warmupEnabled,false);assert.equal(none.warmup.configured,false);assert.equal(none.matches.length,0);
 const modes=[
  {mode:'RIGID',gameConfig:config},
  {mode:'SEMI_OPEN',formats:[{label:'Arena duel',format:'ONE_V_ONE',gameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}}]},
  {mode:'SPECIAL',gameConfig:{...config,maps:{pool:['Onager Royale'],selectionMode:'ADMIN'},victory:{conquest:false,wonder:false,relic:false,customRuleCode:'ONAGER_ROYALE'}}},
 ];
 for(const warmupPolicy of modes){
  const {eventId:managed}=await call('adminCreateEvent',{...create,requestId:id(),title:warmupPolicy.mode,signupDeadlineAt:null,warmupPolicy});
  await call('adminPublishEvent',{eventId:managed,requestId:id()});
  for(const member of ['p0','p1'])await call('setEventRsvp',{eventId:managed,rsvp:'YES'},member);
  const invite={eventId:managed,requestId:id(),opponentPlayerId:'release-http-p1'};
  const first=await call('createEventWarmupChallenge',invite,'p0');
  assert.equal((await call('createEventWarmupChallenge',invite,'p0')).challengeId,first.challengeId);
  const recipient=await call('getEventDetail',{eventId:managed,section:'essential'},'p1');
  assert.equal(recipient.warmup.mode,warmupPolicy.mode);
  assert.equal(recipient.warmup.challenges[0].status,'PENDING');
  await call('respondToEventWarmupChallenge',{eventId:managed,challengeId:first.challengeId,response:'ACCEPT'},'p2','NOT_FOUND');
  const battle=await call('respondToEventWarmupChallenge',{eventId:managed,challengeId:first.challengeId,response:'ACCEPT'},'p1');
  assert.equal((await db.doc('matches/'+battle.matchId).get()).data().recordingPolicy,'NATIVE_PLAYER_UPLOAD');
  const repeat=await call('createEventWarmupChallenge',{...invite,requestId:id()},'p0');
  const again=await call('respondToEventWarmupChallenge',{eventId:managed,challengeId:repeat.challengeId,response:'ACCEPT'},'p1');
  assert.notEqual(again.matchId,battle.matchId);
  const cancel={eventId:managed,challengeId:repeat.challengeId,confirmUnplayed:true};
  assert.equal((await call('cancelEventWarmupBattle',cancel,'p0')).status,'CANCELLATION_PENDING');
  assert.equal((await call('cancelEventWarmupBattle',cancel,'p1')).status,'CANCELLED');
 }
 for(const name of ['adminManageEvent','adminManageEventRoster','adminAdjustWarmupPairings'])await call(name,{eventId},'p0','PERMISSION_DENIED');
 console.log(JSON.stringify({status:'PASS',contract:'AOF_COORDINATED_ADMIN_AUTH_HTTP_1',project,actualAuthTokens:true,actualCallableHttp:true,seasonBeforeActivation:true,customTiming:true,noWarmup:true,protectedPendingIngress:true,stalePreview:true,lateEntryAndCancellation:true,idempotentAdjustment:true,mainCheckInIndependent:true,oldUrlRejected:true,playerWarmupModes:true,repeatAndCancellation:true,hostedWrites:false}));
}finally{await db.terminate();await schedulerDb.terminate();await deleteApp(app);}

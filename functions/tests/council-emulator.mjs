import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {myCouncil} from '../lib/queries/myCouncil.js';
assert.equal(process.env.GCLOUD_PROJECT,'demo-aof-council');
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
Object.assign(process.env,{AOF_COUNCIL:'preview-v1',FUNCTIONS_EMULATOR:'true',
 FIREBASE_STORAGE_EMULATOR_HOST:'127.0.0.1:9199',REPLAY_WORKER_URL:'http://127.0.0.1:8999',
 AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',AOF_SOCIAL_E2E_PRIVATE_PROGRESS:'pilot-v1'});
const eventId='test-event',match=db.doc('matches/main');
for(const playerId of ['author','other','third','outsider']){
 await db.doc('players/'+playerId).set({membershipStatus:'ACTIVE',role:'PLAYER'});
 await db.doc('authLinks/'+playerId).set({playerId});
}
const event=db.doc('events/'+eventId);
await event.set({status:'COMPLETED',seasonId:'season',officialMatchIds:['main']});
await match.set({eventId,seasonId:'season',status:'COMPLETED',scoringSnapshot:{rules:{act:'MAIN'}},
 participants:['author','other','third'].map(playerId=>({playerId})),
 canonicalResult:{revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:['other']}});
const call=(uid,seal)=>myCouncil.run({auth:{uid},data:seal?{eventId,seal}:{eventId}});
await assert.rejects(call(null),{code:'unauthenticated'});
const unlisted=db.doc('matches/unlisted');
await unlisted.set({...(await match.get()).data(),participants:[{playerId:'outsider'},{playerId:'other'}]});
await assert.rejects(call('outsider'),{code:'failed-precondition'});
await unlisted.update({activeResultDisputeId:'irrelevant'});
await event.update({officialMatchIds:['main','missing']});
await assert.rejects(call('author'),{code:'failed-precondition'});
await event.update({officialMatchIds:['main'],warmupMatchIds:['main']});
await assert.rejects(call('author'),{code:'failed-precondition'});
await event.update({warmupMatchIds:[]});
// Other career Games cannot consume the scoped Event budget.
const {collectMyCurrentBattleHistory}=await import('../lib/queries/getMyPersonalityHistory.js');
const unrelated=db.doc('matches/old');
await unrelated.set({status:'COMPLETED',participants:[{playerId:'author'}]});
for(let i=1;i<=9;i++)await unrelated.collection('games').doc('g'+i).set({gameNumber:i});
const scoped=await collectMyCurrentBattleHistory({actor:{playerId:'author',authUid:'author'},request:{},env:process.env,
 db,bucket:{},includeScheduleOrder:true,officialBattleIds:['main']});
assert.equal(scoped.coverage.scannedLeagueBattles,1);
assert.equal(scoped.coverage.ownGames,0);
const base=await call('author');
assert.deepEqual(await myCouncil.run({auth:{uid:'author'},data:{eventId,details:true}}),base);
assert.equal(base.detailsAvailable,false);
assert.ok(base.choices.every(c=>c.name==='Honourable Conduct'));
const {choices}=base;
assert.equal(choices.length,2);
const results=await Promise.allSettled(choices.map(c=>call('author',c)));
assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
const saved=await call('author');
assert.equal(saved.state,'SEALED');
assert.deepEqual(await call('author',saved.choices[0]),saved);
assert.equal((await call('other')).state,'OPEN');
assert.equal((await db.collection('privateCouncil').get()).size,1);
await match.update({'canonicalResult.revision':2});
assert.equal((await call('author')).state,'SEALED','universal seal is roster-based, independent of recording and outcome revisions');
await match.update({activeResultDisputeId:'dispute'});
await assert.rejects(call('author'),{code:'failed-precondition'});
await db.doc('players/author').update({membershipStatus:'SUSPENDED'});
await assert.rejects(call('author'),{code:'permission-denied'});


// Controlled disclosure and post-binding probes. Every actual read/write uses the demo emulator.
import {Timestamp} from 'firebase-admin/firestore';
import {serveCouncil} from '../lib/queries/myCouncil.js';
import {bound,bind} from './support/recording-history-fixture.mjs';
import {euEnv} from './support/eu-test-authority-fixture.mjs';
const actor={playerId:'p2',authUid:'p2'};
await db.doc('players/p2').set({membershipStatus:'ACTIVE'});
await db.doc('authLinks/p2').set({playerId:'p2'});
await db.doc('events/e1').set({status:'COMPLETED',seasonId:'s1',officialMatchIds:['b1']});
await db.doc('matches/b1').set({eventId:'e1',seasonId:'s1',status:'COMPLETED',scoringSnapshot:{rules:{act:'MAIN'}},
 participants:[{playerId:'p1'},{playerId:'p2'}],
 canonicalResult:{revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:['p1']}});
const env=euEnv({AOF_COUNCIL:'private-e2e-v1',AOF_COUNCIL_DISCLOSURE:'after-opening-v1'});
const approval=db.doc('privateCouncil/disclosure-e1');
await approval.set({version:'COUNCIL_DISCLOSURE_V1',projectId:env.GCLOUD_PROJECT,status:'APPROVED',decisionRef:'isolated-test',
 incomingR2B1G2:true,eventId:'e1',readers:['p2'],socialPolicyRevision:'fixture',
 startsAt:Timestamp.fromMillis(1),expiresAt:Timestamp.fromMillis(Date.now()+300000)});
let calls=0,available=true,qualified=true,withdraw=false;
const collect=async(_input,_controller,_started,_check,ids)=>{
 calls++;assert.deepEqual(ids,['b1']);
 if(!available)throw Error('withheld detail');
 if(withdraw)await approval.update({status:'REVOKED'});
 const rows=[bound(1)];
 return {bound:rows,qualified:id=>bind(rows,()=>qualified,id),pendingSources:[],
  current:{progressionExcludedBattles:[],revalidate:fn=>db.runTransaction(fn)},
  policy:{revision:'fixture',revalidate:async()=>{if(expireDuringPolicy)clock=expiresAt;}}};
};
let clock=Date.now(),expireDuringPolicy=false;
const expiresAt=(await approval.get()).data().expiresAt.toMillis();
const read=(payload={details:true})=>serveCouncil(actor,{eventId:'e1',...payload},env,collect,()=>clock);
assert.equal((await read()).choices.length,1);
assert.equal(calls,0,'approval alone cannot lift the veil');
await db.doc('leagueState/singleton').set({personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',
 status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'isolated-test',openedAt:Timestamp.fromMillis(1)}});
available=false;
const partial=await read();
assert.ok(partial.pending);assert.equal(partial.choices.length,1);
available=true;qualified=false;
const negative=await read();assert.equal(negative.pending,false);assert.equal(negative.choices.length,1);
qualified=true;
const offered=await read();
const seal=offered.choices.find(c=>c.name==='Worthy Adversary');assert.ok(seal);
expireDuringPolicy=true;clock=expiresAt-1;
const late=await read();
assert.deepEqual(late.choices.map(c=>c.name),['Honourable Conduct']);
clock=expiresAt-1;
await assert.rejects(read({seal}));
expireDuringPolicy=false;clock=Date.now();
assert.equal((await read()).state,'OPEN','no conditional write after expiry');
assert.equal((await read({seal})).state,'SEALED');
assert.equal((await read({seal})).state,'SEALED');
qualified=false;assert.equal((await read()).state,'STALE');
qualified=true;withdraw=true;
const closed=await read();
assert.equal(closed.state,'HELD');assert.deepEqual(closed.choices,[]);
assert.equal(closed.detailsAvailable,false);
await assert.rejects(read({seal}));
console.log('Council emulator passed');

// Separate speech authority, two Battles and four linked members.
import {bindingDigest as digest} from '../lib/engines/nativeRecordingIntegration.js';
import {deadline} from '../lib/queries/councilSpeech.js';
const day=86400000;
for(const d of [6,13,15])assert.equal(deadline(d*day,0),Math.min(14,d+7)*day);
process.env.AOF_COUNCIL='speech-v2';
const end=Date.now()-day;
await db.doc('players/author').update({membershipStatus:'ACTIVE'});
await match.update({activeResultDisputeId:null,participants:['author','other'].map(playerId=>({playerId}))});
await unlisted.update({activeResultDisputeId:null,participants:['third','outsider'].map(playerId=>({playerId})),
 'canonicalResult.winningPlayerIds':['third']});
await event.update({officialMatchIds:['main','unlisted'],finalisedAt:Timestamp.fromMillis(end)});
await assert.rejects(call('author'));
const audience=db.doc('privateCouncil/audience-'+eventId);
await audience.set({version:'COUNCIL_SPEECH_V2',eventId,status:'APPROVED',decisionRef:'isolated-test',projectId:process.env.GCLOUD_PROJECT,
 namedSpeech:true,books:true,links:{author:'author',other:'other',third:'third',outsider:'outsider'},seasonId:'season',endMs:end,
 startsAt:Timestamp.fromMillis(end),expiresAt:Timestamp.fromMillis(end+30*day),
 roster:digest([['main',['author','other']],['unlisted',['outsider','third']]])});
// An existing finalisation-only approval cannot open early.
await event.update({status:'ACTIVE',startsAt:Timestamp.fromMillis(end-day),finalisedAt:null,warmupMatchIds:['warm']});
await db.doc('matches/warm').set({status:'ACTIVE',eventId});
await assert.rejects(call('author'));
await audience.update({windowBasis:'MAIN_SETTLED'});
for(const [row,revision] of [[match,2],[unlisted,1]]){
 await row.update({firstCompletedAt:Timestamp.fromMillis(end),scoringResultRevision:revision,scoringState:'COMPLETE'});
 await db.doc('processingJobs/MATCH_RESULT_'+row.id+'_R'+revision).set({matchId:row.id,resultRevision:revision,status:'COMPLETED',pendingSteps:[]});
}
const job=db.doc('processingJobs/MATCH_RESULT_unlisted_R1');
await job.update({pendingSteps:['SCORE']});
await assert.rejects(call('author'));
await job.update({pendingSteps:[]});
await unlisted.update({activeResultDisputeId:'open'});
await assert.rejects(call('author'));
await unlisted.update({activeResultDisputeId:null});
const liveView=await call('author');
assert.deepEqual(liveView.choices.map(c=>c.name),['Honourable Conduct']);
await event.update({status:'COMPLETED',finalisedAt:Timestamp.fromMillis(end+1000)});
assert.deepEqual((await call('author')).choices,liveView.choices);
await event.update({finalisedAt:Timestamp.fromMillis(end)});
await audience.update({windowBasis:'EVENT_END'});
const basicSpeech=await call('author');
assert.deepEqual(basicSpeech.choices.map(c=>c.name),['Honourable Conduct']);
// Use the actual binder on synthetic Game envelopes. No hosted writes or approval.
const speechEnv={...env,AOF_COUNCIL:'speech-v2'};
const grant=db.doc('privateCouncil/disclosure-'+eventId);
await grant.set({...(await approval.get()).data(),eventId,status:'APPROVED',readers:['author','other'],
 expiresAt:Timestamp.fromMillis(end+30*day)});
const firstAvailable={};
for(const [from,to] of [['author','other'],['other','author']])
 for(const name of ['Broken Trust','Malice','Faithful Companion','Olive Branch'])
  firstAvailable[digest([from,to,'main',name])]=end;
await audience.update({projectId:env.GCLOUD_PROJECT,firstAvailable});
let currentEvidence=true,recordings;
const social=async(uid,seal,now=()=>Date.now())=>serveCouncil({playerId:uid,authUid:uid},
 {eventId,...seal?{seal}:{details:true}},speechEnv,async()=>{
  const rows=recordings=[{hostility:true},{protective:true},{hostility:true,reverse:true}].map((options,i)=>
   JSON.parse(JSON.stringify(bound(i+1,{...options,battle:'main',event:eventId,season:'season'}))
    .replaceAll('"p1"','"other"').replaceAll('"p2"','"author"')));
  return {bound:rows,qualified:id=>bind(rows,()=>currentEvidence,id),pendingSources:[],
   current:{progressionExcludedBattles:[],revalidate:fn=>db.runTransaction(fn)},
   policy:{revision:'fixture',revalidate:async()=>{}}};
 },now);
assert.ok(!(await social('author')).choices.some(c=>c.name==='Malice'));
// Separate owner-pinned authority can extend one reader's existing grant.
// Neither a client nor an admin role writes the two disclosure flags.
const extensionPolicy={version:'LINKED_HISTORY_1',decisionRef:'controlled-emulator',status:'APPROVED',ownerApproved:true,
 projectId:env.GCLOUD_PROJECT,region:'europe-west1',privatePreview:true,officialWrites:false,publicDisclosure:false,
 startsMs:end,expiresMs:end+20*day,readers:['author','other'],socialPolicyRevision:'fixture',
 q01Version:'Q01_V1',skillPolicyRevision:'a'.repeat(64),disclosures:[
  {eventId,decisionRef:'isolated-test',incomingH1:true,incidentContext:true}]};
const linkedDoc=db.doc('runtimePolicies/linkedHistoryV1');
await linkedDoc.set(extensionPolicy);
Object.assign(speechEnv,{AOF_CHRONICLE_PRIVATE_INTERACTIONS:'source-v1',AOF_BATTLE_OCCURRENCE_V1:'source-v1',
 AOF_CHRONICLE_PRIVATE_POLICY_SHA256:extensionPolicy.skillPolicyRevision,AOF_LINKED_HISTORY:'private-v1',
 AOF_LINKED_HISTORY_SHA256:digest(extensionPolicy)});
const extension=db.doc('privateCouncil/access-'+digest([eventId,'author']));
assert.equal((await extension.get()).exists,false);
const authorized=await social('author');
assert.ok(authorized.choices.some(c=>c.name==='Malice'&&c.context.game>0));
assert.equal((await extension.get()).data().incomingH1,true);
assert.equal((await grant.get()).data().incomingH1,undefined);
assert.equal((await db.doc('privateCouncil/access-'+digest([eventId,'other'])).get()).exists,false);
await linkedDoc.update({status:'REVOKED'});
const withoutExtension=await social('author');
assert.ok(!withoutExtension.choices.some(c=>c.name==='Malice'));
assert.ok(withoutExtension.choices.some(c=>c.name==='Faithful Companion'));
await grant.update({incomingH1:true});
assert.ok((await social('author')).choices.some(c=>c.name==='Malice'));
await grant.update({incomingH1:false});
await db.doc('authLinks/other').update({playerId:'outsider'});
await assert.rejects(social('author'));
await db.doc('authLinks/other').update({playerId:'other'});
await linkedDoc.set(extensionPolicy);
await grant.update({decisionRef:'different-decision'});
const lateBase=extensionPolicy.expiresMs-5000;
assert.equal((await social('author',undefined,()=>lateBase)).expiresAt,lateBase+60000,
 'an inapplicable temporary grant must not shorten the approved Council window');
assert.ok(!(await social('author')).choices.some(c=>c.name==='Malice'));
await grant.update({decisionRef:'isolated-test'});
delete speechEnv.AOF_LINKED_HISTORY;
assert.ok(!(await social('author')).choices.some(c=>c.name==='Malice'));
await grant.update({incomingH1:true,incidentContext:true});
const speech=await social('author');
assert.ok(speech.choices.some(c=>c.name==='Olive Branch'&&c.context.game>0));
assert.ok(!speech.choices.some(c=>['Abandonment','Undaunted Spirit'].includes(c.name)));

assert.ok(speech.choices.length&&speech.choices.every(c=>c.recipient==='other'));
const pick=(v,name)=>{const c=v.choices.find(x=>x.name===name);return {name,recipient:c.recipient,revision:c.revision,words:c.phrases[0]};};
const claim=pick(speech,'Broken Trust');
await assert.rejects(call('author',{...claim,recipient:'third'}));
await assert.rejects(call('author',{...claim,words:'unreviewed'}));
await assert.rejects(call('author',{...claim,author:'third'}));
await assert.rejects(social('author',{...claim,recipient:'third'}));
await assert.rejects(social('author',{...claim,words:'unreviewed'}));
currentEvidence=false;
await assert.rejects(social('author',claim));
currentEvidence=true;
const race=await Promise.allSettled([social('author',claim),social('author',claim)]);
assert.equal(race.filter(r=>r.status==='fulfilled').length,2);
await assert.rejects(social('author',pick(speech,'Malice')));
await social('author',pick(speech,'Faithful Companion'));
await assert.rejects(social('author',pick(speech,'Olive Branch')));
const answer=pick(await social('other'),'Reply');
await assert.rejects(call('third',answer));
await assert.rejects(social('other',answer,()=>end+12*day));
await social('other',answer);
await social('other',answer);
await assert.rejects(social('other',{...answer,words:'I understood our agreement differently.'}));
assert.ok((await social('other')).choices.some(c=>c.name==='Malice'));
const witnessed=await social('third');
assert.equal(witnessed.entries.length,3);
assert.ok(witnessed.entries.every(r=>!('incident' in r)&&!('revision' in r)&&!('result' in r)));
// Read the actual server-written statements for the recipient and the author.
const {currentCouncilStatements,replayAudience}=await import('../lib/integration/linkedHistory.js');
const {councilAudience,roster}=await import('../lib/queries/councilAudience.js');
const {projectSharedSocialSourceEvidence}=await import('../lib/integration/socialEvidenceV1.js');
const incomingGrant={eventId,author:'author',reader:'other',decisionRef:'isolated-test',incomingCouncil:true};
const replayCouncil=(reader,disclosures)=>db.runTransaction(async tx=>{
 const actors=await roster(db,tx,{playerId:reader,authUid:reader},eventId);
 const {a}=await councilAudience(db,tx,eventId,reader,reader,env.GCLOUD_PROJECT,actors,Date.now);
 const main=actors.find(x=>x.id==='main');
 return currentCouncilStatements(db,tx,{...extensionPolicy,disclosures},reader,a,{
   battleId:'main',humans:main.players,seasonId:'season',eventId,result:main.result},
   projectSharedSocialSourceEvidence(reader,recordings).deeds,[{startMs:end-1000,endMs:end}],1);
});
const linkedAudience=()=>db.runTransaction(tx=>replayAudience(db,tx,{playerId:'author',authUid:'author'},eventId,env.GCLOUD_PROJECT));
const pendingAudience=err=>err.code==='failed-precondition'&&err.details?.linkedHistory==='PENDING';
const validAudience=(await audience.get()).data();
await audience.update({expiresAt:Timestamp.fromMillis(end+1)});
await assert.rejects(linkedAudience(),pendingAudience);
await audience.update({expiresAt:validAudience.expiresAt,roster:'superseded'});
await assert.rejects(linkedAudience(),pendingAudience);
await audience.update({roster:validAudience.roster});
assert.equal((await linkedAudience()).a.roster,validAudience.roster);
assert.equal((await replayCouncil('author',[])).length,2);
assert.deepEqual(await replayCouncil('other',[]),[]);
assert.deepEqual(await replayCouncil('other',[{...incomingGrant,decisionRef:'stale'}]),[]);
assert.deepEqual((await replayCouncil('other',[incomingGrant])).map(s=>s.name),['Faithful Companion']);
const both=[{...incomingGrant,incomingH1:true}];
assert.equal((await replayCouncil('other',both)).length,2);
await db.doc('authLinks/other').update({playerId:'outsider'});
await assert.rejects(replayCouncil('author',[]));
await assert.rejects(linkedAudience(),pendingAudience);
await db.doc('authLinks/other').update({playerId:'other'});
await match.update({'canonicalResult.revision':3});
assert.deepEqual(await replayCouncil('other',both),[]);
assert.ok((await social('author')).entries.every(r=>r.corrected));
assert.equal((await social('author')).choices.length,0);
// Feed the exact persisted documents to the offline evaluator with a controlled
// final roster and order. The reply never becomes a movement.
const {evaluateHistory}=await import('../lib/engines/socialV1History/history.js');
const {SOCIAL_EVENT_CALIBRATION:calibration}=await import('../lib/integration/socialEventCalibration.js');
const statements=(await db.collection('privateCouncil').get()).docs.map(d=>d.data()).filter(r=>r.slot)
 .map(r=>({...r,validity:'CURRENT',position:[1,1,1,r.at,0]}));
const evaluated=evaluateHistory({calibration,councilTrial:{version:'COUNCIL_SENTIMENT_TRIAL_2',mode:'OFFLINE',complete:true,
 statements,battles:[{battleId:'main',eventId,seasonId:'season',officialMain:true,end,humans:['author','other']}]}});
assert.deepEqual(evaluated.projections.map(p=>[p.subject.track,p.stage,p.upBank]),[['BOND',0,.5],['HOSTILITY',1,0]]);
// Replay the persisted declarations against the exact admitted recording revisions.
const {effects}=bind(recordings,()=>true,'author');
const linkedEffects=effects.map(({effect:e})=>({...e,claim:{...e.claim,
 claimRevision:digest([e.claim.claimRevision,e.claim.historicalPosition.leagueOrderKey])}}));
const chapters=linkedEffects.map(e=>({battleId:'main',matchId:'main',gameId:e.gameId,eventId,seasonId:'season',
 sourceAuthority:e.sourceAuthority,revision:1,state:'READY',
 order:{event:1,battle:0,game:Number(e.gameId.slice(1)),key:e.claim.historicalPosition.leagueOrderKey}}));
const replay=(result,rows=linkedEffects)=>evaluateHistory({calibration,chapters,effects:rows,
 linkedHistory:{version:'LINKED_HISTORY_1',complete:true,statements,
 battles:[{battleId:'main',eventId,seasonId:'season',officialMain:true,end,result,humans:['author','other']}]}}).audit
 .filter(a=>a.origin==='SPEECH').map(a=>[a.track,a.allocated]).sort();
assert.deepEqual(replay(statements[0].result),[['BOND',1],['BOND',1],['HOSTILITY',1],['HOSTILITY',1]]);
assert.deepEqual(replay('corrected'),[]);
assert.deepEqual(replay(statements[0].result,[]),[]);
await audience.update({status:'REVOKED'});
await assert.rejects(social('other'));
await assert.rejects(call('other'));
console.log('V2 speech emulator passed');

// V2 late source, immutable first availability and revocation without exposing eligibility.
withdraw=false;clock=Date.now();
env.AOF_COUNCIL='speech-v2';
const early=clock-13*day;
await db.doc('players/p1').set({membershipStatus:'ACTIVE'});
await db.doc('authLinks/p1').set({playerId:'p1'});
await db.doc('events/e1').update({finalisedAt:Timestamp.fromMillis(early)});
const lateAuthority=db.doc('privateCouncil/audience-e1');
await lateAuthority.set({version:'COUNCIL_SPEECH_V2',eventId:'e1',status:'APPROVED',decisionRef:'isolated-test',
 projectId:env.GCLOUD_PROJECT,namedSpeech:true,books:true,links:{p1:'p1',p2:'p2'},seasonId:'s1',endMs:early,
 startsAt:Timestamp.fromMillis(early),expiresAt:Timestamp.fromMillis(early+30*day),
 roster:digest([['b1',['p1','p2']]]),firstAvailable:{[digest(['p2','p1','b1','Worthy Adversary'])]:clock}});
assert.deepEqual((await read()).choices,[]);
await approval.update({status:'APPROVED',expiresAt:Timestamp.fromMillis(early+20*day)});
const lateChoice=await read();
assert.deepEqual(lateChoice.choices.map(c=>c.name),['Worthy Adversary']);
assert.equal(lateChoice.choices[0].until,early+14*day);
const lateSeal=pick(lateChoice,'Worthy Adversary');
clock=early+14*day;
await assert.rejects(read({seal:lateSeal}));
clock--;
assert.equal((await read({seal:lateSeal})).entries.length,1);
assert.deepEqual((await read({})).entries,[]);
await approval.update({status:'REVOKED'});
assert.deepEqual((await read()).entries,[]);
await assert.rejects(read({seal:lateSeal}));
console.log('V2 conditional speech boundary passed');

// Separate private binding invitations may share the same Battle. The
// evaluator, never the caller, supplies the question and its response set.
const {interact,readQuestionRecords}=await import('../lib/integration/linkedQuestions.js');
const principal={playerId:'author',authUid:'author'};
const questions=['BOND','RIVALRY'].map(track=>({id:digest(['controlled',track]),code:'Q11',track,
 respondent:'author',counterpart:'other',status:'PENDING',after:[1,1,1,0,1],choices:['YES','NOT_YET']}));
const framePolicy={...extensionPolicy,revision:digest(extensionPolicy),questionCodes:['Q11']};
const operate=(mode,request={},reader=principal)=>db.runTransaction(async tx=>{
 const history={issued:[],answers:[]};
 const slots=await readQuestionRecords(db,tx,reader,framePolicy,history,()=>[1,2,0,clock,0]);
 if(mode==='answers')return history.answers;
 return interact(db,tx,reader,{slots,policy:framePolicy,expiresMs:clock+1,
  anchors:[{battleId:'main',eventId,eventNumber:1,sourceRevision:'approved-demo',games:['g']}]},questions,mode,request,clock);
});
const firstQuestion=(await operate('offer')).invitation;
assert.ok((await operate('offer')).invitation);
assert.equal((await operate('list')).length,2);
assert.equal(await operate('offer'),null);
const submitQuestion={action:'SUBMIT',requestId:'emulator-confirm',choiceId:'YES',confirmed:true,expectedRevision:1,
 battleId:'main',linkedSlotId:firstQuestion.slotId,opportunityRevision:firstQuestion.opportunityRevision};
const otherReader={playerId:'other',authUid:'other'};
await assert.rejects(operate('act',submitQuestion,otherReader));
assert.equal((await operate('act',submitQuestion)).idempotent,false);
assert.equal((await operate('act',submitQuestion)).idempotent,true);
assert.equal((await operate('answers')).length,1);
assert.deepEqual(await operate('answers',{},otherReader),[]);
assert.deepEqual(await operate('answers',{},{...principal,authUid:'replacement'}),[]);
console.log('Private linked invitations passed');

framePolicy.questionCodes.push('Q04','Q07','Q12');
for(const [code,track,choices] of [['Q04',null,['BETRAYED','FAIR_GAME','WITHHOLD']],
 ['Q07',null,['BETRAYED','FAIR_GAME','WITHHOLD']],['Q12','BOND',['YES','NO']]]){
 const participants=code==='Q12'?[principal,otherReader]:[principal];
 for(const p of participants)questions.push({code,track,choices,id:digest([code,p.playerId]),respondent:p.playerId,
  counterpart:p===principal?'other':'author',status:'PENDING',after:[1,1,1,0,1]});
 for(const p of participants){
  const {invitation:i}=await operate('offer',{},p);
  assert.equal(i.family,code+(track?'_'+track:''));
  const r={...submitQuestion,requestId:code+p.playerId,choiceId:choices[0],linkedSlotId:i.slotId,opportunityRevision:i.opportunityRevision};
  await assert.rejects(operate('act',r,p===principal?otherReader:principal));
  await assert.rejects(operate('act',{...r,confirmed:false},p));
  const results=await Promise.all([operate('act',r,p),operate('act',r,p)]);
  assert.equal(results.filter(x=>x.idempotent).length,1);
 }
}
assert.equal((await operate('answers',{},otherReader)).length,1);
assert.ok((await operate('list',{},otherReader)).every(s=>s.family==='Q12_BOND'));
console.log('Binding victim judgments and separate bilateral delivery passed');

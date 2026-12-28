import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {processActivity} from '../lib/commands/processing/processActivity.js';
import {SYSTEM_RESULT_PROCESSING_ACTOR} from '../lib/services/resultProcessingActor.js';
import {resultProcessingJobId} from '../lib/commands/results/resultSupport.js';
import {checkInToEvent} from '../lib/commands/events/checkIn.js';
import {adminFinaliseEvent} from '../lib/commands/events/finaliseEvent.js';
import {adminManageEvent} from '../lib/commands/events/manageEvent.js';
import {adminManageEventRoster} from '../lib/commands/events/manageEventRoster.js';
import {adminAdjustWarmupPairings} from '../lib/commands/events/adjustWarmupPairings.js';
import {advanceEventWarmups} from '../lib/services/warmupLifecycle.js';
import {warmupAdjustment} from '../lib/engines/warmupAdjustment.js';
import {matchPlayWindow} from '../lib/services/eventTiming.js';
import {reserveLegacyRecordingIngress,readOwnedRecordingIngress} from '../lib/services/recordingIngress.js';
import {db} from '../lib/config/firebase.js';
import {resolveEventTimetable} from '../lib/engines/eventTimetable.js';
const day=86400000,req=(data,uid='admin')=>({auth:uid?{uid}:undefined,data});
const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
function fixture(count=4){
 const now=Date.now(),timing=resolveEventTimetable({startsAt:new Date(now+3*day).toISOString(),signupOpensAt:new Date(now-3*day).toISOString(),signupDeadlineAt:new Date(now-2*day).toISOString(),warmupOpensAt:new Date(now-day).toISOString()},now-10*day);
 const event={seasonId:'s',status:'PUBLISHED',title:'Campaign',description:'Original',createdAt:Timestamp.fromMillis(now-10*day),timingReferenceAt:Timestamp.fromMillis(now-10*day),timingVersion:timing.version,timingOverrides:timing.timingOverrides,timezone:timing.timezone,revision:1,warmupEnabled:true,competitionStyle:'BIG_TEAM',planningConfig:{pairingMode:'RANDOM',allowAsymmetricTeams:true,prioritizeLargestTeams:true,preferredTeamSize:4,philosophy:'BALANCED',balanceWeight:.5},gameConfig:structuredClone(config),waitingListEnabled:true,signupRosterVisibility:'VISIBLE',maxParticipants:10,goldRewardSnapshot:{matchCompletion:0,matchWin:0},warmupPolicy:{modelVersion:'AOF_WARMUP_LIFECYCLE_V1',scoringPolicy:'AOF_BEST_WARMUP_V1',gameConfig:structuredClone(config),guestAcceptanceDeadlineAt:Timestamp.fromMillis(timing.guestAcceptanceDeadlineAt)}};
 for(const key of ['startsAt','signupOpensAt','signupDeadlineAt','checkInOpensAt','checkInClosesAt','warmupOpensAt','warmupClosesAt'])event[key]=Timestamp.fromMillis(timing[key]);
 const entries=[['events/e',event],['seasons/s',{status:'ACTIVE'}],['leagueState/singleton',{activeSeasonId:'s'}]];
 for(const id of ['admin',...Array.from({length:12},(_,i)=>'p'+i)])entries.push(['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:id==='admin'?'ADMIN':'PLAYER',steamName:id}],['seasons/s/participants/'+id,{status:'ENTERED'}]);
 for(let i=0;i<count;i++)entries.push(['events/e/participants/p'+i,{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'}]);
 return {records:memoryFirestore(entries),now,event};
}
const previewEdit=changes=>adminManageEvent.run(req({eventId:'e',changes}));
const commitEdit=(preview,changes,extra={})=>adminManageEvent.run(req({eventId:'e',changes,confirm:true,previewToken:preview.previewToken,requestId:'edit-one',reason:'Agreed schedule clarification',offlineUnplayed:true,...extra}));
test('custom Event edits preserve protected original snapshots and update only untouched Battles with audit and retry identity',async()=>{
 const {records,now}=fixture();await advanceEventWarmups('e',now);
 const ids=records.get('events/e').warmupMatchIds,protectedId=ids[0];
 records.set('matches/'+protectedId+'/games/G1/nativeReplayValidationJobs/pending',{state:'PROCESSING'});
 const original=records.get('matches/'+protectedId),beforeWindow=original.playClosesAt;
 const changes={warmupGameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}};
 const preview=await previewEdit(changes);assert.deepEqual(preview.affectedBattles,[ids[1]]);assert.equal(preview.preservedBattles[0].matchId,protectedId);
 const saved=await commitEdit(preview,changes);assert.equal(saved.revision,2);assert.equal(records.get('matches/'+protectedId),original);assert.equal(records.get('matches/'+protectedId).playClosesAt,beforeWindow);
 assert.equal(records.get('matches/'+ids[1]).gameConfigSnapshot.maps.pool[0],'Arena');
 const again=await commitEdit(preview,changes);assert.equal(again.revision,2);assert.equal(records.get('events/e').revision,2);
});
test('every evidence family, uncertain status, starters and civilization commitments are retained; stale previews fail',async()=>{
 for(const family of ['nativeReplayValidationJobs','nativeReplayValidations','nativeReplayPublications','replaySources','recordingIngress','resultSubmissions','resultDisputes']){
  const {records,now}=fixture(2);await advanceEventWarmups('e',now);const id=records.get('events/e').warmupMatchIds[0];
  const changes={description:'Revised briefing'},old=await previewEdit(changes);records.set(`matches/${id}/games/G1/${family}/proof`,{status:'PENDING'});
  await assert.rejects(()=>commitEdit(old,changes),e=>e.code==='aborted');
  const next=await previewEdit({warmupGameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}});assert.equal(next.affectedBattles.length,0,family);assert.equal(next.preservedBattles[0].matchId,id);
 }
 const {records,now}=fixture(2);await advanceEventWarmups('e',now);const id=records.get('events/e').warmupMatchIds[0];
 records.set(`matches/${id}/occurrenceAttestations/p0`,{startedAt:now});
 const next=await previewEdit({warmupGameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}});assert.equal(next.affectedBattles.length,0);
});
test('kickoff changes fail closed after main check-in or plan; closed Events and unauthorized calls cannot mutate',async()=>{
 const {records}=fixture();records.set('events/e/participants/p0',{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'CHECKED_IN'});
 await assert.rejects(()=>previewEdit({startsAt:new Date(Date.now()+4*day).toISOString()}),/check-in or planning/);
 records.set('events/e/participants/p0',{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'});records.set('events/e/matchPlans/pending',{status:'PROPOSED'});
 await assert.rejects(()=>previewEdit({startsAt:new Date(Date.now()+4*day).toISOString()}),/check-in or planning/);
 for(const command of [adminManageEvent,adminManageEventRoster,adminAdjustWarmupPairings])await assert.rejects(()=>command.run(req({eventId:'e'},'p0')),e=>e.code==='permission-denied');
 records.set('events/e',{...records.get('events/e'),status:'COMPLETED'});await assert.rejects(()=>previewEdit({title:'Reopened'}),/closed/);
});
test('two late arrivals pair together; cancellation releases only its untouched opponent and unchanged roster is a no-op',async()=>{
 const {records,now}=fixture(4);await advanceEventWarmups('e',now);const originals=records.get('events/e').warmupMatchIds.map(id=>[id,records.get('matches/'+id)]);
 for(const id of ['p4','p5'])await adminManageEventRoster.run(req({eventId:'e',playerId:id,rsvp:'YES',consentConfirmed:true,reason:'Player requested late entry',requestId:'entry-'+id}));
 const preview=await adminAdjustWarmupPairings.run(req({eventId:'e'}));assert.deepEqual(preview.pairs,[['p4','p5']]);assert.equal(preview.cancelIds.length,0);
 const input={eventId:'e',confirm:true,previewToken:preview.previewToken,requestId:'adjust-late',reason:'Pair two confirmed late arrivals',offlineUnplayed:true};
 const result=await adminAdjustWarmupPairings.run(req(input));assert.equal(result.newMatchIds.length,1);
 assert.equal((await adminAdjustWarmupPairings.run(req(input))).newMatchIds[0],result.newMatchIds[0]);
 for(const [id,original]of originals)assert.equal(records.get('matches/'+id),original);
 const noop=await adminAdjustWarmupPairings.run(req({eventId:'e'}));assert.equal(noop.changed,false);
 await adminManageEventRoster.run(req({eventId:'e',playerId:'p4',rsvp:'NO',consentConfirmed:true,reason:'Player requested cancellation',requestId:'cancel-p4'}));
 const cancelled=await adminAdjustWarmupPairings.run(req({eventId:'e'}));assert.deepEqual(cancelled.cancelIds,result.newMatchIds);assert.equal(cancelled.unpairedPlayerId,'p5');assert.equal(cancelled.pairs.length,0);
 await adminAdjustWarmupPairings.run(req({...input,previewToken:cancelled.previewToken,requestId:'adjust-cancel'}));
 assert.equal(records.get('matches/'+result.newMatchIds[0]).status,'CANCELLED');assert.ok(!records.has('events/e/scoringSlots/WARMUP_p4'));
});
test('cancellation after play records consent without erasing history; capacity and waiting-list priority remain',async()=>{
 const {records,now}=fixture(2);await advanceEventWarmups('e',now);const id=records.get('events/e').warmupMatchIds[0];
 records.set('matches/'+id,{...records.get('matches/'+id),status:'COMPLETED',canonicalResult:{revision:1}});const original=records.get('matches/'+id);
 await adminManageEventRoster.run(req({eventId:'e',playerId:'p0',rsvp:'NO',consentConfirmed:true,reason:'Player cancelled main attendance',requestId:'cancel-played'}));
 assert.equal(records.get('matches/'+id),original);
 const preview=await adminAdjustWarmupPairings.run(req({eventId:'e'}));assert.deepEqual(preview.protectedIds,[id]);assert.equal(preview.cancelIds.length,0);
 records.set('events/e',{...records.get('events/e'),maxParticipants:1});records.set('events/e/participants/p2',{rsvp:'YES',signupState:'WAITING_LIST',respondedAt:Timestamp.fromMillis(now-1000)});
 const result=await adminManageEventRoster.run(req({eventId:'e',playerId:'p3',rsvp:'YES',consentConfirmed:true,reason:'Player requests waitlist entry',requestId:'full-entry'}));assert.equal(result.signupState,'WAITING_LIST');
 await assert.rejects(()=>adminManageEventRoster.run(req({eventId:'e',playerId:'p4',rsvp:'YES',consentConfirmed:false,reason:'No consent supplied',requestId:'no-consent'})),/consent/);
});
test('pure reconciliation keeps protected and unaffected pairs, odd workflow and guest overlaps',()=>{
 const battles=[{id:'played',playerIds:['a','b'],protected:true,current:true},{id:'safe',playerIds:['c','d'],protected:false,current:true},{id:'guest',playerIds:['a','e'],protected:false,current:true}];
 const result=warmupAdjustment({eligible:['a','b','c','d','e','new'],previousRoster:['a','b','c','d','e'],battles});
 assert.deepEqual(result.protectedIds,['played','guest']);assert.deepEqual(result.retainedIds,['safe']);assert.equal(result.unpairedPlayerId,'new');assert.equal(result.cancelIds.length,0);
});

test('reschedule validates the effective unchanged end as well as explicit endpoint edits',async()=>{
 const {records,event}=fixture();records.set('events/e',{...event,endsAt:Timestamp.fromMillis(event.startsAt.toMillis()+12*3600000)});
 const before=records.get('events/e');
 await assert.rejects(()=>previewEdit({startsAt:new Date(event.startsAt.toMillis()+day).toISOString()}),/end must follow kickoff/);
 assert.equal(records.get('events/e'),before);
 const changes={startsAt:new Date(event.startsAt.toMillis()+day).toISOString(),endsAt:new Date(event.startsAt.toMillis()+2*day).toISOString()};
 const preview=await previewEdit(changes);await commitEdit(preview,changes);
 assert.ok(records.get('events/e').endsAt.toMillis()>records.get('events/e').startsAt.toMillis());
});
test('protected legacy fallback windows survive pending native ingress, late legacy ingress and review',async()=>{
 for(const evidence of ['nativeReplayValidationJobs','recordingIngress','resultDisputes']){
  const {records,now}=fixture(2);await advanceEventWarmups('e',now);const id=records.get('events/e').warmupMatchIds[0],path='matches/'+id;
  const original={...records.get(path)};delete original.playOpensAt;delete original.playClosesAt;records.set(path,original);
  records.set(path+'/games/G1/'+evidence+'/pending',{state:'PROCESSING'});
  const before=matchPlayWindow(original,records.get('events/e'));
  await assert.rejects(()=>previewEdit({warmupClosesAt:new Date(before.closesAt.toMillis()+day).toISOString()}),/protected legacy Battle/);
  assert.equal(records.get(path),original);assert.equal(matchPlayWindow(records.get(path),records.get('events/e')).closesAt.toMillis(),before.closesAt.toMillis());
  const briefing={description:'Updated briefing with the original recording window preserved'};
  await commitEdit(await previewEdit(briefing),briefing);
  assert.equal(matchPlayWindow(records.get(path),records.get('events/e')).closesAt.toMillis(),before.closesAt.toMillis());
  if(evidence==='recordingIngress'){
   const actor={authUid:'p0',playerId:'p0',role:'PLAYER'},ingress=await reserveLegacyRecordingIngress(db,id,'G1',actor,'a'.repeat(64));
   await db.runTransaction(tx=>readOwnedRecordingIngress(db,tx,id,'G1',actor,ingress));
  }
 }
});

test('legacy description edits retain absent warmup rules; intentional future setup creates a complete policy',async()=>{
 const {records,event}=fixture(2);const legacy={...event,warmupPolicy:null};delete legacy.timingVersion;delete legacy.timingOverrides;records.set('events/e',legacy);
 const description={description:'Legacy briefing revised without inventing original rules'};
 await commitEdit(await previewEdit(description),description);
 assert.equal(records.get('events/e').warmupPolicy,null);assert.equal(records.get('events/e').timingVersion,undefined);
 const setup={warmupGameConfig:config};const preview=await previewEdit(setup);
 await commitEdit(preview,setup,{requestId:'legacy-setup'});
 const policy=records.get('events/e').warmupPolicy;
 assert.equal(policy.modelVersion,'AOF_WARMUP_LIFECYCLE_V1');assert.equal(policy.scoringPolicy,'AOF_BEST_WARMUP_V1');
 assert.ok(policy.guestAcceptanceDeadlineAt instanceof Timestamp);assert.deepEqual(policy.gameConfig,config);
});

test('end-only changes affect safe main Battles, clear their old closing date, and never write legacy warmup dates',async()=>{
 const {records,event,now}=fixture(2);await advanceEventWarmups('e',now);
 const warmupId=records.get('events/e').warmupMatchIds[0],warmup={...records.get('matches/'+warmupId)};
 delete warmup.playOpensAt;delete warmup.playClosesAt;records.set('matches/'+warmupId,warmup);
 const end=Timestamp.fromMillis(event.startsAt.toMillis()+day);
 records.set('events/e',{...records.get('events/e'),endsAt:end});
 records.set('matches/main',{eventId:'e',seasonId:'s',status:'READY',participants:[{playerId:'p0'},{playerId:'p1'}],scoringSnapshot:{rules:{act:'MAIN'}},playOpensAt:event.startsAt,playClosesAt:end});
 records.set('matches/main/games/G1',{status:'READY',players:[{playerId:'p0'},{playerId:'p1'}]});
 const changes={endsAt:null},preview=await previewEdit(changes);
 assert.deepEqual(preview.affectedBattles,['main']);await commitEdit(preview,changes);
 assert.equal(records.get('matches/main').playClosesAt,null);assert.equal(records.get('events/e').endsAt,null);
 assert.equal(records.get('matches/'+warmupId),warmup);assert.equal(Object.hasOwn(records.get('matches/'+warmupId),'playOpensAt'),false);
});

test('explicit no-warmup Events finalise through the existing main checklist without a draw or attendance fabrication',async()=>{
 const {records,event}=fixture(2);records.set('events/e',{...event,startsAt:Timestamp.fromMillis(Date.now()-1000),warmupEnabled:false,warmupPolicy:null,warmupSchedule:null});
 records.set('matches/main',{eventId:'e',seasonId:'s',status:'READY',participants:[{playerId:'p0'},{playerId:'p1'}],scoringSnapshot:{rules:{act:'MAIN'}}});
 records.set('matches/main/games/G1',{status:'READY',players:[{playerId:'p0'},{playerId:'p1'}]});
 await assert.rejects(()=>adminFinaliseEvent.run(req({eventId:'e',expectedRevision:0})),/checklist/);
 records.set('matches/main',{...records.get('matches/main'),status:'CANCELLED',resolutionReason:'Both participants confirmed that this Battle was never played'});
 records.set('matches/main/games/G1',{...records.get('matches/main/games/G1'),status:'CANCELLED'});
 const result=await adminFinaliseEvent.run(req({eventId:'e',expectedRevision:0}));assert.equal(result.revision,1);
 assert.equal(records.get('events/e').status,'COMPLETED');assert.equal(records.get('events/e').warmupSchedule,null);
 assert.equal(records.get('events/e/participants/p0').attendanceStatus,'NOT_CHECKED');
 assert.equal([...records.keys()].some(k=>k.includes('scoringSlots')||k.includes('warmupChallenges')||k.startsWith('leaguePointLedger/')),false);
});

test('eight-player roster change retains two completed pairs and replaces only the four free eligible players',async()=>{
 const {records,now}=fixture(8);await advanceEventWarmups('e',now);
 const ids=records.get('events/e').warmupMatchIds,protectedRows=ids.slice(0,2).map(id=>{const path='matches/'+id,row={...records.get(path),status:'COMPLETED',canonicalResult:{revision:1}};records.set(path,row);records.set('leaguePointLedger/'+id,{matchId:id,points:1});return [path,row];});
 const cancelledPlayers=ids.slice(2).map(id=>records.get('matches/'+id).participants[0].playerId);
 for(const player of cancelledPlayers)await adminManageEventRoster.run(req({eventId:'e',playerId:player,rsvp:'NO',consentConfirmed:true,reason:'Player explicitly requests cancellation',requestId:'cancel-'+player}));
 for(const player of ['p8','p9'])await adminManageEventRoster.run(req({eventId:'e',playerId:player,rsvp:'YES',consentConfirmed:true,reason:'Player explicitly requests late entry',requestId:'entry-'+player}));
 const preview=await adminAdjustWarmupPairings.run(req({eventId:'e'}));assert.deepEqual(new Set(preview.protectedIds),new Set(ids.slice(0,2)));assert.deepEqual(new Set(preview.cancelIds),new Set(ids.slice(2)));assert.equal(preview.pairs.flat().length,4);
 const result=await adminAdjustWarmupPairings.run(req({eventId:'e',confirm:true,previewToken:preview.previewToken,requestId:'eight-adjust',offlineUnplayed:true,reason:'Reconcile only actual roster changes'}));
 assert.equal(result.newMatchIds.length,2);assert.ok(result.newMatchIds.every(id=>!ids.includes(id)));
 for(const [path,row]of protectedRows)assert.equal(records.get(path),row);
 assert.equal([...records.keys()].filter(k=>k.startsWith('leaguePointLedger/')).length,2);
});
test('guest overlap protection reaches a fixed point regardless of pair enumeration order',()=>{
 const rows=[{id:'protected',playerIds:['a','b'],protected:true,current:true},{id:'earlier',playerIds:['c','d'],protected:false,current:true},{id:'later',playerIds:['b','c'],protected:false,current:true}];
 const plan=warmupAdjustment({eligible:['a','b','c','d','new'],previousRoster:['a','b','c','d'],battles:rows});
 assert.deepEqual(new Set(plan.protectedIds),new Set(['protected','earlier','later']));assert.deepEqual(plan.pairs,[]);assert.equal(plan.unpairedPlayerId,'new');assert.deepEqual(plan.cancelIds,[]);
});
test('adjustment commit rejects intervening roster, guest, slot, attendance, scheduler and ledger changes',async()=>{
 for(const mutate of [
  r=>r.set('events/e/participants/p0',{...r.get('events/e/participants/p0'),rsvp:'NO'}),
  r=>r.set('events/e/participants/p0',{...r.get('events/e/participants/p0'),attendanceStatus:'CHECKED_IN'}),
  r=>r.set('events/e/warmupGuests/accepted',{matchId:r.get('events/e').warmupMatchIds[0],status:'ACCEPTED'}),
  r=>r.set('events/e/scoringSlots/unknown',{act:'WARMUP',playerId:'p2',matchId:'other'}),
  r=>r.set('matches/scheduler',{eventId:'e',status:'READY',participants:[{playerId:'p2'},{playerId:'p3'}],scoringSnapshot:{rules:{act:'WARMUP'}}}),
  r=>r.set('leaguePointLedger/new',{matchId:r.get('events/e').warmupMatchIds[0],points:1})
 ]){
  const {records,now}=fixture(2);await advanceEventWarmups('e',now);
  for(const player of ['p2','p3'])await adminManageEventRoster.run(req({eventId:'e',playerId:player,rsvp:'YES',consentConfirmed:true,reason:'Confirmed local late entry request',requestId:'entry-'+player}));
  const preview=await adminAdjustWarmupPairings.run(req({eventId:'e'}));mutate(records);
  await assert.rejects(()=>adminAdjustWarmupPairings.run(req({eventId:'e',confirm:true,previewToken:preview.previewToken,requestId:'race-adjust',offlineUnplayed:true,reason:'Reconcile confirmed local roster'})),e=>e.code==='aborted');
  assert.equal([...records.keys()].some(k=>k.includes('-ADJ-')),false);
 }
});

test('completed warmup activity cannot close the Event or block independent main check-in',async()=>{
 for(const legacy of [false,true]){
  const {records,event}=fixture(2),matchId='warmup-only';
  records.set('events/e',{...event,featured:true,checkInOpensAt:Timestamp.fromMillis(Date.now()-60000),warmupMatchIds:[matchId]});
  records.set('leagueState/singleton',{activeSeasonId:'s',featuredEventId:'e'});
  records.set('matches/'+matchId,{eventId:'e',seasonId:'s',status:'COMPLETED',format:'ONE_V_ONE',participants:[{playerId:'p0'},{playerId:'p1'}],canonicalResult:{revision:1,winningPlayerIds:['p0'],source:'RECORDING_VERIFIED'},...(!legacy?{scoringSnapshot:{rules:{act:'WARMUP'}}}:{})});
  records.set('processingJobs/'+resultProcessingJobId(matchId,1),{status:'PENDING',pendingSteps:['ACTIVITY'],completedSteps:[]});
  const result=await processActivity({requestId:'warmup-activity',matchId},SYSTEM_RESULT_PROCESSING_ACTOR);
  assert.equal(result.eventCompleted,false);assert.equal(records.get('events/e').status,'PUBLISHED');assert.equal(records.get('events/e').featured,true);
  assert.equal(records.get('leagueState/singleton').featuredEventId,'e');assert.equal(records.has('activity/EVENT_COMPLETED_e'),false);
  assert.equal(records.get('processingJobs/'+resultProcessingJobId(matchId,1)).status,'COMPLETED');assert.ok(records.has('activity/MATCH_RESULT_'+matchId));
  await checkInToEvent.run(req({eventId:'e'},'p0'));assert.equal(records.get('events/e/participants/p0').attendanceStatus,'CHECKED_IN');
 }
});
test('ordinary MAIN and legacy non-warmup activity completion semantics remain intact',async()=>{
 for(const legacy of [false,true]){
  const {records,event}=fixture(2),matchId='main-finished';
  const original={...event};if(legacy){delete original.warmupPolicy;delete original.warmupEnabled;}else original.officialMatchIds=[matchId];
  records.set('events/e',original);
  records.set('matches/'+matchId,{eventId:'e',seasonId:'s',status:'COMPLETED',format:'ONE_V_ONE',participants:[{playerId:'p0'},{playerId:'p1'}],canonicalResult:{revision:1,winningPlayerIds:['p0'],source:'RECORDING_VERIFIED'},...(!legacy?{scoringSnapshot:{rules:{act:'MAIN'}}}:{})});
  records.set('processingJobs/'+resultProcessingJobId(matchId,1),{status:'PENDING',pendingSteps:['ACTIVITY'],completedSteps:[]});
  const result=await processActivity({requestId:'main-activity',matchId},SYSTEM_RESULT_PROCESSING_ACTOR);
  assert.equal(result.eventCompleted,true);assert.equal(records.get('events/e').status,'COMPLETED');assert.ok(records.has('activity/EVENT_COMPLETED_e'));
 }
});

test('a generated but unfinished main cohort remains open after warmup activity completes',async()=>{
 const {records,event}=fixture(2);
 records.set('events/e',{...event,featured:true,warmupMatchIds:['warmup'],officialMatchIds:['main']});
 records.set('matches/warmup',{eventId:'e',seasonId:'s',status:'COMPLETED',format:'ONE_V_ONE',participants:[{playerId:'p0'},{playerId:'p1'}],canonicalResult:{revision:1,winningPlayerIds:['p0']},scoringSnapshot:{rules:{act:'WARMUP'}}});
 const main={eventId:'e',status:'READY',scoringSnapshot:{rules:{act:'MAIN'}}};records.set('matches/main',main);
 records.set('processingJobs/'+resultProcessingJobId('warmup',1),{status:'PENDING',pendingSteps:['ACTIVITY'],completedSteps:[]});
 const result=await processActivity({requestId:'warmup-before-main',matchId:'warmup'},SYSTEM_RESULT_PROCESSING_ACTOR);
 assert.equal(result.eventCompleted,false);assert.equal(records.get('events/e').status,'PUBLISHED');assert.equal(records.get('matches/main'),main);
 assert.equal(records.has('activity/EVENT_COMPLETED_e'),false);
});
test('a timeline tile changes without news for the players, and only to a known picture, icon and tease',async()=>{
 const {records}=fixture(2),own=`https://firebasestorage.googleapis.com/v0/b/demo.appspot.com/o/eventArtwork%2Fbanner-${'a'.repeat(64)}.jpg?alt=media&token=01234567-89ab-cdef-0123-456789abcdef`;
 const changes={artworkUrl:'/artwork/season-fiefdom.png',bannerUrl:own,tileIcon:'moon',teaser:'TITLE'};
 const preview=await previewEdit(changes);assert.deepEqual([preview.current.artworkUrl,preview.current.tileIcon,preview.current.teaser],[null,null,'HIDDEN']);
 assert.deepEqual(preview.changedFields,['artworkUrl','bannerUrl','tileIcon','teaser']);assert.equal(preview.affectedBattles.length,0);
 await commitEdit(preview,changes);const event=records.get('events/e');
 assert.deepEqual([event.artworkUrl,event.bannerUrl,event.tileIcon,event.teaser,event.revision],['/artwork/season-fiefdom.png',own,'moon','TITLE',2]);
 assert.equal(Object.hasOwn(event,'materialChange'),false);
 for(const wrong of [{artworkUrl:'https://example.test/a.png'},{bannerUrl:own.replace('eventArtwork','recordings')},{bannerUrl:own+'")'},{artworkUrl:'/artwork/unknown.png'},{artworkUrl:'https://x.test/a") red'},{tileIcon:'unicorn'},{teaser:'ALL'},{teaser:null}])
  await assert.rejects(()=>previewEdit(wrong),{code:'invalid-argument'},JSON.stringify(wrong));
 const both={title:'A new name',tileIcon:'sun'},next=await previewEdit(both);
 await commitEdit(next,both,{requestId:'edit-two'});assert.deepEqual(records.get('events/e').materialChange.fields,['title','tileIcon']);
});
test('a motto is one trimmed line, optional, and its change is no news for the players',async()=>{
 const {records}=fixture(2),changes={motto:'  Where the river remembers every crown.  '},preview=await previewEdit(changes);
 assert.deepEqual([preview.current.motto,preview.proposed.motto,preview.changedFields,preview.affectedBattles],[null,'Where the river remembers every crown.',['motto'],[]]);
 await commitEdit(preview,changes);assert.equal(records.get('events/e').motto,'Where the river remembers every crown.');
 assert.equal(Object.hasOwn(records.get('events/e'),'materialChange'),false);
 assert.deepEqual((await previewEdit({motto:'Where the river remembers every crown. '})).changedFields,[]);
 for(const motto of ['x'.repeat(121),'One\nTwo','One\u2028Two',7,{}])await assert.rejects(()=>previewEdit({motto}),{code:'invalid-argument'},JSON.stringify(motto));
 assert.equal((await previewEdit({motto:' '+'x'.repeat(120)+' '})).proposed.motto.length,120);
 const none=await previewEdit({motto:'  '});await commitEdit(none,{motto:'  '},{requestId:'no-motto'});assert.equal(records.get('events/e').motto,null);
});
test('an Event with an older picture link is edited as before and keeps the link until another is chosen',async()=>{
 const {records}=fixture(2),old='https://example.test/old.png';Object.assign(records.get('events/e'),{artworkUrl:old});
 for(const [requestId,changes] of [['old-one',{title:'A new name'}],['old-two',{title:'Another name',artworkUrl:old}],['old-three',{tileIcon:'moon'}]]){
  const preview=await previewEdit(changes);assert.equal(preview.changedFields.includes('artworkUrl'),false);
  await commitEdit(preview,changes,{requestId});assert.equal(records.get('events/e').artworkUrl,old);
 }
 const cleared=await previewEdit({artworkUrl:null});await commitEdit(cleared,{artworkUrl:null},{requestId:'old-four'});
 assert.equal(records.get('events/e').artworkUrl,null);
});

test('the review of an Event states the Gold it was made with, and Gold cannot be changed there',async()=>{
 const {records}=fixture(),gold={attendance:0,matchCompletion:20,matchWin:35,additionalRewards:{secret:1}};
 records.set('events/e',{...records.get('events/e'),goldRewardSnapshot:gold});
 const preview=await previewEdit({title:'Renamed'});
 assert.deepEqual([preview.current.goldRewardSnapshot,preview.proposed.goldRewardSnapshot],[{matchCompletion:20,matchWin:35},{matchCompletion:20,matchWin:35}]);
 assert.deepEqual(preview.changedFields,['title']);
 await assert.rejects(previewEdit({goldRewardSnapshot:{matchWin:99}}),error=>error.code==='invalid-argument');
 await commitEdit(preview,{title:'Renamed'});assert.deepEqual(records.get('events/e').goldRewardSnapshot,gold);
 records.set('events/e',{...records.get('events/e'),goldRewardSnapshot:undefined});
 assert.equal(Object.hasOwn((await previewEdit({title:'Again'})).current,'goldRewardSnapshot'),false,'unknown stays unknown, never zero');
});

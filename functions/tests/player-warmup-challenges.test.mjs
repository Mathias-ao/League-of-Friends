import assert from 'node:assert/strict';
import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {adminCreateEvent} from '../lib/commands/events/createEvent.js';
import {adminAdjustMainEventBattle} from '../lib/commands/events/adjustMainEventBattle.js';
import {createEventWarmupChallenge,respondToEventWarmupChallenge,cancelEventWarmupBattle} from '../lib/commands/events/playerWarmupChallenges.js';
import {adminManageEvent} from '../lib/commands/events/manageEvent.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {resolvePlayerWarmupPolicy,strongerOpponentGold} from '../lib/engines/eventWarmupChallenge.js';
import {resolveEventTimetable} from '../lib/engines/eventTimetable.js';
import {eventFinalisationBlockers} from '../lib/engines/eventFinalisation.js';
import {computeMatchRewards} from '../lib/engines/rewardEngine.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {advanceEventWarmups} from '../lib/services/warmupLifecycle.js';
import {reconcileBestWarmups} from '../lib/services/bestWarmup.js';

const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
const specialConfig={...config,maps:{pool:['Onager Royale'],selectionMode:'ADMIN'},
  victory:{conquest:false,wonder:false,relic:false,customRuleCode:'ONAGER_ROYALE'}};
const planningConfig={pairingMode:'RANDOM',preferredTeamSize:2,prioritizeLargestTeams:false,allowAsymmetricTeams:false,philosophy:'BALANCED',balanceWeight:.5};
const scoringSnapshot=seasonScoringSnapshot({act:'MAIN',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null});
const hour=3600000,day=24*hour,req=(data,uid='a')=>({auth:{uid},data}), stamp=Timestamp.fromMillis;
const rated=(currentPowerRating)=>({currentPowerRating,provisionalRating:false,powerRatingGames:30});

function fixture(policyInput={mode:'RIGID',gameConfig:config}){
  const now=Date.now(), policy=resolvePlayerWarmupPolicy(policyInput);
  const event={seasonId:'s',status:'ACTIVE',startsAt:stamp(now-hour),warmupOpensAt:stamp(now-15*60_000),
    warmupClosesAt:stamp(now+hour),warmupEnabled:true,warmupPolicy:policy,title:'Campaign',signupRosterVisibility:'VISIBLE',
    gameConfig:config,planningConfig,scoringSnapshot,goldRewardSnapshot:{attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}}};
  const rows=[['events/e',event],['seasons/s',{status:'ACTIVE',startsAt:stamp(now-10*day),endsAt:stamp(now+40*day)}],
    ['leagueState/singleton',{activeSeasonId:'s'}]];
  ['a','b','c','d','unregistered','admin'].forEach((id,index)=>{
    rows.push(['authLinks/'+id,{playerId:id}],['players/'+id,{steamName:id,role:id==='admin'?'ADMIN':'PLAYER',
      membershipStatus:'ACTIVE',...rated(1000+index*125),goldBalance:0}],['seasons/s/participants/'+id,{status:'ENTERED'}]);
    if(index<4)rows.push(['events/e/participants/'+id,{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'}]);
  });
  return {event,now,rows:memoryFirestore(rows)};
}

const challenge=(requestId,extras={})=>createEventWarmupChallenge.run(req({eventId:'e',requestId,opponentPlayerId:'b',...extras}));
const respond=(challengeId,uid='b',response='ACCEPT')=>respondToEventWarmupChallenge.run(req({eventId:'e',challengeId,response},uid));
const cancel=(challengeId,uid='a')=>cancelEventWarmupBattle.run(req({eventId:'e',challengeId,confirmUnplayed:true},uid));

test('default, short-notice and custom Warmup windows use Event-local dates without closing Main registration early',()=>{
  const now=Date.parse('2026-03-26T14:00:00Z'), timezone='Europe/Copenhagen';
  const normal=resolveEventTimetable({startsAt:'2026-04-04T18:00+02:00',timezone,warmupMode:'RIGID'},now);
  assert.equal(new Date(normal.warmupOpensAt).toISOString(),'2026-03-28T17:00:00.000Z');
  assert.equal(new Date(normal.warmupClosesAt).toISOString(),'2026-04-04T22:00:00.000Z');
  assert.equal(normal.signupDeadlineAt,normal.startsAt);
  assert.equal(normal.guestAcceptanceDeadlineAt,null);
  const immediate=resolveEventTimetable({startsAt:'2026-03-26T15:05+01:00',timezone,warmupMode:'SPECIAL'},now);
  assert.equal(immediate.warmupOpensAt,now);
  const afterKickoff=resolveEventTimetable({startsAt:'2026-03-26T15:05+01:00',timezone,warmupMode:'SEMI_OPEN',
    warmupOpensAt:'2026-03-26T19:00+01:00',warmupClosesAt:'2026-03-26T22:00+01:00'},now);
  assert.ok(afterKickoff.warmupOpensAt>afterKickoff.startsAt);
});

test('Main-only and three configured Warmup modes use the Event creation path',async()=>{
  const {rows,now}=fixture();
  for(const [index,warmupPolicy] of [undefined,{mode:'RIGID',gameConfig:config},
    {mode:'SEMI_OPEN',formats:[{label:'Two teams',format:'TWO_V_TWO',gameConfig:config}]},
    {mode:'SPECIAL',format:'FFA',gameConfig:specialConfig}].entries()){
    const saved=await adminCreateEvent.run(req({requestId:'create-'+index,title:'Campaign '+index,startsAt:new Date(now+5*day).toISOString(),
      includeWarmup:!!warmupPolicy,warmupPolicy,gameConfig:config,planningConfig,competitionStyle:'ONE_V_ONE',
      goldRewardSnapshot:{attendance:0,matchWin:0,matchCompletion:0,additionalRewards:{}}},'admin'));
    const event=rows.get('events/'+saved.eventId);
    assert.equal(event.warmupEnabled,!!warmupPolicy);
    assert.equal(event.warmupPolicy?.mode,warmupPolicy?.mode);
    if(warmupPolicy) assert.equal(event.warmupOpensAt.toMillis(),event.timingReferenceAt.toMillis());
  }
});

test('mutual invitations support repeated opponents after kickoff and reject nonmembers or duplicate request payloads',async()=>{
  const {rows}=fixture();
  assert.equal((await advanceEventWarmups('e')).changed,false);
  await assert.rejects(()=>challenge('bad',{opponentPlayerId:'unregistered'}),/confirmed Event player/);
  const first=await challenge('first');
  assert.equal((await challenge('first')).challengeId,first.challengeId);
  await assert.rejects(()=>challenge('first',{opponentPlayerId:'c'}),/already been sent/);
  await assert.rejects(()=>respond(first.challengeId,'c'),e=>e.code==='not-found');
  const mine=await getEventDetail.run(req({eventId:'e',section:'essential'},'b'));
  assert.equal(mine.warmup.challengeOpen,true);
  assert.equal(mine.warmup.challenges[0].acceptedPlayerIds[0],'a');
  const battle=await respond(first.challengeId);
  assert.equal((await respond(first.challengeId)).matchId,battle.matchId);
  assert.equal(rows.get('matches/'+battle.matchId).recordingPolicy,'NATIVE_PLAYER_UPLOAD');
  assert.equal(rows.get('matches/'+battle.matchId).warmupChallenge.completionGold,2);
  const next=await respond((await challenge('second')).challengeId);
  assert.notEqual(next.matchId,battle.matchId);
  assert.equal(rows.get('events/e/scoringSlots/WARMUP_a').matchId,battle.matchId);
  assert.equal(rows.get('events/e').warmupMatchIds.length,2);
});

test('late arrivals can enter; announced edits expire invitations while protecting accepted Battle terms',async()=>{
  const {rows}=fixture();
  const first=await respond((await challenge('first')).challengeId);
  const pending=await challenge('pending',{opponentPlayerId:'c'});
  const newPolicy={mode:'RIGID',gameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}};
  const changes={warmupPolicy:newPolicy};
  const pre=await adminManageEvent.run(req({eventId:'e',changes},'admin'));
  assert.deepEqual(pre.affectedBattles,[]);
  assert.equal(pre.preservedBattles[0].matchId,first.matchId);
  await adminManageEvent.run(req({eventId:'e',changes,confirm:true,previewToken:pre.previewToken,requestId:'edit',reason:'Publish updated rules'},'admin'));
  assert.equal((await respond(pending.challengeId,'c')).status,'EXPIRED');
  assert.equal(rows.get('matches/'+first.matchId).gameConfigSnapshot.maps.pool[0],'Arabia');
  rows.set('events/e/participants/unregistered',{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'});
  const late=await respond((await challenge('late',{opponentPlayerId:'unregistered'})).challengeId,'unregistered');
  assert.equal(rows.get('matches/'+late.matchId).gameConfigSnapshot.maps.pool[0],'Arena');
});

test('every selected team member consents; cancellations cannot erase offline or pending recording evidence',async()=>{
  const {rows}=fixture({mode:'SEMI_OPEN',formats:[{label:'Two teams',format:'TWO_V_TWO',gameConfig:config}]});
  const next=()=>challenge(crypto.randomUUID(),{teammatePlayerIds:['c'],otherOpponentPlayerIds:['d']});
  const agree=async({challengeId})=>{
    for(const id of ['b','c']) assert.equal((await respond(challengeId,id)).status,'PENDING');
    return respond(challengeId,'d');
  };
  const {challengeId,matchId}=await agree(await next());
  assert.deepEqual(rows.get('matches/'+matchId).participants.map(p=>[p.playerId,p.team]),[['a',1],['c',1],['b',2],['d',2]]);
  for(const id of ['a','b','c']) assert.equal((await cancel(challengeId,id)).status,'CANCELLATION_PENDING');
  rows.set('matches/'+matchId+'/games/G1/recordingIngress/receipt',{state:'PENDING'});
  await assert.rejects(()=>cancel(challengeId,'d'),/recording or result evidence/);
  rows.delete('matches/'+matchId+'/games/G1/recordingIngress/receipt');
  rows.set('matches/'+matchId+'/occurrenceAttestations/d',{proof:'Reported played offline'});
  await assert.rejects(()=>cancel(challengeId,'d'),/recording or result evidence/);
  const unused=await agree(await next());
  for(const id of ['a','b','c']) await cancel(unused.challengeId,id);
  assert.equal((await cancel(unused.challengeId,'d')).status,'CANCELLED');
  assert.equal(rows.get('matches/'+unused.matchId+'/games/G1').status,'CANCELLED');
});

test('trusted Special outcomes earn the existing best-Warmup points and independent loss Gold exactly once',async()=>{
  const {rows}=fixture({mode:'SPECIAL',format:'FFA',gameConfig:specialConfig});
  const accepted=await respond((await challenge('special')).challengeId);
  const path='matches/'+accepted.matchId,gamePath=path+'/games/G1';
  const match=rows.get(path),game=rows.get(gamePath);
  const result={revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:['b'],sourceGameId:'G1'};
  rows.set(path,{...match,status:'COMPLETED',canonicalResult:result,scoringResultRevision:1});
  rows.set(gamePath,{...game,status:'COMPLETED',canonicalResult:result});
  const rewards=computeMatchRewards({...match,canonicalResult:result,mutualWarmup:true});
  assert.equal(rewards[0].placementState,'NOT_APPLICABLE');
  for(let i=0;i<2;i++) await reconcileBestWarmups('e');
  assert.equal(rows.get('players/a').goldBalance,2);
  assert.equal(rows.get('players/b').goldBalance,0);
  assert.equal(rows.get('seasons/s/standings/a').leaguePoints,1);
  assert.equal(rows.get('seasons/s/standings/b').leaguePoints,3);
  assert.equal(rows.get(gamePath).activeReplayStatisticsId,undefined);
  rows.set(path,{...rows.get(path),activeResultDisputeId:'reopened'});
  await reconcileBestWarmups('e');
  assert.equal(rows.get('players/a').goldBalance,0);
  assert.equal(rows.get('seasons/s/standings/b').leaguePoints,0);
  const correction={...result,revision:2,source:'ADMIN_CORRECTED',winningPlayerIds:['a']};
  rows.set(path,{...rows.get(path),activeResultDisputeId:null,canonicalResult:correction,scoringResultRevision:2});
  rows.set(gamePath,{...rows.get(gamePath),canonicalResult:correction});
  await reconcileBestWarmups('e');
  assert.equal(rows.get('players/a').goldBalance,2);
  assert.equal(rows.get('seasons/s/standings/a').leaguePoints,3);
  assert.equal(strongerOpponentGold([rated(1000),{...rated(1600),provisionalRating:true}],match.participants),0);
});

test('player Warmup settlement waits for the play window even with no Warmup signed result',()=>{
  const {event,now}=fixture();
  const pending=[{modelVersion:event.warmupPolicy.modelVersion,status:'PENDING'}];
  const main=[{matchId:'main',status:'CANCELLED',resolutionReason:'Took no part',scoringSnapshot}];
  assert.deepEqual(eventFinalisationBlockers(event,main,[],[],pending,now).map(row=>row.kind),['WARMUP_OPEN']);
  assert.deepEqual(eventFinalisationBlockers(event,main,[],[],pending,now+2*hour),[]);
});

test('Main attendance changes only the designated unplayed Battle and preserves protected others',async()=>{
  const {rows,event}=fixture();
  rows.set('events/e',{...event,officialMatchIds:['main','other']});
  const participants=[{playerId:'a',slot:1,team:1},{playerId:'b',slot:2,team:2}];
  const main={eventId:'e',seasonId:'s',status:'READY',participants,gameConfigSnapshot:config,scoringSnapshot};
  rows.set('matches/main',main);
  rows.set('matches/main/games/G1',{status:'READY',players:participants});
  const other={...main,status:'COMPLETED'};
  rows.set('matches/other',other);
  rows.set('events/e/scoringSlots/MAIN_a',{playerId:'a',seasonId:'s',act:'MAIN',matchId:'main'});
  const input={eventId:'e',matchId:'main',removePlayerId:'a',addPlayerId:'c',requestId:'swap',
    reason:'Substitute for an absent player',confirmUnplayed:true};
  await assert.rejects(()=>adminAdjustMainEventBattle.run(req(input,'b')),e=>e.code==='permission-denied');
  rows.set('matches/main/games/G1/recordingIngress/pending',{state:'QUEUED'});
  await assert.rejects(()=>adminAdjustMainEventBattle.run(req(input,'admin')),/recording/);
  rows.delete('matches/main/games/G1/recordingIngress/pending');
  for(let i=0;i<2;i++)assert.equal((await adminAdjustMainEventBattle.run(req(input,'admin'))).matchId,'main');
  assert.deepEqual(rows.get('matches/main').participants.map(player=>player.playerId),['c','b']);
  assert.deepEqual(rows.get('matches/main').originalApprovedParticipants,participants);
  assert.equal(rows.get('matches/other'),other);
  assert.equal(rows.get('events/e/scoringSlots/MAIN_a').matchId,'main');
  assert.equal(rows.get('events/e/scoringSlots/MAIN_c').matchId,'main');
  assert.equal(rows.get('events/e/participants/c').attendanceStatus,'LATE_ADDED');
});

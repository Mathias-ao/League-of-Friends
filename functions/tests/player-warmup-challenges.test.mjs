import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {memoryFirestore,seedDeclaration} from './support/memory-firestore.mjs';
import {adminCreateEvent} from '../lib/commands/events/createEvent.js';
import {adminAdjustMainEventBattle} from '../lib/commands/events/adjustMainEventBattle.js';
import {adminConfirmMatchStarters} from '../lib/commands/events/confirmMatchStarters.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {mainBattleGoldAwards} from '../lib/engines/operationalEventGold.js';
import {operationalMainTerms} from '../lib/services/operationalEventGold.js';
import {finalEvent1} from './support/final-event-1.mjs';
import {committedPowerRatingBinding} from '../lib/engines/powerRatingBinding.js';
import {createEventWarmupChallenge,respondToEventWarmupChallenge,cancelEventWarmupBattle} from '../lib/commands/events/playerWarmupChallenges.js';
import {adminResolveUnplayedEventMatch} from '../lib/commands/events/finaliseEvent.js';
import {adminManageEvent} from '../lib/commands/events/manageEvent.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';
import {EXCLUSIVE_ORDINARY_WARMUP,resolvePlayerWarmupPolicy} from '../lib/engines/eventWarmupChallenge.js';
import {resolveEventTimetable} from '../lib/engines/eventTimetable.js';
import {eventFinalisationBlockers} from '../lib/engines/eventFinalisation.js';
import {computeMatchRewards} from '../lib/engines/rewardEngine.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {advanceEventWarmups} from '../lib/services/warmupLifecycle.js';
import {reconcileBestWarmups} from '../lib/services/bestWarmup.js';
import {db} from '../lib/config/firebase.js';
import {digest} from '../lib/engines/nativeRecordingIntegration.js';
import {attachRecordingOriginal,beginRecordingSubmission,claimRecordingSubmission,failRecordingSubmission} from '../lib/services/recordingIngress.js';
import {matchPlayWindow} from '../lib/services/eventTiming.js';
import {submitGameResult} from '../lib/commands/results/submitGameResult.js';
import {adminResolveGameResult} from '../lib/commands/results/adminResolveGameResult.js';
import {getMatchDetail} from '../lib/queries/getMatchDetail.js';

const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
const specialConfig={...config,maps:{pool:['Onager Royale'],selectionMode:'ADMIN'},
  victory:{conquest:false,wonder:false,relic:false,customRuleCode:'ONAGER_ROYALE'}};
const planningConfig={pairingMode:'RANDOM',preferredTeamSize:2,prioritizeLargestTeams:false,allowAsymmetricTeams:false,philosophy:'BALANCED',balanceWeight:.5};
const scoringSnapshot=seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V1',act:'MAIN',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null});
const hour=3600000,day=24*hour,req=(data,uid='a')=>({auth:{uid},data}), stamp=Timestamp.fromMillis;
const rated=(currentPowerRating)=>({currentPowerRating,provisionalRating:false,powerRatingGames:30});

function fixture(policyInput={mode:'RIGID',gameConfig:config}){
  const now=Date.now(), policy=resolvePlayerWarmupPolicy(policyInput);
  const event={seasonId:'s',status:'ACTIVE',startsAt:stamp(now-hour),warmupOpensAt:stamp(now-15*60_000),
    warmupClosesAt:stamp(now+hour),warmupEnabled:true,warmupPolicy:policy,
    ...(policyInput.pairingPolicy?{warmupPairingPolicy:policyInput.pairingPolicy}:{}),title:'Campaign',signupRosterVisibility:'VISIBLE',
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

const challenge=(requestId,extras={},uid='a')=>createEventWarmupChallenge.run(req({eventId:'e',requestId,opponentPlayerId:'b',...extras},uid));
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
    {mode:'SPECIAL',format:'FFA',gameConfig:specialConfig},
    {mode:'RIGID',gameConfig:config,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP}].entries()){
    const saved=await adminCreateEvent.run(req({requestId:'create-'+index,title:'Campaign '+index,startsAt:new Date(now+5*day).toISOString(),
      includeWarmup:!!warmupPolicy,warmupPolicy,gameConfig:config,planningConfig,competitionStyle:'ONE_V_ONE',
      goldRewardSnapshot:{attendance:0,matchWin:0,matchCompletion:0,additionalRewards:{}}},'admin'));
    const event=rows.get('events/'+saved.eventId);
    assert.equal(event.warmupEnabled,!!warmupPolicy);
    assert.equal(event.warmupPolicy?.mode,warmupPolicy?.mode);
    assert.equal(event.warmupPairingPolicy,warmupPolicy?.pairingPolicy);
    if(warmupPolicy) assert.equal(event.warmupOpensAt.toMillis(),event.timingReferenceAt.toMillis());
  }
});

test('invalid Gold configurations fail before Event creation and valid legacy amounts are preserved',async()=>{
  const {rows,now}=fixture();
  const input={requestId:'gold-config-event',title:'Gold config',startsAt:new Date(now+5*day).toISOString(),
    includeWarmup:false,gameConfig:config,planningConfig,competitionStyle:'ONE_V_ONE'};
  const valid={matchCompletion:0,matchWin:1.5};
  const count=rows.size;
  for(const goldRewardSnapshot of [{...valid,matchCompletion:-1},{...valid,matchWin:'1'},
    {...valid,matchWin:Infinity},{matchCompletion:1},{...valid,attendance:-1},
    {...valid,additionalRewards:{bad:-1}}]){
    await assert.rejects(adminCreateEvent.run(req({...input,goldRewardSnapshot},'admin')),
      error=>error.code==='invalid-argument');
    assert.equal(rows.size,count);
  }
  const result=await adminCreateEvent.run(req({...input,goldRewardSnapshot:valid},'admin'));
  assert.deepEqual(rows.get('events/'+result.eventId).goldRewardSnapshot,
    {attendance:0,...valid,additionalRewards:{}});
});

test('a pinned draft retains the ordinary pairing policy on edits and duplicate creation requests',async()=>{
  const {rows,now}=fixture();
  const draft={requestId:'new-pinned-event',title:'Pinned Campaign',startsAt:new Date(now+5*day).toISOString(),
    includeWarmup:true,warmupPolicy:{mode:'RIGID',gameConfig:config,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP},
    gameConfig:config,planningConfig,competitionStyle:'ONE_V_ONE',
    goldRewardSnapshot:{attendance:0,matchWin:0,matchCompletion:0,additionalRewards:{}}};
  const {eventId}=await adminCreateEvent.run(req(draft,'admin'));
  assert.equal((await adminCreateEvent.run(req(draft,'admin'))).eventId,eventId,'a repeated request leads to the same draft');
  assert.equal([...rows.entries()].filter(([path,event])=>path.startsWith('events/')&&event.title===draft.title).length,1);
  const changes={description:'A new event description.'};
  const preview=await adminManageEvent.run(req({eventId,changes},'admin'));
  assert.equal(preview.current.warmupPolicy.pairingPolicy,EXCLUSIVE_ORDINARY_WARMUP);
  await adminManageEvent.run(req({eventId,changes,confirm:true,previewToken:preview.previewToken,
    requestId:'edit-pinned-draft',reason:'Change event description'},'admin'));
  assert.equal(rows.get('events/'+eventId).warmupPairingPolicy,EXCLUSIVE_ORDINARY_WARMUP);
  assert.equal(rows.get('events/'+eventId).description,changes.description);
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
  assert.equal(rows.get('matches/'+battle.matchId).warmupChallenge.completionGold,0,'a stronger opponent no longer adds a challenge bonus');
  const next=await respond((await challenge('second')).challengeId);
  assert.notEqual(next.matchId,battle.matchId);
  assert.equal(rows.get('events/e/scoringSlots/WARMUP_a').matchId,battle.matchId);
  assert.equal(rows.get('events/e').warmupMatchIds.length,2);
});

test('exclusive ordinary agreement reserves all players and withdraws only overlapping ordinary invitations',async()=>{
  const {rows}=fixture({mode:'RIGID',gameConfig:config,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP});
  const first=await challenge('first');
  const overlapA=await challenge('overlap-a',{opponentPlayerId:'a'},'c');
  const overlapB=await challenge('overlap-b',{opponentPlayerId:'b'},'d');
  const unrelated=await challenge('unrelated',{opponentPlayerId:'d'},'c');
  assert.equal(rows.has('events/e/ordinaryWarmupReservations/a'),false);
  const battle=await respond(first.challengeId);
  assert.equal(battle.status,'ACCEPTED');
  assert.deepEqual(['a','b'].map(id=>rows.get('events/e/ordinaryWarmupReservations/'+id).matchId),[battle.matchId,battle.matchId]);
  for(const [invite,player] of [[overlapA,'a'],[overlapB,'d']]){
    assert.equal((await respond(invite.challengeId,player)).status,'WITHDRAWN');
    assert.equal(rows.get('events/e/warmupChallenges/'+invite.challengeId).resolvedBy,undefined);
    assert.equal(rows.get('events/e/warmupChallenges/'+invite.challengeId).matchId,undefined);
  }
  assert.equal(rows.get('events/e/warmupChallenges/'+unrelated.challengeId).status,'PENDING');
  await assert.rejects(()=>challenge('another',{opponentPlayerId:'a'},'d'),/already has an agreed ordinary Warmup/);
  const paired=await getEventDetail.run(req({eventId:'e',section:'essential'},'a'));
  assert.equal(paired.warmup.pairingPolicy,EXCLUSIVE_ORDINARY_WARMUP);
  assert.equal(paired.warmup.viewerHasOrdinaryWarmup,true);
  assert.deepEqual(paired.warmup.eligibleOpponents,[]);
  const unpaired=await getEventDetail.run(req({eventId:'e',section:'essential'},'c'));
  assert.deepEqual(unpaired.warmup.eligibleOpponents.map(player=>player.playerId),['d']);
  assert.equal(unpaired.warmup.challenges.find(row=>row.challengeId===overlapA.challengeId).status,'WITHDRAWN');
  assert.equal(unpaired.warmup.challenges.some(row=>row.challengeId===first.challengeId),false);

  assert.equal((await cancel(first.challengeId)).status,'CANCELLATION_PENDING');
  rows.set('matches/'+battle.matchId+'/games/G1/recordingIngress/receipt',{state:'PENDING'});
  await assert.rejects(()=>cancel(first.challengeId,'b'),/recording or result evidence/);
  assert.equal(rows.get('events/e/ordinaryWarmupReservations/a').matchId,battle.matchId);
  rows.delete('matches/'+battle.matchId+'/games/G1/recordingIngress/receipt');
  assert.equal((await cancel(first.challengeId,'b')).status,'CANCELLED');
  assert.equal(rows.has('events/e/ordinaryWarmupReservations/a'),false);
  assert.equal(rows.has('events/e/scoringSlots/WARMUP_a'),false);
  assert.equal(rows.get('matches/'+battle.matchId).status,'CANCELLED');
  assert.equal((await respond(overlapA.challengeId,'c')).status,'WITHDRAWN');
  rows.set('events/e/participants/unregistered',{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'});
  const replacement=await respond((await challenge('replacement',{opponentPlayerId:'unregistered'})).challengeId,'unregistered');
  assert.equal(rows.get('events/e/scoringSlots/WARMUP_a').matchId,replacement.matchId);
  assert.equal(rows.get('events/e').warmupMatchIds.length,2);
  const adminCancel=confirmUnplayed=>adminResolveUnplayedEventMatch.run(req({matchId:replacement.matchId,
    reason:'Agreed Battle did not take place',confirmUnplayed},'admin'));
  await assert.rejects(()=>adminCancel(false),/Confirm no play/);
  assert.equal(rows.get('events/e/ordinaryWarmupReservations/a').matchId,replacement.matchId);
  assert.equal((await adminCancel(true)).success,true);
  assert.equal(rows.has('events/e/ordinaryWarmupReservations/a'),false);
  assert.equal(rows.get('events/e/warmupChallenges/'+replacement.challengeId).status,'CANCELLED');
});

test('refusal is private to the sender and refuser, including terminal response retries',async()=>{
  fixture({mode:'SEMI_OPEN',formats:[{label:'Two teams',format:'TWO_V_TWO',gameConfig:config}],
    pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP});
  const {challengeId}=await challenge('teams',{teammatePlayerIds:['c'],otherOpponentPlayerIds:['d']});
  assert.equal((await respond(challengeId,'c','DECLINE')).status,'DECLINED');
  assert.equal((await respond(challengeId,'a')).status,'DECLINED');
  assert.equal((await respond(challengeId,'c')).status,'DECLINED');
  assert.equal((await respond(challengeId,'b')).status,'WITHDRAWN');
  const details=await Promise.all(['a','b','c','d','admin'].map(uid=>getEventDetail.run(req({eventId:'e',section:'essential'},uid))));
  assert.deepEqual(details.map(detail=>detail.warmup.challenges[0]?.status),['DECLINED','WITHDRAWN','DECLINED','WITHDRAWN',undefined]);
  assert.ok(details.every(detail=>detail.warmup.challenges.every(row=>!Object.hasOwn(row,'resolvedBy'))));
});

test('ordinary re-pairing preserves Special scoring slots and the immutable Event policy',async()=>{
  const {rows}=fixture({mode:'SPECIAL',gameConfig:specialConfig,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP});
  const special=await respond((await challenge('special')).challengeId);
  assert.equal(rows.get('events/e/scoringSlots/WARMUP_a').matchId,special.matchId);
  assert.equal(rows.has('events/e/ordinaryWarmupReservations/a'),false);

  const changes={warmupPolicy:{mode:'RIGID',gameConfig:config}};
  const pre=await adminManageEvent.run(req({eventId:'e',changes},'admin'));
  await adminManageEvent.run(req({eventId:'e',changes,confirm:true,previewToken:pre.previewToken,requestId:'ordinary',reason:'Publish ordinary Warmup options'},'admin'));
  assert.equal(rows.get('events/e').warmupPairingPolicy,EXCLUSIVE_ORDINARY_WARMUP);
  const ordinary=await respond((await challenge('ordinary')).challengeId);
  assert.equal(rows.get('events/e/ordinaryWarmupReservations/a').matchId,ordinary.matchId);
  await cancel(ordinary.challengeId);
  assert.equal((await cancel(ordinary.challengeId,'b')).status,'CANCELLED');
  assert.equal(rows.get('events/e/scoringSlots/WARMUP_a').matchId,special.matchId);

  fixture();
  await assert.rejects(()=>adminManageEvent.run(req({eventId:'e',changes:{warmupPolicy:{mode:'RIGID',gameConfig:config,
    pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP}}},'admin')), /retain their original Warmup pairing policy/);
});

test('late arrivals can enter; announced edits expire invitations while protecting accepted Battle terms',async()=>{
  const {rows}=fixture();
  const first=await respond((await challenge('first')).challengeId);
  const pending=await challenge('pending',{opponentPlayerId:'c'});
  const beforeEdit=await getPlayerSiteDirectory.run(req({},'c'));
  assert.equal(beforeEdit.events[0].pendingWarmupChallenge.challengeId,pending.challengeId);
  const newPolicy={mode:'RIGID',gameConfig:{...config,maps:{pool:['Arena'],selectionMode:'ADMIN'}}};
  const changes={warmupPolicy:newPolicy};
  const pre=await adminManageEvent.run(req({eventId:'e',changes},'admin'));
  assert.deepEqual(pre.affectedBattles,[]);
  assert.equal(pre.preservedBattles[0].matchId,first.matchId);
  await adminManageEvent.run(req({eventId:'e',changes,confirm:true,previewToken:pre.previewToken,requestId:'edit',reason:'Publish updated rules'},'admin'));
  assert.equal((await respond(pending.challengeId,'c')).status,'EXPIRED');
  assert.equal(rows.get('matches/'+first.matchId).gameConfigSnapshot.maps.pool[0],'Arabia');
  const current=await getEventDetail.run(req({eventId:'e',section:'essential'},'a'));
  assert.equal(current.warmup.formats[0].gameConfig.maps.pool[0],'Arena');
  assert.deepEqual(current.warmup.challenges.find(row=>row.challengeId===first.challengeId).option,
    {label:'Warmup',format:'ONE_V_ONE',gameConfig:config});
  assert.equal(current.warmup.challenges.find(row=>row.challengeId===pending.challengeId).status,'EXPIRED');
  const pendingPath='events/e/warmupChallenges/'+pending.challengeId;
  const stale=rows.get(pendingPath);
  const acceptedPath='events/e/warmupChallenges/'+first.challengeId;
  await seedDeclaration('roundTable',acceptedPath,{...rows.get(acceptedPath),option:undefined});
  for (const [option,mode,formatIndex] of [[stale.option,'RIGID',0],[undefined,'RIGID',0],
    [current.warmup.formats[0],'SEMI_OPEN',0],[current.warmup.formats[0],'RIGID',1]]){
    await seedDeclaration('roundTable',pendingPath,{...stale,status:'PENDING',option,mode,formatIndex});
    const detail=await getEventDetail.run(req({eventId:'e',section:'essential'},'a'));
    assert.equal(detail.warmup.challenges.find(row=>row.challengeId===first.challengeId).option,null);
    assert.equal(detail.warmup.challenges.find(row=>row.challengeId===pending.challengeId).status,'EXPIRED');
    await assert.rejects(()=>respond(pending.challengeId,'c'),/invitation expired or its rules changed/);
    const directory=await getPlayerSiteDirectory.run(req({},'c'));
    assert.equal(directory.events[0].pendingWarmupChallenge,null);
  }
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
  // Agreed before the bonus ended: the Battle keeps the amount it stored, through dispute and correction.
  rows.set(path,{...rows.get(path),warmupChallenge:{...rows.get(path).warmupChallenge,completionGold:2}});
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
});

test('a new Warmup without Gold terms pays only the Event’s own completion and win amounts, never a challenge bonus',async()=>{
  for(const mode of ['RIGID','SPECIAL']){
    const {rows,event}=fixture({mode,format:'FFA',gameConfig:mode==='SPECIAL'?specialConfig:config,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP});
    rows.set('events/e',{...event,goldRewardSnapshot:{attendance:0,matchCompletion:3,matchWin:4,additionalRewards:{}}});
    const {matchId}=await respond((await challenge('plain-'+mode)).challengeId);
    const path='matches/'+matchId,match=rows.get(path),game=rows.get(path+'/games/G1');
    assert.equal(match.eventEconomyTerms,undefined);
    assert.equal(match.warmupChallenge.completionGold,0);
    const canonicalResult={revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:['a'],sourceGameId:'G1'};
    rows.set(path,{...match,status:'COMPLETED',canonicalResult,scoringResultRevision:1});
    rows.set(path+'/games/G1',{...game,status:'COMPLETED',canonicalResult});
    await reconcileBestWarmups('e');
    assert.equal([...rows.keys()].some(key=>key.startsWith('goldLedger/')),false);
    assert.deepEqual(computeMatchRewards({...match,canonicalResult,mutualWarmup:true}).map(row=>row.gold),
      [{matchCompletion:3,matchWin:4},{matchCompletion:3,matchWin:0}]);
  }
});

test('fewer starters in a Main Event FFA refresh its terms from the policy its own Event froze',async()=>{
  for(const [balance,sole,starterPlayerIds] of [[finalEvent1(),50,['b','c','d']],[loadEventEconomyBalance(),70,['b','c','d']],
    [loadEventEconomyBalance(),50,['c','d']]]){
    const {rows,event}=fixture();
    const matchId='main-ffa',path='matches/'+matchId,ids=['a','b','c','d'];
    const roster=ids.map((playerId,index)=>({playerId,slot:index+1,team:null}));
    rows.set('events/e',{...event,officialMatchIds:[matchId],eventEconomyBalance:balance});
    const terms=operationalMainTerms({eventId:'e',matchId,format:'FFA',emperorId:'a',event:rows.get('events/e'),ids,players:new Map()});
    rows.set(path,{eventId:'e',seasonId:'s',status:'READY',format:'FFA',participants:roster,plannedParticipants:roster,
      gameConfigSnapshot:config,scoringSnapshot,eventEconomyTerms:terms});
    rows.set(path+'/games/G1',{status:'READY',gameNumber:1,players:roster});
    await adminConfirmMatchStarters.run(req({matchId,starterPlayerIds,requestId:'ffa-starters',reason:'One player is absent',confirmUnplayed:true},'admin'));
    const refreshed=rows.get(path).eventEconomyTerms;
    assert.notEqual(refreshed.agreement.digest,terms.agreement.digest);
    assert.equal(refreshed.policyFingerprint,balance.fingerprint);
    assert.deepEqual(refreshed.agreement.balance,balance);
    assert.deepEqual(mainBattleGoldAwards(refreshed.agreement,{sourceRevision:'1'.repeat(64),format:'FFA',rosterIds:starterPlayerIds,
      genuineParticipants:starterPlayerIds,winnerIds:['c']}).victories.map(row=>[row.playerId,row.gold]),[['c',sole]]);
  }
});

test('a Warmup freezes the policy of its own Event, also when a newer policy is in the file',async()=>{
  for(const balance of [finalEvent1(),loadEventEconomyBalance()]){
    const {rows,event}=fixture({mode:'RIGID',format:'FFA',gameConfig:config,pairingPolicy:EXCLUSIVE_ORDINARY_WARMUP});
    rows.set('events/e',{...event,eventEconomyBalance:balance});
    const {matchId}=await respond((await challenge('frozen')).challengeId);
    const {eventEconomyTerms:terms,warmupChallenge}=rows.get('matches/'+matchId);
    assert.equal(warmupChallenge.completionGold,0);
    assert.equal(terms.kind,'MULTIPLAYER_WARMUP');
    assert.equal(terms.policyFingerprint,balance.fingerprint);
    assert.deepEqual(terms.agreement.balance,balance);
  }
});

test('player Warmup settlement waits for the play window even with no Warmup signed result',()=>{
  const {event,now}=fixture();
  const pending=[{modelVersion:event.warmupPolicy.modelVersion,status:'PENDING'}];
  const main=[{matchId:'main',status:'CANCELLED',resolutionReason:'Took no part',scoringSnapshot}];
  assert.deepEqual(eventFinalisationBlockers(event,main,[],[],pending,now).map(row=>row.kind),['WARMUP_OPEN']);
  assert.deepEqual(eventFinalisationBlockers(event,main,[],[],pending,now+2*hour),[]);
});

test('Emperor can accept a late Special result against the retained original without creating Statistics evidence',async t=>{
  const {rows,now}=fixture({mode:'SPECIAL',gameConfig:specialConfig});
  const accepted=await respond((await challenge('late-special')).challengeId);
  const {matchId}=accepted,gameId='G1',matchPath='matches/'+matchId,gamePath=matchPath+'/games/'+gameId;
  rows.set(matchPath,{...rows.get(matchPath),playOpensAt:stamp(now-2*hour),playClosesAt:stamp(now-hour)});
  const original=Buffer.from('controlled unsupported Special recording');
  const sha256=digest(original),fileName='special.aoe2record',actor={authUid:'a',playerId:'a',role:'PLAYER'};
  const match=rows.get(matchPath),game=rows.get(gamePath);
  const {receipt,lease}=await beginRecordingSubmission(db,{matchId,gameId,actor,sourceHash:sha256,fileName,receivedAt:now,
    mode:'NATIVE_UPLOAD_V1',deferred:true,preflight:{match,game,window:matchPlayWindow(match)}});
  const path='native-replay-evidence/'+matchId+'/'+gameId+'/'+sha256+'/source.aoe2record';
  const stored=gzipSync(original);
  await attachRecordingOriginal(db,lease,actor,{path:path+'.gz',sha256,bytes:original.length,generation:'5',
    compression:'gzip',storedSha256:digest(stored),storedBytes:stored.length});
  const worker=await claimRecordingSubmission(db,lease.ref);
  await failRecordingSubmission(db,worker.lease,'This custom format needs an Emperor review.');
  const claim=await submitGameResult.run(req({matchId,gameId,winnerTeam:2}));
  assert.equal(claim.status,'PENDING_ADMIN_REVIEW');
  const detail=await getMatchDetail.run(req({matchId},'admin'));
  const subject=detail.games[0];
  assert.deepEqual(subject.retainedReview,{fileName,uploadId:receipt.uploadId});
  assert.equal((await getMatchDetail.run(req({matchId},'b'))).games[0].retainedReview,null);
  const retainedReview={uploadId:receipt.uploadId,sha256,submissionRevision:subject.timingReviewRequests[0].reviewRevision};
  const input={requestId:'review-late-special',matchId,gameId,submissionId:claim.submissionId,playedWithinWindow:true,
    reason:'Reviewed both identities and the timed completion in the same original recording.',retainedReview};
  await assert.rejects(adminResolveGameResult.run(req(input,'b')),e=>e.code==='permission-denied');
  await assert.rejects(adminResolveGameResult.run(req({...input,retainedReview:{...retainedReview,sha256:'f'.repeat(64)}},'admin')),/same original/);
  await assert.rejects(adminResolveGameResult.run(req({...input,retainedReview:{...retainedReview,submissionRevision:'stale'}},'admin')),/reported result changed/);
  const previous=process.env.REPLAY_BUCKET;
  process.env.REPLAY_BUCKET='demo-aof-special.appspot.com';
  t.after(()=>{if(previous===undefined)delete process.env.REPLAY_BUCKET;else process.env.REPLAY_BUCKET=previous;});
  t.mock.method(getStorage(),'bucket',()=>({file:(name,options)=>{
    assert.equal(name,path+'.gz');
    assert.equal(options.generation,'5');
    return {download:async()=>[stored]};
  }}));
  const resolved=await adminResolveGameResult.run(req(input,'admin'));
  assert.equal(resolved.matchCompleted,true);
  assert.equal(resolved.canonicalResult.source,'ADMIN_RESOLVED');
  assert.deepEqual(resolved.canonicalResult.winningPlayerIds,['b']);
  const reviewed=rows.get(gamePath);
  assert.equal(reviewed.activeReplayStatisticsId,undefined);
  assert.equal(reviewed.recordingResultBinding,undefined);
  assert.ok([...rows.values()].some(row=>row.after?.timingReview?.kind==='RETAINED_SPECIAL_ORIGINAL'));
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


test('prospective Main roster transactions refresh Gold agreement and never reward an absent Emperor',async()=>{
  const {rows,event}=fixture();
  const matchId='main-economy',eventId='e',path='matches/'+matchId,gamePath=path+'/games/G1';
  const originalRoster=['a','b','d','admin'].map((playerId,i)=>({playerId,slot:i+1,team:i%2+1}));
  const balance=loadEventEconomyBalance();
  rows.set('events/e',{...event,officialMatchIds:[matchId],eventEconomyBalance:balance});
  const terms=operationalMainTerms({eventId,matchId,format:'TWO_V_TWO',emperorId:'a',event:rows.get('events/e'),
    ids:originalRoster.map(p=>p.playerId),players:new Map()});
  rows.set(path,{eventId,seasonId:'s',status:'READY',format:'TWO_V_TWO',participants:originalRoster,
    plannedParticipants:originalRoster,gameConfigSnapshot:config,scoringSnapshot,eventEconomyTerms:terms});
  rows.set(gamePath,{status:'READY',gameNumber:1,players:originalRoster});
  rows.set('events/e/scoringSlots/MAIN_b',{playerId:'b',seasonId:'s',act:'MAIN',matchId});
  const generation='d'.repeat(64),provenance={powerRatingAlgorithmVersion:'V1',powerRatingProfileId:'BUILTIN',powerRatingProfileVersion:1};
  const nextRating={...rows.get('players/c'),...provenance};
  rows.set('players/c',nextRating);
  rows.set('leagueState/singleton',{activeSeasonId:'s',currentEmperorPlayerId:'c',
    powerRatingProjection:{...provenance,generation,playerBindings:{
      c:committedPowerRatingBinding(generation,'c',nextRating.currentPowerRating,nextRating.powerRatingGames,false),
    }}});
  const replacement={eventId,matchId,removePlayerId:'b',addPlayerId:'c',requestId:'swap-economy',
    reason:'Substitute for an absent player',confirmUnplayed:true};
  const starters={matchId,starterPlayerIds:['c','d','admin'],requestId:'starters-economy',
    reason:'The original Emperor is absent',confirmUnplayed:true};
  rows.set(gamePath+'/recordingIngress/pending',{state:'QUEUED'});
  await assert.rejects(adminAdjustMainEventBattle.run(req(replacement,'admin')),/recording/);
  rows.delete(gamePath+'/recordingIngress/pending');
  await adminAdjustMainEventBattle.run(req(replacement,'admin'));
  const replaced=rows.get(path).eventEconomyTerms;
  assert.deepEqual(replaced.agreement.players.map(p=>p.playerId),['a','admin','c','d']);
  assert.deepEqual(replaced.agreement.players.find(player=>player.playerId==='c').rating,{
    generation,value:nextRating.currentPowerRating,provisional:false,
  });
  assert.equal(replaced.agreement.emperorPlayerId,'a','later Emperor does not change frozen identity');
  assert.equal(replaced.policyFingerprint,balance.fingerprint);

  // Reconfirming an unchanged roster cannot reprice its agreed terms.
  const league=rows.get('leagueState/singleton');
  rows.set('leagueState/singleton',{...league,powerRatingProjection:{...provenance,generation:'e'.repeat(64),playerBindings:{}}});
  await adminConfirmMatchStarters.run(req({...starters,starterPlayerIds:['a','c','d','admin'],requestId:'same-starters-economy'},'admin'));
  assert.equal(rows.get(path).eventEconomyTerms,replaced);

  rows.set(gamePath+'/recordingIngress/pending',{state:'QUEUED'});
  await assert.rejects(adminConfirmMatchStarters.run(req(starters,'admin')),/recording/);
  assert.equal(rows.get(path).eventEconomyTerms,replaced);
  rows.delete(gamePath+'/recordingIngress/pending');
  await adminConfirmMatchStarters.run(req(starters,'admin'));
  const actual=rows.get(path).eventEconomyTerms;
  assert.equal(actual.agreement.format,'ASYMMETRIC_TEAM');
  assert.equal(actual.agreement.emperorPlayerId,'a');
  assert.equal(actual.policyFingerprint,balance.fingerprint);
  assert.deepEqual(actual.agreement.players.map(player=>player.playerId),['admin','c','d']);
  const authority={sourceRevision:'1'.repeat(64),format:'ASYMMETRIC_TEAM',rosterIds:starters.starterPlayerIds,
    genuineParticipants:starters.starterPlayerIds,winnerIds:['c','admin']};
  assert.throws(()=>mainBattleGoldAwards(replaced.agreement,authority),/roster or format/);
  assert.throws(()=>mainBattleGoldAwards(actual.agreement,{...authority,format:'TWO_V_TWO'}),/roster or format/);
  assert.deepEqual(mainBattleGoldAwards(actual.agreement,authority).victories.map(award=>award.component),['MAIN_VICTORY','MAIN_VICTORY']);
});

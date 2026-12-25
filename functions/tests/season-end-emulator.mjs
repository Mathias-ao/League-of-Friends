// Synthetic Seasons on the Firestore emulator: closing, the break, reopening, corrections and Event Gold.
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {adminCloseSeason,adminGetSeasonClosing} from '../lib/commands/seasons/closeSeason.js';
import {adminReopenSeason} from '../lib/commands/seasons/reopenSeason.js';
import {adminActivateSeason} from '../lib/commands/seasons/activateSeason.js';
import {adminCreateSeason} from '../lib/commands/seasons/createSeason.js';
import {enterSeason} from '../lib/commands/seasons/enterSeason.js';
import {adminCancelEvent} from '../lib/commands/events/cancelEvent.js';
import {disputeCanonicalGameResult} from '../lib/commands/results/disputeCanonicalGameResult.js';
import {adminResolveCanonicalResultDispute} from '../lib/commands/results/adminResolveCanonicalResultDispute.js';
import {queueResultProcessingJob} from '../lib/commands/results/resultSupport.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {CURRENT_SEASON_POINTS_VERSION} from '../lib/engines/seasonPointsBalance.js';
import {closingApproval,eventGoldPolicy} from '../lib/services/eventGoldApproval.js';
import {operationalMainTerms,reconcileOperationalEventGold} from '../lib/services/operationalEventGold.js';
import {advanceFinalReckoning} from '../lib/services/reckoningAuthority.js';
import {requestBattleReckoningReview,resolveBattleReckoningReview,submitBattleReckoning} from '../lib/commands/events/battleReckoning.js';
import {claimRecordingSubmission,DEFERRED_RECORDING_INGRESS} from '../lib/services/recordingIngress.js';
import {catchUpReopenedSeasons} from '../lib/services/seasonSettlement.js';
import {runResultProcessingJob} from '../lib/triggers/processResultJob.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';
import {interceptTransactions} from './support/intercept-transactions.mjs';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`,{method:'DELETE'});
const balance=loadEventEconomyBalance();
const release=season=>Object.assign(process.env,{AOF_EVENT_GOLD_FINGERPRINT:balance.fingerprint,AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS:balance.fingerprint,AOF_EVENT_GOLD_SEASON:season});
let requests=0;
const call=(command,data,uid='emperor')=>command.run({auth:{uid,token:{}},data:{requestId:'season-request-'+(++requests),...data}});
const get=async path=>(await db.doc(path).get()).data();
const season=id=>get('seasons/'+id),league=()=>get('leagueState/singleton');
const people=['emperor','steward','ada','bo','cy'];
for(const id of people){
  await db.doc('players/'+id).set({role:['emperor','steward'].includes(id)?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',steamName:id.toUpperCase(),goldBalance:0});
  await db.doc('authLinks/'+id).set({playerId:id});
}
await db.doc('leagueState/singleton').set({activeSeasonId:'one',currentEmperorPlayerId:'emperor',featuredEventId:null});
await db.doc('seasons/one').set({name:'The First',status:'ACTIVE',endsAt:Timestamp.fromMillis(1000)});

const hash=id=>Buffer.from(id).toString('hex').padEnd(64,'0').slice(0,64);
/** A concluded Event with one recorded 1v1 Main Battle. */
async function event(seasonId,id,winner,loser,{gold=balance,status='COMPLETED'}={}){
  const participants=[winner,loser].map((playerId,i)=>({playerId,team:i+1})),matchId=id+'-M',at=Timestamp.fromMillis(1.7e12+(++requests)*1e6);
  const data={title:id,seasonId,status,officialMatchIds:[matchId],...(gold?{eventEconomyBalance:gold}:{})};
  await db.doc('events/'+id).set(data);
  for(const playerId of [winner,loser])await db.doc(`events/${id}/scoringSlots/MAIN_${playerId}`).set({playerId,act:'MAIN',seasonId,matchId});
  const canonicalResult={type:'TEAM_WIN',winnerTeam:1,winnerPlayerId:null,revision:1,winningPlayerIds:[winner],losingPlayerIds:[loser],source:'RECORDING_VERIFIED',acceptedAt:at,sourceGameId:'G1'};
  await db.doc('matches/'+matchId).set({eventId:id,seasonId,status:'COMPLETED',format:'ONE_V_ONE',participants,canonicalResult,processingState:'PENDING',
    seriesRule:{maxGames:1,gamesRequiredToWin:1},completedAt:at,firstCompletedAt:at,opponentKind:'HUMAN',
    context:{affectsLeaguePoints:true,affectsGold:false,affectsPowerRating:true,affectsLifetimeStats:true,affectsSeasonStats:true},
    scoringSnapshot:seasonScoringSnapshot({act:'MAIN',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:'emperor',modelVersion:CURRENT_SEASON_POINTS_VERSION}),
    goldRewardSnapshot:{attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}},
    ...(gold?{eventEconomyTerms:operationalMainTerms({eventId:id,matchId,format:'ONE_V_ONE',emperorId:'emperor',event:data,ids:[winner,loser],players:new Map()})}:{})});
  await db.doc(`matches/${matchId}/games/G1`).set({gameNumber:1,status:'COMPLETED',players:participants,canonicalResult,activeReplayStatisticsId:hash(id),
    replayStatisticsState:'READY',replayStatisticsRevision:1,recordingResultBinding:{sourceHash:hash(id)}});
  await db.doc(`matches/${matchId}/games/G1/replaySources/${hash(id)}`).set({state:'READY',sourceHash:hash(id),matchId,gameId:'G1',replayStatisticsRevision:1,playerMapping:participants});
  await db.runTransaction(async tx=>queueResultProcessingJob(tx,{matchId,gameId:'G1',seasonId,eventId:id,revision:1,previousRevision:null,correctionCaseId:null}));
  return matchId;
}
const run=(matchId,revision=1)=>runResultProcessingJob(db.doc(`processingJobs/MATCH_RESULT_${matchId}_R${revision}`),'delivery-'+matchId+revision);
const dispute=async matchId=>(await call(disputeCanonicalGameResult,{matchId,gameId:'G1',category:'WRONG_RESULT',reason:'Look again.'})).disputeId;
const correct=async(matchId,disputeId,winnerTeam)=>{
  await call(adminResolveCanonicalResultDispute,{matchId,gameId:'G1',disputeId,resolution:'CORRECT',reason:'The other side won.',winnerTeam,expectedSourceHash:hash(matchId.replace(/-M$/,''))});
  await run(matchId,2);
};
const wallets=async()=>Object.fromEntries(await Promise.all(people.map(async id=>[id,(await get('players/'+id)).goldBalance])));
const ledgerTotal=async()=>{
  const total=Object.fromEntries(people.map(id=>[id,0]));
  for(const row of (await db.collection('goldLedger').get()).docs)total[row.data().playerId]+=row.data().amount;
  return total;
};
const blockers=async id=>(await call(adminGetSeasonClosing,{seasonId:id})).blockers.map(row=>row.kind+':'+(row.eventId??row.matchId));

// The live Season is named by the release settings and holds no stored approval.
release('one');
assert.equal(eventGoldPolicy('one',await season('one')).fingerprint,balance.fingerprint);
const first=await event('one','e1','ada','bo');
await assert.rejects(call(adminCloseSeason,{seasonId:'one'}),error=>error.details.blockers[0].kind==='PROCESSING');
await run(first);
const second=await event('one','e2','ada','cy');await run(second);

// Everything unfinished is listed, and the closing itself refuses it.
await db.doc('events/draft').set({title:'Draft',seasonId:'one',status:'DRAFT'});
await db.doc('matches/duel').set({seasonId:'one',eventId:null,warRoomContractId:'d',status:'READY',participants:[]});
const open=await dispute(second);
const upload=async(matchId,state,message=null)=>{
  await db.doc(`matches/${matchId}/games/G1/recordingIngress/u`).set({modelVersion:DEFERRED_RECORDING_INGRESS,state,matchId,gameId:'G1',attempts:0,original:{sha256:hash('u')},sourceHash:hash('u'),message});
  await db.doc(`matches/${matchId}/recordingUpload/current`).set({gameId:'G1',uploadId:'u'});
};
await upload(first,'RECEIVED');
assert.deepEqual((await blockers('one')).sort(),['DISPUTE:e2','DUEL:duel','EVENT:draft','RECORDING:e1']);
await assert.rejects(call(adminCloseSeason,{seasonId:'one'}),error=>error.details.blockers.length===4);
await assert.rejects(call(adminCancelEvent,{eventId:'e1',reason:'Not this one.'}),/concluded/);
await call(adminCancelEvent,{eventId:'draft',reason:'It will not be held.'});
await db.doc('matches/duel').update({status:'CANCELLED'});
await db.doc(`matches/${first}/games/G1/recordingIngress/u`).update({state:'READY'});
await call(adminResolveCanonicalResultDispute,{matchId:second,gameId:'G1',disputeId:open,resolution:'UPHOLD',reason:'The result stands.',expectedSourceHash:hash('e2')});
await run(second);

// Nobody but the reigning Emperor. An outcome that changes during closing is never locked away.
await assert.rejects(call(adminCloseSeason,{seasonId:'one'},'steward'),/reigning Emperor/);
await assert.rejects(call(adminCloseSeason,{seasonId:'one'},'ada'),/dministrator/);
let intruder,reached=false,reviews=0;
let restore=interceptTransactions(db,async(name,ref)=>{
  // The review reads the standings first, the closing transaction second.
  if(name!=='get'||ref.path!=='seasons/one/standings'||reached||++reviews<2)return;
  reached=true;restore();intruder=dispute(first).catch(error=>error);
  await new Promise(resolve=>setTimeout(resolve,300));
});
const raced=await call(adminCloseSeason,{seasonId:'one'}).catch(error=>error),late=await intruder;
assert.ok(reached);
if(raced.success){assert.match(late.message,/Season is closed/);assert.equal((await season('one')).status,'COMPLETED');}
else{
  assert.equal(raced.details.blockers[0].kind,'DISPUTE');assert.equal((await season('one')).status,'ACTIVE');
  await call(adminResolveCanonicalResultDispute,{matchId:first,gameId:'G1',disputeId:late,resolution:'UPHOLD',reason:'The result stands.',expectedSourceHash:hash('e1')});
  await run(first);
  // Two closings at once: one Season end, one set of standings.
  const both=await Promise.all([call(adminCloseSeason,{seasonId:'one'}),call(adminCloseSeason,{seasonId:'one'})]);
  assert.deepEqual((await db.doc('leagueState/records').get()).data().owedSeasons,['one'],'its last rebuild is ordered');
  assert.deepEqual(both.map(row=>row.alreadyClosed).sort(),[false,true]);
}
const final=(await season('one')).finalSnapshot;
assert.equal(final.revision,1);assert.equal(final.mainEventsPlayed,2);assert.equal(final.plannedMainEvents,9);assert.equal(final.correction,null);
assert.deepEqual(final.championPlayerIds,['ada']);
assert.deepEqual(final.standings.map(row=>[row.playerId,row.rank]),[['ada',1],['bo',2],['cy',2]]);
assert.deepEqual([(await league()).activeSeasonId,(await league()).lastClosedSeasonId],[null,'one']);
{ // What a player reads during the break is what was announced.
  const {seasonPlan,pastSeasons}=await getPlayerSiteDirectory.run({auth:{uid:'bo',token:{}},data:null});
  assert.equal(seasonPlan,null);assert.deepEqual(pastSeasons.map(row=>[row.seasonId,row.number,row.championPlayerIds]),[['one',1,['ada']]]);
  assert.deepEqual(pastSeasons[0].standings.map(row=>[row.playerId,row.rank,row.leaguePoints]),final.standings.map(row=>[row.playerId,row.rank,row.leaguePoints]));
}
// Closing paid the Gold that no trigger had settled yet.
const paid=await wallets();assert.ok(paid.ada>paid.bo&&paid.bo>0);assert.deepEqual(paid,await ledgerTotal());

// The break. The last Season continues when it is reopened, with everything it had.
await assert.rejects(call(enterSeason,{seasonId:'one'},'bo'),/not open/);
await assert.rejects(dispute(first),/Season is closed/);
await upload(first,'RECEIVED');
const receipt=db.doc(`matches/${first}/games/G1/recordingIngress/u`);
assert.equal(await claimRecordingSubmission(db,receipt),null);
const waiting=await receipt.get();assert.match(waiting.data().message,/Season is closed/);assert.equal(waiting.data().attempts,0);
await claimRecordingSubmission(db,receipt);
assert.ok((await receipt.get()).updateTime.isEqual(waiting.updateTime),'a waiting recording is not written again');
await assert.rejects(call(adminReopenSeason,{seasonId:'one',reason:'A steward tries.'},'steward'),/reigning Emperor/);
assert.equal((await call(adminReopenSeason,{seasonId:'one',reason:'Closed by mistake.'})).correctionsOnly,false);
assert.equal((await league()).activeSeasonId,'one');
assert.deepEqual(await catchUpReopenedSeasons(),[]);
assert.equal((await season('one')).catchUp,null);assert.equal((await receipt.get()).data().message,null,'released to the normal processing');
assert.deepEqual(await wallets(),paid,'nothing is paid twice');
assert.deepEqual(await blockers('one'),['RECORDING:e1']);
await receipt.update({state:'READY'});
await call(adminCloseSeason,{seasonId:'one'});
assert.equal((await season('one')).finalSnapshot.revision,2);assert.equal((await season('one')).finalSnapshot.correction,null);

// Opening the next Season approves exactly the policy that the Emperor saw.
const {seasonId:two}=await call(adminCreateSeason,{name:'The Second',startsAt:'2026-01-01T00:00Z',endsAt:'2026-02-01T00:00Z',mainEvents:3});
await assert.rejects(call(adminActivateSeason,{seasonId:two}),/Review the Event Gold/);
await assert.rejects(call(adminActivateSeason,{seasonId:two,goldPolicyFingerprint:'a'.repeat(64)}),/Review the Event Gold/);
await assert.rejects(call(adminActivateSeason,{seasonId:two,goldPolicyFingerprint:balance.fingerprint},'steward'),/reigning Emperor/);
await call(adminActivateSeason,{seasonId:two,goldPolicyFingerprint:balance.fingerprint});
const opened=await season(two);
assert.equal(opened.goldApproval.approvedBy,'emperor');assert.equal(opened.goldApproval.policy.mainVictory,balance.mainVictory);assert.equal(opened.plannedMainEvents,3);
assert.equal(eventGoldPolicy(two,opened).fingerprint,balance.fingerprint);
assert.equal(eventGoldPolicy('three',{}),null);
await db.doc('chronicleInscriptions/bo').set({status:'COMPLETED'});
await call(enterSeason,{seasonId:two},'bo');
const third=await event(two,'e3','bo','ada');await run(third);await reconcileOperationalEventGold('e3');
const between=await wallets();assert.ok(between.bo>paid.bo);assert.deepEqual(between,await ledgerTotal());

// The older Season is corrected beside the open one, under its own approval, after the release moved on.
release('somewhere-else');
assert.equal((await call(adminReopenSeason,{seasonId:'one',reason:'Two results were wrong.'})).correctionsOnly,true);
assert.equal((await league()).activeSeasonId,two);
await assert.rejects(call(enterSeason,{seasonId:'one'},'bo'),/not open/);
await assert.rejects(call(adminCloseSeason,{seasonId:'one'}),/catching up/);
const standingsTwo=(await db.collection(`seasons/${two}/standings`).get()).docs.map(row=>row.data());
await catchUpReopenedSeasons();
assert.deepEqual(await wallets(),between);
for(const matchId of [first,second])await correct(matchId,await dispute(matchId),2);
await call(adminCloseSeason,{seasonId:'one'});
const corrected=(await season('one')).finalSnapshot;
assert.deepEqual(corrected.championPlayerIds,['bo','cy'],'a full tie is shared');
assert.deepEqual(corrected.correction,{championChanged:true,standingsChanged:true});
assert.deepEqual((await getPlayerSiteDirectory.run({auth:{uid:'bo',token:{}},data:null})).pastSeasons.map(row=>[row.championPlayerIds,row.correction]),[[['bo','cy'],corrected.correction]]);
const after=await wallets();
assert.deepEqual(after,await ledgerTotal());
assert.deepEqual([after.ada-between.ada,after.bo-between.bo,after.cy-between.cy],[-2*balance.mainVictory,balance.mainVictory,balance.mainVictory]);
assert.equal((await league()).activeSeasonId,two,'the open Season stays current');
assert.deepEqual((await db.collection(`seasons/${two}/standings`).get()).docs.map(row=>row.data()),standingsTwo);
const audits=(await db.collection('adminAudit').where('action','==','SEASON_CLOSED').get()).docs.map(row=>row.data().before.finalSnapshot?.revision??0).sort();
assert.deepEqual(audits,[0,1,2],'every earlier version stays in the audit');

// A new Season opens while an older one is still being corrected. Neither disturbs the other.
release('somewhere-else');
assert.equal((await call(adminReopenSeason,{seasonId:'one',reason:'One more correction.'})).correctionsOnly,true);
await catchUpReopenedSeasons();
const pendingCorrection=await dispute(first);
await call(adminCloseSeason,{seasonId:two});
assert.deepEqual([(await league()).activeSeasonId,(await league()).lastClosedSeasonId],[null,two]);
const {seasonId:three}=await call(adminCreateSeason,{name:'The Third',startsAt:'2026-03-01T00:00Z',endsAt:'2026-04-01T00:00Z'});
await call(adminActivateSeason,{seasonId:three,goldPolicyFingerprint:balance.fingerprint});
assert.equal((await league()).activeSeasonId,three);
assert.deepEqual([(await season('one')).status,(await season(two)).status],['ACTIVE','COMPLETED']);
await call(enterSeason,{seasonId:three},'bo');
await assert.rejects(call(enterSeason,{seasonId:'one'},'bo'),/not open/);
await call(adminResolveCanonicalResultDispute,{matchId:first,gameId:'G1',disputeId:pendingCorrection,resolution:'CORRECT',reason:'The first result was right.',winnerTeam:1,expectedSourceHash:hash('e1')});
await run(first,3);
// Another Emperor reigns by now. The corrected Season keeps its own.
await db.doc('leagueState/singleton').update({currentEmperorPlayerId:'steward'});
await call(adminCloseSeason,{seasonId:'one'},'steward');
assert.equal((await season('one')).finalSnapshot.emperorPlayerId,'emperor');
await db.doc('leagueState/singleton').update({currentEmperorPlayerId:'emperor'});
assert.deepEqual([(await league()).activeSeasonId,(await league()).lastClosedSeasonId],[three,two]);
assert.equal((await season('one')).finalSnapshot.revision,4);
assert.equal((await db.collection(`seasons/${three}/standings`).get()).size,0,'the new Season still starts at zero');
const settled=await wallets();
assert.deepEqual([settled.ada-after.ada,settled.bo-after.bo,settled.cy-after.cy],[balance.mainVictory,-balance.mainVictory,0]);
assert.deepEqual(settled,await ledgerTotal());

// An FFA whose Reckoning still runs keeps its Season open, first until the cut-off, then until a disputed claim is reviewed.
process.env.AOF_RECKONING_V1='enabled';
{
  const ids=['ada','bo','cy'],id='e5',matchId='e5-M',participants=ids.map(playerId=>({playerId,team:null})),at=Timestamp.now();
  const data={title:id,seasonId:three,status:'COMPLETED',officialMatchIds:[matchId],eventEconomyBalance:balance};
  const canonicalResult={type:'PLAYER_WIN',winnerPlayerId:'ada',winnerTeam:null,revision:1,winningPlayerIds:['ada'],losingPlayerIds:['bo','cy'],source:'RECORDING_VERIFIED',acceptedAt:at,sourceGameId:'G1'};
  await db.doc('events/'+id).set(data);
  for(const playerId of ids)await db.doc(`events/${id}/scoringSlots/MAIN_${playerId}`).set({playerId,act:'MAIN',seasonId:three,matchId});
  await db.doc('matches/'+matchId).set({eventId:id,seasonId:three,status:'COMPLETED',format:'FFA',participants,canonicalResult,processingState:'PENDING',opponentKind:'HUMAN',
    seriesRule:{maxGames:1,gamesRequiredToWin:1},completedAt:at,firstCompletedAt:at,gameConfigSnapshot:{diplomacyEnabled:false},
    context:{affectsLeaguePoints:true,affectsGold:false,affectsPowerRating:true,affectsLifetimeStats:true,affectsSeasonStats:true},
    scoringSnapshot:seasonScoringSnapshot({act:'MAIN',diplomacyEnabled:false,placementPolicy:'ELIMINATION_ORDER',emperorPlayerId:'emperor',modelVersion:CURRENT_SEASON_POINTS_VERSION}),
    goldRewardSnapshot:{attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}},
    eventEconomyTerms:operationalMainTerms({eventId:id,matchId,format:'FFA',emperorId:'emperor',event:data,ids,players:new Map()})});
  await db.doc(`matches/${matchId}/games/G1`).set({gameNumber:1,status:'COMPLETED',players:participants,canonicalResult,activeReplayStatisticsId:hash(id),
    replayStatisticsState:'READY',replayStatisticsRevision:1,recordingResultBinding:{sourceHash:hash(id)}});
  await db.doc(`matches/${matchId}/games/G1/replaySources/${hash(id)}`).set({state:'READY',sourceHash:hash(id),matchId,gameId:'G1',replayStatisticsRevision:1,playerMapping:participants});
  await db.runTransaction(async tx=>queueResultProcessingJob(tx,{matchId,gameId:'G1',seasonId:three,eventId:id,revision:1,previousRevision:null,correctionCaseId:null}));
  await run(matchId);
  const open=async()=>(await call(adminGetSeasonClosing,{seasonId:three})).blockers;
  let [reckoning,...others]=await open();
  assert.deepEqual([reckoning.kind,reckoning.endsAt,others],['RECKONING',new Date(at.toMillis()+86_400_000).toISOString(),[]]);
  await assert.rejects(call(adminCloseSeason,{seasonId:three}),error=>error.details.blockers[0].kind==='RECKONING');
  await call(submitBattleReckoning,{matchId,kind:'ELIMINATED_BY',eliminatorPlayerId:'cy'},'bo');
  await db.doc('matches/'+matchId).update({firstCompletedAt:Timestamp.fromMillis(at.toMillis()-90_000_000)});
  await advanceFinalReckoning(matchId);
  await call(requestBattleReckoningReview,{matchId,fallenPlayerId:'bo'},'cy');
  [reckoning,...others]=await open();
  assert.match(reckoning.message,/waiting for review/);assert.deepEqual(others,[]);
  const {getBattleReckoningReviews}=await import('../lib/commands/events/battleReckoning.js');
  const [claim]=(await call(getBattleReckoningReviews,{matchId},'steward')).claims;
  await call(resolveBattleReckoningReview,{matchId,fallenPlayerId:'bo',authorityRevision:claim.authorityRevision,decision:'UPHOLD',reason:'The recording shows it.'},'steward');
  assert.deepEqual(await open(),[]);
  const beforeClosing=await wallets();
  await call(adminCloseSeason,{seasonId:three});
  const paidLast=await wallets();assert.deepEqual(paidLast,await ledgerTotal());
  assert.equal(paidLast.cy-beforeClosing.cy,balance.policy.mainService+balance.elimination.NEUTRAL,'the elimination is paid before the lock');
}
const settledAll=await wallets();

// Cancelling never takes back Gold. Everything a closing would leave unpaid is named.
await db.doc('seasons/quiet').set({status:'ACTIVE'});
await db.doc('events/bye').set({title:'Bye',seasonId:'quiet',status:'PUBLISHED'});
await db.doc('events/bye/warmupByes/bo').set({status:'VERIFIED_NO_REPLACEMENT'});
await db.doc('events/paid').set({title:'Paid',seasonId:'quiet',status:'PUBLISHED'});
await db.doc('goldLedger/paid').set({eventId:'paid',playerId:'nobody',amount:10});
for(const eventId of ['bye','paid'])await assert.rejects(call(adminCancelEvent,{eventId,reason:'It will not be held.'}),/confirmed Bye/);
assert.deepEqual((await call(adminGetSeasonClosing,{seasonId:'quiet'})).blockers.map(row=>[row.eventId,!!row.cancellable]),[['bye',false],['paid',false]]);
await db.doc('goldLedger/paid').delete();

// A policy that the release allowed during the Season is kept with the one from its opening.
release('later');process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=[balance.fingerprint,'b'.repeat(64)].join(',');
assert.deepEqual(closingApproval('later',{goldApproval:{source:'SEASON_OPENING',fingerprints:['a'.repeat(64)]}}),
  {source:'SEASON_OPENING',fingerprints:['a'.repeat(64),balance.fingerprint,'b'.repeat(64)]});
assert.equal(closingApproval('other',{}),null);
release('somewhere-else');

// Without an approval from its opening, a Season neither starts nor settles Event Gold.
await event('quiet','e4','ada','bo');
await reconcileOperationalEventGold('e4');assert.deepEqual(await wallets(),settledAll);
assert.match((await call(adminGetSeasonClosing,{seasonId:'quiet'})).notices.find(row=>row.eventId==='e4').message,/not paid/);
console.log('Season end passed.');
process.exit(0);

import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {loadEventEconomyBalance} from '../lib/engines/eventEconomyBalance.js';
import {mainBattleGoldTerms} from '../lib/engines/operationalEventGold.js';
import {getBattleReckoning,getBattleReckoningReviews,requestBattleReckoningReview,resolveBattleReckoningReview,submitBattleReckoning}
  from '../lib/commands/events/battleReckoning.js';
import {advanceFinalReckoning,collectReckoningStatistics,readFinalReckoning,reckoningDocument} from '../lib/services/reckoningAuthority.js';
import {reconcileEventGoldOnReckoning} from '../lib/triggers/seasonPoints.js';
import {reconcileOperationalEventGold} from '../lib/services/operationalEventGold.js';
import {reviewWarmupBye} from '../lib/commands/events/reviewWarmupBye.js';
import {reconcileEventGoldOnBye} from '../lib/triggers/seasonPoints.js';
import {submitGameResult} from '../lib/commands/results/submitGameResult.js';
import {respondToGameResult} from '../lib/commands/results/respondToGameResult.js';

assert.equal(process.env.GCLOUD_PROJECT,'demo-aof-native-player');
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
const balance=loadEventEconomyBalance();
const eventId='final-ffa-event',matchId=eventId+'-battle',seasonId='final-ffa-season';
const roster=['victor','eliminator','emperor','absent'].map(key=>eventId+'-'+key);
const [victor,eliminator,emperor]=roster;
const admin=eventId+'-reviewer';
const hash='a'.repeat(64),now=Date.now();
const match=db.doc('matches/'+matchId),game=match.collection('games').doc('G1');
const source=game.collection('replaySources').doc(hash);
const players=roster.map(playerId=>({playerId,team:null}));
const result={source:'PLAYER_CONFIRMED',revision:1,type:'PLAYER_WIN',winningPlayerIds:[victor]};
const agreement=mainBattleGoldTerms({eventId,matchId,format:'FFA',emperorPlayerId:emperor,ratingGeneration:hash,balance,
  players:roster.map(playerId=>({playerId,rating:null}))});
const data={eventId,seasonId,format:'FFA',status:'COMPLETED',participants:players,firstCompletedAt:Timestamp.fromMillis(now),
  seriesRule:{maxGames:1,gamesRequiredToWin:1},scoringSnapshot:{rules:{act:'MAIN'}},context:{affectsSeasonStats:true},
  canonicalResult:{...result,sourceGameId:game.id},eventEconomyTerms:{kind:'MAIN_BATTLE',policyFingerprint:balance.fingerprint,agreement}};
const ceremony=reckoningDocument(matchId,data,roster);
process.env.AOF_RECKONING_V1='enabled';
process.env.AOF_EVENT_GOLD_SEASON=seasonId;
process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS=balance.fingerprint;
await Promise.all([
  ...[...roster,admin].flatMap(playerId=>[
    db.doc('players/'+playerId).set({role:playerId===admin?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',goldBalance:0}),
    db.doc('authLinks/'+playerId).set({playerId}),
  ]),
  db.doc('events/'+eventId).set({seasonId,status:'ACTIVE',officialMatchIds:[matchId],eventEconomyBalance:balance}),
  match.set(data),
  game.set({players,status:'COMPLETED',canonicalResult:result,recordingResultBinding:{sourceHash:hash},
    activeReplayStatisticsId:hash,replayStatisticsState:'READY'}),
  source.set({state:'READY',sourceHash:hash,gameId:game.id,matchId,playerMapping:players}),
]);
const call=(fn,uid,args={})=>fn.run({auth:{uid},data:{matchId,...args}});
const notify=async()=>reconcileEventGoldOnReckoning.run({data:{before:{data:()=>undefined},after:await ceremony.get()}});
const wallet=async playerId=>(await db.doc('players/'+playerId).get()).data().goldBalance;
const statistics=()=>db.runTransaction(async tx=>collectReckoningStatistics([await tx.get(match)],tx,true));
const history=()=>db.runTransaction(async tx=>readFinalReckoning(tx,(await tx.get(db.doc('events/'+eventId))).data(),await tx.get(match)));
await advanceFinalReckoning(matchId,now);
assert.equal((await ceremony.get()).data().pendingRevealAt.toMillis(),now+86_400_000);
assert.equal((await call(getBattleReckoning,victor)).canSubmit,false);
await assert.rejects(call(submitBattleReckoning,eliminator,{kind:'STANDING_DEFEAT'}),error=>error.code==='failed-precondition');
const sealed=await call(submitBattleReckoning,emperor,{kind:'ELIMINATED_BY',eliminatorPlayerId:eliminator});
assert.equal(sealed.phase,'COLLECTING');
assert.ok(sealed.participants.every(row=>!row.testimony));
assert.equal((await statistics())[0].eliminations.length,0);
await notify();
assert.equal(await wallet(eliminator),20,'service only before reveal');
await Promise.all([advanceFinalReckoning(matchId,now+86_400_000),advanceFinalReckoning(matchId,now+86_400_000)]);
await Promise.all([notify(),notify()]);
const view=await call(getBattleReckoning,eliminator);
assert.equal(view.phase,'REVEALED');
assert.equal(view.participants.find(row=>row.playerId===emperor).attribution,'CREDITED');
assert.equal(view.participants.find(row=>row.playerId===emperor).gold,55);
assert.equal(await wallet(eliminator),75,'nonwinning personal eliminator earns neutral and Imperial rewards once');
const [partial]=await statistics();
assert.equal(partial.coverage,'PARTIAL');
assert.deepEqual(partial.eliminations.map(row=>[row.eliminatorPlayerId,row.fallenPlayerId]),[[eliminator,emperor]]);
const [qualified]= (await history()).qualifiedHistory;
assert.equal(qualified.testimonyMethod,'AUTHENTICATED_VICTIM_TESTIMONY_V1');
assert.equal(qualified.testimonyRecordId,ceremony.id);
assert.equal(qualified.termsDigest,agreement.digest);
assert.deepEqual(qualified.officialWinnerIds,[victor]);
assert.equal(qualified.victimSurvival,'FALLEN');
assert.ok(qualified.sealedAt instanceof Timestamp);
await call(requestBattleReckoningReview,emperor,{fallenPlayerId:emperor});
await notify();
assert.equal(await wallet(eliminator),20);
assert.equal((await statistics())[0].eliminations.length,0);
const resolution={fallenPlayerId:emperor,authorityRevision:view.revision,decision:'UPHOLD',reason:'Impartial review verified the testimony.'};
assert.deepEqual((await call(getBattleReckoningReviews,admin)).claims,[{
  fallenPlayerId:emperor,eliminatorPlayerId:eliminator,authorityRevision:view.revision,
}]);
await assert.rejects(call(resolveBattleReckoningReview,emperor,resolution),error=>error.code==='permission-denied');
await call(resolveBattleReckoningReview,admin,resolution);
await notify();
assert.equal(await wallet(eliminator),75);
assert.deepEqual((await call(getBattleReckoningReviews,admin)).claims,[]);
await source.update({state:'WITHDRAWN'});
await reconcileOperationalEventGold(eventId);
assert.equal(await wallet(eliminator),0);
assert.equal((await statistics())[0].coverage,'PENDING');
assert.deepEqual((await history()).qualifiedHistory,[]);
await source.update({state:'READY'});
await reconcileOperationalEventGold(eventId);
assert.equal(await wallet(eliminator),75);
console.log('Final Reckoning cutoff, sealed testimony, shared Statistics, and signed Gold corrections passed.');

const byeEvent=eventId+'-bye',byeRef=db.doc('events/'+byeEvent),claimId='original-challenge';
await Promise.all([
  byeRef.set({seasonId,status:'ACTIVE',startsAt:Timestamp.fromMillis(now-1000),
    warmupOpensAt:Timestamp.fromMillis(now-10000),warmupClosesAt:Timestamp.fromMillis(now-500),
    warmupEnabled:true,warmupPairingPolicy:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1',warmupPolicy:{mode:'RIGID'},
    warmupMatchIds:[],eventEconomyBalance:balance}),
  byeRef.collection('participants').doc(emperor).set({rsvp:'YES',signupState:'CONFIRMED'}),
  db.doc('seasons/'+seasonId+'/participants/'+emperor).set({status:'ENTERED'}),
  byeRef.collection('warmupChallenges').doc(claimId).set({modelVersion:'AOF_PLAYER_WARMUPS_V1',mode:'RIGID',
    acceptedPlayerIds:[emperor],cancellationPlayerIds:[emperor],status:'CANCELLED'}),
]);
const bye=(decision,expectedRevision)=>reviewWarmupBye.run({auth:{uid:admin},
  data:{eventId:byeEvent,playerId:emperor,challengeId:claimId,decision,expectedRevision,reason:'Opponents could not make the close.'}});
const notifyBye=()=>reconcileEventGoldOnBye.run({params:{eventId:byeEvent}});
await assert.rejects(bye('CONFIRM',0),error=>error.code==='failed-precondition');
await byeRef.collection('warmupChallenges').doc(claimId).update({cancellationPlayerIds:[]});
await bye('CONFIRM',0);
await Promise.all([notifyBye(),notifyBye()]);
assert.equal(await wallet(emperor),30);
await bye('WITHDRAW',1);
await notifyBye();
assert.equal(await wallet(emperor),20);
console.log('Reviewed Bye refuses voluntary cancellation, pays once, and supports signed withdrawal.');

const dipEvent=eventId+'-diplomacy',dipMatchId=dipEvent+'-battle',dipMatch=db.doc('matches/'+dipMatchId);
const dipGame=dipMatch.collection('games').doc('G1');
const dipTerms=mainBattleGoldTerms({...agreement,eventId:dipEvent,matchId:dipMatchId});
await Promise.all([
  db.doc('events/'+dipEvent).set({seasonId,status:'ACTIVE',warmupMatchIds:[dipMatchId],eventEconomyBalance:balance}),
  dipMatch.set({...data,eventId:dipEvent,status:'READY',canonicalResult:null,firstCompletedAt:null,
    gameConfigSnapshot:{diplomacyEnabled:true},scoringSnapshot:{rules:{act:'WARMUP',diplomacyEnabled:true}},
    playOpensAt:Timestamp.fromMillis(now-1000),
    eventEconomyTerms:{kind:'MULTIPLAYER_WARMUP',policyFingerprint:balance.fingerprint,agreement:dipTerms}}),
  dipGame.set({players,status:'READY',gameNumber:1,diplomacyEnabled:true,canonicalResult:null,
    activeReplayStatisticsId:hash,replayStatisticsState:'READY'}),
  dipGame.collection('replaySources').doc(hash).set({state:'READY',sourceHash:hash,gameId:dipGame.id,
    matchId:dipMatchId,playerMapping:players}),
]);
const dipCall=(fn,uid,args)=>fn.run({auth:{uid},data:{matchId:dipMatchId,gameId:dipGame.id,...args}});
const submitted=await dipCall(submitGameResult,victor,{winnerPlayerIds:[victor,eliminator]});
const confirmation={submissionId:submitted.submissionId,response:'CONFIRM'};
await assert.rejects(dipCall(respondToGameResult,eliminator,confirmation),error=>error.code==='failed-precondition');
await dipCall(respondToGameResult,emperor,confirmation);
await dipCall(submitBattleReckoning,emperor,{kind:'ELIMINATED_BY',eliminatorPlayerId:eliminator});
const coalition=await dipCall(submitBattleReckoning,roster[3],{kind:'RESIGNED'});
assert.equal(coalition.phase,'REVEALED');
assert.deepEqual(coalition.participants.filter(row=>row.officialWinner).map(row=>row.playerId),[victor,eliminator]);
await reconcileOperationalEventGold(dipEvent);
assert.equal(await wallet(eliminator),160,'coalition Warmup adds ordinary fixed victory pay and personal Imperial pay');
console.log('Diplomacy Warmup coalition requires a nonwinner confirmation and settles separate elimination and victory rewards.');

const beforeSole=await Promise.all([victor,eliminator].map(wallet));
const revised=(await dipMatch.get()).data().canonicalResult;
const sole={...revised,source:'ADMIN_CORRECTED',type:'PLAYER_WIN',winningPlayerIds:[eliminator],losingPlayerIds:roster.filter(id=>id!==eliminator),
  revision:revised.revision+1};
await dipGame.update({canonicalResult:sole});
await dipMatch.update({canonicalResult:sole});
await advanceFinalReckoning(dipMatchId,now+86_400_000);
await reconcileOperationalEventGold(dipEvent);
const eliminationPay=(await db.collection('goldLedger').where('eventId','==',dipEvent).get()).docs.map(row=>row.data())
  .filter(row=>row.playerId===eliminator&&['FFA_ELIMINATION','FFA_IMPERIAL'].includes(row.component)).reduce((sum,row)=>sum+row.amount,0);
assert.equal(eliminationPay,55);
assert.deepEqual((await Promise.all([victor,eliminator].map(wallet))).map((value,index)=>value-beforeSole[index]),[-25,20],
  'one remaining winner gains the sole bounty on top of the elimination and Imperial pay');
console.log('Correction to a sole diplomatic winner keeps elimination and Imperial pay on top.');

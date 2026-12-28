import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {resolveRecordingResult} from '../lib/services/recordingResult.js';
import {statisticsMetadata} from '../lib/services/statisticsExperienceProjection.js';
import {adminReviewRecordingResult} from '../lib/commands/results/reviewRecordingResult.js';
import {disputeCanonicalGameResult} from '../lib/commands/results/disputeCanonicalGameResult.js';
import {adminResolveCanonicalResultDispute} from '../lib/commands/results/adminResolveCanonicalResultDispute.js';
import {submitGameResult} from '../lib/commands/results/submitGameResult.js';
import {respondToGameResult} from '../lib/commands/results/respondToGameResult.js';
import {adminResolveGameResult} from '../lib/commands/results/adminResolveGameResult.js';
import {deriveRecordingOutcome} from '../lib/engines/recordingOutcome.js';
import {getMatchDetail} from '../lib/queries/getMatchDetail.js';

// Genuine match facts of a build 188329 duel on Arabia, won by slot 2. The Battle around it is made up and announced Four Lakes.
const [duel]=JSON.parse(readFileSync(new URL('./fixtures/recording-outcomes-188329.json',import.meta.url),'utf8'));
const players=[{playerId:'ada',slot:1,team:1},{playerId:'ben',slot:2,team:2}],hash=duel.sourceHash,path='matches/m/games/G1/replaySources/';
const config=pool=>({maps:{pool,selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}});
const run=(callable,data,uid='emperor')=>callable.run({auth:{uid},data:{matchId:'m',gameId:'G1',...data}});
function league({pool=['Four Lakes'],change=()=>{},source={}}={}){
  const facts=structuredClone(duel.matchFacts);change(facts);
  return memoryFirestore([...['ada','ben','emperor'].flatMap(id=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:id==='emperor'?'ADMIN':'PLAYER',steamName:id}]]),
    ['matches/m',{status:'READY',seasonId:'s',format:'ONE_V_ONE',participants:players,seriesRule:{maxGames:1,gamesRequiredToWin:1},gameConfigSnapshot:config(pool)}],['seasons/s',{status:'ACTIVE'}],
    ['matches/m/games/G1',{gameNumber:1,status:'READY',players,gameConfigSnapshot:config(pool),activeReplayStatisticsId:hash,replayStatisticsState:'READY',replayStatisticsRevision:1}],
    [path+hash,{state:'READY',sourceHash:hash,matchId:'m',gameId:'G1',matchFacts:facts,playerMapping:players.map(p=>({playerId:p.playerId,replaySlot:p.slot,sourceName:'x'})),...source}]]);
}
const exception=(change={})=>({announcedMaps:['Four Lakes'],recordedMap:'Arabia',otherReasons:[],...change});
const review=(change={},uid)=>run(adminReviewRecordingResult,{sourceHash:hash,outcome:{type:'TEAM_WIN',winnerTeam:2},reason:'Both played the wrong map.',playedWithinWindow:true,...change},uid);
const detail=async uid=>(await run(getMatchDetail,{},uid)).games[0];
const unchanged=async(records,action,code)=>{
  const before=JSON.stringify([...records]);
  await assert.rejects(action,error=>error.code===code||assert.fail(error));
  assert.equal(JSON.stringify([...records]),before);
};

test('a proven other map is refused ordinarily and accepted only as an exception that names both maps',async()=>{
  const records=league();
  assert.equal((await resolveRecordingResult('m','G1')).code,'MAP_MISMATCH');
  const seen=(await detail('emperor')).recordingReview;
  assert.deepEqual(seen,{sourceHash:hash,mapKind:'OTHER',announcedMaps:['Four Lakes'],recordedMap:'Arabia',reasons:['MAP_MISMATCH'],provenWinnerTeam:2,mapExceptionRequired:true});
  const member=await detail('ada');
  assert.equal(Object.hasOwn(member,'recordingReview'),false);assert.doesNotMatch(JSON.stringify(member),/provenWinner|winnerTeam":2/,'no member learns the winner from the review');
  await assert.rejects(review(),error=>error.code==='failed-precondition'&&error.details.code==='MAP_MISMATCH'&&error.details.recordedMap==='Arabia');
  await unchanged(records,()=>review(),'failed-precondition');
  await unchanged(records,()=>review({mapException:exception()},'ada'),'permission-denied');
  await unchanged(records,()=>review({mapException:exception(),reason:'short'}),'invalid-argument');
  for(const wrong of [{recordedMap:'Arena'},{announcedMaps:['Arabia']},{announcedMaps:[]},{otherReasons:['TIMING']}])await unchanged(records,()=>review({mapException:exception(wrong)}),'aborted');
  for(const wrong of [{recordedMap:null},{announcedMaps:'Four Lakes'},{otherReasons:undefined}])await unchanged(records,()=>review({mapException:exception(wrong)}),'invalid-argument');
  await unchanged(records,()=>review({mapException:exception(),sourceHash:'f'.repeat(64)}),'aborted');
  await unchanged(records,()=>review({mapException:exception(),outcome:{type:'TEAM_WIN',winnerTeam:1}}),'failed-precondition');

  assert.equal((await review({mapException:exception()})).state,'ACCEPTED');
  const game=records.get('matches/m/games/G1');
  assert.deepEqual(game.canonicalResult.winningPlayerIds,['ben']);
  assert.deepEqual([game.recordingMapException.recordedMap,game.recordingMapException.acceptedBy,game.recordingMapException.reason],['Arabia','emperor','Both played the wrong map.']);
  const audit=[...records.values()].find(row=>row.action==='RECORDING_RESULT_ACCEPTED_ON_OTHER_MAP');
  assert.deepEqual(audit.after.mapException,{sourceHash:hash,announcedMaps:['Four Lakes'],recordedMap:'Arabia',otherReasons:[]});
  for(const uid of ['ada','emperor']){
    const shown=await detail(uid);
    assert.deepEqual(shown.mapException,{announcedMaps:['Four Lakes'],recordedMap:'Arabia'});assert.deepEqual(shown.officialWinningPlayerIds,['ben']);
    assert.equal(Object.hasOwn(shown,'recordingReview'),false);
  }
  assert.doesNotMatch(JSON.stringify(await detail('ada')),/Both played the wrong map/,'the reason stays with the Emperor');
  // It counts like every official result, once, and keeps its real map in the Statistics.
  assert.equal([...records.keys()].filter(key=>key.startsWith('processingJobs/')).length,1);
  assert.equal((await resolveRecordingResult('m','G1')).state,'RESULT_ALREADY_RESOLVED');
  assert.deepEqual(records.get('matches/m/games/G1').recordingMapException,game.recordingMapException,'reading it again keeps the exception');
  const metadata=statisticsMetadata('m','G1',records.get('matches/m'),records.get('matches/m/games/G1'),records.get(path+hash));
  assert.equal(metadata.eligible,true);assert.match(metadata.contextKey,/"pool":\["Arabia"\]/);assert.doesNotMatch(metadata.contextKey,/Four Lakes/);
});

test('a second reason is never hidden behind the map, and must be confirmed with it',async()=>{
  const late=league({source:{timingQualification:'ADMIN_REVIEW_REQUIRED'},change:f=>{f.headerFieldCandidates['de.cheats']=true;}});
  await resolveRecordingResult('m','G1');
  const {reasons}=(await detail('emperor')).recordingReview;
  assert.deepEqual(reasons,['MAP_MISMATCH','RULES_DIFFER','TIMING']);
  await unchanged(late,()=>review({mapException:exception()}),'aborted');
  await unchanged(late,()=>review({mapException:exception({otherReasons:['RULES_DIFFER','TIMING']}),playedWithinWindow:false}),'failed-precondition');
  assert.equal((await review({mapException:exception({otherReasons:['TIMING','RULES_DIFFER']})})).state,'ACCEPTED');
  // Every independent reason is collected, the first one still decides.
  const facts=structuredClone(duel.matchFacts);facts.headerFieldCandidates['map.restore_time']=5;facts.result.postgameEvidence=[];
  const held=deriveRecordingOutcome({format:'ONE_V_ONE'},{players,gameConfigSnapshot:config(['Four Lakes'])},{state:'READY',sourceHash:hash,matchFacts:facts,playerMapping:players.map(p=>({playerId:p.playerId,replaySlot:p.slot}))});
  assert.deepEqual([held.code,held.codes,held.provenWinnerTeam],['RULES_DIFFER',['RULES_DIFFER','MAP_MISMATCH','OUTCOME_UNPROVEN'],null]);
});

test('unknown, modded and contradicting maps stay an ordinary review without an exception',async()=>{
  for(const change of [f=>{f.rules.mapId.value=f.headerFieldCandidates['de.rms_map_id']=9999;},f=>{f.headerFieldCandidates['de.rms_mod_id']=3;},f=>{f.headerFieldCandidates['de.rms_map_id']=29;}]){
    const records=league({change});
    assert.equal((await detail('emperor')).recordingReview.mapExceptionRequired,false);
    await unchanged(records,()=>review({mapException:exception()}),'failed-precondition');
    assert.equal((await review()).state,'ACCEPTED');
    assert.equal(records.get('matches/m/games/G1').recordingMapException,undefined);assert.equal(Object.hasOwn(await detail('ada'),'mapException'),false);
  }
});

test('neither the players nor a reported result pass over what the recording proves',async()=>{
  const records=league();
  const {submissionId='ada'}=await run(submitGameResult,{winnerTeam:2},'ada');
  await unchanged(records,()=>run(respondToGameResult,{submissionId,response:'CONFIRM'},'ben'),'failed-precondition');
  await unchanged(records,()=>run(adminResolveGameResult,{requestId:'resolve-1',submissionId,reason:'Reported by both.'}),'failed-precondition');
  // On an announced map the same confirmation works as before.
  league({pool:['Arabia','Four Lakes']});
  await run(submitGameResult,{winnerTeam:2},'ada');
  assert.equal((await run(respondToGameResult,{submissionId,response:'CONFIRM'},'ben')).matchCompleted,true);
});

test('a review that waits tells no member who won, also for a late recording and one of another Battle',async()=>{
  const proven=async(records,code)=>{
    const {outcomeQualification}=records.get(path+hash);
    assert.deepEqual([outcomeQualification.state,outcomeQualification.code,outcomeQualification.outcome,outcomeQualification.evidenceToken],['PENDING_ADMIN_REVIEW',code,null,null]);
    assert.doesNotMatch(JSON.stringify(await detail('ada')),/"winnerTeam":2/);assert.equal((await detail('emperor')).recordingReview.provenWinnerTeam,2);
  };
  const late=league({pool:['Arabia'],source:{timingQualification:'ADMIN_REVIEW_REQUIRED'}});await resolveRecordingResult('m','G1');await proven(late,'TIMING');
  const used=league({pool:['Arabia']});
  used.set('recordingGameClaims/'+Buffer.from(duel.matchFacts.game.guid).toString('hex').slice(0,1000),{matchId:'other',gameId:'G1',sourceHash:hash});used.set('matches/other',{status:'COMPLETED'});used.set('matches/other/games/G1',{status:'COMPLETED'});
  await resolveRecordingResult('m','G1');await proven(used,'ALREADY_USED');
  // A review stored before this rule still holds the winner.
  const old=league({pool:['Arabia'],source:{outcomeQualification:{state:'PENDING_ADMIN_REVIEW',reason:'Late',outcome:{type:'TEAM_WIN',winnerTeam:2},evidenceToken:'t'}}});
  assert.deepEqual((await detail('ada')).outcomeQualification,{state:'PENDING_ADMIN_REVIEW',reason:'Late',outcome:null,evidenceToken:null});assert.ok(old);
});

test('an exception for a reported result is kept, although no recording was reviewed for it',async()=>{
  const records=league();records.set('matches/m/games/G1',{...records.get('matches/m/games/G1'),activeReplayStatisticsId:null});
  const {submissionId='ada'}=await run(submitGameResult,{winnerTeam:2},'ada');
  await run(respondToGameResult,{submissionId,response:'CONFIRM'},'ben');
  const {disputeId}=await run(disputeCanonicalGameResult,{requestId:'dispute-2',category:'OTHER',reason:'A recording was found.'},'ada');
  records.set('matches/m/games/G1',{...records.get('matches/m/games/G1'),activeReplayStatisticsId:hash});
  const correct=change=>run(adminResolveCanonicalResultDispute,{requestId:'resolve-2',disputeId,resolution:'CORRECT',reason:'Reviewed again.',winnerTeam:2,...change});
  await unchanged(records,()=>correct({}),'failed-precondition');await unchanged(records,()=>correct({mapException:exception(),winnerTeam:1}),'failed-precondition');
  await correct({mapException:exception()});
  assert.deepEqual((await detail('ada')).mapException,{announcedMaps:['Four Lakes'],recordedMap:'Arabia'});
});

test('a dispute keeps the exception of its recording, and another recording needs its own',async()=>{
  const open=async()=>{
    const records=league();await review({mapException:exception()});
    const {disputeId}=await run(disputeCanonicalGameResult,{requestId:'dispute-1',category:'WRONG_RESULT',reason:'Please look again.'},'ada');
    return {records,resolve:(resolution,change={})=>run(adminResolveCanonicalResultDispute,{requestId:'resolve-'+resolution,disputeId,resolution,reason:'Reviewed again.',expectedSourceHash:hash,winnerTeam:2,...change})};
  };
  for(const resolution of ['UPHOLD','CORRECT']){
    const {records,resolve}=await open();
    await unchanged(records,()=>resolve('CORRECT',{winnerTeam:1}),'failed-precondition');
    assert.equal(Object.hasOwn(await detail('ada'),'mapException'),false,'nothing is official while it is disputed');
    await resolve(resolution);
    assert.deepEqual((await detail('ada')).mapException,{announcedMaps:['Four Lakes'],recordedMap:'Arabia'});
    assert.equal(records.get('matches/m/games/G1').canonicalResult.revision,resolution==='UPHOLD'?1:2);
  }
  // The Emperor replaced the recording during the dispute. Its map decides anew.
  const next='e'.repeat(64);
  const replace=(records,mapId)=>{
    const facts=structuredClone(duel.matchFacts);facts.source.replaySha256=next;facts.rules.mapId.value=facts.headerFieldCandidates['de.rms_map_id']=mapId;
    records.set(path+next,{...records.get(path+hash),sourceHash:next,matchFacts:facts});
    records.set('matches/m/games/G1',{...records.get('matches/m/games/G1'),activeReplayStatisticsId:next});
  };
  {const {records,resolve}=await open();replace(records,140);
    await resolve('CORRECT',{expectedSourceHash:next});
    assert.equal(Object.hasOwn(await detail('ada'),'mapException'),false,'the right recording needs none');}
  {const {records,resolve}=await open();replace(records,29);
    await unchanged(records,()=>resolve('CORRECT',{expectedSourceHash:next}),'failed-precondition');
    await unchanged(records,()=>resolve('CORRECT',{expectedSourceHash:next,mapException:exception()}),'aborted');
    await resolve('CORRECT',{expectedSourceHash:next,mapException:exception({recordedMap:'Arena'})});
    assert.deepEqual((await detail('ada')).mapException,{announcedMaps:['Four Lakes'],recordedMap:'Arena'});}
});

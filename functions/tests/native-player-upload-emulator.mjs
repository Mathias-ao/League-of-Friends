import {currentGame} from './support/recordings.mjs';
import {readPage} from '../lib/services/storedPages.js';
import {gunzipSync} from 'node:zlib';
import {readOriginalRecording} from '../lib/services/originalRecording.js';
import {intV1SourceAcceptance} from './int-v1-private-experience-emulator.mjs';
import {intC1SourceAcceptance} from './int-c1-preview-emulator.mjs';
import {socialEvidenceAcceptance} from './social-evidence-v1a-emulator.mjs';
/** Ordinary upload acceptance. Real local worker + Firebase emulators only.
 * Fixture metadata and expected winners come from the pinned independent TownBell reports.
 * No real identities or recordings are committed in the resulting report. */
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {getStorage} from 'firebase-admin/storage';
import {db} from '../lib/config/firebase.js';
import {uploadReplay,getRecordingUpload,processRecordingUpload} from '../lib/commands/statistics/uploadReplay.js';
import {adminBindReplayParticipants} from '../lib/commands/admin/bindReplayParticipants.js';
import {adminReviewRecordingResult} from '../lib/commands/results/reviewRecordingResult.js';
import {getPlayerChronicle} from '../lib/queries/getPlayerChronicle.js';
import {getStatisticsExperience} from '../lib/queries/getStatisticsExperience.js';
import {readSeasonCompetitionRecords} from '../lib/queries/seasonCompetitionRecord.js';
import {readActiveNativeBattleDetail} from '../lib/queries/getActiveNativeBattleDetail.js';
import {collectStatistics} from '../lib/services/statisticsExperienceProjection.js';
import {competitiveRecordsChanged,refreshCompetitiveRecords} from '../lib/services/competitiveRecordsProjection.js';
import {resolveRecordingResult} from '../lib/services/recordingResult.js';
import {readMyBattleOccurrence,attestBattleOccurrence} from '../lib/commands/results/battleOccurrence.js';
import {verifiedOccurrence} from '../lib/integration/battleOccurrence.js';
import {collectMyCurrentBattleHistory} from '../lib/queries/getMyPersonalityHistory.js';
import {deriveRecordingOutcome} from '../lib/engines/recordingOutcome.js';
import {currentOfficialGameOutcome} from '../lib/engines/recordingMatchFacts.js';
import {digest} from '../lib/engines/nativeRecordingIntegration.js';
import {processMatchRewards} from '../lib/commands/processing/processMatchRewards.js';
import {SYSTEM_RESULT_PROCESSING_ACTOR} from '../lib/services/resultProcessingActor.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {validateNativeRecording} from '../lib/services/nativeRecordingValidation.js';
import {publishNativePlayerRecording} from '../lib/services/nativePlayerRecording.js';
import {AsyncLocalStorage} from 'node:async_hooks';
import {exportProblem,freshStart,makeList,readLeague} from '../scripts/fresh-start-staging.mjs';
import {adminCreateSeason} from '../lib/commands/seasons/createSeason.js';
import {adminActivateSeason} from '../lib/commands/seasons/activateSeason.js';
import {diagnosticRenderWitness} from './support/upload-diagnostic-render-witness.mjs';

// Associate only safe diagnostic records with this local test invocation.
const performanceContext=new AsyncLocalStorage();
const serverInfo=console.info;
console.info=(message,...rest)=>{
  try{const value=JSON.parse(message);
    if(value.event==='AOF_REPLAY_UPLOAD_NATIVE_PERFORMANCE_V1'){
      const context=performanceContext.getStore();context?.push(value.timings);context?.records?.push(value);
    }
  }catch{/* Other existing logs are not performance records. */}
  serverInfo(message,...rest);
};

const project='demo-aof-native-player';
assert.equal(process.env.GCLOUD_PROJECT,project);
assert.equal(process.env.FUNCTIONS_EMULATOR,'true');
for(const k of ['FIRESTORE_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])assert.match(process.env[k]??'',/^127\.0\.0\.1:\d+$/);
assert.equal(new URL(process.env.REPLAY_WORKER_URL).hostname,'127.0.0.1');
assert.equal(process.env.REPLAY_BUCKET,project+'.appspot.com');
const out=resolve('.replay-lab/native-player');
await mkdir(out,{recursive:true});
Object.assign(process.env,{AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_REPLAY_PROJECT:project,AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1'});
// Admin validation/publication flags stay OFF. Existing read-only history is enabled locally, never social scoring.
assert.ok(!process.env.AOF_NATIVE_REPLAY_INTEGRATION&&!process.env.AOF_NATIVE_READY_PUBLICATION);
const bucket=getStorage().bucket(process.env.REPLAY_BUCKET),reports=[];
const witnessMode=process.env.AOF_NATIVE_DIAGNOSTIC_WITNESS==='1',witnesses=[],witnessGuids=new Set(),witnessActors=new Set(),witnessIntervals=[];
if(witnessMode){assert.equal(process.env.AOF_REPLAY_UPLOAD_PERF_TRACE,'1');assert.ok(process.env.AOF_NATIVE_DIAGNOSTIC_WORKER_LOG);}
let first;
// Duel winners come from TownBell. The 3v3 needs an independent
// administrator review. Use a standard Arena team Game for the deferred receipt.
// Index 2 has its own full validation and retention check in the matrix.
const allCases=[['6','ONE_V_ONE','ACCEPTED'],['1','THREE_V_THREE','PENDING_ADMIN_REVIEW'],
  ['8','ONE_V_ONE','ACCEPTED'],['16','TWO_V_TWO','PENDING_ADMIN_REVIEW']];
const cases=witnessMode?allCases.slice(0,2):allCases;
const concurrency=Number(process.env.AOF_NATIVE_PERF_CONCURRENCY??1);
assert.ok([1,2].includes(concurrency),'Local authentic performance diagnostic supports one or two users.');
if(concurrency===2)process.env.AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST=cases.map(([name])=>'player-'+name+'/g1').join(',');
await db.doc('players/operator').set({role:'ADMIN',membershipStatus:'ACTIVE'});
await db.doc('authLinks/operator').set({playerId:'operator'});
async function runCase([name,format,expected]){
  const {bytes:original,meta,townbell}=currentGame(Number(name));
  const matchId='player-'+name,gameId='g1',mr=db.doc('matches/'+matchId),gr=mr.collection('games').doc(gameId);
  const sourceHash=digest(original);
  const players=meta.players,teams=[...new Set(players.map(p=>p.team_id))].sort();
  const roster=players.map(p=>({playerId:matchId+'-p'+p.number,team:teams.indexOf(p.team_id)+1}));
  // Slot 3 participates in each of the five genuine pair deeds.
  const actorId=roster[name==='16'?players.findIndex(p=>p.number===3):0].playerId;
  const actor={playerId:actorId,authUid:actorId,role:'PLAYER'};
  // Genuine recording bytes; deliberately controlled AoF test identities.
  // This is not a claim that the original humans own these test accounts.
  // Keep performance-witness and concurrent-user workloads unchanged.
  const identityRecovery=name==='6'&&concurrency===1&&!witnessMode;
  const backgroundReceipt=name==='16'&&concurrency===1&&!witnessMode;
  const identityHistoryBefore=[];
  for(let i=0;i<players.length;i++){
    const player={role:'PLAYER',membershipStatus:'ACTIVE',steamName:players[i].name,goldBalance:0,
      ...(identityRecovery?{steamIdentityVersion:'AOF_STEAM_IDENTITY_V1',
        steamPersonaName:'Controlled recovery persona '+i,steamNameHistory:['Controlled prior persona '+i]}:{})};
    await db.doc('players/'+roster[i].playerId).set(player);
    identityHistoryBefore.push({steamPersonaName:player.steamPersonaName??null,steamNameHistory:player.steamNameHistory??[]});
    await db.doc('authLinks/'+roster[i].playerId).set({playerId:roster[i].playerId});
  }
  const eventId=matchId+'-event',seasonId=matchId+'-season';
  const config={maps:{pool:['Arabia']},civilizations:{mode:'UNRESTRICTED'},victory:{conquest:true,wonder:false,relic:false},diplomacyEnabled:false,additionalSettings:{}};
  await mr.create({status:'ACTIVE',format,opponentKind:'HUMAN',participants:roster,seriesRule:{maxGames:1,gamesRequiredToWin:1},
    ...(backgroundReceipt?{recordingPolicy:'NATIVE_PLAYER_UPLOAD'}:{}),
    gameConfigSnapshot:config,seasonId,eventId,context:{affectsSeasonStats:true,affectsLifetimeStats:true,affectsLeaguePoints:true,affectsGold:true},
    scoringSnapshot:seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V1',act:'MAIN',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null}),goldRewardSnapshot:{matchCompletion:1,matchWin:2}});
  await db.doc('seasons/'+seasonId).set({status:'ACTIVE'});
  await db.doc('events/'+eventId).set({status:'ACTIVE',seasonId,officialMatchIds:[matchId],warmupMatchIds:[]});
  for(const p of roster)await db.doc('events/'+eventId+'/scoringSlots/MAIN_'+p.playerId).set({matchId,playerId:p.playerId,seasonId,act:'MAIN'});
  await gr.create({status:'READY',gameNumber:1,players:roster,replayStatisticsRevision:0,activeReplayStatisticsId:null,
    ...(!identityRecovery?{replayParticipantBindings:players.map((p,i)=>({sourceNameNormalized:p.name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US'),playerId:roster[i].playerId}))}:{})});
  if(concurrency===1)process.env.AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST=backgroundReceipt?'':matchId+'/'+gameId;
  if(backgroundReceipt)process.env.AOF_NATIVE_PLAYER_UPLOAD_SCOPE='eligible-games-v1';
  const seededMatch=(await mr.get()).data(),seededGame=(await gr.get()).data();
  const request={auth:{uid:actor.authUid},data:{matchId,gameId,fileName:name+'.aoe2record',replayBase64:original.toString('base64'),processingMode:'AUTO'}};
  const diagnosticOn=process.env.AOF_REPLAY_UPLOAD_PERF_TRACE==='1';
  if(diagnosticOn)request.data.diagnosticTraceId='00000000-0000-4000-8000-000000000000'; // Must never be trusted.
  await assert.rejects(uploadReplay.run({...request,auth:{uid:'operator-unknown'}}),error=>{assert.equal(error.details?.diagnosticTraceId,undefined);return true;});
  let recordingNameRecovery=null;
  if(identityRecovery){
    const originalRequest=JSON.stringify(request.data);
    await assert.rejects(uploadReplay.run(request),error=>error.code==='failed-precondition'&&
      /Replay identity .*cannot be bound uniquely to this Game/.test(error.message));
    const failedGame=(await gr.get()).data();
    assert.equal(failedGame.activeReplayStatisticsId,null);
    assert.equal(failedGame.replayStatisticsRevision,0);
    assert.equal(failedGame.canonicalResult,undefined);
    for(const collection of ['replaySources','nativeReplayValidations','nativeReplayPublications'])
      assert.equal((await gr.collection(collection).get()).size,0,'Unbound identities cannot publish '+collection);
    assert.ok((await gr.collection('nativeReplayValidationJobs').get()).docs.some(row=>row.data().state==='FAILED'));
    const [retained]=await bucket.file(`native-replay-evidence/${matchId}/${gameId}/${sourceHash}/source.aoe2record.gz`).download();
    assert.equal(digest(gunzipSync(retained)),sourceHash,'The failed attempt retains the unchanged original safely');
    const bindings=players.map((player,i)=>({sourceName:player.name,playerId:roster[i].playerId}));
    const reason='Controlled pilot identity review: source recording names verified against approved test Game starters.';
    await adminBindReplayParticipants.run({auth:{uid:'operator'},data:{matchId,gameId,bindings,reason}});
    const bound=(await gr.get()).data();
    assert.deepEqual(bound.replayParticipantBindings,bindings.map(row=>({sourceName:row.sourceName.trim(),
      sourceNameNormalized:row.sourceName.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US'),playerId:row.playerId})));
    const audits=await db.collection('adminAudit').where('targetId','==',matchId+'/'+gameId).get();
    const identityAudits=audits.docs.map(row=>row.data()).filter(row=>row.action==='REPLAY_IDENTITIES_BOUND');
    assert.equal(identityAudits.length,1);
    assert.equal(identityAudits[0].actorUid,'operator');assert.equal(identityAudits[0].actorPlayerId,'operator');
    assert.equal(identityAudits[0].reason,reason);assert.deepEqual(identityAudits[0].before,[]);
    assert.deepEqual(identityAudits[0].after,bound.replayParticipantBindings);
    for(let i=0;i<roster.length;i++){
      const current=(await db.doc('players/'+roster[i].playerId).get()).data();
      assert.deepEqual({steamPersonaName:current.steamPersonaName,steamNameHistory:current.steamNameHistory},identityHistoryBefore[i],
        'Per-Game review must not learn a reusable Steam alias');
    }
    assert.equal(JSON.stringify(request.data),originalRequest,'The normal retry must submit identical recording bytes and filename');
    recordingNameRecovery={source:'GENUINE_ORIGINAL_RECORDING',leagueIdentity:'CONTROLLED_TEST_MAPPING',
      failedUniqueNameAdmission:true,retainedOriginalVerified:true,adminBindingAudited:true,
      bindingScope:'THIS_CANONICAL_GAME_ONLY',steamNamesUnchanged:true,sameOriginalRetry:true};
  }
  const began=Date.now();
  const nativeHandlerTimings=[];nativeHandlerTimings.records=[];
  const initialUpload=()=>performanceContext.run(nativeHandlerTimings,async()=>{
    const result=await uploadReplay.run(request);
    if(!backgroundReceipt)return result;
    assert.equal(result.state,'RECEIVED');
    assert.equal((await gr.get()).data().activeReplayStatisticsId,null);
    const current=()=>getRecordingUpload.run({auth:request.auth,data:{matchId}});
    assert.equal((await current()).uploadId,result.uploadId);
    assert.equal((await uploadReplay.run(request)).uploadId,result.uploadId);
    const stored=await gr.collection('recordingIngress').doc(result.uploadId).get();
    const before={data:()=>({...stored.data(),state:'RECEIVING'})};
    const completed=await processRecordingUpload.run({data:{before,after:stored}});
    assert.equal((await current()).state,'READY');
    return completed;
  });
  const attempts=await Promise.allSettled(name==='6'&&concurrency===1&&!witnessMode?[initialUpload(),initialUpload()]:[initialUpload()]);
  const successes=attempts.filter(r=>r.status==='fulfilled');
  assert.ok(successes.length>0,attempts.map(r=>r.reason?.message).join('; '));
  const response=successes[0].value;
  const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
  if(diagnosticOn){
    assert.match(response.diagnosticTraceId,uuid);assert.notEqual(response.diagnosticTraceId,request.data.diagnosticTraceId);
    const record=nativeHandlerTimings.records.find(record=>record.diagnosticTraceId===response.diagnosticTraceId);
    assert.equal(record?.status,'READY');assert.equal(typeof record?.workerInvoked,'boolean');
    assert.ok(nativeHandlerTimings.records.some(record=>record.workerInvoked));
    assert.equal(record?.route,'/process-native-v1');assert.equal(record?.configuredProcessorRevision,process.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION);
    const traces=new Set(nativeHandlerTimings.records.map(record=>record.diagnosticTraceId));
    assert.equal(traces.size,nativeHandlerTimings.records.length);
    assert.equal(traces.size,attempts.filter(attempt=>attempt.status==='fulfilled'||attempt.reason?.details?.diagnosticTraceId).length);
    for(const attempt of attempts)if(attempt.status==='rejected'&&attempt.reason.details?.diagnosticTraceId){
      assert.match(attempt.reason.details.diagnosticTraceId,uuid);
      assert.ok(nativeHandlerTimings.records.some(record=>record.diagnosticTraceId===attempt.reason.details.diagnosticTraceId&&record.status==='FAILED'));
    }
  }else assert.equal(response.diagnosticTraceId,undefined);
  const uploadMs=Date.now()-began;
  assert.equal(response.state,'READY');assert.equal(response.outcomeResolution.state,expected,name+': '+JSON.stringify(response.outcomeResolution));
  if(identityRecovery){
    assert.equal(response.sourceHash,sourceHash);
    for(let i=0;i<roster.length;i++){
      const current=(await db.doc('players/'+roster[i].playerId).get()).data();
      assert.deepEqual({steamPersonaName:current.steamPersonaName,steamNameHistory:current.steamNameHistory},identityHistoryBefore[i]);
    }
  }
  const sr=gr.collection('replaySources').doc(sourceHash),source=(await sr.get()).data();
  let game=(await gr.get()).data(),match=(await mr.get()).data();
  assert.equal(source.originalRecording.permanent,true);assert.equal(source.originalRecording.sourceDeletionAuthorized,false);
  assert.equal(digest(await readOriginalRecording(bucket,source.originalRecording)),sourceHash);
  assert.ok(source.originalRecording.storedBytes<source.originalRecording.bytes);
  for(const a of [source.recordedEvents,source.statistics]){
    const [bytes]=await bucket.file(a.path,{generation:a.generation}).download();assert.equal(digest(bytes),a.sha256);
  }
  if(process.env.AOF_SOCIAL_EVIDENCE_V1A_READS==='1')await socialEvidenceAcceptance({db,bucket,actor,matchId,gameId,name});
  if(process.env.AOF_INT_V1_ACCEPTANCE==='1')await intV1SourceAcceptance({db,bucket,actor,matchId,gameId,name});
  if(process.env.AOF_INT_C1_ACCEPTANCE==='1')await intC1SourceAcceptance({db,bucket,actor,matchId,gameId,name});
  const candidate=(await gr.collection('nativeReplayValidations').doc(source.nativeValidationCandidateId).get()).data();
  const directory=resolve(out,name);await mkdir(directory,{recursive:true});
  for(const [field,file] of [['recordedEvents','events.jsonl.gz'],['statistics','statistics.direct.json.gz']]){
    const [bytes]=await bucket.file(source[field].path,{generation:source[field].generation}).download();await writeFile(resolve(directory,file),bytes);
  }
  await writeFile(resolve(directory,'manifest.json'),JSON.stringify({contract:'AOF_NATIVE_REPLAY_PACKAGE_V1_EXPERIMENTAL',source:{sha256:sourceHash,bytes:original.length},
    recordedEvents:{...source.recordedEvents,path:'events.jsonl.gz'},statistics:{...source.statistics,path:'statistics.direct.json.gz'},
    retention:{sourceDeletionAuthorized:false,canonicalReplayProduced:false}}));
  if(!first)first={original,actor,match:seededMatch,game:seededGame,sourceHash,mapping:source.playerMapping,
    worker:{contract:'AOF_NATIVE_REPLAY_PACKAGE_V1_EXPERIMENTAL',state:'VERIFIED_UNPUBLISHED',originalRecordingRetentionRequired:true,
      sourceHash,sourceBytes:original.length,processorRevision:source.processorRevision,matchFacts:source.matchFacts,
      sourcePlayers:source.playerMapping.map(p=>({replaySlot:p.replaySlot,sourceName:p.sourceName})),
      recordedEvents:{...source.recordedEvents,base64:(await readFile(resolve(directory,'events.jsonl.gz'))).toString('base64')},
      statistics:{...source.statistics,base64:(await readFile(resolve(directory,'statistics.direct.json.gz'))).toString('base64')}}};
  const qualified=deriveRecordingOutcome(match,game,source);
  assert.equal(qualified.state,expected==='ACCEPTED'?'VERIFIED':'PENDING_ADMIN_REVIEW');
  assert.deepEqual(qualified,deriveRecordingOutcome(match,game,{...source,nativePublicationVersion:undefined,ordinaryUploadVersion:undefined}));
  if(expected==='ACCEPTED'){
    const chronicle=await getPlayerChronicle.run({auth:{uid:actor.authUid},data:{}});
    assert.ok(chronicle.chronicle.pages.length>0);
    const winners=players.filter(p=>p.winner===true).map(p=>matchId+'-p'+p.number).sort();
    assert.ok(winners.length);assert.deepEqual([...game.canonicalResult.winningPlayerIds].sort(),winners);
    assert.equal(game.canonicalResult.revision,1);assert.equal(game.recordingResultBinding.sourceHash,sourceHash);
    const rewardInput={matchId,requestId:'ordinary-'+matchId};
    await processMatchRewards(rewardInput,SYSTEM_RESULT_PROCESSING_ACTOR);
    const ledger=await db.collection('leaguePointLedger').where('matchId','==',matchId).get();
    const gold=await db.collection('goldLedger').where('matchId','==',matchId).get();
    assert.ok(ledger.size>0&&gold.size>0);
    await processMatchRewards(rewardInput,SYSTEM_RESULT_PROCESSING_ACTOR);
    assert.equal((await db.collection('leaguePointLedger').where('matchId','==',matchId).get()).size,ledger.size);
    for(const p of roster)assert.equal((await db.doc('players/'+p.playerId).get()).data().goldBalance,winners.includes(p.playerId)?3:1);
  }else{
    assert.equal(game.canonicalResult,undefined);assert.equal((await db.collection('processingJobs').where('matchId','==',matchId).get()).size,0);
  }
  // Actual AUTO original through participant occurrence: this is the same
  // worker-uploaded, officially resolved, source-current Game above. Only
  // AoF identities and independently attested bounds are controlled fixtures.
  if(name==='6'&&expected==='ACCEPTED'&&concurrency===1&&!witnessMode){
    const beforeGame=(await gr.get()).data(),beforeMatch=(await mr.get()).data();
    assert.equal(beforeGame.status,'COMPLETED');
    assert.equal(beforeMatch.status,'COMPLETED');
    assert.equal(currentOfficialGameOutcome(beforeGame,beforeMatch).qualification,'OFFICIAL');
    const originalResult=JSON.stringify(beforeGame.canonicalResult);
    const originalPoints=(await db.collection('leaguePointLedger').where('matchId','==',matchId).get()).size;
    // The real upload flow has already created source/result. A controlled
    // approved plan supplies the preexisting MAIN admission requirement;
    // it does not fabricate a winner, READY source, receipt or Game.
    const planId='controlled-occurrence-main-plan';
    await db.doc('events/'+eventId).update({approvedMatchPlanId:planId,matchPlanStatus:'APPROVED'});
    await db.doc('events/'+eventId+'/matchPlans/'+planId).set({
      status:'APPROVED',officialMatchIds:[matchId],matches:[{}]});
    await mr.update({sourceMatchPlanId:planId,matchNumber:1});
    const status=await readMyBattleOccurrence({actor,request:{battleId:matchId}});
    assert.equal(status.status,'PENDING');
    assert.deepEqual(status.gameIds,[gameId]);
    assert.equal(status.games[0].receiptUpperBoundAtMs,source.uploadedAt.toMillis(),
      'the normal AUTO READY receipt must be present in the authenticated getter');
    const upper=status.games[0].receiptUpperBoundAtMs;
    const window=[{gameId,notBeforeMs:upper-600000,notAfterMs:upper-120000}];
    const record={battleId:matchId,expectedSourceBinding:status.expectedSourceBinding,bounds:window};
    await assert.rejects(attestBattleOccurrence({actor,request:{...record,bounds:[
      {gameId,notBeforeMs:upper-600000,notAfterMs:upper+1000}]}}),
      e=>e.code==='invalid-argument','a post-receipt Game finish is impossible');
    assert.equal((await mr.collection('occurrence').doc('current').get()).exists,false);
    assert.equal((await attestBattleOccurrence({actor,request:record})).status,'PENDING');
    const otherActor={playerId:roster[1].playerId,authUid:roster[1].playerId,role:'PLAYER'};
    const opposite=await readMyBattleOccurrence({actor:otherActor,request:{battleId:matchId}});
    assert.deepEqual(opposite.opponentProposalBounds,window,
      'the other authenticated opponent can accept the exact first proposal');
    assert.equal(opposite.expectedSourceBinding,status.expectedSourceBinding);
    assert.equal((await attestBattleOccurrence({actor:otherActor,request:record})).status,'APPROVED');
    const historyEnv={...process.env,AOF_INT_V1_PRIVATE_READS:'source-v1',
      AOF_INT_V1_PRIVATE_HISTORY:'battle-v1'};
    const history=await collectMyCurrentBattleHistory({db,bucket,actor,
      request:{},env:historyEnv,includeScheduleOrder:true});
    const occurrence=history.occurrenceBattles.find(b=>b.battleId===matchId);
    assert.ok(occurrence);
    assert.ok(verifiedOccurrence(occurrence),
      'authenticated collector must bind the same current original+official Game to approved actual play');
    await history.revalidate();
    assert.equal(JSON.stringify((await gr.get()).data().canonicalResult),originalResult);
    assert.equal((await db.collection('leaguePointLedger').where('matchId','==',matchId).get()).size,originalPoints,
      'optional historical ordering never mutates existing official points');
  }
  // Actual retained original/ordinary upload and current canonical authority;
  // the AoF roster remains the existing controlled mapping. Do not seed a
  // synthetic winner or standings row to make this W–L witness pass.
  const competitionRecords=await readSeasonCompetitionRecords([await mr.get()]);
  if(expected==='ACCEPTED'){
    const originalWinners=players.filter(p=>p.winner===true).map(p=>matchId+'-p'+p.number);
    for(const p of roster)assert.deepEqual(competitionRecords.get(p.playerId),
      {wins:Number(originalWinners.includes(p.playerId)),losses:Number(!originalWinners.includes(p.playerId))});
  }else assert.equal(competitionRecords.size,0,'READY source alone cannot establish a canonical win/loss');
  const seasonCompetitionWitness={source:'GENUINE_ORIGINAL_RECORDING',leagueIdentity:'CONTROLLED_TEST_MAPPING',
    currentSourceReader:true,eligibleCanonicalBattles:expected==='ACCEPTED'?1:0,
    originalWinnerAgreement:expected==='ACCEPTED',pendingOfficialExcluded:expected!=='ACCEPTED'};
  const readBegan=performance.now();
  const detail=await readActiveNativeBattleDetail({db,bucket,actor,env:process.env,request:{matchId,gameId,mode:'list',replaySlot:players[0].number,group:'battles',pageSize:20}});
  const authenticatedBoundedReadMs=performance.now()-readBegan;
  assert.equal(detail.state,'READY');
  await assert.rejects(getStatisticsExperience.run({auth:{uid:'operator-unknown'},data:{matchId}}));
  const battleQueryBegan=performance.now();
  const battleDataset=await getStatisticsExperience.run({auth:{uid:actor.authUid},data:{matchId}});
  const authenticatedBattleStatisticsQueryMs=performance.now()-battleQueryBegan;
  assert.equal(battleDataset.games.length,1);
  assert.equal(battleDataset.games[0].sourceHash,sourceHash);
  assert.equal(battleDataset.games[0].revision,1);
  assert.equal(battleDataset.games[0].eligible,expected==='ACCEPTED');
  assert.deepEqual(battleDataset.games[0].players.map(p=>p.playerId).sort(),roster.map(p=>p.playerId).sort());
  // After a release with another way of measuring, the stored statistics are read from the file again, with every battle.
  const statisticsRef=gr.collection('replaySources').doc(sourceHash),published=(await statisticsRef.get()).data().experience;
  await statisticsRef.update({'experience.seasonShowcaseVersion':'EARLIER','experience.episodes':[]});
  assert.deepEqual(await getStatisticsExperience.run({auth:{uid:actor.authUid},data:{matchId}}),battleDataset);
  const refreshed=(await statisticsRef.get()).data().experience;
  for(const key of ['players','episodes','durationMs','bindingKey','seasonShowcaseVersion'])assert.deepEqual(refreshed[key],published[key],key);
  if(witnessMode){
    const witness=await diagnosticRenderWitness({receipt:response,dataset:battleDataset,
      expected:{matchId,gameId,sourceSha256:sourceHash,revision:response.replayStatisticsRevision},
      records:nativeHandlerTimings.records,workerLogPath:process.env.AOF_NATIVE_DIAGNOSTIC_WORKER_LOG,root:resolve('.')});
    const current=(await gr.get()).data();
    assert.ok(current.activeReplayStatisticsId===sourceHash&&current.replayStatisticsRevision===response.replayStatisticsRevision,'Current source changed during render witness');
    assert.ok(!witnessGuids.has(source.matchFacts.game.guid)&&!witnessActors.has(actor.authUid),'Witness requires independent recorded Games and authenticated actors');
    witnessGuids.add(source.matchFacts.game.guid);witnessActors.add(actor.authUid);witnessIntervals.push([began,began+uploadMs]);
    witnesses.push({...witness,currentSourceRevisionRechecked:true});
  }
  let dataset=await collectStatistics({matchId});assert.equal(dataset.games.length,1);assert.equal(dataset.games[0].eligible,expected==='ACCEPTED');
  // The records read the published file itself, so this proves the measuring step on a genuine recording.
  await competitiveRecordsChanged();await refreshCompetitiveRecords();
  const measured=(await db.doc(`honourFacts/${matchId}__${gameId}`).get()).data();
  assert.equal(measured?.facts?.players.length??0,expected==='ACCEPTED'?roster.length:0,measured?.reason);
  if(name==='6'&&expected==='ACCEPTED')assert.equal((await db.doc('leagueRecords/AR2_REC_APM').get()).data()?.holders.length,1);
  const retryBegan=performance.now();
  const retryRecords=[];retryRecords.records=[];
  const retry=await performanceContext.run(retryRecords,()=>uploadReplay.run(request));
  if(backgroundReceipt){
    assert.equal(retry.state,'READY');
    assert.equal(retry.uploadId,(await getRecordingUpload.run({auth:request.auth,data:{matchId}})).uploadId);
    assert.equal((await gr.get()).data().replayStatisticsRevision,1);
    assert.equal(retryRecords.records.length,0,'a reconciled receipt neither reparses nor reruns a publication');
  }else{
    assert.equal(retry.alreadyProcessed,true);
    assert.equal(retry.replayStatisticsRevision,1);
  }
  const idempotentRetryMs=performance.now()-retryBegan;
  let diagnosticTraceOffResponseEquivalent=null;
  if(diagnosticOn&&!backgroundReceipt){
    assert.match(retry.diagnosticTraceId,uuid);assert.notEqual(retry.diagnosticTraceId,response.diagnosticTraceId);
    const record=retryRecords.records.find(record=>record.diagnosticTraceId===retry.diagnosticTraceId);
    assert.equal(record?.workerInvoked,false);assert.deepEqual(record?.validationTimings,{});
    if(concurrency===1){
      const saved=process.env.AOF_REPLAY_UPLOAD_PERF_TRACE;
      try{delete process.env.AOF_REPLAY_UPLOAD_PERF_TRACE;const plain=await uploadReplay.run(request);
        const {diagnosticTraceId,...expected}=retry;assert.equal(plain.diagnosticTraceId,undefined);
        assert.equal(JSON.stringify(plain),JSON.stringify(expected));diagnosticTraceOffResponseEquivalent=true;
      }finally{if(saved===undefined)delete process.env.AOF_REPLAY_UPLOAD_PERF_TRACE;else process.env.AOF_REPLAY_UPLOAD_PERF_TRACE=saved;}
    }
  }else assert.equal(retry.diagnosticTraceId,undefined);
  assert.equal((await gr.collection('replaySources').get()).size,1);assert.equal((await gr.collection('nativeReplayPublications').get()).size,1);
  await resolveRecordingResult(matchId,gameId);assert.equal((await gr.get()).data().resultRevision,expected==='ACCEPTED'?1:undefined);
  if(name==='1'){
    const winning=players.find(p=>p.winner===true),winnerTeam=teams.indexOf(winning.team_id)+1;
    await assert.rejects(adminReviewRecordingResult.run({auth:{uid:actor.authUid},data:{matchId,gameId,sourceHash,outcome:{winnerTeam},reason:'Independent fixture outcome review',playedWithinWindow:true}}));
    // This genuine Game was played on Four Lakes, the Battle announced Arabia: only the named exception accepts it.
    const review={matchId,gameId,sourceHash,outcome:{winnerTeam},reason:'Independent fixture outcome review',playedWithinWindow:true};
    let refused;
    await assert.rejects(adminReviewRecordingResult.run({auth:{uid:'operator'},data:review}),error=>{refused=error.details;return error.code==='failed-precondition'&&refused?.code==='MAP_MISMATCH';});
    assert.deepEqual([refused.announcedMaps,refused.recordedMap],[['Arabia'],'Four Lakes']);assert.equal((await gr.get()).data().canonicalResult,undefined);
    await adminReviewRecordingResult.run({auth:{uid:'operator'},data:{...review,mapException:{announcedMaps:refused.announcedMaps,recordedMap:refused.recordedMap,otherReasons:refused.otherReasons}}});
    game=(await gr.get()).data();match=(await mr.get()).data();assert.equal(currentOfficialGameOutcome(game,match).qualification,'OFFICIAL');
    const reviewedRecords=await readSeasonCompetitionRecords([await mr.get()]);
    for(const p of roster)assert.deepEqual(reviewedRecords.get(p.playerId),
      {wins:Number(game.canonicalResult.winningPlayerIds.includes(p.playerId)),
        losses:Number(!game.canonicalResult.winningPlayerIds.includes(p.playerId))});
    assert.equal((await collectStatistics({matchId})).games[0].eligible,true);
    assert.equal((await uploadReplay.run(request)).replayStatisticsRevision,1);
  }
  assert.equal(candidate.ordinaryUploadVersion,'AOF_NATIVE_PLAYER_UPLOAD_V1');
  const jobs=await gr.collection('nativeReplayValidationJobs').get();
  const validationTimings=jobs.docs.find(d=>d.data().candidateId===source.nativeValidationCandidateId)?.data().timings;
  reports.push({fixture:name,sourceSha256:sourceHash,inputBytes:original.length,processorRevision:source.processorRevision,
    expectedOutcome:expected,ready:true,retentionVerified:true,independentOutcomeVerified:townbell,boundedReader:true,
    pendingExclusion:true,retryIdempotent:true,serverReceivedToReadyAndResolutionMs:uploadMs,
    recordingNameRecovery,seasonCompetitionWitness,
    authenticatedBoundedReadMs,authenticatedBattleStatisticsQueryMs,idempotentRetryMs,validationTimings:validationTimings??null,nativeHandlerTimings,
    diagnosticTraceOffResponseEquivalent,
    ordinaryRequestAttempts:attempts.map(r=>r.status==='fulfilled'?{state:r.value.state,alreadyProcessed:r.value.alreadyProcessed}:
      {state:'REJECTED',code:r.reason?.code??null})});
  if(!witnessMode)console.log(JSON.stringify(reports.at(-1)));
}
for(let offset=0;offset<cases.length;offset+=concurrency)await Promise.all(cases.slice(offset,offset+concurrency).map(runCase));
if(witnessMode){
  assert.equal(witnesses.length,2);assert.equal(new Set(witnesses.map(row=>row.diagnosticTraceId)).size,2);
  const concurrentHandlerOverlap=concurrency===2&&Math.max(...witnessIntervals.map(row=>row[0]))<Math.min(...witnessIntervals.map(row=>row[1]));
  if(concurrency===2)assert.ok(concurrentHandlerOverlap,'Independent handler attempts did not overlap');
  await writeFile(resolve(out,'diagnostic-render-witness.json'),JSON.stringify({contract:'AOF_UPLOAD_DIAGNOSTIC_RENDER_WITNESS_1',
    demoOnly:true,distinctRecordedGuids:witnessGuids.size===2,distinctAuthenticatedActors:witnessActors.size===2,
    distinctAttemptTraceIds:true,concurrentHandlerOverlap,witnesses},null,2)+'\n');
}
// Fault injection reuses the verified real package; it never changes source facts.
const faultMeasurements=[];
async function rejectFault(name,run,expected){
  const started=performance.now();let code=null;
  await assert.rejects(async()=>{try{return await run();}catch(error){code=error.code??null;throw error;}},expected);
  faultMeasurements.push({fault:name,elapsedMs:performance.now()-started,code,injectedOrControlled:true,
    boundary:'Local service rejection; not a real worker/network timeout.'});
}
async function faultInput(name){
  const matchId='fault-'+name,gameId='g1',mr=db.doc('matches/'+matchId),gr=mr.collection('games').doc(gameId);
  await mr.set(first.match);await gr.set(first.game);
  process.env.AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST=matchId+'/'+gameId;
  return {db,bucket,matchId,gameId,actor:first.actor,bytes:first.original,fileName:'fixture.aoe2record',receivedAt:Date.now(),ordinary:true,
    worker:async()=>first.worker,resolveMapping:async()=>first.mapping,gr};
}
let fault=await faultInput('worker-failure');
await rejectFault('worker-failure',()=>validateNativeRecording({...fault,worker:async()=>{throw Error('injected worker failure');}}));
assert.equal((await fault.gr.collection('replaySources').get()).size,0);
assert.equal((await fault.gr.collection('nativeReplayValidationJobs').get()).docs[0].data().state,'FAILED');
const [retained]=await bucket.file(`native-replay-evidence/${fault.matchId}/g1/${first.sourceHash}/source.aoe2record.gz`).download();
assert.equal(digest(gunzipSync(retained)),first.sourceHash);
const recovered=await validateNativeRecording(fault);assert.equal(recovered.state,'VALIDATED_NOT_READY');
await rejectFault('cross-game-guid-claim',()=>publishNativePlayerRecording({...fault,sourceHash:first.sourceHash,candidateId:recovered.candidateId,env:process.env}),/already claimed/);
assert.equal((await fault.gr.collection('replaySources').get()).size,0);
fault=await faultInput('stale-authority');
await rejectFault('stale-authority',()=>validateNativeRecording({...fault,worker:async()=>{await fault.gr.update({activeResultDisputeId:'opened-during-worker'});return first.worker;}}));
assert.equal((await fault.gr.collection('nativeReplayValidations').get()).size,0);
fault=await faultInput('corrupt-artifact');
await rejectFault('corrupt-artifact',()=>validateNativeRecording({...fault,worker:async()=>({...first.worker,statistics:{...first.worker.statistics,sha256:'0'.repeat(64)}})}));
assert.equal((await fault.gr.collection('nativeReplayValidations').get()).size,0);
await writeFile(resolve(out,'report.json'),JSON.stringify({environment:'local Firestore/Storage emulators; real uploadReplay.run and authenticated native worker; no external callable HTTP/browser',
  independentUserConcurrency:concurrency,
  workload:concurrency===2?'Two independent authenticated uploads; existing read-model/reward audits may overlap the other upload.':'Serial formats; separate duplicate-request race control on 1v1.',
  fixtures:reports,faultMeasurements,faults:{concurrentOrdinaryRequests:concurrency===1,workerFailureRetainsOriginal:true,failedJobRetries:true,crossGameGuidConflict:true,staleAuthority:true,corruptArtifact:true}},null,2)+'\n');

// Stored pages over these genuine results answer like a fresh calculation. They stay for the fresh start below.
{
  const pages=async()=>{const found={};
    for(const [kind,rows] of [['season',await db.collection('seasons').get()],['statistics',await db.collection('seasons').get()],['player',await db.collection('players').get()],
        ['event',await db.collection('events').get()],['battle',await db.collection('matches').get()]])
      for(const {id} of rows.docs)found[kind+'_'+id]=await readPage(kind,id,{...(kind==='player'?{owner:id}:{}),veiled:true,parts:true});
    return JSON.parse(JSON.stringify(found));};
  const live=await pages();
  process.env.AOF_DEPLOY_GIT_SHA='a'.repeat(40);
  await pages();const stored=await pages();
  assert.deepEqual(stored,live);assert.equal((await db.collection('pages').get()).size,Object.values(live).filter(Boolean).length,'nothing is kept for a Battle without a recording');
  assert.ok(Object.values(live).some(page=>page?.shared.rows?.some(row=>row.wins>0)));
  assert.ok(Object.values(live).some(page=>Object.values(page?.parts??{}).some(games=>games.some(game=>game.episodes.length>0))),'genuine statistics');
  delete process.env.AOF_DEPLOY_GIT_SHA;
}

// The fresh start of EU staging, over everything this suite stored: the same original recording then counts again.
if(concurrency===1&&!witnessMode){
  const files=async()=>(await bucket.getFiles())[0].map(file=>[file.name,String(file.metadata.generation)]).sort();
  const stored=await files(),league=await readLeague(db);
  assert.deepEqual([league.unknown,league.problems],[[],[]],'every collection of a genuine upload is known');
  assert.ok(league.kinds.some(([kind])=>kind==='recordingGameClaims'));
  const list=makeList(db,league),exportUri='gs://demo/fresh';
  const operations=async()=>[{done:true,metadata:{'@type':'google.firestore.admin.v1.ExportDocumentsMetadata',operationState:'SUCCESSFUL',outputUriPrefix:exportUri,
    startTime:new Date(Date.now()+1000).toISOString()}}];
  assert.equal(exportProblem(await operations(),exportUri,list.createdAt),null);
  assert.equal(await freshStart(db,list,{approved:list.fingerprint,exportUri,operations}),'DONE');
  assert.deepEqual(await files(),stored,'no file in Storage changes');
  const auth={auth:{uid:'operator',token:{}}},now=Date.now();
  const {seasonId}=await adminCreateSeason.run({...auth,data:{requestId:'fresh-season',name:'New',startsAt:new Date(now-1000).toISOString(),endsAt:new Date(now+1e9).toISOString()}});
  await db.doc('leagueState/singleton').set({currentEmperorPlayerId:'operator'},{merge:true});
  await adminActivateSeason.run({...auth,data:{requestId:'fresh-opening',seasonId}});
  const matchId='fresh-battle',eventId='fresh-event',mr=db.doc('matches/'+matchId),gr=mr.collection('games').doc('g1'),roster=first.match.participants;
  await db.doc('events/'+eventId).set({status:'ACTIVE',seasonId,officialMatchIds:[matchId],warmupMatchIds:[]});
  for(const {playerId} of roster)await db.doc(`events/${eventId}/scoringSlots/MAIN_${playerId}`).set({matchId,playerId,seasonId,act:'MAIN'});
  await mr.create({...first.match,seasonId,eventId});
  await gr.create({...first.game,replayParticipantBindings:first.mapping.map(row=>({playerId:row.playerId,
    sourceNameNormalized:row.sourceName.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US')}))});
  process.env.AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST=matchId+'/g1';
  const again=await uploadReplay.run({auth:{uid:first.actor.authUid},data:{matchId,gameId:'g1',fileName:'again.aoe2record',replayBase64:first.original.toString('base64'),processingMode:'AUTO'}});
  assert.equal(again.state,'READY');assert.equal(again.outcomeResolution.state,'ACCEPTED');
  const original=(await gr.collection('replaySources').doc(first.sourceHash).get()).data().originalRecording;
  assert.ok(original.path.includes('/'+matchId+'/')&&!stored.some(([name])=>name===original.path),'the new Battle has its own copy');
  const kept=new Set((await files()).map(row=>row.join()));assert.ok(stored.every(row=>kept.has(row.join())),'and every earlier file is still there');
  await processMatchRewards({matchId,requestId:'fresh-rewards'},SYSTEM_RESULT_PROCESSING_ACTOR);
  for(const {playerId} of roster)assert.ok((await db.doc('players/'+playerId).get()).data().goldBalance>0);
  await refreshCompetitiveRecords();
  assert.equal((await db.doc(`honourFacts/${matchId}__g1`).get()).data().facts.players.length,roster.length);
  assert.equal((await db.doc('leagueRecords/AR2_REC_APM').get()).data().holders.length,1);
  console.log(JSON.stringify({freshStart:true,documents:list.items.length,sameOriginalCountsAgain:true}));
}
await db.terminate();

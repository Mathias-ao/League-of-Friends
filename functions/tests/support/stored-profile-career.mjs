/** A controlled League career in the Firestore and Storage emulators for the stored-profile checks. Without packages
 * every recording is a clone of the synthetic publication fixture. With a folder of worker packages the statistics
 * and events are genuine; a career longer than the folder repeats them under new identities, which are not genuine. */
import {readFileSync,readdirSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {Timestamp} from 'firebase-admin/firestore';
import {fixture} from './native-ready-fixture.mjs';
import {EU_TEST_D2,EU_TEST_R_V1,euEnv,installAuthority} from './eu-test-authority-fixture.mjs';
import {bindingDigest,digest} from '../../lib/engines/nativeRecordingIntegration.js';
import {statisticsBindingKey} from '../../lib/engines/statisticsExperience.js';
import {loadEventEconomyBalance} from '../../lib/engines/eventEconomyBalance.js';
import {LIVING_HISTORY_BALANCE,LIVING_HISTORY_BALANCE_DIGEST} from '../../lib/engines/personalityV1/livingHistoryConfig.js';
import {AUTOMATIC_PROGRESSION_SHA256} from '../../lib/integration/automaticProgressionAuthority.js';
import {declare,publishEvidence} from '../../lib/services/evidenceWriter.js';
import {readCurrentBattleOccurrenceInputs} from '../../lib/commands/results/battleOccurrence.js';
import {BATTLE_OCCURRENCE_VERSION,occurrenceSourceBinding} from '../../lib/integration/battleOccurrence.js';
import {reckoningDocument} from '../../lib/services/reckoningAuthority.js';

const read=file=>JSON.parse(readFileSync(new URL('../fixtures/'+file,import.meta.url)));
const at=ms=>Timestamp.fromMillis(ms);
const plain=v=>Array.isArray(v)?v.map(plain):v&&typeof v==='object'?
  typeof v.toMillis==='function'?at(v.toMillis()):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,plain(x)])):v;

export const env=euEnv({AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',
  AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',AOF_LIVING_HISTORY_PERSONALITY:'v1',
  AOF_EU_AUTOMATIC_PROGRESSION_SHA256:AUTOMATIC_PROGRESSION_SHA256,AOF_BATTLE_OCCURRENCE_V1:'source-v1',
  AOF_RECKONING_V1:'enabled',AOF_FIRST_INSCRIPTION_V1:'enabled',AOF_NATIVE_REPLAY_PROCESSOR_REVISION:process.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION});
const processor=env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION;

/** The worker's answer for a recording without any directed episode, bound to the exact requested source. */
export const noEpisodes=payload=>noEpisodesFrom(processor,payload);
export async function noEpisodesFrom(grader,{snapshot:s,statisticsArtifact}){
  const {source}=JSON.parse(gunzipSync(Buffer.from(statisticsArtifact.base64,'base64')));
  const {legacy,producer}=read('int-c2a-synthetic.json').output,admission=read('int-c2b-admission-synthetic.json');
  const gameScope={battleId:s.battleId,gameId:s.gameId,gameGuid:s.gameGuid,authorityRevision:s.authorityRevision};
  const sourceRevision=Object.fromEntries(['replaySha256','recordedEventsSha256','recordedEventsVersion','parserVersion'].map(k=>[k,source[k]]));
  Object.assign(legacy,{processorRevision:grader,authorityRevision:s.authorityRevision,sourceHash:s.sourceHash,grades:[],inferences:[],effects:[]});
  Object.assign(producer,{gameScope,sourceRevision,candidateEpisodeGroups:[]});
  producer.projectionRevision=bindingDigest([producer.version,gameScope,sourceRevision,producer.sourceContextRevision,
    producer.sourceMeasurementsRevision,[],producer.neutralPlacementContexts,producer.neutralTributeRequestContexts,producer.mode]);
  Object.assign(admission,{gameScope,sourceRevision,episodes:[],sourceAdmittedCount:0,producerProjectionRevision:producer.projectionRevision});
  admission.projectionRevision=bindingDigest([admission.version,admission.policy,admission.producerProjectionRevision,[]]);
  return {version:'AOF_SOCIAL_E2E_WORKER_1',inputModel:'AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL',admission,gradeWitnesses:[],
    compatibility:{version:'AOF_INT_C2A_WORKER_PREVIEW_1',legacy,producer,priorContexts:[],sourceWitnesses:[]}};
}

const played=index=>1_800_000_000+index*1_000_000;
const f=fixture();await f.run();
const template={source:plain(f.rows.get(f.sourcePath)),game:plain(f.rows.get('matches/m/games/g'))};
const syntheticStatistics=JSON.parse(gunzipSync(f.objects.get(template.source.statistics.path)));

function recordings(directory){
  if(!directory)return null;
  return readdirSync(directory).filter(name=>/^\d+$/.test(name)).sort((a,b)=>a-b).map(name=>({name,
    statistics:readFileSync(directory+'/'+name+'/statistics.direct.json.gz'),events:readFileSync(directory+'/'+name+'/events.jsonl.gz')}));
}

/** Battle 0 and 1 are accepted Warmup challenges in two Events, Battle 2 is a revealed final FFA Reckoning and
 * the last Battle was played without a recording. The rest are Main Battles. */
export async function seedCareer({db,bucket,size,packages=null,only=null}){
  for(const name of ['matches','events','recordingGameClaims','gameEvidence','declarationEvidence','battleReckonings','finishedProfiles'])
    await db.recursiveDelete(db.collection(name));
  const balance=loadEventEconomyBalance(),corpus=recordings(packages)?.filter(r=>!only||only.includes(r.name));
  const bulk=db.bulkWriter(),set=(path,data)=>{bulk.set(db.doc(path),data);},players=new Set(),events={e1:[[],[]],e2:[[],[]]},declared=[];
  for(let index=0;index<size;index++){
    const recording=corpus?.[index%corpus.length],genuine=!!recording&&index<corpus.length;
    let bytes=recording?.statistics,statistics=recording?JSON.parse(gunzipSync(bytes)):structuredClone(syntheticStatistics);
    const matchId='m'+String(index).padStart(5,'0'),reckoning=!recording&&index===2,challenge=index<2&&statistics.participants.length===2;
    if(reckoning){
      const slots=[1,2,3,4],row=statistics.sharedEpisodeDelivery.playerRefs[0],fact=statistics.matchFacts.players[0];
      statistics.participants=slots.map(n=>({...statistics.participants[0],playerId:n,replaySlot:n}));
      statistics.matchFacts.players=slots.map(n=>({...fact,playerId:n,replaySlot:n}));
      statistics.sharedEpisodeDelivery.playerRefs=slots.map(n=>({...structuredClone(row),playerId:n,replaySlot:n}));
    }
    const sourceHash=genuine?statistics.source.replaySha256:digest('stored profile original '+index);
    const guid=genuine?statistics.matchFacts.game.guid:'stored-profile-guid-'+index;
    if(!genuine){
      statistics.source.replaySha256=statistics.matchFacts.source.replaySha256=statistics.pairSocialEvidence.gameScope.replaySha256=sourceHash;
      statistics.matchFacts.game.guid=guid;bytes=null;
    }
    const text=bytes?gunzipSync(bytes):Buffer.from(JSON.stringify(statistics)),stored=bytes??gzipSync(text,{level:1});
    const eventBytes=recording?.events??f.objects.get(template.source.recordedEvents.path);
    const mapping=statistics.participants.map(p=>({playerId:'p'+p.replaySlot,replaySlot:p.replaySlot,sourceName:'Player '+p.replaySlot}));
    const owner=mapping.some(p=>p.playerId==='p1')?null:mapping[0];if(owner)owner.playerId='p1';
    const lobby=[...new Set(statistics.matchFacts.players.map(p=>p.lobbyTeamIdRaw))];
    const format=mapping.length===2?'ONE_V_ONE':lobby.length===2?{4:'TWO_V_TWO',6:'THREE_V_THREE',8:'FOUR_V_FOUR'}[mapping.length]:'FFA';
    const roster=mapping.map(p=>({playerId:p.playerId,team:format==='FFA'?null:format==='ONE_V_ONE'?p===mapping[0]?1:2:
      lobby.indexOf(statistics.matchFacts.players.find(row=>row.replaySlot===p.replaySlot).lobbyTeamIdRaw)+1}));
    for(const p of roster)players.add(p.playerId);
    const prefix='native-replay-evidence/'+matchId+'/g/'+sourceHash+'/'+template.source.artifactRevision;
    const save=async(path,data)=>{const file=bucket.file(path);await file.save(data,{resumable:false});return String((await file.getMetadata())[0].generation);};
    const [generation,eventGeneration]=await Promise.all([save(prefix+'/statistics.direct.json.gz',stored),save(prefix+'/events.jsonl.gz',eventBytes)]);
    const eventText=recording?gunzipSync(eventBytes):eventBytes;
    const source={...structuredClone({...template.source,uploadedAt:null,publication:null}),publication:template.source.publication,
      matchId,gameId:'g',sourceHash,matchFacts:statistics.matchFacts,playerMapping:mapping,processorRevision:processor,
      uploadedAt:at(2_000_000_000+index*1000),ordinaryUploadVersion:'AOF_NATIVE_PLAYER_UPLOAD_V1',replayStatisticsRevision:1,layer2Revision:1,
      extraction:{revision:statistics.source.extractionRunId}};
    source.originalRecording={...source.originalRecording,path:'native-replay-evidence/'+matchId+'/g/'+sourceHash+'/source.aoe2record',sha256:sourceHash};
    source.recordedEvents={...source.recordedEvents,path:prefix+'/events.jsonl.gz',generation:eventGeneration,sha256:digest(eventBytes),
      bytes:eventBytes.length,uncompressedBytes:eventText.length,uncompressedSha256:digest(eventText)};
    source.statistics={...source.statistics,path:prefix+'/statistics.direct.json.gz',generation,sha256:digest(stored),bytes:stored.length,
      uncompressedSha256:digest(text),uncompressedBytes:text.length};
    const canonicalResult={source:'PLAYER_CONFIRMED',type:'PLAYER_WIN',revision:1,winningPlayerIds:['p1'],
      losingPlayerIds:roster.filter(p=>p.playerId!=='p1').map(p=>p.playerId)};
    const winners=format==='FFA'||format==='ONE_V_ONE'?['p1']:roster.filter(p=>p.team===roster.find(q=>q.playerId==='p1').team).map(p=>p.playerId);
    Object.assign(canonicalResult,{winningPlayerIds:winners,losingPlayerIds:roster.map(p=>p.playerId).filter(id=>!winners.includes(id))});
    if(winners.length>1)canonicalResult.type='TEAM_WIN',canonicalResult.winnerTeam=roster.find(p=>p.playerId==='p1').team;
    const game={...template.game,gameNumber:1,players:roster,canonicalResult,activeReplayStatisticsId:sourceHash,
      replayStatisticsState:'READY',replayStatisticsRevision:1};
    source.experience={...source.experience,bindingKey:statisticsBindingKey({sourceHash,roster,mapping,opponents:[]})};
    const eventId=index===1?'e2':'e1';events[eventId][challenge?1:0].push(matchId);
    const match={status:'COMPLETED',format,opponentKind:'HUMAN',eventId,seasonId:'s',firstCompletedAt:at(1_900_000_000+index*1000),
      participants:roster,participantIds:roster.map(p=>p.playerId),seriesRule:{maxGames:1,gamesRequiredToWin:1},
      scoringSnapshot:{rules:{act:challenge?'WARMUP':'MAIN'}},canonicalResult:{...canonicalResult,sourceGameId:'g'},
      context:{affectsSeasonStats:true,affectsLifetimeStats:true}};
    if(!challenge)Object.assign(match,{sourceMatchPlanId:'plan',matchNumber:events[eventId][0].length});
    if(challenge){
      const [guest]=roster.filter(p=>p.playerId!=='p1'),ids=roster.map(p=>p.playerId),created=played(index)-500_000;
      match.warmupChallenge={challengeId:'choice',chooserPlayerId:'p1'};
      declared.push(['roundTable','events/'+eventId+'/warmupChallenges/choice',{modelVersion:'AOF_PLAYER_WARMUPS_V1',status:'ACCEPTED',matchId,
        participantIds:ids,acceptedPlayerIds:ids,challengerPlayerId:'p1',guestPlayerId:guest.playerId,option:{format},
        createdAt:at(created),acceptedAtByPlayer:Object.fromEntries(ids.map((id,i)=>[id,at(created+i*100)])),resolvedAt:at(created+200)}]);
    }
    if(reckoning){
      match.eventEconomyTerms={kind:'MAIN_BATTLE',policyFingerprint:balance.fingerprint,
        agreement:{matchId,eventId,format,balance,digest:'a'.repeat(64)}};
      declared.push(['reckoning',reckoningDocument(matchId,match,match.participantIds).path,{matchId,eventId,pendingRevealAt:null,revealedAt:at(1_950_000_000),
        sealed:[{playerId:'p2',testimony:{kind:'ELIMINATED_BY',eliminatorPlayerId:'p1'},sealedAt:at(1_940_000_000)}]}]);
    }
    const base='matches/'+matchId;
    if(!recording&&index===size-1&&size>3){
      // Against someone else, so that its missing evidence leaves the pair above measurable.
      for(const row of [...roster,...mapping])if(row.playerId==='p2')row.playerId='p5';
      players.add('p5');match.participantIds=['p1','p5'];
      canonicalResult.losingPlayerIds=match.canonicalResult.losingPlayerIds=['p5'];
      Object.assign(game,{activeReplayStatisticsId:null,replayStatisticsState:'UNAVAILABLE',replayStatisticsRevision:0});
      set(base,match);set(base+'/games/g',game);continue;
    }
    set(base,match);set(base+'/games/g',game);set(base+'/games/g/replaySources/'+sourceHash,source);
    set('recordingGameClaims/'+Buffer.from(guid).toString('hex'),{matchId,gameId:'g',sourceHash});
    publishEvidence(bulk,db,source,statistics.coverage??{},processor);
  }
  for(const id of [...players,'p1','p2'])set('players/'+id,{membershipStatus:'ACTIVE'});
  for(const id of ['p1','p2'])set('authLinks/uid-'+id,{playerId:id});
  for(const [id,[main,warmup]] of Object.entries(events))set('events/'+id,{status:'ACTIVE',seasonId:'s',startsAt:at(1_700_000_000),
    officialMatchIds:main,warmupMatchIds:warmup,eventEconomyBalance:balance,approvedMatchPlanId:'plan',matchPlanStatus:'APPROVED'});
  for(const [id,[main]] of Object.entries(events))set('events/'+id+'/matchPlans/plan',{status:'APPROVED',officialMatchIds:main,matches:main.map(()=>({}))});
  set('seasons/s',{status:'ACTIVE'});
  // Another pair's Battle: the league read lists it, but it is nobody's history here.
  set('matches/z-unrelated',{status:'ACTIVE',format:'ONE_V_ONE',seasonId:'other',eventId:'other',participants:[{playerId:'x1'},{playerId:'x2'}]});
  const authority=new Map();
  for(const resource of [EU_TEST_D2,EU_TEST_R_V1])installAuthority(authority,resource,env);
  for(const [path,row] of authority)set(path,row);
  set('privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1',{version:'AOF_LIVING_HISTORY_RUNTIME_V1',project:env.GCLOUD_PROJECT,
    status:'APPROVED',authorizationRef:'controlled-emulator-record',revision:1,configuration:LIVING_HISTORY_BALANCE,
    configurationDigest:LIVING_HISTORY_BALANCE_DIGEST});
  await bulk.close();
  // Reviewed play windows give the challenges and the Reckoning a real order.
  for(let index=0;index<Math.min(size,3)&&!recordings(packages);index++){
    const battleId='m'+String(index).padStart(5,'0'),battle=await db.runTransaction(tx=>readCurrentBattleOccurrenceInputs(tx,battleId));
    declared.push(['occurrence','matches/'+battleId+'/occurrence/current',{version:BATTLE_OCCURRENCE_VERSION,status:'APPROVED',battleId,
      sourceBinding:occurrenceSourceBinding(battle),revision:1,bounds:[{gameId:'g',notBeforeMs:played(index),notAfterMs:played(index)+1000}],
      proof:{kind:'ADMIN_REVIEWED'},precedes:[]}]);
  }
  await db.runTransaction(async tx=>{for(const [kind,path,row] of declared)declare(tx,db,kind,null,undefined,'FIXTURE').create(db.doc(path),row);});
  // The Streak predicate reads its approved Season's whole cohort.
  Object.assign(process.env,{AOF_EVENT_STREAK_PROJECT:process.env.GCLOUD_PROJECT,AOF_EVENT_STREAK_SEASONS:'s',
    AOF_EVENT_STREAK_AUTHORIZED_POLICIES:JSON.stringify({s:[balance.fingerprint]})});
  return {distinct:!corpus||size<=corpus.length};
}

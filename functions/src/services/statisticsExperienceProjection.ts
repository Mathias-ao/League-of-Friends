import {isNativeEvidence,qualifyReplay,readEvidence,readLegacyArtifact} from './evidenceReader.js';
import {publicPlayer} from '../queries/querySupport.js';
import {getStorage} from 'firebase-admin/storage';
import {type Transaction,type DocumentReference,type Query} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {currentOfficialGameOutcome} from "../engines/recordingMatchFacts.js";
import {EXPERIENCE_VERSION,statisticsBindingKey,projectStatistics,type GameStatistics,type ProjectionMetadata,type StatisticsScope,type StatisticsDataset} from '../engines/statisticsExperience.js';
import {SEASON_SHOWCASE_VERSION,augmentSeasonShowcase} from '../engines/seasonShowcaseProjection.js';
import {selectBattleShowcase} from '../engines/eventRoundoffShowcase.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import {nativeStatisticsExperienceInput} from '../engines/nativeStatisticsReadAdapter.js';
import {battleGameManifest as statisticsGameManifest} from '../engines/battleGameManifest.js';
import {playedMap} from '../engines/playedMap.js';
import {playedCivilizations} from '../engines/playedCivilization.js';
import {collectReckoningStatistics} from './reckoningAuthority.js';
export {battleGameManifest as statisticsGameManifest} from '../engines/battleGameManifest.js';

const stable=(value:any):any=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
export function statisticsMetadata(matchId:string,gameId:string,match:any,game:any,source:any):ProjectionMetadata {
  const disputed=!!game.activeResultDisputeId||!!match.activeResultDisputeId||game.status==='DISPUTED'||match.status==='DISPUTED';
  const accepted=match.opponentKind==='AI'?match.aiParticipation?.state==='ADMIN_VERIFIED'&&match.aiParticipation.sourceHash===source.sourceHash&&game.activeReplayStatisticsId===source.sourceHash:!!game.canonicalResult&&(!(game.recordingResultBinding||game.canonicalResult.source==='RECORDING_VERIFIED')||currentOfficialGameOutcome(game,match).qualification==='OFFICIAL');
  const eligible=!disputed&&game.status==='COMPLETED'&&accepted&&!['CANCELLED','VOID','PROPOSED'].includes(match.status);
  const iso=game.completedAt??match.completedAt??match.firstCompletedAt;
  const orderAtMs=typeof iso?.toMillis==='function'?iso.toMillis():typeof iso==='string'?Date.parse(iso):0;
  const config=game.gameConfigSnapshot??match.gameConfigSnapshot??{};
  // Games are compared under the map they were played on, whichever maps were announced. A Game whose recording proves no
  // map stands alone.
  const map=playedMap(config,source.matchFacts);
  const comparisonConfig=map.name!==null?{...config,maps:{pool:[map.name]}}:{...config,maps:{pool:[]},recordScope:matchId+'/'+gameId};
  return {matchId,gameId,seasonId:match.seasonId??null,eventId:match.eventId??null,format:match.opponentKind==='AI'?'AI_WARMUP':match.format??'UNKNOWN',
    contextKey:[match.opponentKind==='AI'?'AI_WARMUP':match.format??'UNKNOWN',JSON.stringify(stable(comparisonConfig))].join(' · '),
    orderAtMs:Number.isFinite(orderAtMs)?orderAtMs:0,revision:Number(game.replayStatisticsRevision??1),sourceHash:source.sourceHash??'',
    eligible,exclusionReason:eligible?null:disputed?'Result disputed':'Official Game result pending',
    playedMap:{name:map.name,announced:map.expected,kind:map.kind},
    winnerPlayerIds:eligible&&Array.isArray(game.canonicalResult?.winningPlayerIds)?game.canonicalResult.winningPlayerIds:null,
    act:match.scoringSnapshot?.rules?.act??null,affectsSeason:match.context?.affectsSeasonStats!==false,affectsLifetime:match.context?.affectsLifetimeStats!==false,
    roster:(game.players??[]).map((p:any)=>({...p,steamName:source.playerMapping?.find((m:any)=>m.playerId===p.playerId)?.sourceName??p.playerId})),mapping:source.playerMapping??[],opponents:source.opponentMapping??[]};
}

/** Storage trouble is worth another attempt. A file that is gone or broken is not, and leaves only its Game out. */
export const unreadable=(error:unknown)=>{
  const code=(error as {code?:unknown})?.code;
  return code===undefined||code===404||code==='data-loss';
};
async function hydrateProjection(matchId:string,gameId:string,match:any,game:any,sourceRef:DocumentReference,source:any):Promise<void>{
  const metadata=statisticsMetadata(matchId,gameId,match,game,source);
  if(source.experience?.version===EXPERIENCE_VERSION&&source.experience?.seasonShowcaseVersion===SEASON_SHOWCASE_VERSION&&source.experience?.bindingKey===statisticsBindingKey(metadata))return;
  if(!source.statistics?.path||!source.statistics?.sha256)return;
  const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  const bucket=process.env.REPLAY_BUCKET||`${project}.appspot.com`;
  const file=await readLegacyArtifact(getStorage().bucket(bucket),source.statistics,false,
    ()=>new HttpsError('data-loss','Stored statistics failed integrity verification or JSON decoding.'));
  // The same view of the file as its publication, with every battle in it.
  const raw=isNativeEvidence(source)?nativeStatisticsExperienceInput(file):file;
  const experience=augmentSeasonShowcase(raw,projectStatistics(raw,metadata),metadata);
  // Immutable source revision: backfill presentation only, never promote another replay.
  await sourceRef.update({experience});
}

/** Reads active pointers every time; cached totals are never trusted for public claims. */
export async function collectStatistics(scope:StatisticsScope={},transaction?:Transaction,hydrate=false):Promise<StatisticsDataset&{outdatedGames?:number}>{
  const read=(ref:DocumentReference|Query):Promise<any>=>transaction?transaction.get(ref as DocumentReference):ref.get();
  let query:Query=db.collection('matches');
  if(scope.seasonId)query=query.where('seasonId','==',scope.seasonId);
  else if(scope.eventId)query=query.where('eventId','==',scope.eventId);
  const snapshots=scope.matchId?[await read(db.collection('matches').doc(scope.matchId))]:(await read(query)).docs;
  const queries:{ref:Query;ids:string}[]=[];
  const queryIds=(docs:any[])=>JSON.stringify(docs.map(doc=>doc.id).sort());
  if(!transaction&&!scope.matchId)queries.push({ref:query,ids:queryIds(snapshots)});
  const identities=await read(db.collection('players'));
  const names=new Map<string,string>(identities.docs.map((p:any)=>[p.id,publicPlayer(p.id,p.data()).steamName]));
  const games:GameStatistics[]=[];let unavailableGames=0,outdatedGames=0;
  const checkpoints:{ref:DocumentReference;token:string;kind:string}[]=[];
  const token=(value:any,kind:string)=>JSON.stringify(stable(kind==='match'?{status:value?.status,opponentKind:value?.opponentKind,aiParticipation:value?.aiParticipation,context:value?.context,format:value?.format,seasonId:value?.seasonId,eventId:value?.eventId,completedAt:value?.completedAt,firstCompletedAt:value?.firstCompletedAt,dispute:value?.activeResultDisputeId,config:value?.gameConfigSnapshot,seriesRule:value?.seriesRule,result:value?.canonicalResult,participants:value?.participants}:kind==='game'?{status:value?.status,result:value?.canonicalResult,players:value?.players,source:value?.activeReplayStatisticsId,revision:value?.replayStatisticsRevision,dispute:value?.activeResultDisputeId,config:value?.gameConfigSnapshot,completedAt:value?.completedAt,gameNumber:value?.gameNumber,resolutionReason:value?.resolutionReason,recordingResultBinding:value?.recordingResultBinding,statisticsState:value?.replayStatisticsState}:{state:value?.state,hash:value?.sourceHash,statistics:value?.statistics,mapping:value?.playerMapping,opponents:value?.opponentMapping,nativePublication:value?.nativePublicationVersion,ordinaryUpload:value?.ordinaryUploadVersion,sourceRevision:value?.replayStatisticsRevision,processorRevision:value?.processorRevision,validationId:value?.nativeValidationCandidateId,artifactRevision:value?.artifactRevision,originalRecording:value?.originalRecording,recordedEvents:value?.recordedEvents,extraction:value?.extraction}));
  const checkpoint=(ref:DocumentReference,value:any,kind:string)=>{if(!transaction)checkpoints.push({ref,token:token(value,kind),kind});};
  const readBattle=async(matchSnapshot:any):Promise<GameStatistics[]>=>{
    const games:GameStatistics[]=[];
    if(!matchSnapshot.exists)return games;
    const match=matchSnapshot.data();checkpoint(matchSnapshot.ref,match,'match');
    if(match.status==='PROPOSED')return games;
    if(scope.seasonId&&match.seasonId!==scope.seasonId||scope.eventId&&match.eventId!==scope.eventId)return games;
    const gameQuery=matchSnapshot.ref.collection('games'),gameSnapshots=await read(gameQuery);
    if(!transaction)queries.push({ref:gameQuery,ids:queryIds(gameSnapshots.docs)});
    const manifest=statisticsGameManifest(match,gameSnapshots.docs.map((snapshot:any)=>({...snapshot.data(),gameId:snapshot.id})));
    for(const gameSnapshot of gameSnapshots.docs){
      const game=gameSnapshot.data(),sourceId=game.activeReplayStatisticsId;checkpoint(gameSnapshot.ref,game,'game');
      if(!sourceId){if(game.status==='COMPLETED')unavailableGames++;continue;}
      const evidence=await readEvidence(gameSnapshot.ref,sourceId,read);
      const {ref:sourceRef,snapshot}=evidence;
      let source=evidence.row;
      if(!snapshot.exists||source?.state!=='READY'){unavailableGames++;continue;}
      checkpoint(sourceRef,source,'source');
      const admission=qualifyReplay(matchSnapshot.id,gameSnapshot.id,match,game,sourceId,source,
        process.env.AOF_ACTIVE_NATIVE_PLAYER_READS==='1',true);
      if(admission.kind==='PENDING'){unavailableGames++;continue;}
      const nativeQualified=admission.kind==='NATIVE';
      const expectedBinding=statisticsBindingKey(statisticsMetadata(matchSnapshot.id,gameSnapshot.id,match,game,source));
      if(hydrate&&(source.experience?.version!==EXPERIENCE_VERSION||source.experience?.seasonShowcaseVersion!==SEASON_SHOWCASE_VERSION||source.experience?.bindingKey!==expectedBinding)){
        try{await hydrateProjection(matchSnapshot.id,gameSnapshot.id,match,game,sourceRef,source);}
        catch(error){
          if(!unreadable(error))throw error;
          console.error('A stored recording cannot be read, so its Game has no Statistics',matchSnapshot.id,gameSnapshot.id,error);
          unavailableGames++;continue;
        }
        source=(await readEvidence(gameSnapshot.ref,sourceId,read)).row;}
      if(source?.experience?.version!==EXPERIENCE_VERSION||source.experience?.seasonShowcaseVersion!==SEASON_SHOWCASE_VERSION||source.experience?.bindingKey!==expectedBinding){
        // Its file may still bring it up to date.
        if(source?.statistics?.path)outdatedGames++;
        unavailableGames++;continue;
      }
      const metadata=statisticsMetadata(matchSnapshot.id,gameSnapshot.id,match,game,source);
      const {mapping:_,roster,...base}=metadata;
      const experience=source.experience as GameStatistics;
      if(experience.players.length!==roster.length||experience.players.some(p=>!roster.some(r=>r.playerId===p.playerId))){unavailableGames++;continue;}
      // Keep outcome eligibility unchanged. Only the existing fully qualified
      // ordinary native pending-source path can admit measurements separately.
      // Always overwrite cached flags, including forged or stale true values.
      const pending=!!nativeQualified&&!base.eligible&&base.exclusionReason==='Official Game result pending'&&
        !game.canonicalResult&&['READY','AWAITING_CONFIRMATION'].includes(game.status);
      const otherMap=base.playedMap?.kind==='OTHER';
      const comparison=base.eligible?'SETTLED' as const:!pending?'EXCLUDED' as const:otherMap?'OTHER_MAP' as const:'AWAITING_REVIEW' as const;
      // The Battle itself always shows its own measurements. Beside other Games, a proven other map is no sample.
      const sourceMeasurementsEligible=pending&&(!!scope.matchId||!otherMap);
      // The civilizations played become known with the official result.
      const civilizations=base.eligible?playedCivilizations(source):new Map<string,string>();
      const measured:GameStatistics={...experience,...base,...manifest,sourceMeasurementsEligible,comparison,players:experience.players.map(p=>({...p,name:names.get(p.playerId)??p.playerId,team:roster.find(r=>r.playerId===p.playerId)?.team??null,civilization:civilizations.get(p.playerId)??roster.find(r=>r.playerId===p.playerId)?.civilization??null}))};
      // The cards are worked out here, because the website never receives the bars.
      if(scope.matchId)measured.commendations=selectBattleShowcase({game:measured,match:{...match,matchId:matchSnapshot.id,
        status:match.activeResultDisputeId?'DISPUTED':match.status,participants:roster},resultPending:!game.canonicalResult&&['READY','COMPLETED'].includes(game.status)},RECOGNITION);
      games.push(measured);
    }
    return games;
  };
  // Several Battles at a time, in their own order. One after another, a few Seasons would hold the reads for many seconds.
  for(let i=0;i<snapshots.length;i+=16)games.push(...(await Promise.all(snapshots.slice(i,i+16).map(readBattle))).flat());
  const reckoning=process.env.AOF_RECKONING_V1==='enabled'
    ? transaction ? await collectReckoningStatistics(snapshots,transaction,!!scope.seasonId)
      : await db.runTransaction(async tx=>collectReckoningStatistics(scope.matchId
        ? [await tx.get(db.collection('matches').doc(scope.matchId))]
        : (await tx.get(query)).docs,tx,!!scope.seasonId))
    : [];
  for(const c of checkpoints){const fresh=await c.ref.get();if(!fresh.exists||token(fresh.data(),c.kind)!==c.token)throw new HttpsError('aborted','Statistics inputs changed during loading; retry for a coherent revision.');}
  for(const q of queries){const fresh=await q.ref.get();if(queryIds(fresh.docs)!==q.ids)throw new HttpsError('aborted','Statistics scope changed during loading; retry for a coherent revision.');}
  return {version:EXPERIENCE_VERSION,games,unavailableGames,...(outdatedGames&&!hydrate?{outdatedGames}:{}),...(reckoning.length?{reckoning}:{})};
}

/** The 26 records, rebuilt as a whole from every official Game (14b §3). Each Game's measures are read from its stored
 * statistics once and kept in `honourFacts`, server only. A rebuild reads those, so new numbers read no recording. */
import {getStorage} from 'firebase-admin/storage';
import {Timestamp,type DocumentReference,type Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {COMPETITIVE_RECORDS_VERSION,buildCompetitiveRecords,winStreakRecord,type RecordGame,type RecordStanding} from '../engines/competitiveRecords.js';
import {HONOUR_FACTS_VERSION,projectHonourFacts,type HonourFacts} from '../engines/honourFacts.js';
import {nativeStatisticsExperienceInput} from '../engines/nativeStatisticsReadAdapter.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import type {GameStatistics} from '../engines/statisticsExperience.js';
import {qualifyReplay,readEvidence,readLegacyArtifact,readNativeArtifact} from './evidenceReader.js';
import {replaceProjection} from './projectionReplacement.js';
import {seasonClosed} from './seasonLock.js';
import {SEASON_SHOWCASE_VERSION} from '../engines/seasonShowcaseProjection.js';
import {collectStatistics} from './statisticsExperienceProjection.js';

/** What the stored records were built with. `changed` asks the five-minute schedule for a rebuild. */
interface Stamp {recordsVersion:string;statisticsVersion:string;factsVersion:string;configuration:{version:string;fingerprint:string};changed:boolean;rebuiltAt:Timestamp}
const leagueState=()=>db.collection(collections.leagueState).doc(leagueStateDocumentId);
const current=(stamp:Partial<Stamp>|undefined)=>stamp?.recordsVersion===COMPETITIVE_RECORDS_VERSION&&
  stamp.statisticsVersion===SEASON_SHOWCASE_VERSION&&stamp.factsVersion===HONOUR_FACTS_VERSION&&
  stamp.configuration?.fingerprint===RECOGNITION.fingerprint;

const factsRef=(game:Pick<GameStatistics,'matchId'|'gameId'>)=>db.collection('honourFacts').doc(game.matchId+'__'+game.gameId);
/** Facts count only for the exact recording, revision and players they were read for. */
const binding=(game:GameStatistics)=>({version:HONOUR_FACTS_VERSION,sourceHash:game.sourceHash,revision:game.revision,bindingKey:game.bindingKey??null});
const bound=(stored:FirebaseFirestore.DocumentData|undefined,game:GameStatistics)=>
  !!stored&&Object.entries(binding(game)).every(([key,value])=>stored[key]===value)&&
  // A file that could not be read is tried again after a day.
  (stored.facts!==null||Date.now()-(stored.measuredAt?.toMillis?.()??0)<24*60*60*1000);

/** Storage trouble is worth another attempt. A file that is gone or broken is not, and leaves only its Game out. */
const unreadable=(error:unknown)=>{
  const code=(error as {code?:unknown})?.code;
  return code===undefined||code===404||code==='data-loss';
};
async function measureGame(game:GameStatistics):Promise<void>{
  const matchRef=db.collection(collections.matches).doc(game.matchId),gameRef=matchRef.collection('games').doc(game.gameId);
  const [match,row,evidence]=await Promise.all([matchRef.get(),gameRef.get(),readEvidence(gameRef,game.sourceHash)]);
  const admitted=qualifyReplay(game.matchId,game.gameId,match.data()??{},row.data()??{},game.sourceHash,evidence.row,
    process.env.AOF_ACTIVE_NATIVE_PLAYER_READS==='1',false);
  // It changed since it was listed. The next attempt lists it again.
  if(admitted.kind==='PENDING'||!evidence.row?.statistics)return;
  const bucket=getStorage().bucket(process.env.REPLAY_BUCKET||(process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT)+'.appspot.com');
  let facts:HonourFacts|null=null,reason:string|null=null;
  try{
    const raw=admitted.kind==='NATIVE'?nativeStatisticsExperienceInput(await readNativeArtifact(bucket,admitted.native.artifact,
        {sourceHash:game.sourceHash,eventsSha256:admitted.native.eventsSha256,extractionRunId:admitted.native.extractionRunId})):
      await readLegacyArtifact(bucket,evidence.row.statistics,false,()=>new HttpsError('data-loss','Stored statistics are damaged.'));
    facts=projectHonourFacts(raw as Record<string,any>,evidence.row.playerMapping??[]);
  }catch(error){
    if(!unreadable(error))throw error;
    reason=error instanceof Error?error.message.slice(0,300):'UNREADABLE';
    console.error('A Game has no honour measures',game.matchId,game.gameId,reason);
  }
  await factsRef(game).set({matchId:game.matchId,gameId:game.gameId,...binding(game),processorRevision:evidence.row.processorRevision??null,
    facts,reason,measuredAt:Timestamp.now()});
}

const seasonRecords=(season:DocumentReference)=>season.collection('replayRecords');
/** Reads and rebuilds inside the caller's transaction; `apply` writes. A Game without measures is listed in `missing`,
 * and nothing may then be written: its records would disappear for a while. */
export async function rebuildCompetitiveRecords(tx:Transaction){
  const [dataset,seasons,stored]=await Promise.all([collectStatistics({},tx),tx.get(db.collection(collections.seasons)),
    // The stamp is read too, so a change marked meanwhile starts this again.
    tx.get(db.collection(collections.leagueRecords)),tx.get(leagueState())]);
  const official=dataset.games.filter(game=>game.eligible&&game.format!=='AI_WARMUP');
  const facts=await Promise.all(official.map(game=>tx.get(factsRef(game))));
  const missing=official.filter((game,i)=>!bound(facts[i].data(),game));
  const games:RecordGame[]=official.flatMap((game,i)=>{const row=facts[i].data();return bound(row,game)&&row!.facts?[{game,facts:row!.facts}]:[];});
  const open=seasons.docs.filter(season=>!seasonClosed(season.data()));
  const streaks=await Promise.all(seasons.docs.map(async season=>({id:season.id,
    rows:winStreakRecord((await tx.get(season.ref.collection('statistics'))).docs.map(row=>({...row.data(),playerId:row.id})))})));
  const best=streaks.flatMap(season=>season.rows).sort((a,b)=>b.value-a.value)[0];
  const league:RecordStanding[]=[...buildCompetitiveRecords(games.filter(({game})=>game.affectsLifetime),RECOGNITION),
    ...(best?winStreakRecord(streaks.flatMap(season=>season.rows).filter(row=>row.value===best.value)
      .flatMap(row=>row.holders.map(holder=>({playerId:holder.playerId,longestWinStreak:holder.value})))):[])];
  const kept=await Promise.all(open.map(season=>tx.get(seasonRecords(season.ref))));
  const rebuiltAt=Timestamp.now(),configuration={version:RECOGNITION.version,fingerprint:RECOGNITION.fingerprint};
  const row=(ref:DocumentReference,record:RecordStanding,scope:'LIFETIME'|'SEASON',seasonId:string|null)=>
    ({ref,data:{...record,configuration:configuration.version,scope,seasonId,rebuiltAt}});
  const replacement=replaceProjection([...stored.docs,...kept.flatMap(rows=>rows.docs)],[
    ...league.map(record=>row(db.collection(collections.leagueRecords).doc(record.code),record,'LIFETIME',null)),
    // A closed Season keeps the records it ended with.
    ...open.flatMap(season=>[...buildCompetitiveRecords(games.filter(({game})=>game.affectsSeason&&game.seasonId===season.id),RECOGNITION),
      ...streaks.find(row_=>row_.id===season.id)!.rows].map(record=>row(seasonRecords(season.ref).doc(record.code),record,'SEASON',season.id))),
  ]);
  return {missing,rebuiltAt,leagueRecords:league.length,games:games.length,apply(){
    replacement.apply(tx);
    tx.set(leagueState(),{competitiveRecords:{recordsVersion:COMPETITIVE_RECORDS_VERSION,statisticsVersion:SEASON_SHOWCASE_VERSION,factsVersion:HONOUR_FACTS_VERSION,configuration,
      changed:false,rebuiltAt} satisfies Stamp},{merge:true});
  }};
}
export type RebuiltRecords=Awaited<ReturnType<typeof rebuildCompetitiveRecords>>;

/** Runs `work` with complete records. Games that were not measured yet are measured first, outside the transaction. */
export async function withCompetitiveRecords<T>(work:(tx:Transaction,records:RebuiltRecords)=>Promise<T>):Promise<T>{
  // After a release, older Statistics are brought up to date first, so that no Game drops out of its records.
  if(!current((await leagueState().get()).data()?.competitiveRecords))await collectStatistics({},undefined,true);
  for(let attempt=0;attempt<4;attempt++){
    const done=await db.runTransaction(async tx=>{
      const records=await rebuildCompetitiveRecords(tx);
      return records.missing.length?{missing:records.missing}:{result:await work(tx,records)};
    });
    if('result' in done)return done.result as T;
    // One file at a time: a long Game needs a good part of the memory.
    for(const game of done.missing!)await measureGame(game);
  }
  throw new HttpsError('aborted','The Games changed while their records were rebuilt. The previous records stay.');
}

/** For the schedule and the end of a Season: rebuild when a Game changed, or after a release with new numbers or methods. */
export async function refreshCompetitiveRecords(always=false):Promise<void>{
  const stamp=(await leagueState().get()).data()?.competitiveRecords as Stamp|undefined;
  if(always||!current(stamp)||stamp!.changed)await withCompetitiveRecords(async(_,records)=>records.apply());
}
/** A Game, a Battle or its recording changed in a way that can move a record. */
export async function competitiveRecordsChanged():Promise<void>{
  await leagueState().set({competitiveRecords:{changed:true}},{merge:true});
}

/** The 26 records, rebuilt as a whole from every official Game (14b §3). Each Game's measures are read from its stored
 * statistics once and kept in `honourFacts`, server only. A rebuild reads those, so new numbers read no recording. */
import {getStorage} from 'firebase-admin/storage';
import {FieldValue,Timestamp,type DocumentReference,type Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {COMPETITIVE_RECORDS_VERSION,buildCompetitiveRecords,recordsBrokenByEvent,winStreakRecord,type BrokenRecord,type RecordGame,type RecordStanding} from '../engines/competitiveRecords.js';
import {DISTINCTIONS_VERSION,buildDistinctions} from '../engines/distinctions.js';
import {HIGH_DISTINCTIONS_VERSION,buildHighDistinctions} from '../engines/highDistinctions.js';
import {SCHOOLS_VERSION,buildSchools} from '../engines/schools.js';
import {TROPHIES_VERSION,buildFastCastleTrophy,buildWonderTrophy,type TrophyStanding} from '../engines/trophies.js';
import {HONOUR_FACTS_VERSION,projectHonourFacts,type HonourFacts} from '../engines/honourFacts.js';
import {nativeStatisticsExperienceInput} from '../engines/nativeStatisticsReadAdapter.js';
import {RECOGNITION,RECOGNITION_VERSIONS} from '../engines/recognitionBalance.js';
import type {GameStatistics} from '../engines/statisticsExperience.js';
import {qualifyReplay,readEvidence,readLegacyArtifact,readNativeArtifact} from './evidenceReader.js';
import {buildLastStandard,lastStandardOn} from './lastStandard.js';
import {replaceProjection} from './projectionReplacement.js';
import {seasonClosed} from './seasonLock.js';
import {SEASON_SHOWCASE_VERSION} from '../engines/seasonShowcaseProjection.js';
import {buildEventHonours,type EventHonour} from '../engines/eventHonours.js';
import {collectStatistics,unreadable} from './statisticsExperienceProjection.js';

/** What the stored records were built with. `changed` asks the five-minute schedule for a rebuild. A Season in
 * `owedSeasons` closed since the last rebuild and gets one more. */
interface Stamp {owedSeasons:string[];recordsVersion:string;distinctionsVersion:string;schoolsVersion:string;highDistinctionsVersion:string;/** Whether The Last Standard was switched on. */lastStandard?:boolean;trophiesVersion:string;statisticsVersion:string;factsVersion:string;configuration:{version:string;fingerprint:string};changed:boolean;rebuiltAt:Timestamp}
// Not in the league's own document: a result writes that one, and a rebuild would make it wait.
const recordsStamp=()=>db.collection(collections.leagueState).doc('records');
const current=(stamp:Partial<Stamp>|undefined)=>stamp?.recordsVersion===COMPETITIVE_RECORDS_VERSION&&stamp.distinctionsVersion===DISTINCTIONS_VERSION&&stamp.schoolsVersion===SCHOOLS_VERSION&&stamp.highDistinctionsVersion===HIGH_DISTINCTIONS_VERSION&&stamp.trophiesVersion===TROPHIES_VERSION&&
  (stamp.lastStandard??false)===lastStandardOn(process.env)&&stamp.statisticsVersion===SEASON_SHOWCASE_VERSION&&stamp.factsVersion===HONOUR_FACTS_VERSION&&
  stamp.configuration?.fingerprint===RECOGNITION.fingerprint;

const factsRef=(game:Pick<GameStatistics,'matchId'|'gameId'>)=>db.collection('honourFacts').doc(game.matchId+'__'+game.gameId);
/** Facts count only for the exact recording, revision and players they were read for. */
const binding=(game:GameStatistics)=>({version:HONOUR_FACTS_VERSION,sourceHash:game.sourceHash,revision:game.revision,bindingKey:game.bindingKey??null});
const bound=(stored:FirebaseFirestore.DocumentData|undefined,game:GameStatistics)=>
  !!stored&&Object.entries(binding(game)).every(([key,value])=>stored[key]===value)&&
  // A file that could not be read is tried again after a day.
  (stored.facts!==null||Date.now()-(stored.measuredAt?.toMillis?.()??0)<24*60*60*1000);

async function measureGame(game:GameStatistics):Promise<void>{
  const matchRef=db.collection(collections.matches).doc(game.matchId),gameRef=matchRef.collection('games').doc(game.gameId);
  const [match,row,evidence]=await Promise.all([matchRef.get(),gameRef.get(),readEvidence(gameRef,game.sourceHash)]);
  const admitted=qualifyReplay(game.matchId,game.gameId,match.data()??{},row.data()??{},game.sourceHash,evidence.row,
    process.env.AOF_ACTIVE_NATIVE_PLAYER_READS==='1',false);
  // It changed since it was listed. The next attempt lists it again.
  if(admitted.kind==='PENDING'||!evidence.row)return;
  const bucket=getStorage().bucket(process.env.REPLAY_BUCKET||(process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT)+'.appspot.com');
  let facts:HonourFacts|null=null,reason:string|null=null;
  try{
    if(!evidence.row.statistics)throw new Error('This recording has no stored statistics.');
    const raw=admitted.kind==='NATIVE'?nativeStatisticsExperienceInput(await readNativeArtifact(bucket,admitted.native.artifact,
        {sourceHash:game.sourceHash,eventsSha256:admitted.native.eventsSha256,extractionRunId:admitted.native.extractionRunId})):
      await readLegacyArtifact(bucket,evidence.row.statistics,false,()=>new HttpsError('data-loss','Stored statistics are damaged.'));
    facts=projectHonourFacts(raw as Record<string,any>,evidence.row.playerMapping??[],
      Object.fromEntries(game.players.map(player=>[player.playerId,player.team])));
  }catch(error){
    if(!unreadable(error))throw error;
    reason=error instanceof Error?error.message.slice(0,300):'UNREADABLE';
    console.error('A Game has no honour measures',game.matchId,game.gameId,reason);
  }
  await factsRef(game).set({matchId:game.matchId,gameId:game.gameId,...binding(game),processorRevision:evidence.row.processorRevision??null,
    facts,reason,measuredAt:Timestamp.now()});
}

/** What each Event broke and earned, for its Imperial Verdict. Server only: the Event read decides what is shown. */
const eventRecords=()=>db.collection('brokenRecords');
export const readEventHonours=async(tx:Transaction,eventId:string)=>{
  const row=(await tx.get(eventRecords().doc(eventId))).data();
  return {brokenRecords:(row?.records??[]) as BrokenRecord[],honours:(row?.honours??[]) as EventHonour[]};
};
const seasonRecords=(season:DocumentReference)=>season.collection('replayRecords');
const seasonTrophies=(season:DocumentReference)=>season.collection('trophies');
export const readTrophies=async(seasonId:string,tx?:Transaction)=>(await (tx?tx.get(seasonTrophies(db.collection(collections.seasons).doc(seasonId))):seasonTrophies(db.collection(collections.seasons).doc(seasonId)).get())).docs.map(row=>row.data() as TrophyStanding);
/** The Season closed, and its last rebuild is still to come. */
export const seasonRecordsOwed=async(seasonId:string):Promise<boolean>=>!!(await recordsStamp().get()).data()?.owedSeasons?.includes(seasonId);
/** Rebuilds inside one transaction. Gives back the Games without measures, and then writes nothing: their records
 * would disappear for a while. */
async function rebuildCompetitiveRecords(tx:Transaction):Promise<GameStatistics[]>{
  const [dataset,seasons,stored,broken,held,stamp]=await Promise.all([collectStatistics({},tx),tx.get(db.collection(collections.seasons)),
    // The stamp is read too, so a change marked meanwhile starts this again.
    tx.get(db.collection(collections.leagueRecords)),tx.get(eventRecords()),tx.get(db.collectionGroup('achievements')),tx.get(recordsStamp())]);
  const official=dataset.games.filter(game=>game.eligible&&game.format!=='AI_WARMUP');
  const facts=await Promise.all(official.map(game=>tx.get(factsRef(game))));
  const missing=official.filter((game,i)=>!bound(facts[i].data(),game));
  if(missing.length)return missing;
  const games:RecordGame[]=official.flatMap((game,i)=>{const row=facts[i].data();return bound(row,game)&&row!.facts?[{game,facts:row!.facts}]:[];});
  const inSeason=(seasonId:string)=>games.filter(({game})=>game.affectsSeason&&game.seasonId===seasonId);
  const owed:string[]=stamp.data()?.owedSeasons??[];
  const open=seasons.docs.filter(season=>!seasonClosed(season.data())||owed.includes(season.id));
  const streaks=await Promise.all(seasons.docs.map(async season=>({id:season.id,
    rows:(await tx.get(season.ref.collection('statistics'))).docs.map(row=>({...row.data(),playerId:row.id}))})));
  const league:RecordStanding[]=[...buildCompetitiveRecords(games.filter(({game})=>game.affectsLifetime),RECOGNITION),
    ...winStreakRecord(streaks.flatMap(season=>season.rows))];
  const kept=await Promise.all(open.flatMap(season=>[tx.get(seasonRecords(season.ref)),tx.get(seasonTrophies(season.ref))]));
  const rebuiltAt=Timestamp.now(),configuration={version:RECOGNITION.version,fingerprint:RECOGNITION.fingerprint};
  const row=(ref:DocumentReference,record:RecordStanding,scope:'LIFETIME'|'SEASON',seasonId:string|null)=>
    ({ref,data:{...record,configuration:configuration.version,scope,seasonId,rebuiltAt}});
  const distinctions=buildDistinctions(games,RECOGNITION_VERSIONS),schools=buildSchools(games,RECOGNITION_VERSIONS),high=buildHighDistinctions(games,RECOGNITION_VERSIONS);
  if(lastStandardOn(process.env))for(const [playerId,medal] of await buildLastStandard(tx))high.set(playerId,[...high.get(playerId)??[],...medal]);
  const brokenBy=recordsBrokenByEvent(games,RECOGNITION),honoursOf=buildEventHonours(games,high,schools,distinctions);
  replaceProjection([...stored.docs,...broken.docs,...held.docs,...kept.flatMap(rows=>rows.docs)],[
    ...league.map(record=>row(db.collection(collections.leagueRecords).doc(record.code),record,'LIFETIME',null)),
    ...[...new Set([...brokenBy.keys(),...honoursOf.keys()])].map(eventId=>({ref:eventRecords().doc(eventId),
      data:{eventId,records:brokenBy.get(eventId)??[],honours:honoursOf.get(eventId)??[],configuration:configuration.version,rebuiltAt}})),
    ...[...distinctions,...schools,...high].flatMap(([playerId,awards])=>awards.map(({earnedAtMs,...award})=>({
      ref:db.collection(collections.players).doc(playerId).collection('achievements').doc(award.awardId),data:{...award,firstAwardedAt:Timestamp.fromMillis(earnedAtMs),rebuiltAt}}))),
    // A closed Season keeps the records and trophies it ended with.
    ...open.flatMap(season=>[buildFastCastleTrophy(inSeason(season.id),RECOGNITION,seasonClosed(season.data())?season.data().closedAt?.toMillis():undefined),buildWonderTrophy([],RECOGNITION)].map(trophy=>
      ({ref:seasonTrophies(season.ref).doc(trophy.trophyId),data:{...trophy,configuration:configuration.version,seasonId:season.id,rebuiltAt}}))),
    ...open.flatMap(season=>[...buildCompetitiveRecords(inSeason(season.id),RECOGNITION),
      ...winStreakRecord(streaks.find(row_=>row_.id===season.id)!.rows)].map(record=>row(seasonRecords(season.ref).doc(record.code),record,'SEASON',season.id))),
  ]).apply(tx);
  tx.set(recordsStamp(),{recordsVersion:COMPETITIVE_RECORDS_VERSION,distinctionsVersion:DISTINCTIONS_VERSION,schoolsVersion:SCHOOLS_VERSION,highDistinctionsVersion:HIGH_DISTINCTIONS_VERSION,lastStandard:lastStandardOn(process.env),trophiesVersion:TROPHIES_VERSION,statisticsVersion:SEASON_SHOWCASE_VERSION,factsVersion:HONOUR_FACTS_VERSION,configuration,
    changed:false,owedSeasons:[],rebuiltAt} satisfies Stamp);
  return [];
}

/** Rebuilds when a Game changed, or after a release with new numbers or methods. Only the schedule
 * calls this, so honours never hold up a result. */
export async function refreshCompetitiveRecords():Promise<void>{
  const stamp=(await recordsStamp().get()).data() as Stamp|undefined;
  if(current(stamp)&&!stamp!.changed)return;
  // After a release, older Statistics are brought up to date first, so that no Game drops out of its records.
  if(!current(stamp))await collectStatistics({},undefined,true);
  for(let attempt=0;attempt<4;attempt++){
    const missing=await db.runTransaction(rebuildCompetitiveRecords);
    if(!missing.length)return;
    // Games that were not measured yet, one file at a time: a long Game needs a good part of the memory.
    for(const game of missing)await measureGame(game);
  }
  throw new HttpsError('aborted','The Games changed while their records were rebuilt. The previous records stay.');
}
/** A Game, a Battle or its recording changed in a way that can move a record. */
export async function competitiveRecordsChanged():Promise<void>{
  await recordsStamp().set({changed:true},{merge:true});
}
/** With the closing of a Season: its records and trophies are rebuilt once more, and then stay. */
export function oweSeasonRecords(tx:Transaction,seasonId:string):void{
  tx.set(recordsStamp(),{changed:true,owedSeasons:FieldValue.arrayUnion(seasonId)},{merge:true});
}

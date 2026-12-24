/** What stands between a Season and its end. The preview and the closing transaction read the same facts. */
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {plannedMainEvents} from '../domain/seasonLength.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {readLadder,seasonChampions,type CompetitionRecords} from '../engines/seasonStandings.js';
import {playerMap} from '../queries/querySupport.js';
import {resultProcessingJobId} from '../commands/results/resultSupport.js';
import {declarations} from './evidenceReader.js';
import {pendingRecording} from './recordingIngress.js';

type Query=FirebaseFirestore.Query;
type Ref=FirebaseFirestore.DocumentReference;
export interface SeasonRead {
  doc(ref:Ref):Promise<FirebaseFirestore.DocumentSnapshot>;
  query(query:Query):Promise<FirebaseFirestore.QuerySnapshot>;
}
export const directRead:SeasonRead={doc:ref=>ref.get(),query:query=>query.get()};
export const transactionRead=(tx:FirebaseFirestore.Transaction):SeasonRead=>({doc:ref=>tx.get(ref),query:query=>tx.get(query)});

export interface SeasonBlocker {
  kind:'EVENT'|'DUEL'|'BATTLE'|'DISPUTE'|'PROCESSING'|'RECORDING';
  eventId:string|null;matchId:string|null;eventTitle:string|null;message:string;
  /** An Event without any played or open Battle can be cancelled from the closing screen. */
  cancellable?:boolean;
}
const ENDED=['CANCELLED','VOID','SUPERSEDED'];

export async function readSeasonClosing(read:SeasonRead,seasonId:string){
  const bySeason=(name:string)=>read.query(db.collection(name).where('seasonId','==',seasonId));
  const seasonRef=db.collection(collections.seasons).doc(seasonId);
  const [season,league,events,matches,ledger,standings,players]=await Promise.all([read.doc(seasonRef),
    read.doc(db.collection(collections.leagueState).doc(leagueStateDocumentId)),
    bySeason('events'),bySeason('matches'),bySeason('leaguePointLedger'),read.query(seasonRef.collection('standings')),
    // Names only. Locking every player would hold up the closing for any wallet change.
    db.collection(collections.players).get()]);
  const titles=new Map(events.docs.map(row=>[row.id,String(row.data().title??row.id)]));
  const blockers:SeasonBlocker[]=[];
  const block=(kind:SeasonBlocker['kind'],message:string,match:FirebaseFirestore.DocumentSnapshot|null,eventId:string|null=match?.data()?.eventId??null)=>
    blockers.push({kind,message,eventId,matchId:match?.id??null,eventTitle:eventId?titles.get(eventId)??null:null});

  const revisions:unknown[]=[];
  const seen=(rows:readonly FirebaseFirestore.DocumentSnapshot[])=>
    revisions.push(...rows.map(row=>[row.ref.path,row.updateTime?.seconds??null,row.updateTime?.nanoseconds??null]));
  await Promise.all(matches.docs.map(async row=>{
    const match=row.data();
    if(ENDED.includes(match.status)||match.replacementMatchId||match.opponentKind==='AI')return;
    const revision=match.canonicalResult?.revision??1;
    const settled=match.status==='COMPLETED'&&match.canonicalResult;
    const [games,recording,job,legacy]=await Promise.all([read.query(row.ref.collection('games')),
      pendingRecording(read.doc,db,row.id),
      settled?read.doc(db.collection(collections.processingJobs).doc(resultProcessingJobId(row.id,revision))):null,
      settled&&revision===1?read.doc(db.collection(collections.processingJobs).doc('MATCH_RESULT_'+row.id)):null]);
    seen(games.docs);
    if(match.activeResultDisputeId||match.status==='DISPUTED'||games.docs.some(game=>game.data().activeResultDisputeId))
      block('DISPUTE','The result is disputed.',row);
    else if(match.status!=='COMPLETED')
      block(match.warRoomContractId?'DUEL':'BATTLE',match.warRoomContractId?'This Duel is arranged but not played. Play it or cancel it.':'This Battle is not finished.',row);
    else if(settled&&(job?.exists?job:legacy)?.data()?.status!=='COMPLETED')
      block('PROCESSING','The result is still being processed. If it stays here, retry it on the Battle.',row);
    if(recording)block('RECORDING','A recording is still being read.',row);
  }));
  const reckonings=await Promise.all(events.docs.map(event=>Promise.all([
    read.query(declarations.reckoning.collection(db).where('eventId','==',event.id)),read.query(event.ref.collection('warmupByes'))])));
  for(const event of events.docs){
    if(['COMPLETED','CANCELLED'].includes(event.data().status))continue;
    const own=matches.docs.filter(row=>row.data().eventId===event.id);
    block('EVENT',event.data().status==='DRAFT'?'This Event is still a draft. Hold it or cancel it.':'This Event is not concluded.',null,event.id);
    if(own.every(row=>ENDED.includes(row.data().status)))blockers.at(-1)!.cancellable=true;
  }
  seen([...events.docs,...matches.docs,...ledger.docs,...standings.docs,...reckonings.flat().flatMap(rows=>rows.docs)]);
  const mains=new Set(matches.docs.filter(row=>row.data().status==='COMPLETED'&&row.data().scoringSnapshot?.rules?.act==='MAIN')
    .map(row=>row.data().eventId));
  const emperorPlayerId:string|null=league.data()?.currentEmperorPlayerId??null;
  return {season,league,emperorPlayerId,matches,
    blockers:blockers.sort((a,b)=>(a.eventTitle??'').localeCompare(b.eventTitle??'')||a.kind.localeCompare(b.kind)||(a.matchId??'').localeCompare(b.matchId??'')),
    mainEventsPlayed:events.docs.filter(event=>event.data().status==='COMPLETED'&&mains.has(event.id)).length,
    plannedMainEvents:plannedMainEvents(season.data()),
    /** Changes whenever anything that decides points, places or Gold does. */
    revision:bindingDigest(revisions.map(row=>JSON.stringify(row)).sort()),
    final:(records:CompetitionRecords)=>{
      const {emperor,ladder}=readLadder({standings:standings.docs,matches:matches.docs,ledger:ledger.docs,players:playerMap(players),records,emperorPlayerId});
      // A rating or a portrait belongs to today, not to the end of the Season.
      const row=({playerId,steamName,leaguePoints,leaguePointUnits,mainEventWins,warmupWins,mainEventsPlayed,warmupsPlayed,wins,losses}:
        Omit<(typeof ladder)[number],'rank'>)=>({playerId,steamName,leaguePoints,...(leaguePointUnits==null?{}:{leaguePointUnits}),
        mainEventWins,warmupWins,mainEventsPlayed,warmupsPlayed,wins,losses});
      return {standings:ladder.map(entry=>({rank:entry.rank,...row(entry)})),emperor:emperor?row(emperor):null,
        championPlayerIds:seasonChampions(ladder)};
    }};
}
export type FinalStandings=ReturnType<Awaited<ReturnType<typeof readSeasonClosing>>['final']>;

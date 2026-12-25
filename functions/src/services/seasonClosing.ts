/** What stands between a Season and its end. The preview and the closing transaction read the same facts. */
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {plannedMainEvents} from '../domain/seasonLength.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {readLadder,seasonChampions,type CompetitionRecords} from '../engines/seasonStandings.js';
import {playerMap} from '../queries/querySupport.js';
import {resultProcessingJobId} from '../commands/results/resultSupport.js';
import {declarations} from './evidenceReader.js';
import {permitsGoldSettlement} from './eventGoldApproval.js';
import {pendingRecording} from './recordingIngress.js';
import {readFinalReckoning} from './reckoningAuthority.js';
import {byeReviews,eligibleByeWindow} from './warmupBye.js';

type Transaction=FirebaseFirestore.Transaction;
export interface SeasonBlocker {
  kind:'EVENT'|'DUEL'|'BATTLE'|'DISPUTE'|'PROCESSING'|'RECORDING'|'RECKONING';
  eventId:string|null;matchId:string|null;eventTitle:string|null;message:string;
  /** An Event without any played or open Battle can be cancelled from the closing screen. */
  cancellable?:boolean;
  /** When it ends by itself. */
  endsAt?:string;
}
/** Nothing to finish, but the Emperor should know it before the Season is locked. */
export interface SeasonNotice {eventId:string|null;eventTitle:string|null;message:string}
const ENDED=['CANCELLED','VOID','SUPERSEDED'];

const moved=(rows:FirebaseFirestore.QuerySnapshot,field:'amount'|'amountUnits')=>{
  const totals=new Map<string,number>();
  for(const row of rows.docs){
    const {playerId,...entry}=row.data();
    totals.set(playerId,(totals.get(playerId)??0)+Number(entry[field]??entry.amount??0));
  }
  return [...totals.values()].some(total=>Math.abs(total)>1e-6);
};
/** Cancelling would take back what players already hold. */
export async function eventPaidOut(tx:Transaction,event:FirebaseFirestore.DocumentReference):Promise<boolean>{
  const [gold,points,byes]=await Promise.all([tx.get(db.collection('goldLedger').where('eventId','==',event.id)),
    tx.get(db.collection('leaguePointLedger').where('eventId','==',event.id)),tx.get(event.collection('warmupByes'))]);
  return moved(gold,'amount')||moved(points,'amountUnits')||byes.docs.some(row=>row.data().status==='VERIFIED_NO_REPLACEMENT');
}

export async function readSeasonClosing(tx:Transaction,seasonId:string){
  const bySeason=(name:string)=>tx.get(db.collection(name).where('seasonId','==',seasonId));
  const seasonRef=db.collection(collections.seasons).doc(seasonId);
  const [season,league,events,matches,ledger,standings,players]=await Promise.all([tx.get(seasonRef),
    tx.get(db.collection(collections.leagueState).doc(leagueStateDocumentId)),
    bySeason('events'),bySeason('matches'),bySeason('leaguePointLedger'),tx.get(seasonRef.collection('standings')),
    // Names only. Locking every player would hold up the closing for any wallet change.
    db.collection(collections.players).get()]);
  const titles=new Map(events.docs.map(row=>[row.id,String(row.data().title??row.id)]));
  const blockers:SeasonBlocker[]=[],notices:SeasonNotice[]=[];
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
    const [games,recording,job,legacy]=await Promise.all([tx.get(row.ref.collection('games')),
      pendingRecording(ref=>tx.get(ref),db,row.id),
      settled?tx.get(db.collection(collections.processingJobs).doc(resultProcessingJobId(row.id,revision))):null,
      settled&&revision===1?tx.get(db.collection(collections.processingJobs).doc('MATCH_RESULT_'+row.id)):null]);
    seen(games.docs);
    if(match.activeResultDisputeId||match.status==='DISPUTED'||games.docs.some(game=>game.data().activeResultDisputeId))
      block('DISPUTE','The result is disputed.',row);
    else if(match.status!=='COMPLETED')
      block(match.warRoomContractId?'DUEL':'BATTLE',match.warRoomContractId?'This Duel is arranged but not played. Play it or cancel it.':'This Battle is not finished.',row);
    else if(settled&&(job?.exists?job:legacy)?.data()?.status!=='COMPLETED')
      block('PROCESSING','The result is still being processed. If it stays here, retry it on the Battle.',row);
    if(recording)block('RECORDING','A recording is still being read.',row);
    const event=events.docs.find(entry=>entry.id===match.eventId)?.data();
    if(!event||process.env.AOF_RECKONING_V1!=='enabled')return;
    const reckoning=await readFinalReckoning(tx,event,row);
    if(reckoning?.view.phase==='COLLECTING'){
      block('RECKONING','The Reckoning is still collecting testimony.',row);
      blockers.at(-1)!.endsAt=reckoning.view.cutoffAt??undefined;
    }else if(reckoning?.view.phase==='REVEALED'&&reckoning.view.participants.some(player=>player.attributionDisputed))
      block('RECKONING','A Reckoning claim is waiting for review.',row);
  }));
  const reckonings=await Promise.all(events.docs.map(event=>Promise.all([
    tx.get(declarations.reckoning.collection(db).where('eventId','==',event.id)),tx.get(event.ref.collection('warmupByes'))])));
  for(const event of events.docs){
    if(['COMPLETED','CANCELLED'].includes(event.data().status))continue;
    const own=matches.docs.filter(row=>row.data().eventId===event.id);
    block('EVENT',event.data().status==='DRAFT'?'This Event is still a draft. Hold it or cancel it.':'This Event is not concluded.',null,event.id);
    const blocker=blockers.at(-1)!;
    if(own.every(row=>ENDED.includes(row.data().status))&&!await eventPaidOut(tx,event.ref))blocker.cancellable=true;
  }
  for(const event of events.docs){
    const data=event.data(),note=(message:string)=>notices.push({eventId:event.id,eventTitle:titles.get(event.id)!,message});
    if(data.status==='CANCELLED'||!data.eventEconomyBalance)continue;
    if(!permitsGoldSettlement(seasonId,season.data(),data.eventEconomyBalance.fingerprint))
      note('The release settings do not allow the Gold policy of this Event, so its Gold is not paid.');
    if(!data.eventEconomyBalance.finalEventRewards||!eligibleByeWindow(data,Date.now()))continue;
    const [signups,attempts,receipts]=await Promise.all([tx.get(event.ref.collection('participants')),
      tx.get(declarations.roundTable.collection(event.ref)),tx.get(event.ref.collection('warmupByes'))]);
    const waiting=byeReviews(data,signups.docs,attempts.docs,receipts.docs,matches.docs.filter(row=>row.data().eventId===event.id))
      .filter(row=>!row.confirmed);
    if(waiting.length)note(`${waiting.length===1?'A Bye is':waiting.length+' Byes are'} not reviewed. A Bye pays only if it is confirmed before the Season closes.`);
  }
  seen([...events.docs,...matches.docs,...ledger.docs,...standings.docs,...reckonings.flat().flatMap(rows=>rows.docs)]);
  const mains=new Set(matches.docs.filter(row=>row.data().status==='COMPLETED'&&row.data().scoringSnapshot?.rules?.act==='MAIN')
    .map(row=>row.data().eventId));
  // Whoever reigned when the Season first ended stays its Emperor, also when it is corrected later.
  const emperorPlayerId:string|null=season.data()?.finalSnapshot?.emperorPlayerId??league.data()?.currentEmperorPlayerId??null;
  return {season,league,notices,matches,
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
      return {standings:ladder.map(entry=>({rank:entry.rank,...row(entry)})),emperorPlayerId,emperor:emperor?row(emperor):null,
        championPlayerIds:seasonChampions(ladder)};
    }};
}
export type FinalStandings=ReturnType<Awaited<ReturnType<typeof readSeasonClosing>>['final']>;

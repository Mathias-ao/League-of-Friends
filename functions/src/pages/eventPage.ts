import {NOT_PLAYED} from '../domain/types.js';
import type {DocumentData,Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {POINT_UNITS} from '../engines/seasonPoints.js';
import {selectEventShowcase,type ShowcaseMatch} from '../engines/eventRoundoffShowcase.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import {currentBoundGameOutcome,currentOfficialBattleWinners} from '../engines/recordingMatchFacts.js';
import {mainNotPlayed} from '../engines/eventFinalisation.js';
import {eventTreasury} from '../engines/eventTreasury.js';
import {placementGoldPending,placementGoldPolicy} from '../engines/operationalEventGold.js';
import {readEvidence} from '../services/evidenceReader.js';
import {readEventHonours} from '../services/competitiveRecordsProjection.js';
import {collectStatistics} from '../services/statisticsExperienceProjection.js';
import {currentGoldAuthority} from '../services/operationalEventGold.js';
import {selectBestWarmups,warmupCandidate} from '../services/bestWarmup.js';

/** Its decided Battles, how far they are settled, and the revealed eliminations. */
export type EventPart=NonNullable<Awaited<ReturnType<typeof buildEventPage>>>['shared'];
/** The Imperial Verdict: points, Commendations and honours. No answer opens it before the Event starts. */
export type VerdictPart=NonNullable<Awaited<ReturnType<typeof buildEventPage>>>['veiled'];
/** A player's own Gold and counted Warmup. */
export type OwnEventPart=NonNullable<Awaited<ReturnType<typeof buildEventPage>>>['private'][string];

/** An Event's results. Its status, times and trophies are read live, because they change with the clock. */
export async function buildEventPage(tx:Transaction,eventId:string){
  const eventRef=db.collection(collections.events).doc(eventId);
  const [event,matches,ledger,dataset,selections,{brokenRecords,honours},gold]=await Promise.all([tx.get(eventRef),
    tx.get(db.collection(collections.matches).where('eventId','==',eventId)),
    tx.get(db.collection(collections.leaguePointLedger).where('eventId','==',eventId)),
    collectStatistics({eventId},tx),tx.get(eventRef.collection('warmupSelections')),readEventHonours(tx,eventId),
    tx.get(db.collection(collections.goldLedger).where('eventId','==',eventId))]);
  if(!event.exists)return null;
  const selected=new Map(selections.docs.map(row=>[row.id,row.data().selected]));

  const readBattle=async(row:FirebaseFirestore.QueryDocumentSnapshot)=>{
    const match=row.data(),games=await tx.get(row.ref.collection('games'));
    const best=match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1';
    const read=await Promise.all(games.docs.map(async doc=>{
      const game=doc.data(),hash=game.activeReplayStatisticsId;
      const source=(game.recordingResultBinding||game.canonicalResult?.source==='RECORDING_VERIFIED'||best)&&typeof hash==='string'?
        (await readEvidence(doc.ref,hash,tx)).source:null;
      return {gameId:doc.id,game,outcome:currentBoundGameOutcome(game,match,source?.matchId===row.id&&source?.gameId===doc.id?source:null),
        candidate:warmupCandidate(row.id,doc.id,match,game,source)};
    }));
    const placement=match.eventEconomyTerms?.agreement?.balance?.ffaPlacement&&placementGoldPolicy(match)!=='NONE'&&!match.replacementMatchId?
      await currentGoldAuthority(tx,row,match):null;
    return {matchId:row.id,match,best,games:read,winners:currentOfficialBattleWinners(match,read),placement};
  };
  const battles:Awaited<ReturnType<typeof readBattle>>[]=[];
  for(let i=0;i<matches.docs.length;i+=16)battles.push(...await Promise.all(matches.docs.slice(i,i+16).map(readBattle)));

  const candidates=battles.flatMap(({games})=>games.flatMap(({candidate})=>candidate??[]));
  const candidateOf=new Map([...candidates].reverse().map(row=>[row.matchId,row]));
  const expected=selectBestWarmups(candidates);
  const selectionReady=(playerId:string)=>{
    const best=expected.get(playerId),now=selected.get(playerId);
    return !!best&&now?.matchId===best.matchId&&now?.revision===best.revision&&now?.sourceHash===best.sourceHash&&now?.win===best.win;
  };
  const eligible=new Set<string>();
  const officialBattles=battles.flatMap(({matchId,match,best,winners})=>{
    if(!winners)return [];
    const candidate=candidateOf.get(matchId),current=match.scoringResultRevision===match.canonicalResult?.revision&&(!best||!!candidate);
    if(current)eligible.add(matchId);
    const pointsState:'PENDING'|'PLACEMENTS_PENDING'|'COMPLETE'=!current||best&&candidate!.playerIds.some(id=>!selectionReady(id))?'PENDING':
      match.scoringState==='PLACEMENTS_PENDING'?'PLACEMENTS_PENDING':'COMPLETE';
    return [{matchId,act:(match.scoringSnapshot?.rules?.act??null) as string|null,winningPlayerIds:winners,pointsState}];
  }).sort((a,b)=>a.matchId.localeCompare(b.matchId));
  const official=new Map(officialBattles.map(row=>[row.matchId,row])),matchOf=new Map(battles.map(row=>[row.matchId,row.match]));

  const points=new Map<string,{playerId:string;warmup:number;main:number;placement:number;emperor:number}>();
  for(const row of ledger.docs){
    const entry=row.data(),matchId=entry.sourceMatchId??entry.matchId;
    if(!eligible.has(matchId)||typeof entry.playerId!=='string'||entry.eventWarmup&&!selectionReady(entry.playerId))continue;
    const act=entry.act??matchOf.get(matchId)!.scoringSnapshot?.rules?.act;
    const item=points.get(entry.playerId)??{playerId:entry.playerId,warmup:0,main:0,placement:0,emperor:0};
    const field=entry.component==='FFA_PLACEMENT'?'placement':entry.component==='EMPEROR_DEFEATED'?'emperor':act==='WARMUP'?'warmup':'main';
    item[field]+=Number(entry.amountUnits??Number(entry.amount??0)*POINT_UNITS)/POINT_UNITS;points.set(entry.playerId,item);
  }
  const showcaseMatches=battles.map(({matchId,match,best,games}):ShowcaseMatch=>({matchId,eventId,status:match.activeResultDisputeId?'DISPUTED':match.status,format:match.format,
    scoringAct:match.scoringSnapshot?.rules?.act,participants:match.participants??[],result:match.canonicalResult,
    acceptedGameIds:games.filter(({outcome})=>outcome.qualification==='OFFICIAL').map(({gameId})=>gameId),emperorPlayerIdAtApproval:match.emperorPlayerIdAtApproval,
    countedWarmupPlayerIds:best?[...selected].filter(([,row])=>row?.matchId===matchId&&row?.revision===match.canonicalResult?.revision).map(([id])=>id):undefined}));
  const mains=battles.filter(({match})=>match.scoringSnapshot?.rules?.act==='MAIN'&&!NOT_PLAYED.includes(match.status));

  const counted=(playerId:string)=>{
    // Only the current, reconciled selection. Never inferred from the public roster or the largest award.
    const selection=selected.get(playerId),own=battles.filter(({match,best})=>best&&match.scoringSnapshot?.rules?.act==='WARMUP'&&
      !['CANCELLED','VOID','PROPOSED'].includes(match.status)&&match.participants?.some((player:DocumentData)=>player.playerId===playerId));
    const battle=selection?own.find(row=>row.matchId===selection.matchId):undefined,warmup=points.get(playerId)?.warmup;
    const sourced=candidates.some(row=>row.matchId===battle?.matchId&&row.sourceHash===selection.sourceHash&&row.revision===selection.revision);
    return own.length>1&&battle&&eligible.has(battle.matchId)&&battle.match.canonicalResult?.revision===selection.revision&&sourced&&warmup===(selection.win?3:1)?
      {playerId,matchId:battle.matchId,points:warmup,win:selection.win===true,resultRevision:selection.revision as number,
        sourceHash:selection.sourceHash as string,otherWarmupCount:own.length-1}:null;
  };
  const goldRows=gold.docs.map(row=>row.data()),matchIds=new Set(battles.map(row=>row.matchId));
  const members=new Set<string>([...goldRows.map(row=>row.playerId),...battles.flatMap(({match})=>(match.participants??[]).map((player:DocumentData)=>player.playerId))]
    .filter(id=>typeof id==='string'&&!!id));
  return {shared:{
    officialBattles,
    mainSettled:mains.length>0&&mains.every(({matchId})=>official.has(matchId)),
    /** The Event is closed and its main Battle did not take place. */
    mainNotPlayed:mainNotPlayed(event.data(),battles.map(({match})=>match)),
    /** Every Battle that counts has its points. */
    pointsSettled:battles.every(({matchId,match})=>NOT_PLAYED.includes(match.status)||!!match.replacementMatchId||official.get(matchId)?.pointsState==='COMPLETE'),
    reckoning:dataset.reckoning??null,
    /** What the results were read from. It only goes into the revision. */
    sources:dataset.games.map(({matchId,gameId,revision,sourceHash})=>[matchId,gameId,revision,sourceHash] as const),
  },veiled:{
    points:[...points.values()].sort((a,b)=>a.playerId.localeCompare(b.playerId)),
    showcase:selectEventShowcase({eventId,matches:showcaseMatches,games:dataset.games,brokenRecords},RECOGNITION),
    honours,
  },private:Object.fromEntries([...members].map(playerId=>[playerId,{
    treasury:eventTreasury(goldRows,eventId,playerId,matchIds),
    placementPending:battles.filter(({match,placement})=>placement&&placementGoldPending(match,playerId,placement)).map(row=>row.matchId),
    countedWarmup:counted(playerId),
  }]))};
}

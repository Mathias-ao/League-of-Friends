import {readEvidence} from './evidenceReader.js';
import {createHash} from 'node:crypto';
import {db} from '../config/firebase.js';
import {POINT_UNITS} from '../engines/seasonPoints.js';
import {selectEventShowcase} from '../engines/eventRoundoffShowcase.js';
import {EARNED_IN_ONE_BATTLE,publicBattles,type HighDistinctionAward} from '../engines/highDistinctions.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import {readBrokenRecords} from './competitiveRecordsProjection.js';
import {collectStatistics} from './statisticsExperienceProjection.js';
import {currentBoundGameOutcome,currentOfficialBattleWinners} from '../engines/recordingMatchFacts.js';
import {eventTreasury} from '../engines/eventTreasury.js';
import {placementGoldPending,placementGoldPolicy} from '../engines/operationalEventGold.js';
import {currentGoldAuthority} from './operationalEventGold.js';
import {selectBestWarmups,warmupCandidate} from './bestWarmup.js';

type OfficialBattle={matchId:string;act:string|null;winningPlayerIds:string[];pointsState:'PENDING'|'PLACEMENTS_PENDING'|'COMPLETE'};
/** The High Distinctions won in this Event's Battles, once the Verdict is open: from the Event's start. */
async function wonInEvent(tx:FirebaseFirestore.Transaction,eventId:string,event:FirebaseFirestore.DocumentData|undefined,battles:readonly OfficialBattle[],playerIds:ReadonlySet<string>){
  if(event?.status!=='COMPLETED'&&!((event?.startsAt?.toMillis?.()??Infinity)<=Date.now()&&['PUBLISHED','ACTIVE'].includes(event?.status)))return [];
  const refs=[...playerIds].sort().flatMap(playerId=>EARNED_IN_ONE_BATTLE.map(id=>({playerId,ref:db.collection('players').doc(playerId).collection('achievements').doc(id)})));
  const rows=await Promise.all(refs.map(async({playerId,ref})=>({playerId,award:(await tx.get(ref)).data() as HighDistinctionAward|undefined})));
  // A Battle under dispute is not official now, so it proclaims nothing even before the awards are rebuilt.
  return rows.flatMap(({playerId,award})=>{
    const matchIds=award?publicBattles(award,{eventId}).map(row=>row.matchId).filter(id=>battles.some(battle=>battle.matchId===id)):[];
    return matchIds.length?[{playerId,name:award!.name,description:award!.description,matchIds}]:[];
  });
}
export async function readEventRoundoff(eventId:string,viewerPlayerId?:string) {
 return db.runTransaction(async tx=>{
  const [event,matches,ledger,dataset,selections,brokenRecords]=await Promise.all([tx.get(db.collection('events').doc(eventId)),tx.get(db.collection('matches').where('eventId','==',eventId)),tx.get(db.collection('leaguePointLedger').where('eventId','==',eventId)),collectStatistics({eventId},tx),tx.get(db.collection('events').doc(eventId).collection('warmupSelections')),readBrokenRecords(tx,eventId)]);
  const viewerGold=viewerPlayerId?await tx.get(db.collection('goldLedger')
    .where('playerId','==',viewerPlayerId).where('eventId','==',eventId)):null;
  const viewerTreasury=viewerPlayerId&&viewerGold?eventTreasury(viewerGold.docs.map(row=>row.data()),eventId,viewerPlayerId,
    new Set(matches.docs.map(row=>row.id))):undefined;
  const placementPending:string[]=[];
  if(viewerPlayerId)for(const row of matches.docs){
    const match=row.data();
    if(!match.eventEconomyTerms?.agreement?.balance?.ffaPlacement||placementGoldPolicy(match)==='NONE'||match.replacementMatchId)continue;
    const authority=await currentGoldAuthority(tx,row,match);
    if(authority&&placementGoldPending(match,viewerPlayerId,authority))placementPending.push(row.id);
  }
  const points=new Map<string,{playerId:string;warmup:number;main:number;placement:number;emperor:number}>(),showcaseMatches=[];
  const eligible=new Set<string>();
  const officialBattles:OfficialBattle[]=[];
  const warmupCandidates:NonNullable<ReturnType<typeof warmupCandidate>>[]=[];
  const warmupPlayers=new Map<string,string[]>();
  for(const row of matches.docs) {
    const match=row.data(),games=await tx.get(row.ref.collection('games'));
    const authority=await Promise.all(games.docs.map(async doc=>{
      const game=doc.data(),hash=game.activeReplayStatisticsId;
      const needsSource=game.recordingResultBinding||game.canonicalResult?.source==='RECORDING_VERIFIED'||
        match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1';
      const source=needsSource&&typeof hash==='string'?
        (await readEvidence(doc.ref,hash,tx)).source:null;
      const candidate=warmupCandidate(row.id,doc.id,match,game,source);
      if(candidate)warmupCandidates.push(candidate);
      return {gameId:doc.id,game,outcome:currentBoundGameOutcome(game,match,
        source?.matchId===row.id&&source?.gameId===doc.id?source:null)};
    }));
    const accepted=authority.filter(g=>g.outcome.qualification==='OFFICIAL').map(g=>g.gameId);
    const winningPlayerIds=currentOfficialBattleWinners(match,authority);
    if(winningPlayerIds){
      const current=match.scoringResultRevision===match.canonicalResult?.revision;
      const bestWarmup=match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1';
      const candidate=warmupCandidates.find(c=>c.matchId===row.id);
      if(current&&(!bestWarmup||candidate))eligible.add(row.id);
      if(bestWarmup&&candidate)warmupPlayers.set(row.id,candidate.playerIds);
      officialBattles.push({matchId:row.id,act:match.scoringSnapshot?.rules?.act??null,winningPlayerIds,
        pointsState:!current||bestWarmup&&!candidate?'PENDING':match.scoringState==='PLACEMENTS_PENDING'?'PLACEMENTS_PENDING':'COMPLETE'});
    }
    showcaseMatches.push({matchId:row.id,eventId,status:match.activeResultDisputeId?'DISPUTED':match.status,format:match.format,scoringAct:match.scoringSnapshot?.rules?.act,participants:match.participants??[],result:match.canonicalResult,acceptedGameIds:accepted,emperorPlayerIdAtApproval:match.emperorPlayerIdAtApproval,countedWarmupPlayerIds:match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1'?selections.docs.filter(s=>s.data().selected?.matchId===row.id&&s.data().selected?.revision===match.canonicalResult?.revision).map(s=>s.id):undefined});
  }
  const expectedSelections=selectBestWarmups(warmupCandidates);
  const selectionReady=(playerId:string)=>{
    const expected=expectedSelections.get(playerId);
    const current=selections.docs.find(row=>row.id===playerId)?.data().selected;
    return !!expected&&current?.matchId===expected.matchId&&current?.revision===expected.revision&&
      current?.sourceHash===expected.sourceHash&&current?.win===expected.win;
  };
  for(const battle of officialBattles)if(warmupPlayers.get(battle.matchId)?.some(id=>!selectionReady(id)))
    battle.pointsState='PENDING';
  for(const row of ledger.docs) {
    const entry=row.data(),matchId=entry.sourceMatchId??entry.matchId;
    if(!eligible.has(matchId)||typeof entry.playerId!=='string'||entry.eventWarmup&&!selectionReady(entry.playerId))continue;
    const match=matches.docs.find(m=>m.id===matchId)!.data(),act=entry.act??match.scoringSnapshot?.rules?.act;
    const item=points.get(entry.playerId)??{playerId:entry.playerId,warmup:0,main:0,placement:0,emperor:0};
    const field=entry.component==='FFA_PLACEMENT'?'placement':entry.component==='EMPEROR_DEFEATED'?'emperor':act==='WARMUP'?'warmup':'main';
    item[field]+=Number(entry.amountUnits??Number(entry.amount??0)*POINT_UNITS)/POINT_UNITS;points.set(entry.playerId,item);
  }
  const rows=[...points.values()].sort((a,b)=>a.playerId.localeCompare(b.playerId));
  const showcase=selectEventShowcase({eventId,matches:showcaseMatches,games:dataset.games,brokenRecords},RECOGNITION);
  officialBattles.sort((a,b)=>a.matchId.localeCompare(b.matchId));
  const highDistinctions=await wonInEvent(tx,eventId,event.data(),officialBattles,new Set(showcaseMatches.flatMap(match=>match.participants.map((row:{playerId:string})=>row.playerId))));
  const mainMatches=matches.docs.filter(m=>m.data().scoringSnapshot?.rules?.act==='MAIN'&&
    !['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(m.data().status));
  const mainSettled=mainMatches.length>0&&mainMatches.every(m=>officialBattles.some(b=>b.matchId===m.id));
  const eventData=event.data();
  const status=eventData?.status;
  const warmupClosed=eventData?.warmupEnabled===false||
    (eventData?.warmupClosesAt?.toMillis()??Infinity)<=Date.now();
  const standingsSettled=mainSettled&&(status==='COMPLETED'||((status==='ACTIVE'||status==='PUBLISHED')&&warmupClosed))&&
    matches.docs.every(match=>{
      const data=match.data();
      if(['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(data.status)||data.replacementMatchId)return true;
      return officialBattles.some(battle=>battle.matchId===match.id&&battle.pointsState==='COMPLETE');
    });
  const revision=Number.parseInt(createHash('sha256').update(JSON.stringify([rows,officialBattles,mainSettled,showcase,...(highDistinctions.length?[highDistinctions]:[]),dataset.games.map(g=>[g.matchId,g.gameId,g.revision,g.sourceHash])])).digest('hex').slice(0,8),16)||1;
  // Read only the authenticated viewer's current, reconciled selection. Never
  // infer the chosen Battle from the public roster or merely the largest award.
  const selection=viewerPlayerId?selections.docs.find(s=>s.id===viewerPlayerId)?.data().selected:null;
  const ownWarmups=viewerPlayerId?matches.docs.filter(m=>m.data().warmupScoringPolicy==='AOF_BEST_WARMUP_V1'&&m.data().scoringSnapshot?.rules?.act==='WARMUP'&&!['CANCELLED','VOID','PROPOSED'].includes(m.data().status)&&m.data().participants?.some((p:any)=>p.playerId===viewerPlayerId)):[];
  const selectedMatch=selection?ownWarmups.find(m=>m.id===selection.matchId):null;
  const warmupPoints=rows.find(row=>row.playerId===viewerPlayerId)?.warmup;
  const currentSource=selectedMatch&&warmupCandidates.some(c=>c.matchId===selectedMatch.id&&c.sourceHash===selection.sourceHash&&c.revision===selection.revision);
  const viewerWarmupSelection=ownWarmups.length>1&&selectedMatch&&eligible.has(selectedMatch.id)&&selectedMatch.data().canonicalResult?.revision===selection.revision&&currentSource&&warmupPoints===(selection.win?3:1)?{
    playerId:viewerPlayerId!,matchId:selectedMatch.id,points:warmupPoints,win:selection.win===true,resultRevision:selection.revision,sourceHash:selection.sourceHash,otherWarmupCount:ownWarmups.length-1
  }:null;
  return {revision,points:rows,...(highDistinctions.length?{highDistinctions}:{}),officialBattles,mainSettled,standingsSettled,showcase,viewerWarmupSelection,
    ...(dataset.reckoning?{reckoning:dataset.reckoning}:{}),...(viewerTreasury?{viewerTreasury:{...viewerTreasury,...(placementPending.length?{placementPending}:{})}}:{})};
 });
}

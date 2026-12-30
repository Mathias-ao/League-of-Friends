import {mainNotPlayed} from './eventFinalisation.js';
import {eventSettled} from './eventSettled.js';
import {isSeasonPointsVersion} from './seasonPointsBalance.js';
import {POINT_UNITS,awardsUnavailable,maskUnavailableSeasonAwards,rankSeasonStandings,type PointLedgerRow,type ScoringMatchState} from './seasonPoints.js';
import {publicPlayer} from '../queries/querySupport.js';
import type {Player} from '../domain/types.js';

type Row={id:string;data():FirebaseFirestore.DocumentData};
export type CompetitionRecords=ReadonlyMap<string,{wins:number;losses:number}>;

interface Season {standings:readonly Row[];matches:readonly Row[];ledger:readonly Row[];records:CompetitionRecords}
/** Points and win–loss of everyone in a Season, without awards that a dispute or correction holds back. */
export function seasonRows(input:Season){
  const {records}=input;
  const rows=input.standings.map(document=>{
    const standing=document.data(),playerId:string=standing.playerId??document.id;
    return {playerId,steamName:'',leaguePoints:Number(standing.leaguePoints??0),
      ...(standing.leaguePointUnits==null?{}:{leaguePointUnits:standing.leaguePointUnits as number}),
      mainEventWins:Number(standing.mainEventWins??0),warmupWins:Number(standing.warmupWins??0),
      mainEventsPlayed:Number(standing.mainEventsPlayed??0),warmupsPlayed:Number(standing.warmupsPlayed??0),
      ...(records.get(playerId)??{wins:0,losses:0})};
  });
  const represented=new Set(rows.map(row=>row.playerId));
  for(const [playerId,record] of records)if(!represented.has(playerId))
    rows.push({playerId,steamName:'',leaguePoints:0,mainEventWins:0,warmupWins:0,mainEventsPlayed:0,warmupsPlayed:0,...record});
  return maskUnavailableSeasonAwards(rows,
    input.matches.map(row=>({matchId:row.id,...row.data()}) as ScoringMatchState),
    input.ledger.map(row=>row.data() as PointLedgerRow)).map(({steamName:_,...row})=>row);
}
export type SeasonRow=ReturnType<typeof seasonRows>[number];

/** The Emperor stands outside the ladder. */
export function rankLadder(rows:readonly SeasonRow[],players:Map<string,Player>,emperorPlayerId:string|null){
  const standings=rows.map(row=>({...publicPlayer(row.playerId,players.get(row.playerId)),...row}));
  return {emperor:standings.find(row=>row.playerId===emperorPlayerId)??null,
    ladder:rankSeasonStandings(standings.filter(row=>row.playerId!==emperorPlayerId))};
}
type Placed=Pick<SeasonRow,'playerId'|'leaguePoints'|'mainEventWins'|'warmupWins'>&{leaguePointUnits:number};
const start=(row:Row)=>(row.data().startsAt??row.data().completedAt)?.toMillis()??Infinity;
const eventOrder=(a:Row,b:Row)=>start(a)-start(b)||(a.id<b.id?-1:1);
/** The points before the last settled Event of the Season, added up from the ledger: only Events that began earlier and are
 * over, under the same rules as the live ladder. An Event still running never shows here. Null without an earlier settled one. */
export function rowsBeforeLastEvent({events,matches,ledger}:Pick<Season,'matches'|'ledger'>&{events:readonly Row[]}):Placed[]|null{
  const over=events.filter(row=>['COMPLETED','CANCELLED'].includes(row.data().status)).sort(eventOrder);
  const settled=over.filter(event=>eventSettled(event.data(),matches.map(row=>row.data()).filter(match=>match.eventId===event.id)));
  if(settled.length<2)return null;
  const earlier=new Set(over.slice(0,over.indexOf(settled.at(-1)!)).map(event=>event.id));
  const battles=new Map(matches.filter(row=>earlier.has(row.data().eventId)).map(row=>[row.id,row.data()]));
  return placedRows(battles,ledger);
}

function placedRows(battles:ReadonlyMap<string,FirebaseFirestore.DocumentData>,ledger:readonly Row[]):Placed[]{
  const rows=new Map<string,Placed>(),wins=new Map<string,number>();
  const row=(playerId:string)=>rows.get(playerId)??rows.set(playerId,{playerId,leaguePoints:0,leaguePointUnits:0,mainEventWins:0,warmupWins:0}).get(playerId)!;
  // Whoever had a result was on the ladder, even without points.
  for(const match of battles.values())if(match.context?.affectsSeasonStats===true&&match.canonicalResult&&match.opponentKind!=='AI')
    for(const player of match.participants??[])row(player.playerId);
  for(const document of ledger){
    const entry=document.data() as PointLedgerRow,matchId=entry.sourceMatchId??entry.matchId,match=matchId?battles.get(matchId):undefined;
    if(!match||!entry.playerId)continue;
    const placed=row(entry.playerId),units=entry.amountUnits??Number(entry.amount??0)*POINT_UNITS;
    if(awardsUnavailable({matchId:matchId!,...match}))continue;
    placed.leaguePointUnits+=units;placed.leaguePoints=placed.leaguePointUnits/POINT_UNITS;
    if(entry.component!=='MATCH_WIN'||!isSeasonPointsVersion(match.scoringSnapshot?.rules?.modelVersion))continue;
    const key=JSON.stringify([entry.playerId,matchId]),before=wins.get(key)??0,now=before+units;
    wins.set(key,now);
    placed[match.scoringSnapshot.rules.act==='MAIN'?'mainEventWins':'warmupWins']+=Number(now>0)-Number(before>0);
  }
  return [...rows.values()];
}
/** The rank of everyone on that earlier ladder, without the Emperor of today. */
export const ranksBeforeLastEvent=(rows:readonly Placed[]|null,emperorPlayerId:string|null):ReadonlyMap<string,number>=>
  new Map(rankSeasonStandings((rows??[]).filter(row=>row.playerId!==emperorPlayerId).map(row=>({...row,steamName:''}))).map(row=>[row.playerId,row.rank]));
/** One calculation for the live ladder and the final standings. */
export const readLadder=(input:Season&{players:Map<string,Player>;emperorPlayerId:string|null})=>
  rankLadder(seasonRows(input),input.players,input.emperorPlayerId);

/** First place on the ladder, shared on a full tie. A ladder without any points has no Champion. */
export const seasonChampions=(ladder:readonly {playerId:string;rank:number;leaguePoints:number}[]):string[]=>
  ladder.filter(row=>row.rank===1&&row.leaguePoints>0).map(row=>row.playerId).sort();

/** Per-Event changes, stored only on the server. Keep IDs and exact units so a change of Emperor
 * can be applied to both sides of any comparison, without rebuilding the page. */
type Change=[playerId:string,units:number,mainWins:number,warmupWins:number];
type EventChange={eventId:string;settled:boolean;changes:Change[]};
export type ViewerStanding={state:'RANKED';before:number;after:number}|{state:'UNRANKED'|'BASELINE'|'UNAVAILABLE'};

export function eventHistory({events,matches,ledger,standings,revoked}:Omit<Season,'records'>&{
  events:readonly Row[];revoked:readonly {matchId:string}[];
}):EventChange[]|null{
  // Missing ledger entries must not look like a newcomer or an unchanged position.
  const balance=new Map<string,number>(),byMatch=new Map(matches.map(row=>[row.id,row.data()]));
  const awards=new Map<string,Row[]>(),groups=new Map<string,Map<string,FirebaseFirestore.DocumentData>>();
  const known=new Set(events.map(row=>row.id));
  for(const [id,battle] of byMatch){
    const group=groups.get(battle.eventId)??new Map<string,FirebaseFirestore.DocumentData>();
    group.set(id,battle);groups.set(battle.eventId,group);
  }
  for(const document of ledger){
    const entry=document.data(),id=entry.sourceMatchId??entry.matchId,battle=byMatch.get(id);
    const units=entry.amountUnits??entry.amount*POINT_UNITS;
    if(!known.has(entry.eventId??battle?.eventId)||!entry.playerId||!Number.isSafeInteger(units)||!battle||entry.eventId!=null&&entry.eventId!==battle.eventId)return null;
    balance.set(entry.playerId,(balance.get(entry.playerId)??0)+units);
    const group=awards.get(battle.eventId)??[];
    group.push(document);awards.set(battle.eventId,group);
  }
  for(const standing of standings){
    const data=standing.data(),player=data.playerId??standing.id;
    if((balance.get(player)??0)!==(data.leaguePointUnits??Number(data.leaguePoints??0)*POINT_UNITS))return null;
    balance.delete(player);
  }
  if([...balance.values()].some(value=>value!==0))return null;
  const over=events.filter(row=>['COMPLETED','CANCELLED'].includes(row.data().status)&&(row.data().status==='COMPLETED'||groups.has(row.id)));
  if(over.some(row=>!Number.isFinite(start(row))))return null;
  const history:EventChange[]=[],withdrawn=new Set(revoked.map(row=>row.matchId));
  for(const event of over.sort(eventOrder)){
    const battles=groups.get(event.id)??new Map<string,FirebaseFirestore.DocumentData>();
    const data=event.data(),matchesHere=[...battles.values()];
    const settled=eventSettled(data,matchesHere);
    if(data.status==='COMPLETED'&&!settled&&!mainNotPlayed(data,matchesHere))break;
    // A held or withdrawn result makes the comparison ambiguous from this Event onward.
    if([...battles].some(([matchId,m])=>withdrawn.has(matchId)||m.activeResultDisputeId||
      (m.canonicalResult&&!m.replacementMatchId&&(awardsUnavailable({matchId,...m})||m.scoringState==='PLACEMENTS_PENDING'))))break;
    const changes=placedRows(battles,awards.get(event.id)??[]).map((row):Change=>
      [row.playerId,row.leaguePointUnits,row.mainEventWins,row.warmupWins]);
    history.push({eventId:event.id,settled,changes});
  }
  return history;
}

/** Re-use the Season ladder's ties, win tiebreakers and exclusion of the current Emperor. */
export function standingAtEvent(history:readonly EventChange[]|null,eventId:string,viewer:string,emperor:string,earned:number):ViewerStanding{
  if(viewer===emperor)return {state:'UNRANKED'};
  const totals=new Map<string,Placed>();
  const rank=()=>ranksBeforeLastEvent([...totals.values()],emperor).get(viewer);
  for(const event of history??[]){
    const target=event.eventId===eventId;
    const before=target?rank():undefined;
    for(const [playerId,units,main,warmup] of event.changes){
      const row=totals.get(playerId)??{playerId,leaguePointUnits:0,leaguePoints:0,mainEventWins:0,warmupWins:0};
      row.leaguePointUnits+=units;row.leaguePoints=row.leaguePointUnits/POINT_UNITS;
      row.mainEventWins+=main;row.warmupWins+=warmup;
      totals.set(playerId,row);
    }
    if(!target)continue;
    const after=rank();
    const change=event.changes.find(([id])=>id===viewer);
    if(!event.settled||after==null||!change||change[1]!==Math.round(earned*POINT_UNITS))return {state:'UNAVAILABLE'};
    return before==null?{state:'BASELINE'}:{state:'RANKED',before,after};
  }
  return {state:'UNAVAILABLE'};
}

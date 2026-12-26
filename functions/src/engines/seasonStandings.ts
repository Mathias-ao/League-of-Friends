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
/** The points before the last settled Event of the Season, added up from the ledger: only Events that began earlier and are
 * over, under the same rules as the live ladder. An Event still running never shows here. Null without an earlier settled one. */
export function rowsBeforeLastEvent({events,matches,ledger}:Pick<Season,'matches'|'ledger'>&{events:readonly Row[]}):Placed[]|null{
  const start=(row:Row)=>(row.data().startsAt??row.data().completedAt)?.toMillis()??Infinity;
  const over=events.filter(row=>['COMPLETED','CANCELLED'].includes(row.data().status)).sort((a,b)=>start(a)-start(b)||(a.id<b.id?-1:1));
  const settled=over.filter(event=>eventSettled(event.data(),matches.map(row=>row.data()).filter(match=>match.eventId===event.id)));
  if(settled.length<2)return null;
  const earlier=new Set(over.slice(0,over.indexOf(settled.at(-1)!)).map(event=>event.id));
  const battles=new Map(matches.filter(row=>earlier.has(row.data().eventId)).map(row=>[row.id,row.data()]));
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

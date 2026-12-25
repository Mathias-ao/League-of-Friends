import {maskUnavailableSeasonAwards,rankSeasonStandings,type PointLedgerRow,type ScoringMatchState} from './seasonPoints.js';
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
/** One calculation for the live ladder and the final standings. */
export const readLadder=(input:Season&{players:Map<string,Player>;emperorPlayerId:string|null})=>
  rankLadder(seasonRows(input),input.players,input.emperorPlayerId);

/** First place on the ladder, shared on a full tie. A ladder without any points has no Champion. */
export const seasonChampions=(ladder:readonly {playerId:string;rank:number;leaguePoints:number}[]):string[]=>
  ladder.filter(row=>row.rank===1&&row.leaguePoints>0).map(row=>row.playerId).sort();

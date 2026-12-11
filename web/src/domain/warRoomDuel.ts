import {isolatedStagingProject} from './stagingProject';

/** Formal Duels are default off: this build must be told, and only the isolated EU project may be. */
export function warRoomDuelEnabled(env:Record<string,string|boolean|undefined>|undefined){
  return env?.VITE_AOF_WAR_ROOM_DUEL==='v1'&&isolatedStagingProject(env);
}

export type DuelStatus='INVITED'|'COUNTERED'|'ARRANGED'|'IN_PLAY'|'RESOLVED'|'DECLINED'|'WITHDRAWN'|'EXPIRED'|'CANCELLED'|'INVALIDATED';
export interface DuelTerms{map:string;civilizations:string;victory:'CONQUEST'|'STANDARD'}
/** What `getMyWarRoomDuels` returns for one of the viewer's challenges. The server decides every state. */
export interface DuelRow{
  contractId:string;revision:number;status:DuelStatus;issuerPlayerId:string;opponentPlayerId:string;terms:DuelTerms;
  offeredTimes:number[];agreedAtMs:number|null;rescheduleBy:string|null;cancelBy:string|null;
  fee:number;reservation:'HELD'|'SPENT'|'RELEASED'|string;feeReview:'SHORTFALL'|null;completeByMs:number|null;
  matchId:string|null;outcome:{winningPlayerIds:string[]}|null;expiresAtMs:number|null;independentReviewer:boolean;
}
export interface DuelsRead{version:string;fee:number;availableGold:number;duels:DuelRow[]}
export type DuelAnswer=
  |{action:'ACCEPT';time?:number}|{action:'DECLINE'}|{action:'WITHDRAW'}|{action:'CANCEL'}
  |{action:'COUNTER'|'RESCHEDULE';times:number[]};
export interface DuelIssue{opponentPlayerId:string;requestId:string;times:number[];terms:DuelTerms}

const OPEN:DuelStatus[]=['INVITED','COUNTERED','ARRANGED','IN_PLAY'];
export const duelIsOpen=(row:DuelRow)=>OPEN.includes(row.status);
/** Whose move it is, from the viewer's side only; never inferred from standing. */
export function duelTurn(row:DuelRow,viewerId:string):'ANSWER'|'WAIT'|'PLAY'|'NONE'{
  const mine=row.issuerPlayerId===viewerId;
  if(row.status==='INVITED')return mine?'WAIT':'ANSWER';
  if(row.status==='COUNTERED')return mine?'ANSWER':'WAIT';
  if(row.status==='ARRANGED'||row.status==='IN_PLAY')return 'PLAY';
  return 'NONE';
}
/** Honest wording for a row's Gold: reserved, spent, returned, or held for review. */
export function duelFeeText(row:DuelRow){
  if(row.feeReview==='SHORTFALL')return `${row.fee} Gold held for review`;
  if(row.reservation==='HELD')return `${row.fee} Gold reserved`;
  if(row.reservation==='SPENT')return `${row.fee} Gold spent`;
  return `${row.fee} Gold returned`;
}

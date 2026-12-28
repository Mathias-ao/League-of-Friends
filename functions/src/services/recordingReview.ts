import {HttpsError} from 'firebase-functions/v2/https';
import type {DocumentData,DocumentReference,Transaction} from 'firebase-admin/firestore';
import {playedMap} from '../engines/playedMap.js';
import {deriveRecordingOutcome,type OutcomeReviewCode} from '../engines/recordingOutcome.js';
import {readEvidence} from './evidenceReader.js';

/** What the Emperor confirms when a Battle played on another map than announced shall count (owner, 28 December 2026;
 * 02 §Another map than announced). `otherReasons` repeats every other known reason, so that none is overlooked. */
export interface MapExceptionRequest {announcedMaps:string[];recordedMap:string;otherReasons:string[]}
/** Kept on the Game with the accepted result, bound to the exact recording. */
export interface MapException {sourceHash:string;announcedMaps:string[];recordedMap:string}

const names=(value:unknown)=>Array.isArray(value)&&value.length<=100&&value.every(row=>typeof row==='string'&&row.length<=200);
export const isMapExceptionRequest=(value:any):value is MapExceptionRequest=>!!value&&typeof value==='object'&&names(value.announcedMaps)&&
  typeof value.recordedMap==='string'&&value.recordedMap.length<=200&&names(value.otherReasons);

const settings=(match:DocumentData,game:DocumentData)=>game.gameConfigSnapshot??match.gameConfigSnapshot;
/** Everything the Emperor must know before deciding about the recording that counts today. */
export function recordingReview(match:DocumentData,game:DocumentData,source:DocumentData){
  const map=playedMap(settings(match,game),source.matchFacts),derived=deriveRecordingOutcome(match,game,source);
  const late=source.timingQualification==='ADMIN_REVIEW_REQUIRED',stored=source.outcomeQualification?.code;
  const codes=new Set<OutcomeReviewCode>([...(map.kind==='OTHER'?['MAP_MISMATCH' as const]:[]),...derived.codes,
    ...(late?['TIMING' as const]:[]),...(stored==='ALREADY_USED'?['ALREADY_USED' as const]:[])]);
  return {sourceHash:source.sourceHash as string,mapKind:map.kind,announcedMaps:map.expected,recordedMap:map.name,reasons:[...codes],
    /** The side the recording itself proves as the winner, if it does. */
    provenWinnerTeam:derived.outcome?.winnerTeam??(derived as {provenWinnerTeam?:number|null}).provenWinnerTeam??null,
    mapExceptionRequired:map.kind==='OTHER'};
}

const same=(a:unknown,b:readonly string[])=>Array.isArray(a)&&a.length===b.length&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
/** Refuses the ordinary acceptance of a proven other map, and an exception that does not fit the recording. Null: no
 * exception is needed. Unknown or contradicting map evidence stays an ordinary review. */
export function requiredMapException(match:DocumentData,game:DocumentData,source:DocumentData,request?:MapExceptionRequest|null):MapException|null{
  const {sourceHash,announcedMaps,recordedMap,reasons,mapExceptionRequired}=recordingReview(match,game,source);
  if(!mapExceptionRequired){
    if(request)throw new HttpsError('failed-precondition','This recording does not prove another map. Use the ordinary review.');
    return null;
  }
  const otherReasons=reasons.filter(code=>code!=='MAP_MISMATCH'),details={code:'MAP_MISMATCH',announcedMaps,recordedMap,otherReasons};
  if(!request)throw new HttpsError('failed-precondition','The recording proves another map than announced. It can only be accepted as an explicit exception that names both maps.',details);
  if(!same(request.announcedMaps,announcedMaps)||request.recordedMap!==recordedMap||!same(request.otherReasons,otherReasons))
    throw new HttpsError('aborted','The maps or reasons differ from what was reviewed. Review the recording again.',details);
  return {sourceHash,announcedMaps,recordedMap:recordedMap!};
}

/** The exception waives the map alone. Where the recording proves the winner, no other side may be named. */
export function assertProvenWinner(match:DocumentData,game:DocumentData,source:DocumentData,winningPlayerIds:readonly string[]){
  const team=recordingReview(match,game,source).provenWinnerTeam;
  if(team!==null&&(game.players??[]).some((player:{playerId:string;team:number})=>(player.team===team)!==winningPlayerIds.includes(player.playerId)))
    throw new HttpsError('failed-precondition','The recording proves that the other side won.');
}

/** A result reported or confirmed without the recording must not pass over what the current recording proves. */
export async function assertNoOtherMap(tx:Transaction,gameRef:DocumentReference,match:DocumentData,game:DocumentData){
  if(typeof game.activeReplayStatisticsId!=='string')return;
  const {source}=await readEvidence(gameRef,game.activeReplayStatisticsId,tx);
  if(source)requiredMapException(match,game,source);
}

/** The exception behind today's result. It ends with the recording it was given for. */
export const currentMapException=(game:DocumentData):MapException|null=>{
  const kept=game.recordingMapException;
  return kept&&kept.sourceHash===game.activeReplayStatisticsId?{sourceHash:kept.sourceHash,announcedMaps:kept.announcedMaps,recordedMap:kept.recordedMap}:null;
};

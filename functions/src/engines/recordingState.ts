import type {DocumentData} from 'firebase-admin/firestore';
import type {UploadState} from '../services/recordingIngress.js';
import {playedMap} from './playedMap.js';
import {deriveRecordingOutcome} from './recordingOutcome.js';

/** What every list and page tells about the recording of an open Game. Codes and official map names only: no recording
 * name, no file name, no reviewer's words. */
export interface RecordingState {
  gameId:string;gameNumber:number;
  state:'PROCESSING'|'NAMES_NEED_REVIEW'|'AWAITING_REVIEW'|'FAILED';
  /** Null only while the recording is being read. The maps are named only for MAP_MISMATCH, a proven other map. */
  reason:{code:string;expectedMaps?:string[];recordedMap?:string}|null;
  /** A newer upload failed. The earlier recording described above is still the current one. */
  failedReplacement?:{code:string};
}

const OPEN=['READY','ACTIVE','AWAITING_CONFIRMATION'],CLOSED_GAMES=['COMPLETED','CANCELLED','VOID','SUPERSEDED','REMAKE','NO_CONTEST'];
/** Only while its result is open. An accepted result and a dispute have their own states. */
export const awaitsRecording=(match:DocumentData)=>OPEN.includes(match.status)&&!match.canonicalResult&&!match.activeResultDisputeId&&
  !match.replacementMatchId&&match.opponentKind!=='AI';

/** Why the recording that counts today has not become the official result. */
function review(match:DocumentData,game:DocumentData,source:DocumentData):Pick<RecordingState,'state'|'reason'>{
  const stored=source.outcomeQualification;
  // The result is resolved right after the recording was read.
  if(!stored)return {state:'PROCESSING',reason:null};
  const map=playedMap(game.gameConfigSnapshot??match.gameConfigSnapshot,source.matchFacts);
  if(map.kind==='OTHER')return {state:'AWAITING_REVIEW',reason:{code:'MAP_MISMATCH',expectedMaps:map.expected,recordedMap:map.name!}};
  // Reviews stored before 28 December 2026 carry no code. The same facts give it again.
  const code=stored.code??(source.timingQualification==='ADMIN_REVIEW_REQUIRED'?'TIMING':deriveRecordingOutcome(match,game,source).code)??'OTHER';
  return {state:code==='NAMES_UNRESOLVED'?'NAMES_NEED_REVIEW':'AWAITING_REVIEW',reason:{code}};
}

/** `source` is the verified active recording, null while its evidence cannot be used. */
export function recordingState(match:DocumentData,gameId:string,game:DocumentData,newest:UploadState|null,
  source:DocumentData|null,unreadable:string|null=null):RecordingState|null{
  if(!awaitsRecording(match)||game.canonicalResult||game.activeResultDisputeId||CLOSED_GAMES.includes(game.status))return null;
  const base={gameId,gameNumber:Number(game.gameNumber??0)},upload=newest?.gameId===gameId?newest:null,active=game.activeReplayStatisticsId;
  if(upload?.state==='PROCESSING')return {...base,state:'PROCESSING',reason:null};
  if(!active){
    if(!upload)return null;
    const reason={code:upload.code??'OTHER'};
    return {...base,reason,state:upload.state==='PENDING_VERSION'?'AWAITING_REVIEW':reason.code==='NAMES_UNRESOLVED'?'NAMES_NEED_REVIEW':'FAILED'};
  }
  const current=source?review(match,game,source):{state:'AWAITING_REVIEW' as const,reason:{code:unreadable==='UNSUPPORTED_BUILD'?'VERSION_UNSUPPORTED':'OTHER'}};
  return {...base,...current,...(upload&&upload.sourceHash!==active?{failedReplacement:{code:upload.code??'OTHER'}}:{})};
}

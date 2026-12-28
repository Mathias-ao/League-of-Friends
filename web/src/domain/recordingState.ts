import type {MatchRecord} from './league';

/** What the server tells about the recording of an open Game: codes and official map names, never a sentence. */
export interface RecordingState {
  gameId:string;gameNumber:number;state:'PROCESSING'|'NAMES_NEED_REVIEW'|'AWAITING_REVIEW'|'FAILED';
  reason:{code:string;expectedMaps?:string[];recordedMap?:string}|null;
  /** A newer upload failed; the recording described above is still the current one. */
  failedReplacement?:{code:string};
}
const words:Record<string,string>={
  MAP_UNKNOWN:'The map in the recording is not known to the league.',MAP_MODDED:'The recording shows a modified map.',
  MAP_CONFLICTING:'The recording contradicts itself about the map.',MAP_UNVERIFIED:'The map could not be compared with the announced one.',
  MAP_STYLE_DIFFERS:'The map style differs from the announced one.',VERSION_NOT_VALIDATED:'This version of the game has not been checked by the league yet.',
  VERSION_UNSUPPORTED:'The recording is saved. This version of the game cannot be read yet.',SETTINGS_UNSUPPORTED:'The recording is saved, but its scenario, mod or settings cannot be read.',
  RULES_DIFFER:'The game settings differ from the announced rules.',TEAMS_DIFFER:'The teams differ from the agreed ones.',
  FFA_RESULT:'The Emperor confirms who won this free-for-all.',OUTCOME_UNPROVEN:'The recording does not show one clear winner.',
  TIMING:'The recording arrived after the Warmup window.',ALREADY_USED:'This Game is already attached to another Battle.',
  NAMES_UNRESOLVED:'The names in the recording could not be matched to the players.',ROSTER_DIFFERS:'The recording has another number of players.',
  INTERRUPTED:'The upload was interrupted.',INVALID_FILE:'The file is not a readable recording.',PROCESSING_FAILED:'The recording could not be processed.',
  MAP_MISMATCH:'The recording was played on another map than the announced one.',
};
export function reasonText(reason:RecordingState['reason']|undefined,failed=false):string{
  if(reason?.code==='MAP_MISMATCH'&&reason.expectedMaps?.length&&reason.recordedMap)return `Announced: ${reason.expectedMaps.join(' or ')} · Recorded: ${reason.recordedMap}`;
  return words[reason?.code??'']??(failed?'The recording could not be used.':'The Emperor checks this recording.');
}
export function recordingLabel(state:RecordingState['state']):string{
  return {PROCESSING:'The recording is being read',NAMES_NEED_REVIEW:'Recording names need review',AWAITING_REVIEW:'Awaiting the Emperor’s review',FAILED:'The recording could not be used'}[state];
}
const order:RecordingState['state'][]=['AWAITING_REVIEW','NAMES_NEED_REVIEW','PROCESSING','FAILED'];
/** The one recording that speaks for a Battle of several Games. */
export const leadingRecording=(match:Pick<MatchRecord,'recordings'>):RecordingState|null=>
  [...match.recordings??[]].sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||a.gameNumber-b.gameNumber)[0]??null;
/** Still to be played, as far as anyone knows: no recording waits, and none could not be read. */
export const awaitsPlay=(match:Pick<MatchRecord,'recordings'>)=>match.recordings!==null&&!match.recordings?.length;

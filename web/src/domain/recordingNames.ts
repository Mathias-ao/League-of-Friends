/** The Emperor's view of the names in one recording. It is the only place where a recording name is ever shown. */
export interface RecordingNames {
  revision:number;editable:boolean;
  review:{reviewedBy:{playerId:string;name:string};reviewedAt:string|null;reason:string}|null;
  starters:{playerId:string;name:string;confirmedName:string|null;olderBattles:number;
    /** Seen in other Games: a hint for the Emperor, never a recognition. */
    seen:{name:string;matchId:string;gameId:string;eventId:string|null;playedAt:string|null;confirmedByHand:boolean}[]}[];
  recording:{fileName:string|null;names:{replaySlot:number;recordingName:string;playerId:string|null}[]}|null;
}
/** The same name, whatever its capitals, width or spaces. */
export const plain=(name:string)=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');
/** What is wrong with the names, by player, compared the way the server compares them. */
export function nameProblems(starters:RecordingNames['starters'],names:Record<string,string>):Record<string,string>{
  const problems:Record<string,string>={};
  for(const {playerId} of starters){
    const own=plain(names[playerId]??'');
    if(!own)problems[playerId]='Choose the name in the recording.';
    else if(starters.some(other=>other.playerId!==playerId&&plain(names[other.playerId]??'')===own))problems[playerId]='The same name cannot belong to two players.';
  }
  return problems;
}
export interface MapReview {sourceHash:string;mapKind:string;announcedMaps:string[];recordedMap:string|null;reasons:string[];provenWinnerTeam:number|null;mapExceptionRequired:boolean}
export interface MapExceptionInput {announcedMaps:string[];recordedMap:string|null;otherReasons:string[]}
/** The exception the Emperor confirms names exactly what was shown to them. */
export const mapExceptionOf=(review:MapReview|null|undefined):MapExceptionInput|undefined=>review?.mapExceptionRequired
  ?{announcedMaps:review.announcedMaps,recordedMap:review.recordedMap,otherReasons:review.reasons.filter(code=>code!=='MAP_MISMATCH')}:undefined;

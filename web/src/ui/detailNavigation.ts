import type {RetainerProfileContext,VisiblePair} from '../domain/warRoomPresentation';
import {officialWinners,type LeagueRepository,type LeagueSnapshot,type MatchRecord,type PlayerRecord} from '../domain/league';

export type EventTab='briefing'|'battles'|'main'|'scouts'|'roundoff';
export type EventReturnContext={audit?:boolean;id:string;tab:EventTab;uid:string|null|undefined;playerId:string|undefined;seasonId:string|undefined;epoch:number};
export type WarRoomProfileSelection=RetainerProfileContext & {pair?:VisiblePair};
export type DetailSelection={type:'event'|'match'|'player';id:string;request:number;openChronicle?:boolean;/** Opened at the Emperor's own controls. */ controls?:boolean;eventTab?:EventTab;returnEvent?:EventReturnContext;room?:WarRoomProfileSelection};
export function summaryPlayer(snapshot:LeagueSnapshot,id:string):PlayerRecord|null {
  return [snapshot.viewer,...snapshot.players,...snapshot.standings,
    ...snapshot.matches.flatMap(match=>match.participants)].find(player=>player?.playerId===id)??null;
}
/** Public summary dependencies only. Never cache a private projection or treat
 * a remembered full detail as current action authority. */
export function detailRevision(snapshot:LeagueSnapshot,selection:DetailSelection,uid:string|null|undefined){
  const {type,id}=selection;
  const matches=snapshot.matches.filter(match=>type==='match'?match.matchId===id:
    type==='event'?match.eventId===id:match.participants.some(player=>player.playerId===id));
  return JSON.stringify([uid,snapshot.membership,[snapshot.viewer?.playerId,snapshot.viewer?.role,snapshot.emperor?.playerId],snapshot.season,
    snapshot.enteredSeason,snapshot.hasLeagueHistory,type,id,
    type==='player'?summaryPlayer(snapshot,id):snapshot.events.find(event=>event.eventId===
      (type==='event'?id:matches[0]?.eventId)),matches]);
}
/** An open detail that knows more than the league's own list: another state, a newer official result, or a recording the
 * list does not name yet. The list, the profiles and the Event behind it are then read again. Null: the list keeps up. */
export function leagueBehind(snapshot:LeagueSnapshot,matches:MatchRecord[]):string|null{
  const recordings=(match:MatchRecord)=>match.recordings?.map(row=>row.gameId+':'+row.state).sort().join();
  const ahead=matches.filter(match=>{
    const listed=snapshot.matches.find(row=>row.matchId===match.matchId);
    if(!listed)return false;
    return listed.status!==match.status||
      !!officialWinners(match)&&(!officialWinners(listed)||(match.result?.revision??0)>(listed.result?.revision??0))||
      match.recordings!==undefined&&listed.recordings!==null&&(recordings(match)??'')!==(recordings(listed)??'');
  });
  return ahead.length?JSON.stringify(ahead.map(match=>[match.matchId,match.status,match.result?.revision,recordings(match)])):null;
}
/** The league has caught up with this detail, and holds nothing newer. */
export const leagueAgrees=(snapshot:LeagueSnapshot,matches:MatchRecord[])=>leagueBehind(snapshot,matches)===null&&
  matches.every(match=>(snapshot.matches.find(row=>row.matchId===match.matchId)?.result?.revision??0)<=(match.result?.revision??0));
/** Coalesce only in-flight reads, bounded and owned by one mounted App.
 * Completion evicts the promise, so warm reopen always validates authority. */
export function detailRequests(){
  const pending=new Map<string,Promise<unknown>>();
  return {read<T>(key:string,load:()=>Promise<T>):Promise<T>{
    const existing=pending.get(key);if(existing)return existing as Promise<T>;
    const task=Promise.resolve().then(load);pending.set(key,task);
    if(pending.size>8)pending.delete(pending.keys().next().value!);
    void task.finally(()=>{if(pending.get(key)===task)pending.delete(key);}).catch(()=>{});
    return task;
  },clear:()=>pending.clear()};
}
export type DetailRequests=ReturnType<typeof detailRequests>;
export function accessCurrent(repository:LeagueRepository,uid:string|null|undefined){
  return !repository.currentAuthUid||repository.currentAuthUid()===uid;
}

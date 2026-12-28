import {leadingRecording,recordingLabel,reasonText} from './recordingState';
import {isWarmupMatch,type EventRecord,type LeagueSnapshot,type MatchRecord} from './league';

const PAST=['COMPLETED','CANCELLED','VOID','SUPERSEDED'];
/** Settled or set aside. Everything else still awaits something, a dispute included. */
export const isPastBattle=(match:MatchRecord)=>PAST.includes(match.status)||!!match.replacementMatchId;
const time=(value:string|null|undefined)=>{const at=Date.parse(value??'');return Number.isFinite(at)?at:null;};

export type BattleState='review'|'reading'|'failed'|'unread'|'confirm'|'active'|'ready'|'opens'|'disputed'|'completed'|'pending'|'set-aside';
/** The one state of a Battle, for every page. An open Battle follows its recording first, then its stored status.
 * A completed Battle without an official result stays pending. */
export function battleState(match:MatchRecord,now:number):{state:BattleState;label:string;detail?:string}{
  if(match.replacementMatchId||match.status==='SUPERSEDED')return {state:'set-aside',label:'Replaced'};
  if(match.status==='CANCELLED'||match.status==='VOID')return {state:'set-aside',label:match.status==='VOID'?'Void':'Cancelled'};
  if(match.status==='DISPUTED')return {state:'disputed',label:'Disputed'};
  if(match.status==='COMPLETED')return match.result?.winningPlayerIds?.length?{state:'completed',label:'Completed'}:{state:'pending',label:'Result pending'};
  if(match.recordings===null)return {state:'unread',label:'Recording status could not be read'};
  const recording=leadingRecording(match);
  if(recording)return {state:recording.state==='PROCESSING'?'reading':recording.state==='FAILED'?'failed':'review',label:recordingLabel(recording.state),
    ...(recording.reason?{detail:reasonText(recording.reason,recording.state==='FAILED')}:{})};
  if(match.status==='AWAITING_CONFIRMATION')return {state:'confirm',label:'Awaiting confirmation'};
  if(match.status==='ACTIVE')return {state:'active',label:'Under way'};
  if(match.status==='READY')return (time(match.playOpensAt)??0)>now?{state:'opens',label:'Opens soon'}:{state:'ready',label:'Ready to play'};
  return {state:'opens',label:'In preparation'};
}

type Fighter=MatchRecord['participants'][number];
export interface BattleSide {team:number|null;players:Fighter[];won:boolean|null}
export type BattleShape='duel'|'teams'|'assembly';
/** Who stands against whom, from the recorded teams alone. Without two teams there are only individuals. */
export function battleSides(match:MatchRecord):{shape:BattleShape;sides:BattleSide[]}{
  const winners=match.status==='COMPLETED'&&!match.replacementMatchId?match.result?.winningPlayerIds??[]:[];
  const known=winners.length>0&&winners.every(id=>match.participants.some(player=>player.playerId===id));
  const side=(team:number|null,players:Fighter[]):BattleSide=>({team,players,won:known?players.some(player=>winners.includes(player.playerId)):null});
  const players=[...match.participants].sort((a,b)=>(a.slot??0)-(b.slot??0)),teams=[...new Set(players.map(player=>player.team))];
  if(players.length===2&&match.opponentKind!=='AI')return {shape:'duel',sides:players.map(player=>side(null,[player]))};
  if(match.format!=='FFA'&&players.every(player=>player.team!=null)&&(teams.length>=2&&teams.length<players.length||match.opponentKind==='AI'))
    return {shape:'teams',sides:teams.map(team=>side(team!,players.filter(player=>player.team===team)))};
  return {shape:'assembly',sides:players.map(player=>side(null,[player]))};
}

export interface BattleOrigin {event:EventRecord|null;number:number|null;act:'Warmup'|'Main Battle'|null}
export function battleOrigin(match:MatchRecord,events:EventRecord[]):BattleOrigin{
  const event=events.find(row=>row.eventId===match.eventId)??null;
  const at=event?events.filter(row=>row.status!=='CANCELLED').indexOf(event):-1;
  return {event,number:at<0?null:at+1,act:event?isWarmupMatch(match)?'Warmup':'Main Battle':null};
}

const urgency:Record<BattleState,number>={confirm:0,failed:1,active:1,ready:2,review:3,reading:3,unread:3,disputed:3,opens:4,pending:5,completed:6,'set-aside':7};
/** What still awaits, by date; and the viewer's own most pressing Battle, if there is one. */
export function awaitingBattles(snapshot:Pick<LeagueSnapshot,'matches'|'viewer'>,now:number){
  const due=(match:MatchRecord)=>time(match.playClosesAt)??time(match.playOpensAt)??Infinity;
  const rows=snapshot.matches.filter(match=>!isPastBattle(match)).sort((a,b)=>due(a)-due(b)||a.matchId.localeCompare(b.matchId));
  const viewerId=snapshot.viewer?.playerId,own=rows.filter(match=>!!viewerId&&match.participants.some(player=>player.playerId===viewerId));
  const featured=[...own].sort((a,b)=>urgency[battleState(a,now).state]-urgency[battleState(b,now).state]||due(a)-due(b))[0]??null;
  return {featured,others:rows.filter(match=>match!==featured)};
}
export const pastBattles=(matches:MatchRecord[],oldest=false)=>{
  const at=(match:MatchRecord)=>time(match.completedAt)??time(match.playClosesAt)??time(match.playOpensAt)??0;
  return matches.filter(isPastBattle).sort((a,b)=>(oldest?at(a)-at(b):at(b)-at(a))||a.matchId.localeCompare(b.matchId));
};

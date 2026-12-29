import {readFileSync,readdirSync} from 'node:fs';
import type {EventDetail,EventRoundoff,LeagueSnapshot,MatchDetail,PlayerProfile,PlayerRecord} from '../../src/domain/league';

/** The answers of one viewer as they arrive, before the website puts them together. */
export interface ViewerAnswers {
  bootstrap:{generatedAt:string;viewer:PlayerRecord;activeSeason:LeagueSnapshot['season'];emperor:PlayerRecord|null;leaderboard:PlayerRecord[]};
  directory:{players:PlayerRecord[];events:LeagueSnapshot['events'];matches:LeagueSnapshot['matches'];enteredSeason:boolean};
  eventEssential:EventDetail;eventRoundoff:{eventId:string;roundoff:EventRoundoff;recordings?:EventRoundoff['recordings']};
  match:MatchDetail;profiles:Record<string,PlayerProfile>;
}
/** `statistics` has passed the gateway and is the same for every viewer. */
export type ServerAnswers=Record<'player'|'member'|'emperor',ViewerAnswers>&{statistics:Record<'match'|'season',{games:unknown[];unavailableGames:number;awaitingReview?:number}>};

const folder=new URL('../../../contracts/website-reads/',import.meta.url);
/** Every state for which the server has written its answers. */
export const serverStates=()=>readdirSync(folder).filter(name=>name.endsWith('.json')).map(name=>name.slice(0,-5));
/** What the server really answers in this state, a fresh copy for each call. `player` is id-ada, `member` id-cleo. */
export const serverAnswers=(state:string)=>JSON.parse(readFileSync(new URL(state+'.json',folder),'utf8')) as ServerAnswers;

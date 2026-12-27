import {holderAt,type TrophyStanding} from '../engines/trophies.js';
import {WORN_PAGE} from '../pages/wornPage.js';
import {readPage} from './storedPages.js';

/** What a player wears beside their name (design 14 §17): one title, at most two High Distinctions, and every trophy held now. */
export interface Worn {title?:string;medals?:{name:string;rank:number|null}[];trophies?:string[]}
export const MEDALS_WORN=2;

/** Who wears what: the newest valid title and High Distinctions (owner, 27 December 2026). One small page for all players, and
 * the trophies the caller has read. It is an extra: when it cannot be read, the standings and the Battles answer without it. */
export async function readWorn(warRoomOpen:boolean,trophies:readonly TrophyStanding[]):Promise<(playerId:string)=>{worn?:Worn}>{
  const page=await readPage('worn',WORN_PAGE,{veiled:warRoomOpen}).catch(error=>{console.error('Worn honours unavailable',error);return null;});
  const now=Date.now(),players=(page?.veiled??page?.shared)?.players??{},held=trophies.map(trophy=>({name:trophy.name,playerId:holderAt(trophy,now)?.playerId}));
  return playerId=>{
    const own=Object.hasOwn(players,playerId)?players[playerId]:undefined,title=own?.titles[0];
    const medals=(own?.medals??[]).slice(0,MEDALS_WORN).map(({name,rank})=>({name,rank})),cups=held.filter(row=>row.playerId===playerId).map(row=>row.name).sort();
    return title||medals.length||cups.length?{worn:{...(title?{title:title.name}:{}),...(medals.length?{medals}:{}),...(cups.length?{trophies:cups}:{})}}:{};
  };
}

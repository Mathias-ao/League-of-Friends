import {holderAt,type TrophyStanding} from '../engines/trophies.js';
import {WORN_PAGE} from '../pages/wornPage.js';
import {readPage} from './storedPages.js';

/** What a player wears beside their name (design 14 §17): at most one of each. */
export interface Worn {title?:string;medal?:{name:string;rank:number|null};trophy?:string}

/** Who wears what: the newest valid honour of each kind (owner, 27 December 2026). One small page for all players, and the
 * trophies the caller has read. It is an extra: when it cannot be read, the standings and the Battles answer without it. */
export async function readWorn(warRoomOpen:boolean,trophies:readonly TrophyStanding[]):Promise<(playerId:string)=>{worn?:Worn}>{
  const page=await readPage('worn',WORN_PAGE,{veiled:warRoomOpen}).catch(error=>{console.error('Worn honours unavailable',error);return null;});
  const now=Date.now(),players=(page?.veiled??page?.shared)?.players??{},held=new Map<string,{name:string;fromMs:number}>();
  for(const trophy of trophies){
    const holder=holderAt(trophy,now),other=holder&&held.get(holder.playerId);
    if(holder&&(!other||holder.fromMs>other.fromMs||holder.fromMs===other.fromMs&&trophy.name<other.name))held.set(holder.playerId,{name:trophy.name,fromMs:holder.fromMs});
  }
  return playerId=>{
    const own=Object.hasOwn(players,playerId)?players[playerId]:undefined,title=own?.titles[0],medal=own?.medals[0],trophy=held.get(playerId);
    return title||medal||trophy?{worn:{...(title?{title:title.name}:{}),...(medal?{medal:{name:medal.name,rank:medal.rank}}:{}),...(trophy?{trophy:trophy.name}:{})}}:{};
  };
}

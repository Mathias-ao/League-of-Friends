import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {grandOpening} from '../domain/grandOpening.js';
import type {Player} from '../domain/types.js';
import {holderAt,type TrophyStanding} from '../engines/trophies.js';
import {WORN_PAGE,type Wardrobe,type Wearable} from '../pages/wornPage.js';
import {readTrophies} from './competitiveRecordsProjection.js';
import {readPage} from './storedPages.js';

/** What a player wears beside their name (design 14 §17): one title, at most two High Distinctions, and every trophy held now. */
export interface Worn {title?:string;medals?:{name:string;rank:number|null}[];trophies?:string[]}
export const MEDALS_WORN=2;
type Pick={awardId:string};
/** What the player decided. Without a word of theirs, and once nothing they chose is held any more, it is the newest. */
export interface WornChoice {title:'NEWEST'|'NONE'|Pick;medals:'NEWEST'|'NONE'|Pick[]}
const NOTHING:Wardrobe={titles:[],medals:[]};

/** What stands of a stored choice, and what is worn by it. A chosen honour that is not held, or not to be seen yet, counts as not chosen. */
export function wear({titles,medals}:Wardrobe,stored:Partial<WornChoice>|undefined):{choice:WornChoice;title:Wearable|undefined;medals:Wearable[]}{
  const title=typeof stored?.title==='object'?titles.find(row=>row.awardId===(stored.title as Pick).awardId):undefined;
  const picked=Array.isArray(stored?.medals)?stored.medals.flatMap(({awardId})=>medals.find(row=>row.awardId===awardId)??[]).slice(0,MEDALS_WORN):[];
  const choice:WornChoice={title:title?{awardId:title.awardId}:stored?.title==='NONE'?'NONE':'NEWEST',
    medals:picked.length?picked.map(({awardId})=>({awardId})):stored?.medals==='NONE'?'NONE':'NEWEST'};
  return {choice,title:choice.title==='NEWEST'?titles[0]:title,medals:choice.medals==='NEWEST'?medals.slice(0,MEDALS_WORN):picked};
}

/** Who wears what (owner, 27 December 2026). One small page for all players, their choices, and the trophies, which the
 * caller has read. It is an extra: when it cannot be read, the standings and the Battles answer without it. */
export async function readWorn(warRoomOpen:boolean,trophies:readonly TrophyStanding[],players:ReadonlyMap<string,Player>):Promise<(playerId:string)=>{worn?:Worn}>{
  const page=await readPage('worn',WORN_PAGE,{veiled:warRoomOpen}).catch(error=>{console.error('Worn honours unavailable',error);return null;});
  const now=Date.now(),wardrobes=(page?.veiled??page?.shared)?.players??{},held=trophies.map(trophy=>({name:trophy.name,playerId:holderAt(trophy,now)?.playerId}));
  return playerId=>{
    const {title,medals}=wear(Object.hasOwn(wardrobes,playerId)?wardrobes[playerId]:NOTHING,players.get(playerId)?.wornChoice);
    const cups=held.filter(row=>row.playerId===playerId).map(row=>row.name).sort();
    return title||medals.length||cups.length?{worn:{...(title?{title:title.name}:{}),...(medals.length?{medals:medals.map(({name,rank})=>({name,rank}))}:{}),...(cups.length?{trophies:cups}:{})}}:{};
  };
}

function choiceOf(request:unknown):Partial<WornChoice>{
  const refuse=():never=>{throw new HttpsError('invalid-argument','Choose one title and at most two High Distinctions.');};
  const pick=(value:unknown):Pick=>{
    const awardId=(value as Pick|null)?.awardId;
    return value&&typeof value==='object'&&Object.keys(value).length===1&&typeof awardId==='string'&&awardId.length>0&&awardId.length<=200?{awardId}:refuse();
  };
  if(!request||typeof request!=='object'||Array.isArray(request)||!Object.keys(request).length||Object.keys(request).some(key=>key!=='title'&&key!=='medals'))return refuse();
  const {title,medals}=request as {title?:unknown;medals?:unknown},words=['NEWEST','NONE'];
  if(Array.isArray(medals)&&(medals.length>MEDALS_WORN||new Set(medals.map(value=>pick(value).awardId)).size!==medals.length)||medals!==undefined&&!Array.isArray(medals)&&!words.includes(medals as string))return refuse();
  return {...(title===undefined?{}:{title:words.includes(title as string)?title as 'NONE':pick(title)}),
    // An empty list says the same as NONE.
    ...(medals===undefined?{}:{medals:Array.isArray(medals)?medals.length?medals.map(pick):'NONE':medals as 'NONE'})};
}

/** The player's own choice (design 14 §17). A kind that is left out stays as it is. Only what everyone may see on their
 * profile can be worn, and one answer covers everything else, so it never tells what is hidden or does not exist. */
export const setMyWornHonours=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request),wanted=choiceOf(request.data);
  const state=(await db.collection(collections.leagueState).doc(leagueStateDocumentId).get()).data(),opened=grandOpening(state?.personalityRevelation).open;
  const page=await readPage('worn',WORN_PAGE,{veiled:opened}),wardrobes=(page?.veiled??page?.shared)?.players??{};
  const own=Object.hasOwn(wardrobes,actor.playerId)?wardrobes[actor.playerId]:NOTHING;
  const {choice}=wear(own,wanted);
  for(const kind of ['title','medals'] as const)if(wanted[kind]!==undefined&&JSON.stringify(wanted[kind])!==JSON.stringify(choice[kind]))
    throw new HttpsError('failed-precondition','You cannot wear that honour now.');
  const ref=db.collection(collections.players).doc(actor.playerId);
  const player=await db.runTransaction(async tx=>{
    const before=(await tx.get(ref)).data() as Player,wornChoice={...before.wornChoice,...wanted};
    tx.update(ref,{wornChoice});
    return {...before,wornChoice};
  });
  const trophies=typeof state?.activeSeasonId==='string'?await readTrophies(state.activeSeasonId):[];
  const worn=(await readWorn(opened,trophies,new Map([[actor.playerId,player]])))(actor.playerId);
  return {worn:worn.worn??{},choice:wear(own,player.wornChoice).choice};
});

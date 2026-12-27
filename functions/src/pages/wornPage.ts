import type {Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {pageAward,publicHonours,type ProfileHonour} from './playerPage.js';

/** The one page of this kind: what every player could wear beside their name, for the standings and the Battles. */
export const WORN_PAGE='league';
export interface Wearable {awardId:string;name:string;rank:number|null}
/** The newest first. Only players who hold any are named. Trophies are read live, because they change with the clock. */
export interface Wardrobe {titles:Wearable[];medals:Wearable[]}
export interface WornPart {players:Record<string,Wardrobe>}

/** The newest first, and those of one day by name, so that the order never changes by itself. */
const newest=(honours:readonly ProfileHonour[],kind:ProfileHonour['kind']):Wearable[]=>honours.filter(row=>row.kind===kind)
  .sort((a,b)=>(b.firstAwardedAt??'').localeCompare(a.firstAwardedAt??'')||(a.name<b.name?-1:1)).map(({awardId,name,rank})=>({awardId,name,rank}));

/** What a player can wear, of the honours everyone sees on their profile. */
export const wardrobe=(honours:readonly ProfileHonour[]):Wardrobe=>({titles:newest(honours,'EPITHET'),medals:newest(honours,'HIGH_DISTINCTION')});

/** From the same public honours as every profile, so nothing shows here before it shows there. */
export async function buildWornPage(tx:Transaction,id:string):Promise<{shared:WornPart;private:{};veiled:WornPart}|null>{
  if(id!==WORN_PAGE)return null;
  const held=new Map<string,ReturnType<typeof pageAward>[]>();
  for(const document of (await tx.get(db.collectionGroup('achievements'))).docs){
    const playerId=document.ref.parent.parent?.id;
    if(playerId&&document.data().status==='ACTIVE')held.set(playerId,[...held.get(playerId)??[],pageAward(document)]);
  }
  const part=(warRoomOpen:boolean):WornPart=>({players:Object.fromEntries([...held].sort(([a],[b])=>a<b?-1:1).flatMap(([playerId,awards])=>{
    const own=wardrobe(publicHonours(awards,warRoomOpen));
    return own.titles.length||own.medals.length?[[playerId,own]]:[];
  }))});
  return {shared:part(false),private:{},veiled:part(true)};
}

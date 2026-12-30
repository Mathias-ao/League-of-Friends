import {createHash} from 'node:crypto';
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {standingAtEvent,type ViewerStanding} from '../engines/seasonStandings.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {byWeight,type EventHonour} from '../engines/eventHonours.js';
import {trophiesTaken} from '../engines/trophies.js';
import {readTrophies} from './competitiveRecordsProjection.js';
import {verdictSealed} from './eventTiming.js';
import {readPage} from './storedPages.js';

type Data=FirebaseFirestore.DocumentData;
/** The honours won in this Event's Battles, once the Verdict is open. */
async function honoursWon(event:Data,stored:readonly EventHonour[],battles:readonly {matchId:string}[]):Promise<EventHonour[]>{
  if(!['PUBLISHED','ACTIVE','COMPLETED'].includes(event.status))return [];
  const trophies=typeof event.seasonId==='string'?await readTrophies(event.seasonId):[];
  // A Battle under dispute is not official now, so it announces nothing even before the awards are rebuilt.
  const official=new Set(battles.map(battle=>battle.matchId));
  return [...stored.map(row=>({...row,matchIds:row.matchIds.filter(id=>official.has(id))})).filter(row=>row.matchIds.length),
    ...trophiesTaken(trophies,Date.now(),official)].sort(byWeight);
}

/** Secondary history must never take down the Verdict or alter its settlement revision. */
async function viewerPosition(season:string,eventId:string,viewer:string,earned:number):Promise<ViewerStanding>{
  try{
    const state=await db.collection(collections.leagueState).doc(leagueStateDocumentId).get();
    let emperor=state.data()?.currentEmperorPlayerId;
    if(!emperor){
      // Bootstrap uses the first active admin when no Emperor is designated.
      const admins=await db.collection(collections.players).where('role','==','ADMIN').get();
      emperor=admins.docs.find(row=>row.data().membershipStatus==='ACTIVE')?.id;
    }
    if(!emperor)return {state:'UNAVAILABLE'};
    if(emperor===viewer)return {state:'UNRANKED'};
    const page=await readPage('season',season,{current:shared=>!!shared.history?.some(row=>row.eventId===eventId&&row.settled)});
    return standingAtEvent(page?.shared.history??null,eventId,viewer,emperor,earned);
  }catch{
    return {state:'UNAVAILABLE'};
  }
}

/** The results of an Event and its Imperial Verdict, from the stored page. `event` is the Event as it is now: it decides
 * whether the Verdict is open. Before that the answer holds no points, Commendations or honours. */
export async function readEventRoundoff(eventId:string,viewerPlayerId?:string,event?:Data){
  const now=event??(await db.collection(collections.events).doc(eventId).get()).data()??{};
  const sealed=verdictSealed(now),page=await readPage('event',eventId,{owner:viewerPlayerId,veiled:!sealed});
  if(!page)throw new HttpsError('not-found','Event not found.');
  const {officialBattles,mainSettled,mainNotPlayed,pointsSettled,reckoning,sources}=page.shared,verdict=page.veiled;
  const honours=verdict?await honoursWon(now,verdict.honours,officialBattles):[];
  const revision=Number.parseInt(createHash('sha256').update(JSON.stringify([...(verdict?[verdict.points]:[]),officialBattles,mainSettled,...(verdict?[verdict.showcase]:[]),
    ...(honours.length?[honours]:[]),sources])).digest('hex').slice(0,8),16)||1;
  const unplayed=now.status==='COMPLETED'&&mainNotPlayed;
  const warmupClosed=now.warmupEnabled===false||(now.warmupClosesAt?.toMillis()??Infinity)<=Date.now();
  const own=page.own??{treasury:{total:0,entries:[]},placementPending:[],countedWarmup:null};
  const me=verdict?.points.find(row=>row.playerId===viewerPlayerId);
  const viewerStanding=me&&viewerPlayerId&&now.status==='COMPLETED'&&mainSettled&&pointsSettled&&typeof now.seasonId==='string'?
    await viewerPosition(now.seasonId,eventId,viewerPlayerId,me.warmup+me.main+me.placement+me.emperor):undefined;
  return {revision,...(viewerStanding?{viewerStanding}:{}),...(sealed?{sealed:true as const}:{}),points:verdict?.points??[],...(honours.length?{honours}:{}),officialBattles,mainSettled,
    /** Concluded, and its main Battle did not take place. There is no main result to wait for. */
    ...(unplayed?{mainNotPlayed:true as const}:{}),
    standingsSettled:(mainSettled||unplayed)&&pointsSettled&&(now.status==='COMPLETED'||['ACTIVE','PUBLISHED'].includes(now.status)&&warmupClosed),
    ...(verdict?{showcase:verdict.showcase}:{}),viewerWarmupSelection:own.countedWarmup,...(reckoning?{reckoning}:{}),
    ...(viewerPlayerId?{viewerTreasury:{...own.treasury,...(own.placementPending.length?{placementPending:own.placementPending}:{})}}:{})};
}

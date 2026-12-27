import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {db} from '../config/firebase.js';
import {isFfaReckoningFormat} from '../services/reckoningAuthority.js';
import {WORN_PAGE} from '../pages/wornPage.js';
import {asksForBuild,markPages,pageId,runStoredPage} from '../services/storedPages.js';

const region='europe-west1',retry=true;
type Row=FirebaseFirestore.DocumentData|undefined;
const versions=(event:{data?:{before:{data():Row};after:{data():Row}}})=>[event.data?.before.data(),event.data?.after.data()];
const holders=(...rows:Row[])=>rows.flatMap(row=>(row?.holders??[]).map((holder:Row)=>holder?.playerId)).filter(id=>typeof id==='string'&&id);
const of=(kind:'season'|'event'|'battle'|'statistics',id:unknown)=>typeof id==='string'&&id?[pageId(kind,id)]:[];
const players=(ids:string[])=>markPages(ids.map(id=>pageId('player',id)));

/** Each of these only marks the pages that show the changed document. The mark then starts one build for all of them. */
export const markPagesOnPlayerPart=onDocumentWritten({document:'players/{playerId}/{part}/{id}',region,retry},async event=>{
  if(['achievements','statistics','opponentStats','teammateStats'].includes(event.params.part))await players([event.params.playerId]);
  if(event.params.part==='achievements')await markPages([pageId('worn',WORN_PAGE)]);
});
export const markPagesOnSeasonPart=onDocumentWritten({document:'seasons/{seasonId}/{part}/{id}',region,retry},async event=>{
  const {seasonId,part,id}=event.params;
  if(part==='standings')await markPages([pageId('season',seasonId)]);
  else if(part==='statistics')await players([id]);
  else if(part==='replayRecords')await players(holders(...versions(event)));
});
export const markPagesOnPoints=onDocumentWritten({document:'leaguePointLedger/{entryId}',region,retry},async event=>{
  await markPages(versions(event).flatMap(row=>[...of('season',row?.seasonId),...of('event',row?.eventId)]));
});
export const markPagesOnRecord=onDocumentWritten({document:'leagueRecords/{code}',region,retry},async event=>{
  await players(holders(...versions(event)));
});
export const markPagesOnPair=onDocumentWritten({document:'relationships/{pairId}',region,retry},async event=>{
  await players(versions(event).flatMap(row=>[row?.playerOneId,row?.playerTwoId]).filter(id=>typeof id==='string'&&id));
});

export const markPagesOnEvent=onDocumentWritten({document:'events/{eventId}',region,retry},async event=>{
  await markPages(of('event',event.params.eventId));
  // These decide which Event was the last settled one of its Season.
  const [was,is]=versions(event).map(row=>JSON.stringify([row?.seasonId,row?.status,row?.startsAt?.toMillis?.(),row?.completedAt?.toMillis?.()]));
  if(was!==is)await markPages(versions(event).flatMap(row=>of('season',row?.seasonId)));
  // These decide which free-for-all Battles have a Reckoning.
  const [before,after]=versions(event).map(row=>JSON.stringify([row?.seasonId,row?.eventEconomyBalance,row?.officialMatchIds,row?.warmupMatchIds]));
  if(before!==after)await markPages([...versions(event).flatMap(row=>of('statistics',row?.seasonId)),
    ...(await db.collection('matches').where('eventId','==',event.params.eventId).select('format').get()).docs
      .filter(row=>isFfaReckoningFormat(row.data().format)).map(row=>pageId('battle',row.id))]);
});
export const markPagesOnCountedWarmup=onDocumentWritten({document:'events/{eventId}/warmupSelections/{playerId}',region,retry},async event=>{
  await markPages(of('event',event.params.eventId));
});
export const markPagesOnEventHonours=onDocumentWritten({document:'brokenRecords/{eventId}',region,retry},async event=>{
  await markPages(of('event',event.params.eventId));
});
export const markPagesOnGold=onDocumentWritten({document:'goldLedger/{entryId}',region,retry},async event=>{
  await markPages(versions(event).flatMap(row=>of('event',row?.eventId)));
});
export const markPagesOnReckoning=onDocumentWritten({document:'battleReckonings/{ceremonyId}',region,retry},async event=>{
  const rows=versions(event),eventIds=[...new Set(rows.map(row=>row?.eventId).filter(id=>typeof id==='string'&&id))];
  const seasons=await Promise.all(eventIds.map(async id=>(await db.collection('events').doc(id).get()).data()?.seasonId));
  await markPages([...rows.flatMap(row=>[...of('event',row?.eventId),...of('battle',row?.matchId)]),...seasons.flatMap(id=>of('statistics',id))]);
});

/** A result changes many documents within a second or two. Wait briefly and build once. No retry here: a failed page
 * keeps its mark, and the five-minute schedule builds it. */
export const buildStoredPage=onDocumentWritten({document:'pages/{pageId}',region,memory:'1GiB',timeoutSeconds:120},async event=>{
  if(!asksForBuild(...versions(event) as [Row,Row]))return;
  try{await runStoredPage(event.params.pageId,1500);}
  catch(error){console.error('A stored page could not be built. The schedule tries again.',event.params.pageId,error);throw error;}
});

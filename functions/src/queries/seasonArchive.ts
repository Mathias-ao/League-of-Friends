import {HttpsError,onCall} from 'firebase-functions/v2/https';
import type {QueryDocumentSnapshot,Timestamp} from 'firebase-admin/firestore';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {collections} from '../domain/collections.js';
import {plannedMainEvents} from '../domain/seasonLength.js';
import type {FinalStandings} from '../services/seasonClosing.js';
import {readTrophies,seasonRecordsOwed} from '../services/competitiveRecordsProjection.js';
import {FEATURED_RECORD_IDS} from '../engines/recognitionCatalogue.js';
import {readFeaturedRecords} from '../services/featuredRecords.js';
import {competitionId} from '../services/competitionInput.js';
import {trophyEmblems} from './getWarRoom.js';
import {iso,publicPlayer} from './querySupport.js';

type Season=Pick<QueryDocumentSnapshot,'id'|'data'>;
type Final=FinalStandings&{closedAt:Timestamp;mainEventsPlayed:number;plannedMainEvents:number;
  correction:{championChanged:boolean;standingsChanged:boolean}|null};
const since=(season:Season)=>{const {activatedAt,startsAt,createdAt}=season.data();return (activatedAt??startsAt??createdAt)?.toMillis?.()??0;};

/** What everyone may know of the Seasons: the number and plan of the open one, and the final standings of the others as
 * they were announced. A draft is not mentioned. Everything comes from the Season documents alone. */
export function seasonArchive(seasons:readonly Season[],activeSeasonId:string|null){
  const opened=seasons.filter(row=>!['DRAFT','UPCOMING'].includes(row.data().status))
    .sort((a,b)=>since(a)-since(b)||(a.id<b.id?-1:1)).map((row,i)=>({row,number:i+1}));
  const active=opened.find(({row})=>row.id===activeSeasonId);
  return {seasonPlan:active?{number:active.number,plannedMainEvents:plannedMainEvents(active.row.data())}:null,
    pastSeasons:opened.filter(({row})=>row.id!==activeSeasonId&&row.data().finalSnapshot).reverse().map(({row,number})=>{
      const season=row.data(),final=season.finalSnapshot as Final;
      const line=({playerId,steamName,leaguePoints,mainEventWins,warmupWins,wins,losses}:Final['standings'][number]|NonNullable<Final['emperor']>)=>
        ({playerId,steamName,leaguePoints,mainEventWins,warmupWins,wins,losses});
      return {seasonId:row.id,number,name:String(season.name??row.id),closedAt:iso(final.closedAt),
        mainEventsPlayed:final.mainEventsPlayed,plannedMainEvents:final.plannedMainEvents,
        championPlayerIds:final.championPlayerIds,standings:final.standings.map(entry=>({rank:entry.rank,...line(entry)})),
        emperor:final.emperor?line(final.emperor):null,correction:final.correction??null,beingCorrected:season.status==='ACTIVE'};
    })};
}

/** The trophies and featured records a past Season ended with. */
export const getSeasonHonours=onCall<{seasonId:string}>(callableOptions,async request=>{
  await requireLeaguePlayer(request);
  const seasonId=request.data?.seasonId;competitionId(seasonId,'Season');
  const season=(await db.collection(collections.seasons).doc(seasonId).get()).data();
  if(!season?.finalSnapshot)throw new HttpsError('failed-precondition','This Season has no final standings yet.');
  const [trophies,records,players,settling]=await Promise.all([readTrophies(seasonId),readFeaturedRecords(seasonId),
    db.collection(collections.players).get(),seasonRecordsOwed(seasonId)]);
  const names=new Map(players.docs.map(row=>[row.id,publicPlayer(row.id,row.data() as Parameters<typeof publicPlayer>[1]).steamName]));
  return {seasonId,settling,
    // A trophy nobody held is not mentioned.
    trophies:Object.entries(trophyEmblems(trophies,id=>names.get(id)??id,season.finalSnapshot.closedAt.toMillis())).map(([name,held])=>({name,...held})),
    records:records.season.filter(record=>FEATURED_RECORD_IDS.includes(record.code)&&record.value!==null&&record.holders.length)};
});

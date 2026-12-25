import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import type {RecordStanding} from '../engines/competitiveRecords.js';
import {COMPETITIVE_RECORDS,FEATURED_READINGS,FEATURED_RECORD_IDS} from '../engines/recognitionCatalogue.js';
import type {FeaturedRecord,StatisticsDataset} from '../engines/statisticsExperience.js';
import {publicPlayer} from '../queries/querySupport.js';

/** The featured records (14b §3) of one Season and of the league. Water maps have their own records, which stay in the
 * record book of each holder. */
export async function readFeaturedRecords(seasonId:string):Promise<NonNullable<StatisticsDataset['records']>>{
  const [season,league,players]=await Promise.all([
    db.collection(collections.seasons).doc(seasonId).collection('replayRecords').get(),
    db.collection(collections.leagueRecords).get(),db.collection(collections.players).get()]);
  const names=new Map(players.docs.map(row=>[row.id,publicPlayer(row.id,row.data() as Parameters<typeof publicPlayer>[1]).steamName]));
  const featured=(rows:FirebaseFirestore.QuerySnapshot):FeaturedRecord[]=>FEATURED_RECORD_IDS.map(code=>{
    const {name,tab}=[...COMPETITIVE_RECORDS,...FEATURED_READINGS].find(row=>row.id===code)!;
    const row=rows.docs.find(doc=>doc.id===code)?.data() as RecordStanding|undefined;
    return {code,name,tab,unit:row?.unit??'',value:row?.value??null,
      holders:(row?.holders??[]).map(holder=>({playerId:holder.playerId,name:names.get(holder.playerId)??holder.playerId,matchId:holder.matchId}))};
  });
  return {season:featured(season),league:featured(league)};
}

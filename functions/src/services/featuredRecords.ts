import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {grandOpening} from '../domain/grandOpening.js';
import {poolCondition,type RecordStanding} from '../engines/competitiveRecords.js';
import {COMPETITIVE_RECORDS,FEATURED_READINGS} from '../engines/recognitionCatalogue.js';
import {CONFIRMED_BY_GENUINE_RECORDING} from '../engines/recordingEvidence.js';
import type {FeaturedRecord,StatisticsDataset} from '../engines/statisticsExperience.js';
import {publicPlayer} from '../queries/querySupport.js';

/** Held for each map size only, so nobody ever holds it without one. */
const BY_MAP_SIZE='AR2_REC_SCOUT_CONTACT';

/** Every record (14b §3) of one Season and of the league, in the order of the catalogue. The ordinary one is always there,
 * held or not. Those of water maps, map sizes and extra starting Villagers follow it once somebody holds them. */
export async function readFeaturedRecords(seasonId:string):Promise<NonNullable<StatisticsDataset['records']>>{
  const [season,league,players,state]=await Promise.all([
    db.collection(collections.seasons).doc(seasonId).collection('replayRecords').get(),
    db.collection(collections.leagueRecords).get(),db.collection(collections.players).get(),
    db.collection(collections.leagueState).doc(leagueStateDocumentId).get()]);
  const opened=grandOpening(state.data()?.personalityRevelation).open;
  const names=new Map(players.docs.map(row=>[row.id,publicPlayer(row.id,row.data() as Parameters<typeof publicPlayer>[1]).steamName]));
  const all=(rows:FirebaseFirestore.QuerySnapshot):FeaturedRecord[]=>{
    // What a War Room contest brought stays unmentioned until the Grand Opening.
    const held=rows.docs.flatMap(doc=>{
      const row=doc.data() as RecordStanding,shown=opened||row.beforeOpening===undefined?row:row.beforeOpening;
      return shown?[{...row,value:shown.value,holders:shown.holders,code:doc.id}]:[];
    }).sort((a,b)=>a.code<b.code?-1:1);
    return [...COMPETITIVE_RECORDS,...FEATURED_READINGS].flatMap(({id,name,tab}):FeaturedRecord[]=>{
      const own=held.find(row=>row.code===id),pools=held.filter(row=>row.code.startsWith(id+'__'));
      const record=(row:typeof own):FeaturedRecord=>({code:row?.code??id,name,tab,unit:row?.unit??'',value:row?.value??null,
        holders:(row?.holders??[]).map(holder=>({playerId:holder.playerId,name:names.get(holder.playerId)??holder.playerId,matchId:holder.matchId}))});
      const ordinary=id!==BY_MAP_SIZE?[record(own)]:pools.length||CONFIRMED_BY_GENUINE_RECORDING.scouting?[]:
        [{...record(undefined),pending:'Counts once a genuine recording confirms how it is measured.'}];
      return [...ordinary,...pools.map(row=>({...record(row),condition:poolCondition(row.pool)}))];
    });
  };
  return {season:all(season),league:all(league)};
}

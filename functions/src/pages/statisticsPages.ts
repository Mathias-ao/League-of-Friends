import type {Transaction} from 'firebase-admin/firestore';
import type {GameStatistics,StatisticsScope} from '../engines/statisticsExperience.js';
import {collectStatistics} from '../services/statisticsExperienceProjection.js';

/** The statistics of one Battle or one Season: Games without their players' names, which are read live. */
async function collected(tx:Transaction,scope:StatisticsScope){
  const {version,games,unavailableGames,outdatedGames=0,reckoning}=await collectStatistics(scope,tx);
  return {shared:{version,unavailableGames,
    /** Statistics of an earlier release. The reader brings them up to date first. */
    outdatedGames,reckoning:reckoning??null},
    games:games.map((game):GameStatistics=>({...game,
      // The measures behind the cards stay on the server.
      players:game.players.map(({commendationFacts:_,...player})=>({...player,name:''}))}))};
}
export type StatisticsPart=Awaited<ReturnType<typeof collected>>['shared'];
export interface StatisticsPage {shared:StatisticsPart;private:{};parts:Record<string,GameStatistics[]>}
/** A long Game with eight players takes about 200 KB, a tenth of it compressed. A Season keeps some in each part, with room to the limit of a document. */
const GAMES_IN_PART=30;

const page=(scope:'matchId'|'seasonId',size:number)=>async(tx:Transaction,id:string):Promise<StatisticsPage|null>=>{
  const {shared,games}=await collected(tx,{[scope]:id});
  // Nothing to keep, whether it is missing or has no recording yet.
  if(!games.length&&!shared.unavailableGames&&!shared.reckoning)return null;
  // Numbered, so that the parts are read in the order of the Games.
  return {shared,private:{},parts:Object.fromEntries(Array.from({length:Math.ceil(games.length/size)},(_,i)=>
    [String(i).padStart(4,'0'),games.slice(i*size,(i+1)*size)]))};
};
/** One part for each Game. */
export const buildBattlePage=page('matchId',1);
export const buildSeasonStatisticsPage=page('seasonId',GAMES_IN_PART);

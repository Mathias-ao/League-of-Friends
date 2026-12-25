import type {Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import type {GameStatistics} from '../engines/statisticsExperience.js';
import {collectStatistics} from '../services/statisticsExperienceProjection.js';

/** Which Games of a Battle have statistics, and its revealed eliminations. */
export type BattlePart=NonNullable<Awaited<ReturnType<typeof buildBattlePage>>>['shared'];

/** The statistics of one Battle, one part for each Game: a long Game with eight players takes about 200 KB. Players are
 * without their names, which are read live. */
export async function buildBattlePage(tx:Transaction,matchId:string){
  if(!(await tx.get(db.collection(collections.matches).doc(matchId))).exists)return null;
  const {version,games,unavailableGames,outdatedGames=0,reckoning}=await collectStatistics({matchId},tx);
  return {shared:{version,gameIds:games.map(game=>game.gameId),unavailableGames,outdatedGames,reckoning:reckoning??null},private:{},
    parts:Object.fromEntries(games.map(game=>[game.gameId,{...game,
      // The measures behind the cards stay on the server.
      players:game.players.map(({commendationFacts:_,...player})=>({...player,name:''}))} satisfies GameStatistics]))};
}

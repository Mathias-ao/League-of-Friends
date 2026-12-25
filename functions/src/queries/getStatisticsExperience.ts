import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {callableOptions} from '../config/runtime.js';
import {collectStatistics} from '../services/statisticsExperienceProjection.js';
import {collections} from '../domain/collections.js';
import {db} from '../config/firebase.js';
import {readPage} from '../services/storedPages.js';
import {playerMap,publicPlayer} from './querySupport.js';
import {readFeaturedRecords} from '../services/featuredRecords.js';
import {EXPERIENCE_VERSION,type StatisticsDataset,type StatisticsScope} from '../engines/statisticsExperience.js';

/** One Battle, from its stored page. null: a recording's statistics must first be brought up to date. */
async function battleStatistics(matchId:string):Promise<StatisticsDataset|null>{
  const [page,players]=await Promise.all([readPage('battle',matchId,{parts:true}),db.collection(collections.players).get().then(playerMap)]);
  if(!page)return {version:EXPERIENCE_VERSION,games:[],unavailableGames:0};
  const {version,gameIds,unavailableGames,outdatedGames,reckoning}=page.shared;
  return outdatedGames?null:{version,games:gameIds.map(id=>{
    const game=page.parts[id];
    return {...game,players:game.players.map(player=>({...player,name:publicPlayer(player.playerId,players.get(player.playerId)).steamName}))};
  }),unavailableGames,...(reckoning?{reckoning}:{})};
}

export const getStatisticsExperience=onCall<StatisticsScope>({...callableOptions,timeoutSeconds:120,memory:'512MiB'},async request=>{
  await requireLeaguePlayer(request);
  const scope:StatisticsScope={};
  for(const key of ['seasonId','eventId','matchId'] as const){
    const value=request.data?.[key];
    if(value!==undefined){if(typeof value!=='string'||!value.trim()||value.length>200||value.includes('/'))throw new HttpsError('invalid-argument',`Invalid ${key}.`);scope[key]=value.trim();}
  }
  if(Object.keys(scope).length!==1)throw new HttpsError('invalid-argument','Choose exactly one Season, Event, or Battle.');
  const stored=scope.matchId?await battleStatistics(scope.matchId):null;
  if(stored)return stored;
  const dataset=await collectStatistics(scope,undefined,true);
  // The measures behind the cards stay on the server.
  for(const game of dataset.games)for(const player of game.players)delete player.commendationFacts;
  if(!scope.seasonId)return dataset;
  // The records are an extra: without them the Statistics still answer.
  const records=await readFeaturedRecords(scope.seasonId).catch(error=>{console.error('Featured records unavailable',error);return undefined;});
  return {...dataset,...(records?{records}:{})};
});

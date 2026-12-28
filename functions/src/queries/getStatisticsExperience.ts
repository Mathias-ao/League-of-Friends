import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {callableOptions} from '../config/runtime.js';
import {collectStatistics} from '../services/statisticsExperienceProjection.js';
import {collections} from '../domain/collections.js';
import {db} from '../config/firebase.js';
import {readPage} from '../services/storedPages.js';
import {leagueNames} from '../domain/playerName.js';
import {readFeaturedRecords} from '../services/featuredRecords.js';
import {EXPERIENCE_VERSION,type GameStatistics,type StatisticsDataset,type StatisticsScope} from '../engines/statisticsExperience.js';

/** One Battle or Season, from its stored page. null: a recording's statistics must first be brought up to date. */
async function storedStatistics(kind:'battle'|'statistics',id:string):Promise<StatisticsDataset|null>{
  const [page,nameOf]=await Promise.all([readPage(kind,id,{parts:true}),db.collection(collections.players).get().then(leagueNames)]);
  if(!page)return {version:EXPERIENCE_VERSION,games:[],unavailableGames:0};
  const {version,unavailableGames,outdatedGames,reckoning}=page.shared;
  return outdatedGames?null:{version,games:Object.keys(page.parts).sort().flatMap(part=>page.parts[part]).map(game=>
    ({...game,players:game.players.map(player=>({...player,name:nameOf(player.playerId)}))})),unavailableGames,...(reckoning?{reckoning}:{})};
}

/** The stored binding also holds the names in the recording. A page needs only which slot belongs to whom. */
function withoutRecordingNames(game:GameStatistics):GameStatistics{
  if(!game.bindingKey)return game;
  const {sourceHash,mapping,roster}=JSON.parse(game.bindingKey);
  return {...game,bindingKey:JSON.stringify({sourceHash,mapping:mapping.map(({playerId,replaySlot}:{playerId:string;replaySlot:number})=>({playerId,replaySlot})),roster})};
}

export const getStatisticsExperience=onCall<StatisticsScope>({...callableOptions,timeoutSeconds:120,memory:'512MiB'},async request=>{
  await requireLeaguePlayer(request);
  const scope:StatisticsScope={};
  for(const key of ['seasonId','eventId','matchId'] as const){
    const value=request.data?.[key];
    if(value!==undefined){if(typeof value!=='string'||!value.trim()||value.length>200||value.includes('/'))throw new HttpsError('invalid-argument',`Invalid ${key}.`);scope[key]=value.trim();}
  }
  if(Object.keys(scope).length!==1)throw new HttpsError('invalid-argument','Choose exactly one Season, Event, or Battle.');
  // The records are an extra: without them the Statistics still answer.
  const [stored,records]=await Promise.all([
    scope.matchId?storedStatistics('battle',scope.matchId):scope.seasonId?storedStatistics('statistics',scope.seasonId):null,
    scope.seasonId?readFeaturedRecords(scope.seasonId).catch(error=>{console.error('Featured records unavailable',error);return undefined;}):undefined]);
  const dataset=stored??await collectStatistics(scope,undefined,true);
  // The measures behind the cards stay on the server.
  for(const game of dataset.games)for(const player of game.players)delete player.commendationFacts;
  return {...dataset,games:dataset.games.map(withoutRecordingNames),awaitingReview:dataset.games.filter(game=>game.comparison==='AWAITING_REVIEW'||game.comparison==='OTHER_MAP').length,...(records?{records}:{})};
});

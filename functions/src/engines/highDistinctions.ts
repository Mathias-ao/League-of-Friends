import {firstEarned,officialGames,ownOf,playedSettings,sameTeam,type HonourGame,type Own} from './distinctions.js';
import {all,openingOf,type Known} from './openings.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {HIGH_DISTINCTIONS} from './recognitionCatalogue.js';

/** The two High Distinctions of 14 §15 that one Game's economy earns. Each is held once, for life. */
export const HIGH_DISTINCTIONS_VERSION='AOF_HIGH_DISTINCTIONS_V1';
export interface HighDistinctionAward {
  schemaVersion:typeof HIGH_DISTINCTIONS_VERSION;awardId:string;achievementId:string;name:string;description:string;tab:'High Distinctions';scope:'LIFETIME';status:'ACTIVE';
  configuration:string;matchId:string;gameId:string;earnedAtMs:number;
}
interface HighDistinction {description:string;groups:Parameters<typeof playedSettings>[1];judge:(own:Own)=>Known}
const least=(value:number|null,bar:number):Known=>value===null?null:value>=bar-1e-9;

const RULES:Readonly<Record<string,HighDistinction>>={
  // The last group leaves water maps out: their economy is judged differently.
  AR2_HIGH_SEAL_OF_PROSPERITY:{description:'By 30:00: many Villagers, new Town Centers, Houses and settlements far from home.',groups:['Age times','Forward and expansion','Raids and fights'],judge:own=>{
    const {by,villagers,additionalTownCenters,housing,remoteZones}=own.balance.highDistinctions.AR2_HIGH_SEAL_OF_PROSPERITY,{facts}=own;
    const houses=facts.housingBy30,centers=facts.townCentersPlacedAtMs,zones=facts.remoteZonesAt30;
    return all(openingOf(own).villagers(villagers,by),centers.status==='PENDING'?null:centers.value.filter(at=>at<=by).length>=additionalTownCenters,
      houses.status==='PENDING'?null:houses.value===null||houses.value>=housing,zones.status==='PENDING'?null:zones.value>=remoteZones);
  }},
  AR2_HIGH_GILDED_DOMINION:{description:'By 45:00 in a Main Event: gold fields, remote mines, a Market, Trade Carts and much gold spent.',groups:['Age times','Forward and expansion','Totals and rates'],judge:own=>{
    const {by,equalShare,remoteGoldZones,tradeCarts,markets,gold}=own.balance.highDistinctions.AR2_HIGH_GILDED_DOMINION,{facts,game,player}=own;
    if(game.act===undefined)return null;
    if(game.act!=='MAIN'||game.players.length<3)return false;
    if(facts.economy.status==='PENDING')return null;
    const allied=own.all.fixedTeams&&game.players.some(row=>row.playerId!==player.playerId&&sameTeam(game,player.playerId,row.playerId));
    const sent=facts.firstTradeCartSentAtMs,marks=facts.economy.value.filter(row=>row.minute*60_000<=by);
    // Alone, trade must have been possible: a Trade Cart sent to another player's Market. Orders to an enemy's are not recorded.
    const trade=allied||(sent.status==='QUALIFIED'&&sent.value!==null&&sent.value<=by?true:null);
    // All of it at one of the measured times. A Game that ended between two of them leaves the end open.
    const reached=marks.map(row=>all(least(row.goldPercent,equalShare*100/game.players.length),least(row.goldZones,remoteGoldZones),least(row.tradeCarts,tradeCarts),row.markets>=markets,least(row.goldSpent,gold)));
    return all(trade,reached.includes(true)?true:reached.includes(null)||!marks.some(row=>row.minute*60_000===by)?null:false);
  }},
};

/** Whether one Game earns it. Null is unknown. */
export function judgeHighDistinction(entry:HonourGame,playerId:string,id:string,balance:RecognitionBalance):Known{
  const own=ownOf(entry,playerId,balance),rule=RULES[id];
  if(!own||!officialGames([entry]).length)return null;
  const state=playedSettings(entry.game,rule.groups);
  return state==='COUNTS'?rule.judge(own):state==='PENDING'?null:false;
}
export function buildHighDistinctions(games:readonly HonourGame[],versions:readonly RecognitionBalance[]):Map<string,HighDistinctionAward[]>{
  const ordered=officialGames(games),awards=new Map<string,HighDistinctionAward[]>();
  for(const playerId of new Set(ordered.flatMap(({game})=>game.players.map(player=>player.playerId)))){
    const held=HIGH_DISTINCTIONS.filter(({id})=>RULES[id]).flatMap(({id,name})=>{
      const found=firstEarned(ordered,versions,(entry,balance)=>judgeHighDistinction(entry,playerId,id,balance));
      if(!found)return [];
      const {matchId,gameId,orderAtMs}=found.entry.game;
      return [{schemaVersion:HIGH_DISTINCTIONS_VERSION,awardId:id,achievementId:id,name,description:RULES[id].description,tab:'High Distinctions',scope:'LIFETIME',status:'ACTIVE',
        configuration:found.balance.version,matchId,gameId,earnedAtMs:orderAtMs} satisfies HighDistinctionAward];
    });
    if(held.length)awards.set(playerId,held);
  }
  return awards;
}

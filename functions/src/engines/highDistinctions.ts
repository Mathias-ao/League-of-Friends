import {firstEarned,officialGames,ownOf,playedSettings,sameTeam,type HonourGame,type Own} from './distinctions.js';
import {all,openingOf,type Known} from './openings.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {HIGH_DISTINCTIONS} from './recognitionCatalogue.js';

/** The two High Distinctions of 14 §15 that one Game's economy earns. Each can be earned once in
 * every Battle, War Room contests included, and is shown as one medal with its Battles (owner, 25 December 2026). */
export const HIGH_DISTINCTIONS_VERSION='AOF_HIGH_DISTINCTIONS_V2';
/** `eventId` is null for a War Room contest. */
export interface HighDistinctionBattle {eventId:string|null;configuration:string;matchId:string;gameId:string|null;earnedAtMs:number}
const TAB='High Distinctions';
/** The Battles of an award that everyone may see: the only answer for a profile and for an Event's Imperial Verdict.
 * War Room contests stay unmentioned until the Grand Opening. */
export function publicBattles<T extends {eventId:string|null}>(award:{tab?:string|null;status?:string;battles?:readonly T[]},scope:{eventId:string}|{warRoomOpen:boolean}):T[]{
  if(award.tab!==TAB||award.status!=='ACTIVE')return [];
  return (award.battles??[]).filter(row=>'eventId' in scope?row.eventId===scope.eventId:row.eventId!==null||scope.warRoomOpen);
}
export interface HighDistinctionAward {
  schemaVersion:typeof HIGH_DISTINCTIONS_VERSION;awardId:string;achievementId:string;name:string;description:string;tab:typeof TAB;scope:'LIFETIME';status:'ACTIVE';
  /** The first Game that earned it. */
  configuration:string;matchId:string;gameId:string|null;earnedAtMs:number;
  /** Every Battle it was earned in, in turn, each with its first qualifying Game. */
  battles:HighDistinctionBattle[];
  /** Only of a medal with grades: its present one, and the Battle that brought each. */
  rank?:number;rises?:{rank:number;name:string;matchId:string;eventId:string|null;earnedAtMs:number}[];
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
  AR2_HIGH_GILDED_DOMINION:{description:'By 45:00: gold fields, remote mines, a Market, Trade Carts and much gold committed.',groups:['Age times','Forward and expansion','Totals and rates'],judge:own=>{
    const {by,equalShare,remoteGoldZones,tradeCarts,markets,gold}=own.balance.highDistinctions.AR2_HIGH_GILDED_DOMINION,{facts,game,player}=own;
    if(game.act===undefined)return null;
    // A War Room contest has no Event and no act.
    if(game.act!=='MAIN'&&!(game.act===null&&game.eventId===null)||game.players.length<3)return false;
    if(facts.economy.status==='PENDING')return null;
    const allies=own.all.fixedTeams?game.players.map(row=>row.playerId).filter(id=>id!==player.playerId&&sameTeam(game,player.playerId,id)):[];
    const sent=facts.firstTradeCartSentAtMs,marks=facts.economy.value.filter(row=>row.minute*60_000<=by);
    // Alone, trade must have been possible: a Trade Cart sent to another player's Market. Orders to an enemy's are not recorded.
    const trade=allies.length>0||(sent.status==='QUALIFIED'&&sent.value!==null&&sent.value<=by?true:null);
    // Gold beside an ally's start is not the player's own. With open teams it is not known who was an ally, so gold beside
    // anybody's start leaves it Pending where it decides.
    const influence=(row:typeof marks[number]):Known=>{
      const bar=equalShare*100/game.players.length,enough=least(row.goldPercent,bar);
      if(!enough||row.goldPercent===null)return enough;
      if(row.besideStarts===null)return null;
      const without=(starts:(id:string)=>boolean)=>row.goldPercent!-row.besideStarts!.filter(field=>field.playerIds.some(starts)).reduce((sum,field)=>sum+field.percent,0)>=bar-1e-9;
      return own.all.fixedTeams?without(id=>allies.includes(id)):without(()=>true)||null;
    };
    // All of it at one of the measured times. A Game that ended between two of them leaves the end open.
    const reached=marks.map(row=>all(influence(row),least(row.goldZones,remoteGoldZones),least(row.tradeCarts,tradeCarts),row.markets>=markets,least(row.goldSpent,gold)));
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
  const ordered=officialGames(games),awards=new Map<string,HighDistinctionAward[]>(),byBattle=new Map<string,HonourGame[]>();
  for(const entry of ordered)byBattle.set(entry.game.matchId,[...byBattle.get(entry.game.matchId)??[],entry]);
  for(const playerId of new Set(ordered.flatMap(({game})=>game.players.map(player=>player.playerId)))){
    const held=HIGH_DISTINCTIONS.filter(({id})=>RULES[id]).flatMap(({id,name})=>{
      const battles=[...byBattle.values()].flatMap(entries=>{
        const found=firstEarned(entries,versions,(entry,balance)=>judgeHighDistinction(entry,playerId,id,balance));
        if(!found)return [];
        const {eventId,matchId,gameId,orderAtMs}=found.entry.game;
        return [{eventId:eventId??null,configuration:found.balance.version,matchId,gameId,earnedAtMs:orderAtMs}];
      }).sort((a,b)=>a.earnedAtMs-b.earnedAtMs);
      if(!battles.length)return [];
      const {eventId:_,...first}=battles[0];
      return [{schemaVersion:HIGH_DISTINCTIONS_VERSION,awardId:id,achievementId:id,name,description:RULES[id].description,tab:TAB,scope:'LIFETIME',status:'ACTIVE',...first,battles} satisfies HighDistinctionAward];
    });
    if(held.length)awards.set(playerId,held);
  }
  return awards;
}

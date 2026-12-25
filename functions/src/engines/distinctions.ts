import {honourEligibility,honourGroups} from './gameConditions.js';
import {OPENING_RULES} from './openings.js';
import {showsMilitaryActivity,type HonourFacts,type MilitaryActivity,type PlayerHonourFacts} from './honourFacts.js';
import type {Evidence} from './recordingEvidence.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {DISTINCTION_FAMILIES} from './recognitionCatalogue.js';
import type {GameStatistics,PlayerMeasurement} from './statisticsExperience.js';

export const DISTINCTIONS_VERSION='AOF_DISTINCTIONS_V3';
/** An official Game with its measures. */
export interface HonourGame {game:GameStatistics;facts:HonourFacts}
type Group=typeof honourGroups[number];
export interface Own {player:PlayerMeasurement;facts:PlayerHonourFacts;game:GameStatistics;all:HonourFacts;balance:RecognitionBalance}
/** One Game: whether each rank from Initiate to Elite is reached. Null: that rank is Pending. */
export type Ranks=readonly [boolean|null,boolean|null,boolean|null,boolean|null];
export interface Rule {
  /** What the player reads. It says what the recording shows and nothing more. */
  proof:string;
  /** The settings that switch it off (02). None: only an unsupported Game does. */
  groups:readonly Group[];
  best?:(own:Own)=>Evidence<Ranks>;
  /** Families that add up: what one Battle gives, at most once, and how much each rank asks for. */
  /** Elite has a name of its own, always or when more is shown. */
  variant?:(own:Own)=>boolean;
  battles?:{credit:(own:Own)=>Evidence<number|readonly string[]>;bars:(balance:RecognitionBalance)=>readonly number[];cap?:(balance:RecognitionBalance)=>number};
}

const RANKS=[0,1,2,3] as const;
export const RANK_NAMES=['Initiate','Practiced','Expert','Elite'] as const;
const pending=(reason:string)=>({status:'PENDING' as const,value:null,reason});
const known=<T>(value:T):Evidence<T>=>({status:'QUALIFIED',value});
const NONE:Ranks=[false,false,false,false];
const ranks=(reached:(rank:typeof RANKS[number])=>boolean|null):Evidence<Ranks>=>known(RANKS.map(reached) as unknown as Ranks);
const from=<T,U>(evidence:Evidence<T>,read:(value:T)=>Evidence<U>):Evidence<U>=>evidence.status==='PENDING'?evidence:read(evidence.value);
/** An ordinary Statistic. Without a value it is unavailable, never zero. */
const statistic=({player}:Own,id:string):Evidence<number>=>{
  const value=player.values[id];
  return typeof value==='number'?known(value):pending(player.unavailable[id]??'Not measured.');
};
const fact=(value:number|null|undefined):Evidence<number>=>value==null?pending('EVIDENCE_NOT_RECORDED'):known(value);
const atLeast=(value:Evidence<number>,bars:readonly number[])=>from(value,n=>ranks(rank=>n>=bars[rank]-1e-9));
const rises=(value:(own:Own)=>Evidence<number>,bars:(d:RecognitionBalance['distinctions'])=>readonly number[])=>
  (own:Own)=>atLeast(value(own),bars(own.balance.distinctions));

const won=({player,game}:Own)=>!!game.winnerPlayerIds?.includes(player.playerId);
const opponents=({player,game}:Own)=>game.players.map(row=>row.playerId).filter(id=>id!==player.playerId&&!sameTeam(game,player.playerId,id));
export function sameTeam(game:GameStatistics,a:string,b:string){
  const team=(id:string)=>game.players.find(row=>row.playerId===id)?.team;
  return team(a)!=null&&team(a)===team(b);
}
/** Whether military activity (M) against anyone else is shown by a time. */
const active=(rows:readonly MilitaryActivity[],own:Own,by:number,after=0)=>{
  const {lasting}=own.balance.shared.militaryActivity;
  return showsMilitaryActivity(rows.filter(row=>row.startedAtMs>=after&&row.startedAtMs+lasting<=by),own.balance,own.game.players.map(row=>row.playerId));
};

/** Alliances that lasted and were acted on: tribute, defence or shelter between the two, or both attacking the same third player. */
function effectiveAlliances(own:Own):Evidence<{playerId:string;fromMs:number;untilMs:number;brokenByThisPlayer:'ENEMY'|'NEUTRAL'|null}[]>{
  const {facts,all,balance,player}=own;
  return from(facts.alliances,rows=>{
    const found=[];
    for(const row of rows){
      if(row.untilMs-row.fromMs<balance.shared.effectiveAllianceLasts)continue;
      if(!row.helped){
        const other=all.players.find(p=>p.playerId===row.playerId);
        if(!other||facts.militaryActivity.status==='PENDING'||other.militaryActivity.status==='PENDING')return pending('RAIDS_AND_FIGHTS_NOT_MEASURED');
        const during=(list:readonly MilitaryActivity[])=>list.filter(m=>m.startedAtMs>=row.fromMs&&m.endedAtMs<=row.untilMs);
        const mine=during(facts.militaryActivity.value),theirs=during(other.militaryActivity.value);
        if(!all.players.some(third=>third.playerId!==player.playerId&&third.playerId!==row.playerId&&
          showsMilitaryActivity(mine,balance,[third.playerId])&&showsMilitaryActivity(theirs,balance,[third.playerId])))continue;
      }
      found.push(row);
    }
    return known(found);
  });
}

function setUpTrade(own:Own,bars:RecognitionBalance['distinctions']['AR2_ACH_SETUP_TRADE_TEAM'],partners:(id:string,fromMs:number,untilMs:number)=>boolean):Evidence<Ranks>{
  return from(own.facts.tradeRoutes,routes=>{
    const far=routes.filter(row=>row.tiles>=bars.tiles&&partners(row.partnerPlayerId,row.firstAtMs,row.lastAtMs));
    const best=[...new Set(far.map(row=>row.partnerPlayerId))].map(partner=>{
      const rows=far.filter(row=>row.partnerPlayerId===partner),units=(gather:boolean)=>rows.filter(row=>row.byGatherPoint===gather).reduce((sum,row)=>sum+row.units,0);
      // A unit sent by its Market's gather point may be ordered there again, so the two are never added.
      return {units:Math.max(units(true),units(false)),lasting:Math.max(...rows.map(row=>row.lastAtMs))-Math.min(...rows.map(row=>row.firstAtMs))};
    });
    return ranks(rank=>best.some(row=>row.units>=bars.tradeUnits[rank]&&row.lasting>=bars.lasting[rank]));
  });
}

/** The 2-player size, and the time each larger class adds one step to. Sizes in tiles. */
const MAP_CLASSES=[120,144,168,200,220,240,480];

const EARLY=['Early economy'] as const,TOTALS=['Totals and rates'] as const,FIGHTS=['Raids and fights','Totals and rates'] as const;
/** The 38 families: the eight openings, then the 30 of 14b §2. */
const RULES:Readonly<Record<string,Rule>>={...OPENING_RULES,
  AR2_ACH_PERFECT_DARK_AGE:{proof:'Feudal Age early, with a starting Town Center that hardly rested.',groups:['Openings'],variant:own=>{
    const {disciplineShare,continuesAfterFeudal}=own.balance.distinctions.AR2_ACH_PERFECT_DARK_AGE.toFeudal,rows=own.facts.disciplineAfterFeudal;
    return rows.status==='QUALIFIED'&&rows.value.some(row=>row.minutes*60_000===continuesAfterFeudal&&row.share>=disciplineShare);
  },best:own=>{
    const bars=own.balance.distinctions.AR2_ACH_PERFECT_DARK_AGE;
    return from(own.facts.ages,ages=>from(own.facts.disciplineAfterFeudal,rows=>{
      const arrival=ages.feudal?.arrivalAtMs,first=rows.find(row=>row.minutes===0);
      return arrival==null||!first?known(NONE):ranks(rank=>arrival<=bars.feudalBy[rank]&&first.share>=bars.disciplineShare[rank]);
    }));
  }},
  AR2_ACH_PERSIAN_DOUCHE:{proof:'As the Persians: the starting Town Center deleted and a new one placed beside an opponent’s.',groups:['Openings','Early military'],best:own=>{
    const {tilesFromEnemyTownCenter:tiles,deletedAndPlacedBy:by,expertStillTrainingAt:late}=own.balance.distinctions.AR2_ACH_PERSIAN_DOUCHE,{civilizationId}=own.facts;
    if(civilizationId===null)return pending('CIVILIZATION_UNKNOWN');
    if(civilizationId!==PERSIANS)return known(NONE);
    return from(own.facts.startingTownCenterDeletedAtMs,deleted=>from(own.facts.forwardTownCenters,rows=>{
      const near=deleted!==null&&deleted<=by?rows.filter(row=>row.tiles<=tiles&&row.placedAtMs<=by):[];
      const training=near.some(row=>row.villagersUntilMs!==null),late_=near.some(row=>(row.villagersUntilMs??0)>=late);
      return known([near.length>0,training,late_,late_&&won(own)] as const);
    }));
  }},
  AR2_ACH_MONK_SIEGE:{proof:'Monks and siege together, soon after an early Castle Age.',groups:['Openings','Early military'],best:own=>{
    const bars=own.balance.distinctions.AR2_ACH_MONK_SIEGE;
    return from(own.facts.ages,ages=>from(own.facts.monks,monks=>from(own.facts.siege,siege=>{
      const castle=ages.castle;
      if(!castle)return known(NONE);
      if(castle.arrivalAtMs===null)return pending('RESEARCH_TIME_UNKNOWN');
      const at=castle.arrivalAtMs,ready=Math.max(monks[bars.monks-1]??Infinity,siege[bars.siege-1]??Infinity),fights=own.facts.militaryActivity;
      return ranks(rank=>{
        if(!(castle.reached&&at<=bars.castleBy[rank]&&ready<=at+bars.unitsByAfterCastle[rank]))return false;
        const by=bars.activityByAfterCastle[rank];
        return by===null?true:fights.status==='PENDING'?null:active(fights.value,own,at+by,at);
      });
    })));
  }},
  AR2_ACH_FARMS_AT_20:{proof:'Farms placed on new ground by 20:00.',groups:EARLY,best:rises(own=>own.facts.farmsBy20,d=>d.AR2_ACH_FARMS_AT_20.farms)},
  AR2_ACH_RESOURCES_AT_20:{proof:'Resources committed by 20:00, without cancelled orders.',groups:EARLY,best:rises(own=>own.facts.resourcesBy20,d=>d.AR2_ACH_RESOURCES_AT_20.resources)},
  AR2_ACH_TC_COUNT:{proof:'The starting Town Center and those placed by 30:00, each on its own ground.',groups:TOTALS,best:own=>{
    const {townCenters,by}=own.balance.distinctions.AR2_ACH_TC_COUNT,facts=own.player.commendationFacts;
    if(!facts?.townCentersAtMs||facts.startingTownCenters===null)return pending('PLACEMENT_UNREAD');
    // Extra starting ones are the map's, not the player's.
    return atLeast(known(Math.min(1,facts.startingTownCenters)+facts.townCentersAtMs.filter(at=>at<=by).length),townCenters);
  }},
  AR2_ACH_FISH_TRAPPER:{proof:'Fish Traps ordered in one Game, without cancelled ones.',groups:TOTALS,best:rises(own=>own.facts.fishTraps,d=>d.AR2_ACH_FISH_TRAPPER.fishTraps)},
  AR2_ACH_TRIBUTE_TO_ALLIES:{proof:'Tribute sent to effective allies, without the fee.',groups:TOTALS,battles:{
    bars:b=>b.distinctions.AR2_ACH_TRIBUTE_TO_ALLIES.tribute,cap:b=>b.distinctions.AR2_ACH_TRIBUTE_TO_ALLIES.perBattle,
    credit:own=>from(own.facts.tributesSent,rows=>{
      const sum=(allied:(id:string,at:number)=>boolean)=>rows.reduce((total,row)=>total+(row.toPlayerId&&allied(row.toPlayerId,row.atMs)?row.amount:0),0);
      if(!rows.length)return known(0);
      if(own.all.fixedTeams)return known(own.game.durationMs<own.balance.shared.effectiveAllianceLasts?0:sum(id=>sameTeam(own.game,own.player.playerId,id)));
      return from(effectiveAlliances(own),allies=>known(sum((id,at)=>allies.some(row=>row.playerId===id&&row.fromMs<=at&&at<=row.untilMs))));
    })}},
  AR2_ACH_SETUP_TRADE_TEAM:{variant:()=>true,proof:'Trade units sent again and again to a distant ally’s Market.',groups:TOTALS,best:own=>
    setUpTrade(own,own.balance.distinctions.AR2_ACH_SETUP_TRADE_TEAM,id=>sameTeam(own.game,own.player.playerId,id))},
  AR2_ACH_SETUP_TRADE_DIPLO:{proof:'Trade units sent again and again to a distant ally’s Market, while an open alliance held.',groups:TOTALS,best:own=>
    from(effectiveAlliances(own),allies=>setUpTrade(own,own.balance.distinctions.AR2_ACH_SETUP_TRADE_DIPLO,(id,fromMs,untilMs)=>allies.some(row=>row.playerId===id&&row.fromMs<=fromMs&&untilMs<=row.untilMs)))},
  AR2_ACH_RELIC_TOUCH:{proof:'Different relics a Monk was sent to, out of all on the map.',groups:TOTALS,best:own=>from(statistic(own,'relics'),touched=>{
    const {shareOfMap,relics}=own.balance.distinctions.AR2_ACH_RELIC_TOUCH,onMap=own.all.relicsOnMap;
    return onMap===null?pending('RELICS_ON_MAP_UNKNOWN'):ranks(rank=>onMap>0&&touched>=relics[rank]&&touched/onMap>=shareOfMap[rank]-1e-9);
  })},
  AR2_ACH_GOLD_CONTROL:{proof:'Influence over the gold fields through buildings, against an equal share.',groups:TOTALS,best:own=>{
    const {equalShare,minimumGame}=own.balance.distinctions.AR2_ACH_GOLD_CONTROL;
    return own.game.durationMs<minimumGame?known(NONE):from(statistic(own,'goldControl'),value=>value>100?pending('UNREAD'):atLeast(known(value*own.game.players.length/100),equalShare));
  }},
  AR2_ACH_WALLS:{proof:'Wall tiles laid in one’s own half by 20:00.',groups:EARLY,best:own=>{
    const {tiles,by}=own.balance.distinctions.AR2_ACH_WALLS;
    return from(own.facts.wallsInOwnHalf,rows=>atLeast(known(rows.reduce((sum,row)=>sum+(row.atMs<=by?row.tiles:0),0)),tiles));
  }},
  AR2_ACH_ECO_ZONES_30:{proof:'Groups of buildings away from home by 30:00.',groups:['Forward and expansion','Totals and rates'],best:rises(own=>own.facts.remoteZonesAt30,d=>d.AR2_ACH_ECO_ZONES_30.zones)},
  AR2_ACH_SCOUT_ENEMY:{proof:'The starting Scout sent into an opponent’s base early.',groups:['Scouting'],best:own=>{
    const {by,perLargerMapClass}=own.balance.distinctions.AR2_ACH_SCOUT_ENEMY,larger=MAP_CLASSES.indexOf(own.all.mapTiles??-1);
    return from(own.facts.scoutArrivalAtMs,at=>larger<0?pending('MAP_SIZE_UNKNOWN'):ranks(rank=>at!==null&&at<=by[rank]+larger*perLargerMapClass));
  }},
  AR2_ACH_CASTLE_COUNT:{proof:'Castles placed in the first hour, each on its own ground.',groups:TOTALS,best:own=>{
    const {castles,within,gameLastsAfterPlacement}=own.balance.distinctions.AR2_ACH_CASTLE_COUNT,placed=own.player.commendationFacts?.castlesAtMs;
    return placed?atLeast(known(placed.filter(at=>at<=within&&at+gameLastsAfterPlacement<=own.game.durationMs).length),castles):pending('PLACEMENT_UNREAD');
  }},
  AR2_ACH_MILITARY_INVESTMENT_20:{proof:'Resources ordered into military units by 20:00.',groups:['Early army'],best:rises(own=>statistic(own,'army20'),d=>d.AR2_ACH_MILITARY_INVESTMENT_20.resources)},
  AR2_ACH_RAIDS:{proof:'Battles with several detected raids.',groups:FIGHTS,battles:{bars:b=>b.distinctions.AR2_ACH_RAIDS.battles,
    credit:own=>from(statistic(own,'raidsOut'),raids=>known(raids>=own.balance.distinctions.AR2_ACH_RAIDS.raidsPerBattle?1:0))}},
  AR2_ACH_FORWARD_CASTLE:{proof:'A Castle close to an opponent, in use and fighting.',groups:['Age times','Forward and expansion','Raids and fights'],best:own=>{
    const {by,enemyProgressPercent}=own.balance.distinctions.AR2_ACH_FORWARD_CASTLE,{attackOrders,lasting}=own.balance.shared.militaryActivity;
    return from(own.facts.forwardCastles,rows=>ranks(rank=>rows.some(row=>row.progressPercent>=enemyProgressPercent&&row.placedAtMs<=by[rank]&&
      row.attacks.some(attack=>attack.opposed&&attack.orders>=attackOrders&&attack.endedAtMs-attack.startedAtMs>=lasting))));
  }},
  AR2_ACH_DEFENSIVE_ASSISTS:{proof:'Battles in which they came to an ally’s aid against a serious attack.',groups:FIGHTS,battles:{bars:b=>b.distinctions.AR2_ACH_DEFENSIVE_ASSISTS.battles,
    credit:own=>from(own.facts.assists,rows=>{
      const bar=own.balance.shared.significantAssist;
      return known(rows.some(row=>!row.provoked&&!row.sharedGround&&row.attackMs>=bar.attackLasts&&row.attackers>=bar.attackingObjects&&row.helpedMs>=bar.helpLasts&&
        row.helpers>0&&(row.helpers>=bar.helpingObjects||row.helpers>=row.defenders*bar.helpingShareOfDefence))?1:0);
    })}},
  AR2_ACH_BATTLE_PARTICIPATION_SHARE:{proof:'Share of the team’s detected engagements they took part in.',groups:FIGHTS,best:own=>{
    const {share,episodes}=own.balance.distinctions.AR2_ACH_BATTLE_PARTICIPATION_SHARE;
    return from(own.facts.teamEngagements,({team,own:mine})=>ranks(rank=>team>=episodes[rank]&&mine/team>=share[rank]-1e-9));
  }},
  AR2_ACH_SPIES:{proof:'Spies researched early.',groups:['Age times',...TOTALS],best:own=>{
    const {by}=own.balance.distinctions.AR2_ACH_SPIES;
    return from(own.facts.spiesDoneAtMs,at=>ranks(rank=>at!==null&&at<=by[rank]));
  }},
  AR2_ACH_UNDER_20_WIN_TEAM:{proof:'A quick official win, with fighting of their own.',groups:EARLY,best:own=>{
    const {within}=own.balance.distinctions.AR2_ACH_UNDER_20_WIN_TEAM;
    if(!won(own)||own.game.durationMs>within[0])return known(NONE);
    return from(own.facts.militaryActivity,rows=>ranks(rank=>own.game.durationMs<=within[rank]&&
      showsMilitaryActivity(rows,own.balance,opponents(own).filter(id=>!own.game.winnerPlayerIds!.includes(id)))));
  }},
  AR2_ACH_WIN_DIPLO:{variant:()=>true,proof:'An official win with open teams.',groups:[],best:own=>{
    const {players,expertWinningShare}=own.balance.distinctions.AR2_ACH_WIN_DIPLO,count=own.game.players.length,winners=own.game.winnerPlayerIds?.length??0;
    return ranks(rank=>won(own)&&count>=players[rank]&&(rank<2||winners<=count*expertWinningShare)&&(rank<3||winners===1));
  }},
  AR2_ACH_TURN_ON_ALLY:{variant:()=>true,proof:'An alliance broken by turning Enemy and attacking.',groups:[],best:own=>from(effectiveAlliances(own),allies=>from(own.facts.militaryActivity,rows=>{
    const {activityWithinAfterBreak}=own.balance.distinctions.AR2_ACH_TURN_ON_ALLY;
    const betrayed=allies.some(row=>row.brokenByThisPlayer==='ENEMY'&&
      showsMilitaryActivity(rows.filter(m=>m.startedAtMs>=row.untilMs&&m.startedAtMs<=row.untilMs+activityWithinAfterBreak),own.balance,[row.playerId]));
    // The higher ranks need the Council and the Chronicle (F13, F10a).
    return known(betrayed?[true,null,null,null] as const:NONE);
  }))},
  AR2_ACH_NEUTRAL_DIPLO:{proof:'No effective alliance in a Game with open teams.',groups:[],best:own=>{
    const {players,initiateLasting}=own.balance.distinctions.AR2_ACH_NEUTRAL_DIPLO,{game,facts}=own,left=facts.leftAtMs??game.durationMs;
    return from(effectiveAlliances(own),allies=>ranks(rank=>game.players.length>=players[rank]&&(rank===0?
      left>=initiateLasting&&!allies.some(row=>row.fromMs<initiateLasting):!allies.length&&(won(own)||rank===1&&left>=game.durationMs))));
  }},
  AR2_ACH_HOUSE_KING:{proof:'An ally sent their King into this player’s building.',groups:[],best:own=>from(own.facts.kingsHoused,rows=>
    // The higher ranks need the Council's Royal Sanctuary (F13).
    known(rows.some(row=>row.ownerPlayerId!==own.player.playerId)?[true,null,null,null] as const:NONE))},
  AR2_ACH_ALLY_N_TIMES:{proof:'Different Retainers they held an effective alliance with.',groups:[],battles:{bars:b=>b.distinctions.AR2_ACH_ALLY_N_TIMES.counterparts,
    credit:own=>from(effectiveAlliances(own),allies=>known([...new Set(allies.map(row=>row.playerId))].sort()))}},
  AR2_ACH_EXTORTION:{proof:'Tribute received from someone they had just attacked.',groups:[],battles:{
    bars:b=>b.distinctions.AR2_ACH_EXTORTION.tribute,cap:b=>b.distinctions.AR2_ACH_EXTORTION.perBattle,
    credit:own=>from(own.facts.tributesReceived,tributes=>!tributes.length?known(0):from(own.facts.alliances,allies=>from(own.facts.militaryActivity,rows=>{
      const {withinAfterActivity}=own.balance.distinctions.AR2_ACH_EXTORTION;
      return known(tributes.filter(({fromPlayerId,atMs})=>!allies.some(row=>row.playerId===fromPlayerId&&row.fromMs<=atMs&&atMs<=row.untilMs)&&
        showsMilitaryActivity(rows.filter(m=>m.endedAtMs<=atMs&&atMs-m.endedAtMs<=withinAfterActivity),own.balance,[fromPlayerId])).reduce((sum,row)=>sum+row.amount,0));
    })))}},
  AR2_ACH_TC_IDLE_20:{proof:'Time the starting Town Center stood idle until 20:00.',groups:['Early economy','Speed of play'],best:own=>{
    const {idle}=own.balance.distinctions.AR2_ACH_TC_IDLE_20;
    return from(own.facts.townCenterIdleBy20,ms=>ranks(rank=>ms<=idle[rank]));
  }},
};
const PERSIANS=8;

export interface DistinctionAward {
  schemaVersion:typeof DISTINCTIONS_VERSION;
  /** One for each family; a higher rank replaces the lower one. */
  awardId:string;achievementId:string;variantId:string|null;rank:1|2|3|4;rankName:typeof RANK_NAMES[number];
  name:string;description:string;tab:string;scope:'LIFETIME';status:'ACTIVE';
  /** The first version of the numbers that granted this rank. */
  configuration:string;
  /** The Game that earned this rank. */
  matchId:string;gameId:string;earnedAtMs:number;
  /** Every step up to it, in turn, each with the Game that brought it. `eventId` is null for a War Room contest. */
  rises:{rank:number;name:string;matchId:string;eventId:string|null;earnedAtMs:number}[];
}

/** 'COUNTS', 'PENDING' or 'SWITCHED_OFF' for the settings a family depends on. */
export function playedSettings(game:GameStatistics,groups:readonly Group[]):string{
  const all=honourEligibility(game.gameConditions,game.players.length);
  if(!groups.length){
    // An unsupported Game decides everything alike.
    const states=new Set(honourGroups.map(group=>all[group].status));
    return states.size===1?[...states][0]:'COUNTS';
  }
  const chosen=groups.map(group=>all[group]);
  return chosen.some(row=>row.status==='SWITCHED_OFF')?'SWITCHED_OFF':chosen.some(row=>row.status==='PENDING')?'PENDING':'COUNTS';
}
export function ownOf({game,facts}:HonourGame,playerId:string,balance:RecognitionBalance):Own|null{
  const player=game.players.find(row=>row.playerId===playerId),own=facts.players.find(row=>row.playerId===playerId);
  return player&&own?{player,facts:own,game,all:facts,balance}:null;
}
/** Which Games a family is about. Null: the recording does not say. */
function applies(games:typeof DISTINCTION_FAMILIES[number]['games'],own:Own):boolean|null{
  if(games==='ANY')return true;
  if(games==='DIPLOMACY')return own.all.openTeams?true:own.all.fixedTeams?false:null;
  return own.all.fixedTeams?own.game.players.some(row=>row.playerId!==own.player.playerId&&sameTeam(own.game,own.player.playerId,row.playerId)):own.all.openTeams?false:null;
}
const official=({game}:HonourGame)=>game.eligible&&game.affectsLifetime&&game.format!=='AI_WARMUP';
/** Each official Game, in the order they were played. */
export const officialGames=(games:readonly HonourGame[])=>games.filter(official).sort((a,b)=>a.game.orderAtMs-b.game.orderAtMs||
  (a.game.matchId+'\0'+a.game.gameId<b.game.matchId+'\0'+b.game.gameId?-1:1));
type Family=typeof DISTINCTION_FAMILIES[number];

/** What one Game gives a player in a family: its ranks, its credit, null where the family does not apply, or why it is Pending. */
export function judgeGame(entry:HonourGame,playerId:string,familyId:string,balance:RecognitionBalance):Evidence<Ranks|number|readonly string[]|null>{
  const family=DISTINCTION_FAMILIES.find(row=>row.id===familyId)!,rule=RULES[familyId],own=ownOf(entry,playerId,balance);
  if(!rule||!official(entry))return known(null);
  if(!own)return pending('EVIDENCE_NOT_RECORDED');
  const state=playedSettings(entry.game,rule.groups),relevant=applies(family.games,own);
  if(state==='SWITCHED_OFF'||relevant===false)return known(null);
  if(state==='PENDING')return pending('SETTING_UNREAD');
  if(relevant===null)return pending('TEAMS_UNKNOWN');
  return rule.best?rule.best(own):rule.battles!.credit(own);
}

/** The version in force when a Game was played, as a place in the list. Every later version judges it too (14b §1). */
export const versionInForce=(versions:readonly RecognitionBalance[],atMs:number)=>
  versions.reduce((found,row,i)=>row.from!==null&&atMs>=Date.parse(row.from+'T00:00:00Z')?i:found,0);

/** The first Game that earns an honour without ranks, and the first version of the numbers that granted it. */
export function firstEarned(games:readonly HonourGame[],versions:readonly RecognitionBalance[],judge:(entry:HonourGame,balance:RecognitionBalance)=>boolean|null){
  for(const [version,balance] of versions.entries()){
    const entry=games.find(row=>versionInForce(versions,row.game.orderAtMs)<=version&&judge(row,balance)===true);
    if(entry)return {entry,balance};
  }
  return null;
}
/** Every Distinction the players hold, from all official Games. `games` holds each canonical Game once. A Game that is
 * Pending for a family gives it nothing yet and takes nothing from the others. */
export function buildDistinctions(games:readonly HonourGame[],versions:readonly RecognitionBalance[]):Map<string,DistinctionAward[]>{
  const ordered=officialGames(games);
  const inForce=new Map(ordered.map(entry=>[entry,versionInForce(versions,entry.game.orderAtMs)]));
  const byPlayer=new Map<string,HonourGame[]>();
  for(const entry of ordered)for(const {playerId} of entry.game.players){
    if(!byPlayer.has(playerId))byPlayer.set(playerId,[]);
    byPlayer.get(playerId)!.push(entry);
  }
  const awards=new Map<string,DistinctionAward[]>();
  for(const [playerId,own] of byPlayer){
    const held=DISTINCTION_FAMILIES.flatMap(family=>{
      const rule=RULES[family.id];
      let best:Step|null=null;
      const steps:Step[]=[];
      if(rule)versions.forEach((balance,version)=>{
        const judged=own.filter(entry=>inForce.get(entry)!<=version);
        const reached=(rule.best?bestGame(judged,playerId,family.id,balance):addedUp(judged,playerId,family.id,balance,rule.battles!)).map(step=>({...step,version}));
        steps.push(...reached);
        // The first version that grants a rank stays its source.
        if(reached.length&&reached.at(-1)!.rank>(best?.rank??0))best=reached.at(-1)!;
      });
      return best?[award(family,rule,best,rising(steps,own),versions,playerId)]:[];
    });
    if(held.length)awards.set(playerId,held);
  }
  return awards;
}
interface Step {rank:number;version:number;entry:HonourGame}
/** The steps of all versions as the player climbed them: in the order of the Games, each higher than the one before. */
function rising(steps:readonly Step[],own:readonly HonourGame[]):Step[]{
  let rank=0;
  return [...steps].sort((a,b)=>own.indexOf(a.entry)-own.indexOf(b.entry)||b.rank-a.rank||a.version-b.version).filter(step=>step.rank>rank&&(rank=step.rank)>0);
}
function bestGame(games:readonly HonourGame[],playerId:string,familyId:string,balance:RecognitionBalance){
  const best:{rank:number;entry:HonourGame}[]=[];
  for(const entry of games){
    const judged=judgeGame(entry,playerId,familyId,balance);
    if(judged.status==='PENDING'||!judged.value)continue;
    const rank=(judged.value as Ranks).lastIndexOf(true)+1;
    if(rank>(best.at(-1)?.rank??0))best.push({rank,entry});
  }
  return best;
}
/** Every Battle counts once: its best Game, up to the limit for one Battle. Of counterparts it gives one new name. */
function addedUp(games:readonly HonourGame[],playerId:string,familyId:string,balance:RecognitionBalance,{bars,cap}:NonNullable<Rule['battles']>){
  const steps=bars(balance),limit=cap?.(balance)??Infinity,given=new Map<string,number>(),names=new Map<string,readonly string[]>();
  const best:{rank:number;entry:HonourGame}[]=[];
  for(const entry of games){
    const judged=judgeGame(entry,playerId,familyId,balance);
    if(judged.status==='PENDING'||judged.value===null)continue;
    let total:number;
    if(typeof judged.value==='number'){
      given.set(entry.game.matchId,Math.max(given.get(entry.game.matchId)??0,Math.min(limit,judged.value)));
      total=[...given.values()].reduce((sum,value)=>sum+value,0);
    }else{
      names.set(entry.game.matchId,[...new Set([...names.get(entry.game.matchId)??[],...judged.value as readonly string[]])]);
      total=distinctNames([...names.values()]);
    }
    const reached=steps.filter(step=>total>=step).length;
    if(reached>(best.at(-1)?.rank??0))best.push({rank:reached,entry});
  }
  return best;
}
/** The most different names when every Battle gives one of its own (a matching). */
export function distinctNames(battles:readonly (readonly string[])[]):number{
  const taken=new Map<string,number>();
  const place=(battle:number,seen:Set<string>):boolean=>battles[battle].some(name=>{
    if(seen.has(name))return false;
    seen.add(name);
    const other=taken.get(name);
    if(other!==undefined&&!place(other,seen))return false;
    taken.set(name,battle);return true;
  });
  return battles.filter((_,battle)=>place(battle,new Set())).length;
}
function award(family:Family,rule:Rule,best:Step,steps:readonly Step[],versions:readonly RecognitionBalance[],playerId:string):DistinctionAward{
  const variantOf=({rank,version,entry}:Step)=>rank===4&&rule.variant?.(ownOf(entry,playerId,versions[version])!)?family.variant!:null;
  const nameOf=(step:Step)=>(variantOf(step)?.name??family.name)+' · '+RANK_NAMES[step.rank-1];
  const {rank,version,entry}=best,variant=variantOf(best),rankName=RANK_NAMES[rank-1];
  return {schemaVersion:DISTINCTIONS_VERSION,awardId:family.id,achievementId:family.id,variantId:variant?.id??null,rank:rank as DistinctionAward['rank'],rankName,
    name:nameOf(best),description:rule.proof,tab:family.tab,scope:'LIFETIME',status:'ACTIVE',configuration:versions[version].version,
    matchId:entry.game.matchId,gameId:entry.game.gameId,earnedAtMs:entry.game.orderAtMs,
    rises:steps.map(step=>({rank:step.rank,name:nameOf(step),matchId:step.entry.game.matchId,eventId:step.entry.game.eventId??null,earnedAtMs:step.entry.game.orderAtMs}))};
}

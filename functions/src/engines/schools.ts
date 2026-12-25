import {ownOf,playedSettings,versionInForce,officialGames,type HonourGame,type Own} from './distinctions.js';
import {BUILDING,UNITS,all,any,openingOf,townCenters,type Known} from './openings.js';
import {TECH} from './openingTechnologies.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {EPITHETS,SCHOOLS} from './recognitionCatalogue.js';

/** The three hidden Schools of 14a §4 and the epithet for all of them. Server only. What is built here goes to the one
 * player who earned it and never says that another School exists. */
export const SCHOOLS_VERSION='AOF_SCHOOLS_V1';
export interface SchoolAward {
  schemaVersion:typeof SCHOOLS_VERSION;awardId:string;achievementId:string;name:string;description:string;tab:string;scope:'LIFETIME';status:'ACTIVE';
  /** Other players never see it. The epithet follows once it is worn. */
  ownerOnly:true;
  configuration:string;matchId:string;gameId:string;earnedAtMs:number;
}
interface School {description:string;groups:Parameters<typeof playedSettings>[1];judge:(own:Own)=>Known}

const RULES:Readonly<Record<string,School>>={
  AR2_SCHOOL_CLUB:{description:'Early Militia, sent to fight at once.',groups:['Openings','Early military'],judge:own=>{
    const o=openingOf(own),bars=own.balance.schools.AR2_SCHOOL_CLUB,{F,click}=o;
    return all(o.within(o.first(BUILDING.BARRACKS),click),o.units(UNITS.militia,bars.militia,0,F===null?null:Math.min(bars.militiaBy,F)),o.technology(TECH.LOOM,click),o.within(F,bars.feudalBy),
      o.discipline(bars.discipline,'FEUDAL'),o.active(0,o.after(F,bars.activityByAfterFeudal),UNITS.militiaLine));
  }},
  AR2_SCHOOL_SWORD_AND_BOW:{description:'One line of soldiers, raised and improved through Feudal and Castle Age.',groups:['Openings','Early military'],judge:own=>{
    const o=openingOf(own),bars=own.balance.schools.AR2_SCHOOL_SWORD_AND_BOW,{F,C}=o,by=bars.feudalPhaseBy,later=o.after(C,bars.castleTechnologyByAfterCastle);
    // A Feudal phase ends with Castle Age.
    const phase=C===null?null:Math.min(by,C);
    const line=(unit:typeof UNITS.archers,first:number,second=unit)=>all(o.units(unit,first,F,phase),o.units(second,bars.laterUnits,C,o.after(C,bars.laterUnitsByAfterCastle)),
      o.active(C,o.after(C,bars.activityByAfterCastle),(id,building)=>unit(id,building)||second(id,building)));
    const tech=(id:Parameters<typeof o.technology>[0],deadline:number|null)=>o.technology(id,deadline);
    return all(o.within(C,bars.castleBy),o.discipline(bars.discipline,'CASTLE'),any(
      all(line(UNITS.militiaLine,bars.militiaLine),tech(TECH.MEN_AT_ARMS,by),any(tech(TECH.FORGING,by),tech(TECH.SCALE_MAIL,by)),tech(TECH.LONG_SWORDSMAN,later),any(tech(TECH.IRON_CASTING,later),tech(TECH.CHAIN_MAIL,later))),
      all(any(tech(TECH.FORGING,by),tech(TECH.SCALE_BARDING,by)),any(all(line(UNITS.scouts,bars.scouts),tech(TECH.LIGHT_CAVALRY,later)),
        all(line(UNITS.scouts,bars.scouts,UNITS.knights),any(tech(TECH.IRON_CASTING,later),tech(TECH.CHAIN_BARDING,later))))),
      all(line(UNITS.archers,bars.archers),tech(TECH.FLETCHING,by),tech(TECH.CROSSBOWMAN,later),tech(TECH.BODKIN,later))));
  }},
  AR2_SCHOOL_PLOUGH:{description:'Many Farms and Villagers from several Town Centers, with every early improvement.',groups:['Openings'],judge:own=>{
    const o=openingOf(own),bars=own.balance.schools.AR2_SCHOOL_PLOUGH,{C}=o,by=o.after(C,bars.technologiesByAfterCastle);
    return all(o.within(C,bars.castleBy),townCenters(own,o,bars.townCenters,bars.townCentersBy),o.villagers(bars.villagers,bars.villagersBy),o.sites(BUILDING.FARM,bars.farms,bars.farmsBy),
      ...[TECH.HORSE_COLLAR,TECH.HEAVY_PLOW,TECH.DOUBLE_BIT_AXE,TECH.BOW_SAW].map(id=>o.technology(id,by)),o.discipline(bars.discipline,'CASTLE'));
  }},
};

/** Whether one Game holds a whole School. Null is unknown and told to nobody. */
export function judgeSchool(entry:HonourGame,playerId:string,schoolId:string,balance:RecognitionBalance):Known{
  const own=ownOf(entry,playerId,balance),rule=RULES[schoolId];
  if(!own||!officialGames([entry]).length)return null;
  const state=playedSettings(entry.game,rule.groups);
  return state==='COUNTS'?rule.judge(own):state==='PENDING'?null:false;
}

/** The Schools every player has earned, each by its first Game, and the epithet from the Game that completed all three. */
export function buildSchools(games:readonly HonourGame[],versions:readonly RecognitionBalance[]):Map<string,SchoolAward[]>{
  const awards=new Map<string,SchoolAward[]>();
  const award=(id:string,name:string,description:string,configuration:string,{game}:HonourGame):SchoolAward=>({schemaVersion:SCHOOLS_VERSION,awardId:id,achievementId:id,name,description,tab:'Opening',
    scope:'LIFETIME',status:'ACTIVE',ownerOnly:true,configuration,matchId:game.matchId,gameId:game.gameId,earnedAtMs:game.orderAtMs});
  const ordered=officialGames(games);
  for(const playerId of new Set(ordered.flatMap(({game})=>game.players.map(player=>player.playerId)))){
    const own=ordered.filter(({game})=>game.players.some(player=>player.playerId===playerId)),held:{award:SchoolAward;entry:HonourGame}[]=[];
    for(const {id,name} of SCHOOLS){
      // The first version that grants it stays its source, as for every Distinction.
      const found=versions.flatMap((balance,version)=>{
        const entry=own.find(row=>versionInForce(versions,row.game.orderAtMs)<=version&&judgeSchool(row,playerId,id,balance)===true);
        return entry?[{entry,award:award(id,name,RULES[id].description,balance.version,entry)}]:[];
      })[0];
      if(found)held.push(found);
    }
    if(!held.length)continue;
    const last=held.reduce((a,b)=>ordered.indexOf(b.entry)>ordered.indexOf(a.entry)?b:a),title=EPITHETS.find(row=>row.id==='AR2_EPITHET_THREE_SCHOOLS')!;
    awards.set(playerId,[...held.map(row=>row.award),...(held.length===SCHOOLS.length?[award(title.id,title.name,SCHOOLS.map(row=>row.name).join(' · '),last.award.configuration,last.entry)]:[])]);
  }
  return awards;
}

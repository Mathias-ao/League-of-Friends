import {firstEarned,ownOf,playedSettings,officialGames,type HonourGame,type Own} from './distinctions.js';
import {BUILDING,UNITS,all,any,openingOf,townCenters,type Known} from './openings.js';
import {TECH} from './openingTechnologies.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {EPITHETS,SCHOOLS} from './recognitionCatalogue.js';

/** The three hidden Schools of 14a §4 and the epithet for all of them. Server only. The player who
 * earned one sees all of it. Everyone else sees it too, explained (owner, 25 December 2026), and never that another exists. */
export const SCHOOLS_VERSION='AOF_SCHOOLS_V4';
export interface SchoolAward {
  schemaVersion:typeof SCHOOLS_VERSION;awardId:string;achievementId:string;name:string;description:string;tab:string;scope:'LIFETIME';status:'ACTIVE';
  /** An earned School. */
  leagueWide?:true;
  /** The epithet: other players see it once it is worn. */
  ownerOnly?:true;
  /** `eventId` is null for a War Room contest. */
  configuration:string;eventId:string|null;matchId:string;gameId:string;earnedAtMs:number;
}
interface School {description:(balance:RecognitionBalance)=>string;groups:Parameters<typeof playedSettings>[1];judge:(own:Own)=>Known}

const clock=(ms:number)=>`${Math.floor(ms/60_000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
const RESTLESS='a Town Center that hardly rests';
const RULES:Readonly<Record<string,School>>={
  AR2_SCHOOL_CLUB:{description:({schools:{AR2_SCHOOL_CLUB:bars}})=>`A war begun in the Dark Age: ${bars.militia} Militia by ${clock(bars.militiaBy)}, Loom before Feudal Age, which comes by ${clock(bars.feudalBy)} from ${RESTLESS}, and the Militia fighting no later than ${clock(bars.activityByAfterFeudal)} after it.`,groups:['Openings','Early military'],judge:own=>{
    const o=openingOf(own),bars=own.balance.schools.AR2_SCHOOL_CLUB,{F,click}=o;
    return all(o.within(o.first(BUILDING.BARRACKS),click),o.units(UNITS.militia,bars.militia,0,F===null?null:Math.min(bars.militiaBy,F)),o.technology(TECH.LOOM,click),o.within(F,bars.feudalBy),
      o.discipline(bars.discipline,'FEUDAL'),o.active(0,o.after(F,bars.activityByAfterFeudal),UNITS.militiaLine));
  }},
  AR2_SCHOOL_SWORD_AND_BOW:{description:({schools:{AR2_SCHOOL_SWORD_AND_BOW:bars}})=>`One line of soldiers carried through two ages. By ${clock(bars.feudalPhaseBy)}, in Feudal Age: ${bars.militiaLine} infantry, ${bars.scouts} Scouts or ${bars.archers} Archers with their improvements. Castle Age by ${clock(bars.castleBy)} from ${RESTLESS}, then the next improvements within ${clock(bars.castleTechnologyByAfterCastle)}, ${bars.laterUnits} more soldiers within ${clock(bars.laterUnitsByAfterCastle)} and a fight within ${clock(bars.activityByAfterCastle)}.`,groups:['Openings','Early military'],judge:own=>{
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
  AR2_SCHOOL_PLOUGH:{description:({schools:{AR2_SCHOOL_PLOUGH:bars}})=>`Prosperity through farming: Castle Age by ${clock(bars.castleBy)} from ${RESTLESS}, ${bars.townCenters} Town Centers by ${clock(bars.townCentersBy)}, ${bars.villagers} Villagers by ${clock(bars.villagersBy)} and ${bars.farms} Farms by ${clock(bars.farmsBy)}, with the first two farming and wood improvements within ${clock(bars.technologiesByAfterCastle)} of Castle Age.`,groups:['Openings'],judge:own=>{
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
    scope:'LIFETIME',status:'ACTIVE',...(SCHOOLS.some(row=>row.id===id)?{leagueWide:true}:{ownerOnly:true}),configuration,eventId:game.eventId??null,matchId:game.matchId,gameId:game.gameId,earnedAtMs:game.orderAtMs});
  const ordered=officialGames(games);
  for(const playerId of new Set(ordered.flatMap(({game})=>game.players.map(player=>player.playerId)))){
    const own=ordered.filter(({game})=>game.players.some(player=>player.playerId===playerId)),held:{award:SchoolAward;entry:HonourGame}[]=[];
    for(const {id,name} of SCHOOLS){
      const found=firstEarned(own,versions,(entry,balance)=>judgeSchool(entry,playerId,id,balance));
      if(found)held.push({entry:found.entry,award:award(id,name,RULES[id].description(found.balance),found.balance.version,found.entry)});
    }
    if(!held.length)continue;
    const last=held.reduce((a,b)=>ordered.indexOf(b.entry)>ordered.indexOf(a.entry)?b:a),title=EPITHETS.find(row=>row.id==='AR2_EPITHET_THREE_SCHOOLS')!;
    awards.set(playerId,[...held.map(row=>row.award),...(held.length===SCHOOLS.length?[award(title.id,title.name,SCHOOLS.map(row=>row.name).join(' · '),last.award.configuration,last.entry)]:[])]);
  }
  return awards;
}

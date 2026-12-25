import {showsMilitaryActivity,type MilitaryActivity,type Production} from './honourFacts.js';
import {MONASTERIES} from './recordingEvidence.js';
import {militaryFamily} from './personalityV1/livingMilitaryTaxonomy.js';
import type {Own,Ranks,Rule} from './distinctions.js';
import type {DisciplineLevel} from './recognitionBalance.js';
import {TECH,howObtained,type OpeningTechnology} from './openingTechnologies.js';

/** The eight openings of 14a §3. Each gate is met, missed or unknown, and one unknown gate leaves only the ranks that
 * need it Pending. Units are those a player's buildings could have finished by then, never proof that they lived. */
export type Known=boolean|null;
export const all=(...gates:Known[]):Known=>gates.includes(false)?false:gates.includes(null)?null:true;
export const any=(...gates:Known[]):Known=>gates.includes(true)?true:gates.includes(null)?null:false;

const MINUTE=60_000,END=40*MINUTE,FOREVER=Number.MAX_SAFE_INTEGER;
const BUILDING={BARRACKS:12,DOCK:45,WORKSHOP:49,FARM:50,MILL:68,CASTLE:82,RANGE:87,STABLE:101,TOWN_CENTER:109} as const;
const TRAINS_SOLDIERS=[12,49,82,87,101,1251,1665];
const UNIT={MILITIA:[74],MILITIA_LINE:[74,75,77,473,567,1793],ARCHER_LINE:[4,24,492],SCOUT_LINE:[448,546,441,1707,1755],KNIGHTS:[38,283],MANGONEL:[280,550],VILLAGERS:[83,293]} as const;
/** Petard, both Trebuchets and Flaming Camel are made in any Castle. */
const COMMON_CASTLE_UNITS=[440,42,331,1263];
/** Fishing Ship, Trade Cog and Transport Ship. */
const PEACEFUL_SHIPS=[13,17,545];
export type Unit=(unitId:number,buildingId:number)=>boolean;
const one=(ids:readonly number[]):Unit=>unitId=>ids.includes(unitId);
export const UNITS={
  militia:one(UNIT.MILITIA),militiaLine:one(UNIT.MILITIA_LINE),archers:one(UNIT.ARCHER_LINE),scouts:one(UNIT.SCOUT_LINE),knights:one(UNIT.KNIGHTS),mangonels:one(UNIT.MANGONEL),
  cavalry:((unit,building)=>building===BUILDING.STABLE&&!one(UNIT.SCOUT_LINE)(unit,building)) as Unit,
  ranged:((_,building)=>building===BUILDING.RANGE) as Unit,siege:((_,building)=>building===BUILDING.WORKSHOP) as Unit,monks:((_,building)=>MONASTERIES.includes(building)) as Unit,
  unique:((unit,building)=>building===BUILDING.CASTLE&&!COMMON_CASTLE_UNITS.includes(unit)) as Unit,
  land:((_,building)=>TRAINS_SOLDIERS.includes(building)) as Unit,
  warships:((unit,building)=>building===BUILDING.DOCK&&!PEACEFUL_SHIPS.includes(unit)) as Unit,
  fishing:one([13]),villagers:one(UNIT.VILLAGERS),
} as const;

/** Everything one player's Game says about an opening. Times that are unknown are null; ages never reached lie beyond any deadline. */
export function openingOf(own:Own){
  const {facts,balance}=own,value=<T>(evidence:{status:string;value:T|null})=>evidence.status==='QUALIFIED'?evidence.value as T:null;
  const ages=value(facts.ages),production=value(facts.production),placed=value(facts.placedAtMs),research=value(facts.researchedAtMs),fights=value(facts.militaryActivity);
  const age=(name:'feudal'|'castle'|'imperial')=>ages&&(ages[name]?ages[name]!.reached===false?FOREVER:ages[name]!.arrivalAtMs:FOREVER);
  const F=age('feudal'),C=age('castle'),I=age('imperial');
  const click=ages&&(ages.feudal?.startsAtMs??FOREVER);
  const within=(at:number|null,by:number|null):Known=>at===null||by===null?null:at<=by;
  const after=(at:number|null,ms:number)=>at===null?null:at+ms;
  /** Nothing after the recorded 40 minutes is known. */
  const covered=(by:number|null)=>by===null?null:Math.min(by,END);

  const places=(building:number)=>placed&&(placed[building]??[]);
  const sites=(building:number,count:number,by:number|null):Known=>{
    const at=places(building);
    return at===null?null:by===null?at.length<count?false:null:at.filter(t=>t<=by).length>=count;
  };
  const first=(building:number)=>{const at=places(building);return at&&(at.length?Math.min(...at):FOREVER);};

  const possible=(list:Production,unit:Unit)=>list.unsure.some(id=>id===0||[74,4,448,38,39,46,280,13,771,125,83,539].some(sample=>unit(sample,id)));
  /** How many of these were begun from one time on and could be finished by another. */
  const made=(unit:Unit,from:number|null,by:number|null):number|null=>{
    if(!production||from===null||by===null)return null;
    const until=covered(by)!;
    let count=0;
    production.unitIds.forEach((id,i)=>{
      if(!unit(id,production.buildingIds[i]))return;
      for(let n=0;n<production.counts[i];n++){
        const start=production.startMs[i]+n*production.eachMs[i];
        if(start>=from&&start+production.eachMs[i]<=until)count++;
      }
    });
    return count;
  };
  const units=(unit:Unit,count:number,from:number|null,by:number|null):Known=>{
    const n=made(unit,from,by);
    return n===null||possible(production!,unit)?null:n>=count;
  };
  const begun=(unit:Unit,from:number|null)=>{
    if(!production||from===null)return null;
    const starts=production.unitIds.flatMap((id,i)=>unit(id,production.buildingIds[i])?Array.from({length:production.counts[i]},(_,n)=>production.startMs[i]+n*production.eachMs[i]):[]).filter(at=>at>=from);
    return starts.length?Math.min(...starts):FOREVER;
  };

  /** When the last of so many was ready. */
  const ready=(unit:Unit,count:number,from:number|null)=>{
    if(!production||from===null)return null;
    const done=production.unitIds.flatMap((id,i)=>unit(id,production.buildingIds[i])?Array.from({length:production.counts[i]},(_,n)=>({start:production.startMs[i]+n*production.eachMs[i],end:production.startMs[i]+(n+1)*production.eachMs[i]})):[])
      .filter(row=>row.start>=from).map(row=>row.end).sort((a,b)=>a-b);
    return done[count-1]??FOREVER;
  };

  const technology=(id:OpeningTechnology,by:number|null):Known=>{
    const at=research?.[id];
    if(at!==undefined)return within(at,by);
    const how=howObtained(facts.civilizationId,id);
    if(how==='FEUDAL'||how==='CASTLE')return within(how==='FEUDAL'?F:C,by);
    // Without the technology, or without a reading, the route cannot be judged.
    return research===null||how!=='RESEARCH'?null:false;
  };
  const discipline=(level:DisciplineLevel,until:'FEUDAL'|'CASTLE'):Known=>{
    const measured=until==='FEUDAL'?value(facts.disciplineAfterFeudal)?.find(row=>row.minutes===0):value(facts.disciplineUntilCastle);
    if(!measured)return (until==='FEUDAL'?F:C)===FOREVER?false:null;
    if(measured.share<balance.shared.discipline[level])return false;
    const needed=balance.shared.provenVillagerShare;
    return needed===null?null:measured.proven>=needed;
  };
  /** Villagers by a time: the estimate must reach the bar and the recording must prove most of it. */
  const villagers=(count:number,by:number):Known=>{
    const estimate=made(UNITS.villagers,0,by),seen=value(facts.provenVillagers),starting=facts.startingVillagers,needed=balance.shared.provenVillagerShare;
    if(estimate===null||seen===null||starting===null||own.game.durationMs<by)return own.game.durationMs<by?false:null;
    if(starting+estimate<count)return false;
    return needed===null||possible(production!,UNITS.villagers)?null:starting+(seen[Math.floor(by/MINUTE)-1]??0)>=needed*count;
  };
  /** Military activity (M) that begins after one time and is shown by another. `line`: mostly these units. */
  const active=(from:number|null,by:number|null,line?:Unit):Known=>{
    if(!fights||from===null||by===null)return null;
    const {lasting}=balance.shared.militaryActivity,rows=fights.filter(row=>row.startedAtMs>=from&&row.startedAtMs+lasting<=by);
    const shown=(list:readonly MilitaryActivity[])=>showsMilitaryActivity(list,balance,own.game.players.map(row=>row.playerId));
    if(!line)return shown(rows);
    if(!shown(rows))return false;
    if(!production)return null;
    // The orders do not name the units. They were mostly of this line when too few others had been made.
    return rows.some(row=>shown([row])&&row.units-(made((id,building)=>UNITS.land(id,building)&&!line(id,building),0,row.endedAtMs)??Infinity)>=row.units/2)&&!possible(production,UNITS.land)?true:null;
  };
  /** Double-Bit Axe and Horse Collar early in Feudal Age, and the two that follow in Castle Age. */
  const ecoFeudal=()=>{const by=F===null||C===null?null:Math.min(after(F,balance.shared.ecoFeudalByAfterFeudal)!,C);return all(technology(TECH.DOUBLE_BIT_AXE,by),technology(TECH.HORSE_COLLAR,by));};
  const ecoCastle=()=>{const by=after(C,balance.shared.ecoCastleByAfterCastle);return all(ecoFeudal(),technology(TECH.BOW_SAW,by),technology(TECH.HEAVY_PLOW,by));};
  const ecoExtra=()=>all(ecoCastle(),any(...[TECH.WHEELBARROW,TECH.HAND_CART,TECH.GOLD_MINING,TECH.GOLD_SHAFT_MINING,TECH.STONE_MINING].map(id=>technology(id,balance.shared.ecoExtraBy))));
  return {F,C,I,click,within,after,sites,first,units,ready,begun,technology,discipline,villagers,active,ecoFeudal,ecoCastle,ecoExtra};
}
export type Opening=ReturnType<typeof openingOf>;

/** The Blacksmith technologies that improve a unique unit: the first tier, then the one of Castle Age. Archery attacks
 * do nothing for gunpowder. */
const MELEE=[TECH.FORGING,TECH.IRON_CASTING] as const,ARCHERY=[TECH.FLETCHING,TECH.BODKIN] as const,ARCHER_ARMOR=[TECH.PADDED_ARCHER,TECH.LEATHER_ARCHER] as const;
const IMPROVED_BY:Readonly<Record<string,readonly (readonly [OpeningTechnology,OpeningTechnology])[]>>={
  INFANTRY:[MELEE,[TECH.SCALE_MAIL,TECH.CHAIN_MAIL]],MELEE_CAVALRY:[MELEE,[TECH.SCALE_BARDING,TECH.CHAIN_BARDING]],
  FOOT_ARCHERS:[ARCHERY,ARCHER_ARMOR],MOUNTED_RANGED:[ARCHERY,ARCHER_ARMOR],GUNPOWDER:[ARCHER_ARMOR]};
/** Arambai, Ballista Elephant and War Chariot: the pinned data does not settle which of them apply. */
const UNSETTLED=[1126,1128,1120,1122,1962];
const lineOf=(unitId:number)=>{const family=UNSETTLED.includes(unitId)?undefined:militaryFamily(unitId);return family&&IMPROVED_BY[family]?family:null;};

/** One complete Fast Castle route of a rank, without its fighting (14a §3.5). The Drush has limits of its own for it. */
function castleRoute(own:Own,o:Opening,rank:number,limits?:{first:number;units:number}):Known{
  const bars=own.balance.distinctions.AR2_ACH_FAST_CASTLE,{routes}=bars,{C}=o;
  const by=(ms:number)=>o.after(C,ms),built=by(bars.buildingsByAfterCastle),ready=by(limits?.units??bars.unitsByAfterCastle),early=by(bars.technologyByAfterCastle[rank]),late=by(bars.eliteSecondTechnologyByAfterCastle),opened=by(limits?.first??bars.firstMilitaryByAfterCastle[rank]);
  const tech=(...ids:OpeningTechnology[])=>any(...ids.map(id=>o.technology(id,early))),second=(...ids:OpeningTechnology[])=>any(...ids.map(id=>o.technology(id,late)));
  const force=(building:number,unit:Unit,count:number)=>all(o.sites(building,1,built),o.within(o.begun(unit,C),opened),o.units(unit,count,C,ready));
  const knights=all(force(BUILDING.STABLE,UNITS.knights,routes.knights[rank]),
    rank<2?true:rank===2?tech(TECH.FORGING,TECH.SCALE_BARDING):all(tech(TECH.FORGING),tech(TECH.SCALE_BARDING),second(TECH.IRON_CASTING,TECH.CHAIN_BARDING)));
  // From Expert on the units of one line count, with a technology for that line.
  const ofLine=(line:string|null):Unit=>(unit,building)=>UNITS.unique(unit,building)&&lineOf(unit)===line;
  const unique=all(force(BUILDING.CASTLE,UNITS.unique,routes.uniqueUnits[rank]),rank<2?true:any(
    ...Object.entries(IMPROVED_BY).map(([line,technologies])=>all(o.units(ofLine(line),routes.uniqueUnits[rank],C,ready),rank===2?tech(...technologies.map(pair=>pair[0])):second(...technologies.map(pair=>pair[1])))),
    all(o.units(ofLine(null),routes.uniqueUnits[rank],C,ready),null)));
  const crossbows=all(force(BUILDING.RANGE,UNITS.archers,routes.crossbows[rank]),tech(TECH.CROSSBOWMAN),rank<1?true:tech(TECH.BODKIN),
    rank<3?true:any(second(TECH.LEATHER_ARCHER),o.units(UNITS.mangonels,routes.eliteMangonels,C,ready)));
  const monks=all(any(...MONASTERIES.map(id=>o.sites(id,1,built))),o.sites(BUILDING.WORKSHOP,1,built),any(o.within(o.begun(UNITS.monks,C),opened),o.within(o.begun(UNITS.siege,C),opened)),
    o.units(UNITS.monks,routes.monks[rank],C,ready),o.units(UNITS.siege,routes.siege[rank],C,ready),
    rank<2?true:rank===2?tech(TECH.SANCTITY,TECH.REDEMPTION):all(tech(TECH.SANCTITY,TECH.REDEMPTION,TECH.FERVOR),second(TECH.SANCTITY),second(TECH.REDEMPTION,TECH.FERVOR)));
  return any(knights,unique,crossbows,monks);
}

const byRank=(gate:(rank:0|1|2|3)=>Known):{status:'QUALIFIED';value:Ranks}=>({status:'QUALIFIED',value:[gate(0),gate(1),gate(2),gate(3)]});
/** A rank that a deadline does not limit. */
const free=(limit:number|null)=>limit??FOREVER;

/** The Drush Flush route of 14a §3.1, for Elite and for its record. */
export function drushFlush(own:Own,o:Opening):Known{
  const bars=own.balance.distinctions.AR2_ACH_DRUSH,flush=bars.drushFlush,{F}=o;
  const by=o.after(F,flush.landMilitaryByAfterFeudal);
  return all(drushCore(own,o,3),o.within(F,flush.feudalBy),o.active(0,o.after(F,flush.activityByAfterFeudal)),o.units(UNITS.land,flush.landMilitary,F,by),
    any(o.units(UNITS.archers,flush.archers,F,by),all(o.units(UNITS.militiaLine,flush.militiaLine,F,by),o.technology(TECH.MEN_AT_ARMS,o.after(F,flush.menAtArmsByAfterFeudal)))));
}
/** When that route was complete, for its record: the last of its units and the first proof of fighting. False without it. */
export function drushFlushAt(own:Own):number|false|null{
  const o=openingOf(own),route=drushFlush(own,o),{F}=o,flush=own.balance.distinctions.AR2_ACH_DRUSH.drushFlush,{lasting}=own.balance.shared.militaryActivity;
  if(!route||F===null||own.facts.militaryActivity.status==='PENDING')return route===false?false:null;
  const fights=own.facts.militaryActivity.value.filter(row=>showsMilitaryActivity([row],own.balance,own.game.players.map(player=>player.playerId))).map(row=>row.startedAtMs+lasting);
  // Men-at-Arms completes the route only where it was there in time: researched, or free from Feudal Age.
  const researched=own.facts.researchedAtMs.status==='QUALIFIED'?own.facts.researchedAtMs.value[TECH.MEN_AT_ARMS]:undefined;
  const archers=o.ready(UNITS.archers,flush.archers,F)!,arms=o.technology(TECH.MEN_AT_ARMS,o.after(F,flush.menAtArmsByAfterFeudal))===true?researched??F:FOREVER;
  return Math.max(F,o.ready(UNITS.land,flush.landMilitary,F)!,Math.min(archers,Math.max(arms,o.ready(UNITS.militiaLine,flush.militiaLine,F)!)),Math.min(...fights));
}
function drushCore(own:Own,o:Opening,rank:0|1|2|3):Known{
  const bars=own.balance.distinctions.AR2_ACH_DRUSH,{F,click}=o,barracks=o.first(BUILDING.BARRACKS),mill=o.first(BUILDING.MILL);
  return all(o.within(barracks,click),o.units(UNITS.militia,bars.militia[rank],0,F===null?null:Math.min(bars.militiaBy[rank],F)),o.within(F,free(bars.feudalBy[rank])),o.discipline(bars.discipline[rank],'FEUDAL'),
    rank<1?true:o.technology(TECH.LOOM,click),rank<2?true:all(o.within(barracks,mill),o.within(mill,click)));
}

export const OPENING_RULES:Readonly<Record<string,Rule>>={
  AR2_ACH_DRUSH:{proof:'Militia before Feudal Age, and what followed them.',groups:['Openings','Early military'],
    variant:own=>drushFlush(own,openingOf(own))===true,
    best:own=>{
      const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_DRUSH,{F,C}=o,next=bars.practicedFollowUp,castle=bars.drushFastCastle;
      return byRank(rank=>rank===0||rank===2?drushCore(own,o,rank):rank===1?all(drushCore(own,o,1),any(o.technology(TECH.MEN_AT_ARMS,o.after(F,next.menAtArmsByAfterFeudal)),
          all(o.sites(BUILDING.RANGE,1,o.after(F,next.rangeByAfterFeudal)),o.units(UNITS.archers,next.archers,F,o.after(F,next.archersByAfterFeudal))))):
        any(drushFlush(own,o),all(drushCore(own,o,3),o.within(C,castle.castleBy),
          castleRoute(own,o,2,{first:castle.productionByAfterCastle,units:castle.unitsByAfterCastle}),o.active(C,o.after(C,castle.activityByAfterCastle)))));
    }},
  AR2_ACH_SCOUT_RUSH:{proof:'New Scouts soon after an early Feudal Age.',groups:['Openings','Early military'],best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_SCOUT_RUSH,{F,C}=o,range=bars.archerContinuation,castle=bars.castleContinuation;
    const pushed=own.facts.deerPushedAtMs.status==='QUALIFIED'&&F!==null?own.facts.deerPushedAtMs.value.filter(at=>at<=F).length:null;
    return byRank(rank=>{
      const deer=bars.deerPushes[rank];
      return all(o.within(F,bars.feudalBy[rank]),o.sites(BUILDING.STABLE,1,o.after(F,bars.stableByAfterFeudal[rank])),o.units(UNITS.scouts,bars.scouts[rank],F,o.after(F,bars.scoutsByAfterFeudal[rank])),
        o.discipline(bars.discipline[rank],'FEUDAL'),rank<1?true:o.ecoFeudal(),deer===null?true:pushed===null?null:pushed>=deer,rank<3?true:any(
          all(o.sites(BUILDING.RANGE,1,o.after(F,range.rangeByAfterFeudal)),o.units(UNITS.archers,range.archers,F,o.after(F,range.archersByAfterFeudal)),o.technology(TECH.FLETCHING,o.after(F,range.fletchingByAfterFeudal)),o.active(F,o.after(F,range.activityByAfterFeudal))),
          all(o.within(C,castle.castleBy),o.units(UNITS.cavalry,castle.cavalry,C,o.after(C,castle.cavalryByAfterCastle)),any(...[TECH.FORGING,TECH.SCALE_BARDING].map(id=>o.technology(id,o.after(C,castle.upgradeByAfterCastle)))),o.active(C,o.after(C,castle.activityByAfterCastle)))));
    });
  }},
  AR2_ACH_ARCHER_RUSH:{proof:'Archers soon after an early Feudal Age.',groups:['Openings','Early military'],best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_ARCHER_RUSH,{F,C}=o;
    return byRank(rank=>{
      const fletching=bars.fletchingByAfterFeudal[rank],castle=bars.castleBy[rank],upgrades=bars.crossbowAndBodkinByAfterCastle[rank],later=bars.laterRanged[rank],activity=bars.activityByAfterCastle[rank];
      return all(o.within(F,bars.feudalBy[rank]),o.sites(BUILDING.RANGE,1,o.after(F,bars.rangeByAfterFeudal[rank])),o.units(UNITS.archers,bars.archers[rank],F,o.after(F,bars.archersByAfterFeudal)),o.discipline(bars.discipline[rank],'FEUDAL'),
        fletching===null?true:o.technology(TECH.FLETCHING,o.after(F,fletching)),castle===null?true:o.within(C,castle),
        upgrades===null?true:all(o.technology(TECH.CROSSBOWMAN,o.after(C,upgrades)),o.technology(TECH.BODKIN,o.after(C,upgrades))),
        later===null?true:o.units(UNITS.ranged,later,C,o.after(C,bars.laterRangedByAfterCastle)),activity===null?true:o.active(C,o.after(C,activity)));
    });
  }},
  AR2_ACH_TOWER_RUSH:{proof:'Watch Towers placed in an opponent’s base early in Feudal Age.',groups:['Openings','Early military'],best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_TOWER_RUSH,{F,C}=o,towers=own.facts.forwardTowers,elite=bars.elite;
    return byRank(rank=>{
      const last=o.after(F,bars.towersByAfterFeudal),start=o.after(F,bars.firstTowerByAfterFeudal[rank]);
      // One campaign: all towers of a rank stand against the same opponent.
      const campaign=towers.status==='PENDING'||last===null||start===null?null:[...new Set(towers.value.map(row=>row.basePlayerId))].some(base=>{
        const at=towers.value.filter(row=>row.basePlayerId===base&&row.placedAtMs<=last).map(row=>row.placedAtMs);
        return at.length>=bars.towers[rank]&&Math.min(...at)<=start;
      });
      const line=bars.militiaLine[rank],lineBy=bars.militiaLineByAfterFeudal[rank];
      return all(o.within(F,bars.feudalBy[rank]),campaign,o.discipline(bars.discipline[rank],'FEUDAL'),line===null||lineBy===null?true:all(o.technology(TECH.MEN_AT_ARMS,o.after(F,bars.menAtArmsByAfterFeudal)),
          o.units(UNITS.militiaLine,line,F,o.after(F,lineBy)),o.active(F,o.after(F,bars.expertActivityByAfterFeudal))),
        rank<3?true:all(o.within(C,elite.castleBy),o.units(UNITS.land,elite.landMilitary,C,o.after(C,elite.landMilitaryByAfterCastle)),o.active(C,o.after(C,elite.activityByAfterCastle))));
    });
  }},
  AR2_ACH_FAST_CASTLE:{proof:'An early Castle Age turned into an army at once.',groups:['Openings'],best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_FAST_CASTLE,{C}=o;
    return byRank(rank=>{
      const activity=bars.activityByAfterCastle[rank];
      return all(o.within(C,bars.castleBy[rank]),castleRoute(own,o,rank),o.discipline(bars.discipline[rank],'CASTLE'),activity===null?true:o.active(C,o.after(C,activity)));
    });
  }},
  AR2_ACH_BOOM:{proof:'Town Centers, Villagers and Farms after an early Castle Age.',groups:['Openings'],best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_BOOM,{C,I}=o;
    return byRank(rank=>{
      const by=bars.checkpoint[rank],tech=o.after(C,bars.initiateTechnologyByAfterCastle);
      return all(o.within(C,bars.castleBy[rank]),townCenters(own,o,bars.townCenters[rank],bars.townCentersBy),o.villagers(bars.villagers[rank],by),o.sites(BUILDING.FARM,bars.farms[rank],by),o.discipline(bars.discipline[rank],'CASTLE'),
        rank===0?any(o.technology(TECH.DOUBLE_BIT_AXE,tech),o.technology(TECH.HORSE_COLLAR,tech)):rank===1?o.ecoFeudal():rank===2?o.ecoCastle():all(o.ecoExtra(),o.within(I,bars.eliteImperialBy)));
    });
  }},
  AR2_ACH_WATER_OPENING:{proof:'Docks and warships soon after an early Feudal Age.',groups:['Openings','Early military'],variant:()=>true,best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_WATER_OPENING,{F,C}=o,by=o.after(F,bars.docksAndWarshipsByAfterFeudal);
    return byRank(rank=>{
      const galley=bars.warGalleyByAfterCastle[rank],castle=bars.castleBy[rank];
      return all(o.within(o.first(BUILDING.DOCK),bars.dockBy[rank]),o.within(F,bars.feudalBy[rank]),o.sites(BUILDING.DOCK,bars.docks[rank],by),o.units(UNITS.warships,bars.warships[rank],F,by),o.discipline(bars.discipline[rank],'FEUDAL'),
        galley===null?true:o.technology(TECH.WAR_GALLEY,o.after(C,galley)),castle===null?true:o.within(C,castle),
        // Elite needs a landing, which no genuine recording has confirmed, and the owner's rule for fights on water.
        rank<3?true:null);
    });
  }},
  AR2_ACH_FISH_BOOM:{proof:'Fishing Ships from an early Dock.',groups:['Openings'],best:own=>{
    const o=openingOf(own),bars=own.balance.distinctions.AR2_ACH_FISH_BOOM,{F,C}=o,next=bars.practiced,second=bars.secondWater,water=own.facts.water;
    const layer=water.status==='QUALIFIED'?water.value:undefined;
    const bodies=layer===undefined?null:(layer?.fishing??[]).filter(row=>row.ships>=second.fishingShipsEach&&layer!.docks.some(dock=>dock.waterId===row.waterId&&dock.placedAtMs<=second.dockBy)).length;
    return byRank(rank=>all(o.within(o.first(BUILDING.DOCK),bars.dockBy[rank]),o.units(UNITS.fishing,bars.fishingShips[rank],0,bars.fishingShipsBy[rank]),o.discipline(bars.discipline[rank],'FEUDAL'),F===FOREVER?false:F===null?null:true,
      rank<1?true:any(all(o.ecoFeudal(),o.units(UNITS.land,next.landMilitary,0,next.landMilitaryBy)),o.within(C,next.castleBy)),
      // The recording counts the ships of each water for the first 40 minutes and not by 19:00. Elite also needs confirmed attacks on fishing.
      rank<2?true:bodies===null?null:bodies<2?false:null));
  }},
};
/** The starting Town Center and those placed by then. */
export function townCenters(own:Own,o:Opening,count:number,by:number):Known{
  const starting=own.player.commendationFacts?.startingTownCenters;
  return starting==null?null:o.sites(BUILDING.TOWN_CENTER,Math.max(0,count-Math.min(1,starting)),by);
}
export {BUILDING};

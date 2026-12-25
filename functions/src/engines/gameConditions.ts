import {isOfficialMap} from '../domain/officialMaps.js';

// Played settings only. Values use the decoder's DE ordinals and speed multipliers.
type Fact<T>={value:T|null;source:string};
export type GameConditions={
  version:1;
  players:{replaySlot:number;townCenters:Fact<number>;villagers:Fact<number>;usualVillagers:Fact<number>;
    /** Absent from records made before unusual starts were read: unreadable, so Pending. */
    militaryBuildings?:Fact<number>;
    /** 100 is no handicap. Absent from records made before handicaps were read. */
    handicapPercent?:Fact<number>}[];
  mapId?:Fact<number>;moddedMap?:Fact<boolean>;
  /** Terrain land units cannot cross. The maximum also counts terrain the reader cannot name. */
  waterPercent?:Fact<number>;waterPercentMax?:Fact<number>;sharedLandmass?:Fact<boolean>;
}&Record<'startingAge'|'endingAge'|'resources'|'population'|'speed'|'visibility'|'treaty',Fact<number>>
 &Record<'customScenario'|'dataMod'|'cheats'|'empireWars'|'turbo'|'suddenDeath'|'allTechnologies',Fact<boolean>>;

export const honourGroups=['Openings','Age times','Early economy','Early army','Totals and rates','Speed of play','Scouting','Early military','Forward and expansion','Raids and fights'] as const;
type Group=typeof honourGroups[number];
type Decision={status:'COUNTS'|'PENDING'}|{status:'SWITCHED_OFF';setting:string};
const pending:Decision={status:'PENDING'}, counts:Decision={status:'COUNTS'};
const off=(setting:string):Decision=>({status:'SWITCHED_OFF',setting});
const read=<T>(f?:Fact<T>)=>f?.source?f.value:null;
// A known exclusion is decisive even if the other setting is unreadable.
function both(first:Decision,second:Decision):Decision{
  if(first.status==='SWITCHED_OFF')return first;
  if(second.status==='SWITCHED_OFF')return second;
  return first.status==='COUNTS'&&second.status==='COUNTS'?counts:pending;
}
/** A water map separates the players, or has more than this share of water. The one place to change the rule. */
export const WATER_MAP_ABOVE_PERCENT=50;
function water(c:GameConditions):Decision{
  const least=read(c.waterPercent),most=read(c.waterPercentMax),together=read(c.sharedLandmass);
  if(together===false||least!==null&&least>WATER_MAP_ABOVE_PERCENT)return off('water map');
  return together===true&&least!==null&&most!==null&&most<=WATER_MAP_ABOVE_PERCENT?counts:pending;
}
/** A player's handicap from the lobby: 100 is none, more is a boost. Null when it cannot be read. */
export const recordedHandicap=(c:GameConditions|null|undefined,replaySlot:number):number|null=>
  read(c?.players?.find(player=>player.replaySlot===replaySlot)?.handicapPercent);

const natural=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

const unsupportedNames={customScenario:'custom scenario',moddedMap:'modded map',dataMod:'data mod',cheats:'cheats'} as const;
const unsupported=Object.keys(unsupportedNames) as (keyof typeof unsupportedNames)[];
/** 02: nothing is measured from a Game played with one of these. */
function unsupportedSetting(c?:GameConditions|null){
  const key=c?.version===1?unsupported.find(name=>read(c[name])===true):undefined;
  return key?unsupportedNames[key]:null;
}

/** 02, Supported game settings. No plan, rank or map-name fallback. */
export function honourEligibility(c?:GameConditions|null,playerCount?:number):Record<Group,Decision>{
  const result={} as Record<Group,Decision>;
  const all=(d:Decision)=>{for(const group of honourGroups)result[group]=d;return result;};
  if(c?.version!==1)return all(pending);
  const excluded=unsupportedSetting(c);
  if(excluded)return all(off(excluded));
  if(read(c.moddedMap)!==false||!isOfficialMap(read(c.mapId)))return all(pending);
  const flags=[...unsupported,'empireWars','turbo','suddenDeath','allTechnologies'] as const;
  // 02 lists none of these modes, nor an Ending Age other than Imperial (3).
  if(flags.some(key=>read(c[key])!==false)||read(c.endingAge)!==3)return all(pending);
  const players=c.players;
  if(!Array.isArray(players)||!players.length||(playerCount!==undefined&&players.length!==playerCount)||
    players.some(p=>!Number.isInteger(p?.replaySlot)||p.replaySlot<1||p.replaySlot>8)||
    new Set(players.map(p=>p.replaySlot)).size!==players.length)return all(pending);
  // Every player must show the usual Villagers and no Town Center. Anything less is an incomplete header.
  const noTownCenter=players.every(p=>{
    const villagers=read(p.villagers),usual=read(p.usualVillagers);
    return read(p.townCenters)===0&&natural(villagers)&&!!usual&&villagers>=usual;
  });
  if(!noTownCenter&&players.some(p=>read(p.townCenters)===0))return all(pending);

  const age=read(c.startingAge),resources=read(c.resources);
  let start=natural(age)&&age<=4&&natural(resources)&&resources<=5?counts:pending;
  for(const p of players){
    const tc=read(p.townCenters),villagers=read(p.villagers),usual=read(p.usualVillagers);
    if(!natural(tc)||!natural(villagers)||!usual||![3,4,6].includes(usual)||villagers<usual)start=pending;
    if(!natural(read(p.militaryBuildings)))start=pending;
  }
  if(natural(age)&&age>0&&age<=4)start=off('later starting age');
  else if(natural(resources)&&resources>1&&resources<=5)start=off('extra starting resources');
  else if(noTownCenter)start=off('no starting Town Center');
  else if(players.some(p=>(read(p.townCenters)??0)>1))start=off('extra Town Centers');
  else if(players.some(p=>(read(p.villagers)??0)>(read(p.usualVillagers)??Infinity)))start=off('extra Villagers');
  else if(players.some(p=>(read(p.militaryBuildings)??0)>0))start=off('starting military buildings');
  result.Openings=result['Age times']=result['Early economy']=start;
  const pop=read(c.population),speed=read(c.speed),visibility=read(c.visibility),treaty=read(c.treaty);
  result['Totals and rates']=!natural(pop)||!pop?pending:pop>200?off('population above 200'):counts;
  result['Speed of play']=speed===1||speed===1.5?off('Slow or Casual speed'):
    speed===1.69||speed===1.7||speed===2?counts:pending;
  result.Scouting=visibility===0?counts:visibility===1||visibility===2||visibility===3?off('explored or revealed map'):pending;
  result['Early military']=!natural(treaty)?pending:treaty>0?off('treaty'):counts;
  result['Early army']=both(start,result['Early military']);
  // Both are distances from one starting Town Center. Several give only a midpoint.
  result['Forward and expansion']=noTownCenter?off('no starting Town Center'):
    players.some(p=>(read(p.townCenters)??0)>1)?off('extra Town Centers'):counts;
  // Raids and fights at sea are not measured reliably, so any total there would be incomplete.
  result['Raids and fights']=water(c);
  return result;
}

/** 08 section 9, Settings. A start that cannot be read holds every measure Pending. */
export function personalityEligibility(c:GameConditions|null|undefined,rosterSlots:readonly number[]){
  // The record must describe exactly this roster. honourEligibility rejects repeated slots.
  const matched=Array.isArray(c?.players)&&c.players.every(p=>rosterSlots.includes(p?.replaySlot));
  const groups=honourEligibility(matched||unsupportedSetting(c)?c:null,rosterSlots.length),excluded=unsupportedSetting(c);
  const start=groups['Early economy'],treaty=groups['Early military'],population=groups['Totals and rates'];
  const known=excluded?off(excluded):start.status==='PENDING'?pending:counts;
  const land=excluded?off(excluded):groups['Raids and fights'];
  // Placements need one home. Several starting Town Centers still give a verified midpoint.
  const noHome=groups['Forward and expansion'];
  const placements=both(both(known,treaty),both(land,noHome.status==='SWITCHED_OFF'&&noHome.setting==='no starting Town Center'?noHome:counts));
  return {
    // Docks, Fishing Ships and Fish Traps count as economy and warships as military, so spending counts on water.
    axes:{PROSPEROUS_MILITARIST:both(start,treaty),CAUTIOUS_DARING:placements,
      TRADITIONALIST_INNOVATOR:known,SETTLER_EXPANSIONIST:placements},
    marks:both(both(both(start,treaty),population),land),start,land,
  };
}

export const ageMetric=(id:string)=>['feudal','castle','imperial'].includes(id);
export const homeMeasures=['forward','forwardEco','expansions','expansionTCs','enemySide','contact'] as const;
/** Everything read from detected raids and fights, including their responses and support. */
export const conflictMeasures=['raidsOut','raidsIn','firstRaid','response','responded','received','garrisonsDuringRaids',
  'battlesFought','battleTime','greatBattles','skirmishes','skirmishTime','combatApm','ecoActionsFights',
  'reinforcements','assistsOut','assistsIn','cooperation'] as const;
const measureGroups:Readonly<Record<string,Group>>={feudal:'Age times',castle:'Age times',imperial:'Age times',
  buildOrderExecution:'Openings',...Object.fromEntries(homeMeasures.map(id=>[id,'Forward and expansion' as const])),
  ...Object.fromEntries(conflictMeasures.map(id=>[id,'Raids and fights' as const]))};
/** Raid and fight Statistics depend on water alone. A mode that holds their honours Pending does not erase
 * what was detected on land, and never hides that a map is water. */
export function conflictDecision(c:GameConditions|null|undefined,playerCount:number):Decision{
  const honours=honourEligibility(c,playerCount)['Raids and fights'];
  return honours.status==='SWITCHED_OFF'||c?.version!==1?honours:water(c);
}
/** The setting that switched a Statistic off, if one did. It leaves averages, leaders and records with its honour. */
export function measureExclusion(id:string,game:{gameConditions?:GameConditions;players:unknown[]}):string|null{
  if(!Object.hasOwn(measureGroups,id))return null;
  const group=measureGroups[id];
  const decision=group==='Raids and fights'?conflictDecision(game.gameConditions,game.players.length):
    honourEligibility(game.gameConditions,game.players.length)[group];
  return decision.status==='SWITCHED_OFF'?decision.setting:null;
}
export const measureSwitchedOff=(id:string,game:Parameters<typeof measureExclusion>[1])=>measureExclusion(id,game)!==null;
export function ageCohort(game:{gameConditions?:GameConditions;players:unknown[]}){
  return honourEligibility(game.gameConditions,game.players.length)['Age times'].status==='COUNTS'?'STANDARD_DARK_V1':null;
}

export function cardEligibility(id:string,game:{gameConditions?:GameConditions;players:unknown[]}):Decision{
  const groups=honourEligibility(game.gameConditions,game.players.length);
  if(ageMetric(id))return groups['Age times'];
  if(id==='villagers20')return groups['Early economy'];
  if(id==='army20')return groups['Early army'];
  if(id==='response')return both(groups['Raids and fights'],groups['Speed of play']);
  if(id==='apm')return both(groups['Totals and rates'],groups['Speed of play']);
  if(id==='forward'||id==='expansions')return both(groups['Forward and expansion'],groups['Totals and rates']);
  if((conflictMeasures as readonly string[]).includes(id))return both(groups['Raids and fights'],groups['Totals and rates']);
  // raidsOut and unitRequests measure whole-Game totals, without an early cutoff.
  return groups['Totals and rates'];
}

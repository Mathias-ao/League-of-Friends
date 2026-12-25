import type {GameConditions} from './gameConditions.js';

/** Every later feature reads the recorded evidence sections through this file, never directly.
 * A method no genuine recording of the current build has confirmed yet is `false` and reads as Pending.
 * Setting one to `true` is the whole switch; the worker does not change. Recordings still needed: docs/STATUS.md. */
export const CONFIRMED_BY_GENUINE_RECORDING={
  /** Attacks on a base, the owner's defence and every ally's support, in Games with fixed teams. */
  attacks:true,
  /** The same with unlocked teams, where stances decide who is an enemy. */
  attacksWithUnlockedTeams:false,
  /** Mutual Ally periods, what was done together, and who broke them. */
  alliances:false,
  tributes:true,
  /** A handicap other than 100. */
  handicaps:false,
  /** The home among several starting Town Centers. */
  severalTownCenters:false,
  ages:true,research:true,buildings:true,economy:true,ground:true,walls:true,trade:true,
  /** The Scout's arrival is worked out from its orders and speed. */
  scouting:false,
  deletedTownCenters:false,
  kingShelter:false,
  wonders:false,
  /** An estimate: what each building was ordered to make, one after another. Close to the Villagers seen in expert Games. */
  production:true,villagersSeen:true,sites:true,deer:true,pressure:true,
  /** Docks by body of water. */
  docks:true,
  fishHarassment:false,
  landings:false,
  /** Military buildings inside an opponent's base zone, with the fighting around them. */
  forwardBuildings:true,
  /** Attack orders at Villagers and economic buildings. Those at trade units have their own switch. */
  economicStrikes:true,
  tradeStrikes:false,
  activity:true,
  /** A unit ordered to a relic and then to a Monastery. */
  relics:true,
  kingAttacks:false,
  monuments:false,
} as const satisfies Record<string,boolean>;
export type RecordingMethod=keyof typeof CONFIRMED_BY_GENUINE_RECORDING;
export type Evidence<T>={status:'QUALIFIED';value:T}|{status:'PENDING';value:null;reason:string};
type Bag=Record<string,any>;

const pending=(reason:string)=>({status:'PENDING' as const,value:null,reason});
const versions={deedEvidence:'AOF_DEED_EVIDENCE_V1',honourEvidence:'AOF_HONOUR_EVIDENCE_V1',
  openingEvidence:'AOF_OPENING_EVIDENCE_V1',warfareEvidence:'AOF_WARFARE_EVIDENCE_V1'} as const;

/** A placement whose position could not be read is left out, so these would come out too low. */
const NEEDS_EVERY_PLACEMENT:ReadonlySet<RecordingMethod>=new Set(['buildings','economy','walls','trade','deletedTownCenters','sites','docks','forwardBuildings']);
/** With unlocked teams these depend on who was an enemy at the time. */
const NEEDS_KNOWN_ENEMIES:ReadonlySet<RecordingMethod>=new Set(['pressure','forwardBuildings','economicStrikes','tradeStrikes','activity']);

function read<T>(statistics:Bag|null|undefined,section:keyof typeof versions,method:RecordingMethod,pick:(layer:Bag)=>T):Evidence<T>{
  const layer=statistics?.[section];
  if(layer?.version!==versions[section])return pending('EVIDENCE_NOT_RECORDED');
  if(!CONFIRMED_BY_GENUINE_RECORDING[method])return pending('METHOD_NOT_CONFIRMED');
  if(NEEDS_KNOWN_ENEMIES.has(method)&&layer.relations!=='LOCKED_TEAMS'&&!CONFIRMED_BY_GENUINE_RECORDING.attacksWithUnlockedTeams)
    return pending('METHOD_NOT_CONFIRMED');
  // Counts and times of a recording with a gap or a restored start may be too low.
  if(section!=='deedEvidence'&&layer.limits?.length!==0)return pending('RECORDING_INCOMPLETE');
  if(NEEDS_EVERY_PLACEMENT.has(method)&&layer.unreadPlacements!==0)return pending('PLACEMENT_UNREAD');
  const value=pick(layer);
  return value===undefined?pending('EVIDENCE_NOT_RECORDED'):{status:'QUALIFIED',value};
}

export const attacks=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'deedEvidence',
  statistics?.deedEvidence?.coverage?.relations==='LOCKED_TEAMS'?'attacks':'attacksWithUnlockedTeams',layer=>layer.attacks);
export const alliances=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'deedEvidence','alliances',layer=>layer.alliances);
export const tributes=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'deedEvidence','tributes',layer=>layer.tributes);
export const kingShelterOrders=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'honourEvidence','kingShelter',layer=>layer.kingShelterOrders);
export const wonders=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'honourEvidence','wonders',layer=>layer.wonders);

const playerFields={ages:'ages',research:'research',buildings:'buildings',economy:'economy',ground:'ground',walls:'walls',
  scouting:'scouting',trade:'trade',deletedTownCenters:'deletedBuildings'} as const;
/** One player's part of the honour evidence. A missing part, such as an unread starting Scout, is Pending. */
export const playerEvidence=(statistics:Bag|null|undefined,playerId:number,field:keyof typeof playerFields)=>
  read<any>(statistics,'honourEvidence',field,layer=>
    layer.players?.find((row:Bag)=>row.playerId===playerId)?.[playerFields[field]]??undefined);

const openingFields={villagersSeen:'villagersSeen',sites:'sites',deer:'deer',pressure:'pressure'} as const;
/** One player's part of the opening evidence. */
export const openingEvidence=(statistics:Bag|null|undefined,playerId:number,field:keyof typeof openingFields)=>
  read<any>(statistics,'openingEvidence',field,layer=>
    layer.players?.find((row:Bag)=>row.playerId===playerId)?.[openingFields[field]]??undefined);
/** Docks and bodies of water. Unread terrain is Pending; a map without water has none. */
export const docks=(statistics:Bag|null|undefined)=>read<Bag|null>(statistics,'openingEvidence','docks',layer=>
  layer.terrainKnown?layer.water&&{bodies:layer.water.bodies,docks:layer.water.docks}:undefined);
export const fishHarassment=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'openingEvidence','fishHarassment',layer=>
  layer.terrainKnown?layer.water?.harassment??[]:undefined);
export const landings=(statistics:Bag|null|undefined)=>read<Bag[]>(statistics,'openingEvidence','landings',layer=>
  layer.terrainKnown?layer.landings??[]:undefined);

const warfare=<T>(statistics:Bag|null|undefined,method:RecordingMethod,field:string)=>
  read<T>(statistics,'warfareEvidence',method,layer=>layer[field]);
export const forwardBuildings=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'forwardBuildings','forwardBuildings');
export const economicStrikes=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'economicStrikes','economicStrikes');
/** Kept apart, so nothing in `economicStrikes` counts an order at a trade unit. */
export const tradeStrikes=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'tradeStrikes','tradeStrikes');
export const warfareActivity=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'activity','activity');
export const relicOrders=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'relics','relics');
export const kingAttacks=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'kingAttacks','kingAttacks');
export const monuments=(statistics:Bag|null|undefined)=>warfare<Bag[]>(statistics,'monuments','monuments');

export const VILLAGERS:readonly number[]=[83,293];
/** The Monastery and the Fortified Church, which takes its place. */
export const MONASTERIES:readonly number[]=[104,1806];
/** New Villagers the recording proves, at the last full minute before the time asked for. Starting Villagers are not counted. */
export type ProvenVillagers={count:number;atMs:number};
/** Worked out from orders, never proof. Orders the game refused look the same, so it is usually too favourable.
 * It always comes with what is proven; a bar must ask for both. `unmatchedCancellations` could not be applied. */
export type Estimate<T>={status:'ESTIMATE';value:T;provenVillagers:ProvenVillagers;unmatchedCancellations:number}|Extract<Evidence<T>,{status:'PENDING'}>;

function production(statistics:Bag|null|undefined,playerId:number,untilMs:number){
  const player=statistics?.openingEvidence?.players?.find((row:Bag)=>row.playerId===playerId);
  const buildings=read<Bag[]>(statistics,'openingEvidence','production',()=>player?.production);
  if(buildings.status==='PENDING')return buildings;
  // Production is stored for the first 40 minutes only.
  if(!(statistics!.openingEvidence.observedUntilMs>=untilMs))return pending('TIME_NOT_COVERED');
  if(!player!.timesKnown)return pending('PRODUCTION_SPEED_UNKNOWN');
  const seen=openingEvidence(statistics,playerId,'villagersSeen');
  if(seen.status==='PENDING')return seen;
  const mark=seen.value.filter((row:Bag)=>row.minute*60_000<=untilMs).at(-1);
  return {status:'READ' as const,player:player!,buildings:buildings.value,
    provenVillagers:mark?{count:mark.count,atMs:mark.minute*60_000}:{count:0,atMs:0}};
}
const unmatched=(rows:Bag[])=>rows.reduce((sum,row)=>sum+row.unmatchedCancellations,0);

/** Units of these kinds a player's buildings could finish by a time. `fasterPossible`: a bonus may have made them quicker. */
export function workload(statistics:Bag|null|undefined,playerId:number,unitIds:readonly number[],untilMs:number,buildingIds:readonly number[]):Estimate<{count:number;fasterPossible:boolean}>{
  const own=production(statistics,playerId,untilMs);
  if(own.status==='PENDING')return own;
  let count=0;
  for(const {runs} of own.buildings)for(const run of runs)if(unitIds.includes(run.unitId))
    count+=Math.min(run.count,Math.max(0,Math.floor((untilMs-run.startMs)/run.eachMs)));
  return {status:'ESTIMATE',value:{count,fasterPossible:own.player.fasterBuildings.some((id:number)=>buildingIds.includes(id))},
    provenVillagers:own.provenVillagers,unmatchedCancellations:unmatched(own.buildings)};
}

/** The home Town Center up to a time: when it had nothing to do, and the share of the time not spent on
 * research that went into Villagers. Full houses are not recorded either. */
export function townCenterUse(statistics:Bag|null|undefined,playerId:number,untilMs:number):Estimate<{idleMs:number;villagerShare:number}>{
  const own=production(statistics,playerId,untilMs);
  if(own.status==='PENDING')return own;
  // A research bonus would shorten the time this building was occupied by an unknown amount.
  if(own.player.fasterResearch)return pending('PRODUCTION_SPEED_UNKNOWN');
  const homes=own.player.startingTownCenters;
  if(homes.length!==1&&!CONFIRMED_BY_GENUINE_RECORDING.severalTownCenters)return pending('HOME_TOWN_CENTER_UNKNOWN');
  const home=homes.length===1?homes[0]:homes.find((row:Bag)=>row.home);
  const building=own.buildings.find((row:Bag)=>row.instanceId===home?.instanceId);
  if(!building)return pending('HOME_TOWN_CENTER_UNKNOWN');
  if(building.unreadOrders>0)return pending('UNREAD_ORDER');
  let villagers=0,other=0;
  for(const run of building.runs){
    const spent=Math.max(0,Math.min(run.endMs,untilMs)-run.startMs);
    if(VILLAGERS.includes(run.unitId))villagers+=spent;else other+=spent;
  }
  return {status:'ESTIMATE',value:{idleMs:untilMs-villagers-other,villagerShare:other<untilMs?villagers/(untilMs-other):0},
    provenVillagers:own.provenVillagers,unmatchedCancellations:unmatched([building])};
}

/** 100 is an ordinary player. Any other value, or none, keeps what depends on a fair start Pending. */
export function playedHandicap(conditions:GameConditions|null|undefined,replaySlot:number):Evidence<number>{
  const value=conditions?.players?.find(row=>row.replaySlot===replaySlot)?.handicapPercent?.value;
  if(typeof value!=='number')return pending('HANDICAP_UNREAD');
  return value===100||CONFIRMED_BY_GENUINE_RECORDING.handicaps?{status:'QUALIFIED',value}:pending('METHOD_NOT_CONFIRMED');
}

/** Whether this ally sent nothing. `null` means the recording leaves it open, so nobody may be blamed for it. */
export function sentNoHelp(attack:Bag,support:Bag,coverage:Bag):boolean|null{
  if(support.orders>0||support.tributeSourceEventIds.length>0)return false;
  if(support.leftAtMs!==null&&support.leftAtMs<=attack.endedAtMs)return null;
  const {ordersBefore,ordersAfter,ordersOnOverlappingGround,tributesBefore,tributesAfter}=support.around;
  const open=ordersBefore+ordersAfter+ordersOnOverlappingGround+tributesBefore+tributesAfter+support.leftOutOrders+support.unclearOrders>0;
  const unread=coverage.limits.length>0||coverage.repeatedOrders.find((row:Bag)=>row.playerId===support.playerId)?.leftOut!==0;
  return open||unread?null:true;
}

/** Whether this attack may be held against the attacker. With unlocked teams, an attack-move into a base where
 * others fight may be help, so it needs at least one order at the owner's own objects. */
export const attackIsAttributed=(attack:Bag,coverage:Bag):boolean=>
  coverage.relations==='LOCKED_TEAMS'||attack.targetedOrders>0||attack.othersFighting.length===0;

import type {GameConditions} from './gameConditions.js';

/** Every later feature reads `deedEvidence` and `honourEvidence` through this file, never directly.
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
} as const satisfies Record<string,boolean>;
export type RecordingMethod=keyof typeof CONFIRMED_BY_GENUINE_RECORDING;
export type Evidence<T>={status:'QUALIFIED';value:T}|{status:'PENDING';value:null;reason:string};
type Bag=Record<string,any>;

const pending=(reason:string)=>({status:'PENDING' as const,value:null,reason});
const versions={deedEvidence:'AOF_DEED_EVIDENCE_V1',honourEvidence:'AOF_HONOUR_EVIDENCE_V1'} as const;

function read<T>(statistics:Bag|null|undefined,section:keyof typeof versions,method:RecordingMethod,pick:(layer:Bag)=>T):Evidence<T>{
  const layer=statistics?.[section];
  if(layer?.version!==versions[section])return pending('EVIDENCE_NOT_RECORDED');
  if(!CONFIRMED_BY_GENUINE_RECORDING[method])return pending('METHOD_NOT_CONFIRMED');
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

/** 100 is an ordinary player. Any other value, or none, keeps what depends on a fair start Pending. */
export function playedHandicap(conditions:GameConditions|null|undefined,replaySlot:number):Evidence<number>{
  const value=conditions?.players?.find(row=>row.replaySlot===replaySlot)?.handicapPercent?.value;
  if(typeof value!=='number')return pending('HANDICAP_UNREAD');
  return value===100||CONFIRMED_BY_GENUINE_RECORDING.handicaps?{status:'QUALIFIED',value}:pending('METHOD_NOT_CONFIRMED');
}

/** Whether this ally sent nothing. `null` means the recording leaves it open, so nobody may be blamed for it. */
export function sentNoHelp(support:Bag,coverage:Bag):boolean|null{
  if(support.orders>0||support.tributeSourceEventIds.length>0)return false;
  const {ordersBefore,ordersAfter,ordersOnOverlappingGround,tributesBefore,tributesAfter}=support.around;
  const open=ordersBefore+ordersAfter+ordersOnOverlappingGround+tributesBefore+tributesAfter+support.leftOutOrders>0;
  const unread=coverage.limits.length>0||coverage.repeatedOrders.find((row:Bag)=>row.playerId===support.playerId)?.leftOut!==0;
  return open||unread?null:true;
}

/** Whether this attack may be held against the attacker. With unlocked teams, an attack-move into a base where
 * others fight may be help, so it needs at least one order at the owner's own objects. */
export const attackIsAttributed=(attack:Bag,coverage:Bag):boolean=>
  coverage.relations==='LOCKED_TEAMS'||attack.targetedOrders>0||attack.othersFighting.length===0;

import type {PlacementPolicy} from "./seasonPoints.js";
import type {SeasonPointsBalance} from "./seasonPointsBalance.js";
/** Each place is proven on its own: a doubtful one never holds back another. */
export type PlayerPlace=
  | {state:"VERIFIED";place:1|2|3}
  /** `bestPlace` is the highest place still possible. */
  | {state:"PENDING";bestPlace:2|3;reason:string}
  /** Final: proven behind third place, or the Game was won by a Wonder, relics or King of the Hill. */
  | {state:"NO_PLACE"};
export interface VerifiedFFAPlacements {
  modelVersion:"AOF_FFA_PLACEMENTS_V2";qualification:"VERIFIED";
  policy:Exclude<PlacementPolicy,"NONE">;sourceStatisticsId:string;replaySha256:string;resultRevision:number;
  /** One row per starter. Truly tied players share a place number. */
  players:Array<{playerId:string}&PlayerPlace>;
}
export interface PlacementSourceBinding {
  sourceStatisticsId:string;replaySha256:string;rosterIds:string[];resultRevision:number;
  policy:PlacementPolicy;winnerIds:string[];
  replayPlayerMapping?:Array<{replayPlayerId:number;playerId:string}>;
}
/** Only active, server-owned qualified replay evidence; never caller-supplied places. Null leaves every place Pending. */
export function verifiedFFAPlacements(value:unknown,binding:PlacementSourceBinding):VerifiedFFAPlacements|null {
  if(!value || typeof value!=="object" || Array.isArray(value))return null;
  const evidence=value as VerifiedFFAPlacements;
  if(evidence.modelVersion!=="AOF_FFA_PLACEMENTS_V2" || evidence.qualification!=="VERIFIED" ||
     binding.policy==="NONE" || evidence.policy!==binding.policy ||
     evidence.sourceStatisticsId!==binding.sourceStatisticsId || evidence.replaySha256!==binding.replaySha256 ||
     evidence.resultRevision!==binding.resultRevision || !Array.isArray(evidence.players) ||
     evidence.players.length!==binding.rosterIds.length || binding.winnerIds.length!==1)return null;
  const rows=evidence.players,ids=rows.map(row=>row?.playerId);
  if(new Set(ids).size!==ids.length || ids.some(id=>!binding.rosterIds.includes(id)) ||
     rows.some(row=>row.state==="VERIFIED" ? ![1,2,3].includes(row.place) :
       row.state==="PENDING" ? ![2,3].includes(row.bestPlace) || typeof row.reason!=="string" : row.state!=="NO_PLACE"))return null;
  const at=(place:number)=>rows.filter(row=>row.state==="VERIFIED"&&row.place===place);
  if(at(1).length!==1 || at(1)[0].playerId!==binding.winnerIds[0])return null;
  // Third place is behind exactly one second place. Once second is proven, nobody else can still reach it.
  if(at(3).length&&at(2).length!==1 || at(2).length&&rows.some(row=>row.state==="PENDING"&&(row.bestPlace===2||at(2).length>1)))return null;
  return evidence;
}
/** Can this player still earn one of the paid places? No evidence leaves the question open for everyone. */
export function placeStillPending(evidence:VerifiedFFAPlacements|null,playerId:string,paidPlaces:readonly number[]):boolean {
  if(!evidence)return paidPlaces.length>0;
  const row=evidence.players.find(row=>row.playerId===playerId);
  return row?.state==="PENDING"&&paidPlaces.some(place=>place>=row.bestPlace);
}
/** The places that earn Season Points for this number of starters. */
export function paidSeasonPlaces(count:number,{placement:{second,third}}:SeasonPointsBalance):number[] {
  return [...(count>=second.minimumStarters?[2]:[]),...(count>=third.minimumStarters?[3]:[])];
}
/** A verified tie shares the rewards for its occupied positions. */
export function placementBonus(evidence:VerifiedFFAPlacements,playerId:string,points:SeasonPointsBalance):number {
  const placed=evidence.players.flatMap(row=>row.state==="VERIFIED"?[row]:[]),own=placed.find(row=>row.playerId===playerId);
  if(!own || own.place===1)return 0;
  const tied=placed.filter(row=>row.place===own.place).length,paid=paidSeasonPlaces(evidence.players.length,points);
  let pool=0;
  for(let place=own.place as number;place<own.place+tied;place++)
    if(paid.includes(place))pool+=place===2?points.placement.second.points:points.placement.third.points;
  return pool/tied;
}

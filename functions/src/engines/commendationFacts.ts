import {VILLAGERS,openingEvidence,playerEvidence,townCenterUse,tributes,workload} from './recordingEvidence.js';

/** What the Commendations need beside the ordinary Statistics (14b §4), measured once and never judged against a bar.
 * Null is unknown. Times are in-game milliseconds. */
export interface CommendationFacts {
  /** On ground of their own: a Farm laid again is the same site. */
  farmSites:number|null;castlesAtMs:number[]|null;
  startingTownCenters:number|null;townCentersAtMs:number[]|null;
  /** What allies on the same fixed team were sent. The fee is paid on top, so it is not in here. */
  tributeToAllies:number|null;
  /** Starting Villagers and those the recording proves by 20:00. */
  provenVillagersBy20:number|null;
  /** Until Feudal: the share of the Town Center's time that went into Villagers, and how much of that estimate is proven. */
  discipline:{share:number;proven:number}|null;
}
type Bag=Record<string,any>;
type Building={ids:readonly number[];size:number};
export const FARM:Building={ids:[50],size:3},CASTLE:Building={ids:[82],size:4};
/** A Town Center is placed under another ID than it trains under. */
const TOWN_CENTER:Building={ids:[109,621],size:4};
const TRAINS_VILLAGERS=[109],TWENTY=1_200_000;

/** When each placement of one kind was made on ground of its own, for the whole Game. One that overlaps an earlier one
 * is the same site. The worker applies the same rule to the first 40 minutes. */
export function sites(participant:Bag,{ids,size}:Building):number[]|null{
  const sectors=participant?.mapPresence?.buildingSectors,rows=sectors?.evidence;
  if(!Array.isArray(rows)||rows.length!==sectors.classifiedPlacementCount||
    participant.mapPresence.homeAnchor?.method!=='initial_town_center')return null;
  const kept:Bag[]=[];
  for(const row of rows)if(ids.includes(row.buildingId)&&
    !kept.some(({position})=>Math.abs(position.x-row.position.x)<size&&Math.abs(position.y-row.position.y)<size))kept.push(row);
  return kept.map(row=>row.atMs);
}

function tributeToAllies(statistics:Bag,slot:number,allies:readonly number[]):number|null{
  const sent=tributes(statistics),coverage=statistics.deedEvidence?.coverage;
  if(sent.status==='PENDING'||coverage?.limits?.length!==0)return null;
  const own=sent.value.filter(row=>row.fromPlayerId===slot);
  // Who was an effective ally without fixed teams is not proven yet.
  if(own.length&&coverage.relations!=='LOCKED_TEAMS'||own.some(row=>row.toPlayerId==null))return null;
  const amounts=own.filter(row=>allies.includes(row.toPlayerId)).flatMap(row=>Object.values(row.amounts));
  return amounts.every(amount=>typeof amount==='number')?(amounts as number[]).reduce((sum,amount)=>sum+amount,0):null;
}

function provenVillagers(statistics:Bag,slot:number):number|null{
  const seen=openingEvidence(statistics,slot,'villagersSeen');
  const starting=statistics.openingEvidence?.players?.find((row:Bag)=>row.playerId===slot)?.startingVillagers;
  if(seen.status==='PENDING'||typeof starting!=='number'||!(statistics.openingEvidence.observedUntilMs>=TWENTY))return null;
  return starting+(seen.value.filter((row:Bag)=>row.minute<=20).at(-1)?.count??0);
}

function discipline(statistics:Bag,slot:number):CommendationFacts['discipline']{
  const ages=playerEvidence(statistics,slot,'ages');
  const feudal=ages.status==='QUALIFIED'?ages.value.find((row:Bag)=>row.age==='feudal'&&!row.unclearCancellation&&row.reached):null;
  if(typeof feudal?.arrivalAtMs!=='number')return null;
  const use=townCenterUse(statistics,slot,feudal.arrivalAtMs);
  if(use.status==='PENDING'||use.unmatchedCancellations>0)return null;
  const made=workload(statistics,slot,VILLAGERS,use.provenVillagers.atMs,TRAINS_VILLAGERS);
  if(made.status==='PENDING'||!made.value.count)return null;
  return {share:use.value.villagerShare,proven:use.provenVillagers.count/made.value.count};
}

/** `statistics` is one Game's stored statistics; `allies` are the slots on this player's team. */
export function commendationFacts(statistics:Bag,slot:number,allies:readonly number[]):CommendationFacts{
  const participant=statistics.participants.find((row:Bag)=>row.replaySlot===slot)??{};
  const starting=statistics.gameConditions?.players?.find((row:Bag)=>row.replaySlot===slot)?.townCenters;
  return {farmSites:sites(participant,FARM)?.length??null,castlesAtMs:sites(participant,CASTLE),
    startingTownCenters:starting?.source&&typeof starting.value==='number'?starting.value:null,townCentersAtMs:sites(participant,TOWN_CENTER),
    tributeToAllies:tributeToAllies(statistics,slot,allies),provenVillagersBy20:provenVillagers(statistics,slot),
    discipline:discipline(statistics,slot)};
}

import {conflictDecision,recordedHandicap} from './gameConditions.js';
import {bindingDigest} from './nativeRecordingIntegration.js';
import {CONFIRMED_BY_GENUINE_RECORDING,MONASTERIES,VILLAGERS,alliances,attacks,docks,forwardBuildings,kingShelterOrders,openingEvidence,playerEvidence,townCenterUse,tributes,workload,type Evidence} from './recordingEvidence.js';
import type {RecognitionBalance} from './recognitionBalance.js';
import {OPENING_TECHNOLOGIES} from './openingTechnologies.js';
import {CASTLE,FARM,sites} from './commendationFacts.js';

/** What the honours need from one Game, measured once and never judged against a bar. The bars are in recognition.json,
 * so a new version of them reads these facts again and no recording. Times are in-game milliseconds.
 * Part of the version: confirming a method in `recordingEvidence.ts` measures every Game again. */
export const HONOUR_FACTS_VERSION='AOF_HONOUR_FACTS_V1:'+bindingDigest(CONFIRMED_BY_GENUINE_RECORDING).slice(0,16);

type Bag=Record<string,any>;
type Age={startsAtMs:number;arrivalAtMs:number|null;reached:boolean|null};
/** Attack orders at one opponent in one stretch. `opposed`: a detected raid or fight between the two at the same time. */
export interface MilitaryActivity {opponentPlayerId:string;startedAtMs:number;endedAtMs:number;orders:number;opposed:boolean;/** Different fighting units in it, all made in the Game. */units:number}
/** Military activity of 14a §2 (M) against one of these players. */
export const showsMilitaryActivity=(rows:readonly MilitaryActivity[],balance:RecognitionBalance,opponents:readonly string[])=>
  rows.some(row=>row.opposed&&opponents.includes(row.opponentPlayerId)&&row.orders>=balance.shared.militaryActivity.attackOrders&&
    row.endedAtMs-row.startedAtMs>=balance.shared.militaryActivity.lasting);
export interface PlayerHonourFacts {
  playerId:string;
  /** 100 is none. Null when it is unread. */
  handicapPercent:number|null;
  ages:Evidence<Partial<Record<'feudal'|'castle'|'imperial',Age>>>;
  farmSites:Evidence<number>;castleSites:Evidence<number>;
  resourcesBy20:Evidence<number>;wallTilesBy20:Evidence<number>;groundPercentBy20:Evidence<number>;
  scoutArrivalAtMs:Evidence<number|null>;
  /** When each of the first ones could be finished at the normal speed, one after another. */
  scouts:Evidence<number[]>;archers:Evidence<number[]>;fishingShips:Evidence<number[]>;
  /** Town Centers placed after the start, each on its own ground. */
  townCentersPlacedAtMs:Evidence<number[]>;
  militaryActivity:Evidence<MilitaryActivity[]>;
  // From here on: what only Distinctions need.
  civilizationId:number|null;
  /** The last own command or departure; null while the player stayed to the end. */
  leftAtMs:number|null;
  /** The home Town Center until some minutes after Feudal Age: the share of its time that went into Villagers, and how much of that estimate is proven. */
  disciplineAfterFeudal:Evidence<{minutes:number;share:number;proven:number}[]>;
  townCenterIdleBy20:Evidence<{idleMs:number;proven:number}>;
  startingTownCenterDeletedAtMs:Evidence<number|null>;
  /** Town Centers near an opponent's starting one, and when Villagers were ordered from them. */
  forwardTownCenters:Evidence<{placedAtMs:number;tiles:number;villagersFromMs:number|null;villagersUntilMs:number|null}[]>;
  farmsBy20:Evidence<number>;
  fishTraps:Evidence<number>;
  monks:Evidence<number[]>;siege:Evidence<number[]>;
  /** One entry for each minute, at its last wall. */
  wallsInOwnHalf:Evidence<{atMs:number;tiles:number}[]>;
  remoteZonesAt30:Evidence<number>;
  /** The economy at 20, 30 and 45 minutes. Gold spent leaves Trade Carts out; carts are those the Markets could finish. */
  economy:Evidence<{minute:number;goldPercent:number|null;goldZones:number|null;goldSpent:number|null;tradeCarts:number|null;markets:number;
    /** The part of `goldPercent` from fields beside other players' starts and not the own one. Null when it cannot be told apart. */
    besideStarts:{playerIds:string[];percent:number}[]|null}[]>;
  /** The first Trade Cart sent to another player's Market. */
  firstTradeCartSentAtMs:Evidence<number|null>;
  /** Population the Houses placed by 30:00 give. Null for a civilization that needs none. */
  housingBy30:Evidence<number|null>;
  spiesDoneAtMs:Evidence<number|null>;
  /** Castles near an opponent that trained units, with the attack orders given near them. */
  forwardCastles:Evidence<{placedAtMs:number;progressPercent:number;attacks:{startedAtMs:number;endedAtMs:number;orders:number;opposed:boolean}[]}[]>;
  /** Trade units sent to an ally's Market or Dock, for each distance and kind of order. `units` leaves out those already ordered there. */
  tradeRoutes:Evidence<{partnerPlayerId:string;firstAtMs:number;lastAtMs:number;tiles:number;units:number;byGatherPoint:boolean}[]>;
  /** Help in an attack on an ally's base, for the four tests of a significant assist (11 §8). */
  assists:Evidence<{attackMs:number;attackers:number;provoked:boolean;helpers:number;defenders:number;helpedMs:number;sharedGround:boolean}[]>;
  /** The team's detected engagements, and those this player took part in. */
  teamEngagements:Evidence<{team:number;own:number}>;
  tributesSent:Evidence<{toPlayerId:string|null;atMs:number;amount:number}[]>;
  tributesReceived:Evidence<{fromPlayerId:string;atMs:number;amount:number}[]>;
  /** Times this player and another had both set Ally. `helped`: tribute, defence or shelter between the two. */
  alliances:Evidence<{playerId:string;fromMs:number;untilMs:number;helped:boolean;brokenByThisPlayer:'ENEMY'|'NEUTRAL'|null}[]>;
  kingsHoused:Evidence<{ownerPlayerId:string;atMs:number}[]>;
  // What only the openings need, for the first 40 minutes.
  production:Evidence<Production>;
  /** First placements on ground of their own, by building. */
  placedAtMs:Evidence<Record<string,number[]>>;
  /** When research that was completed was asked for, by technology. Null: whether it was completed is unknown. */
  researchedAtMs:Evidence<Record<string,number|null>>;
  /** The starting Villagers and those the recording proves, at each full minute. */
  provenVillagers:Evidence<number[]>;
  startingVillagers:number|null;
  /** As above until Castle Age. Null without one. */
  disciplineUntilCastle:Evidence<{share:number;proven:number}|null>;
  /** Deer the starting Scout brought closer to the Town Center, by when Villagers worked them. */
  deerPushedAtMs:Evidence<number[]>;
  /** Watch Towers inside an opponent's base zone. */
  forwardTowers:Evidence<{placedAtMs:number;basePlayerId:string}[]>;
  /** Own Docks and Fishing Ships by body of water. Null on a map without water. */
  water:Evidence<{docks:{placedAtMs:number;waterId:number}[];fishing:{waterId:number;ships:number}[]}|null>;
}
/** What each building was ordered to make, one item after another. An estimate: `count` items of `eachMs` from `startMs`.
 * Columns of the same length. Orders to a building of `unsure` could not be read completely. */
export interface Production {buildingIds:number[];unitIds:number[];startMs:number[];eachMs:number[];counts:number[];unsure:number[]}
/** The worker's method behind each kind of measure. Values of different methods are never compared (07). */
export type MeasuringMethod='PLACEMENTS'|'HONOUR'|'OPENING'|'REQUESTS';
export interface HonourFacts {
  methods:Record<MeasuringMethod,string>;
  fixedTeams:boolean;/** Teams were open and every change of stance was recorded. */openTeams:boolean;startingTownCenters:number|null;
  relicsOnMap:number|null;mapTiles:number|null;
  /** The normal starting Villagers of each civilization in play. */
  usualVillagers:Record<string,number|null>;
  players:PlayerHonourFacts[];
}

const pending=(reason:string)=>({status:'PENDING' as const,value:null,reason});
const known=<T>(value:T):Evidence<T>=>({status:'QUALIFIED',value});
const map=<A,B>(evidence:Evidence<A>,read:(value:A)=>B):Evidence<B>=>evidence.status==='PENDING'?evidence:known(read(evidence.value));
const natural=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const TWENTY=1_200_000,FIRST_UNITS=12;
const TOWN_CENTER=109;
const MARKET=84;
const DEDICATED={SIEGE_WORKSHOP:49,TOWN_CENTER:109,CASTLE:82},SPIES=408;
const SCOUTS=[448,1755],ARCHERS=[4],FISHING_SHIPS=[13];

const merged=<T>(rows:readonly Bag[],key:(row:Bag)=>unknown,join:(rows:Bag[])=>T):T[]=>
  [...rows.reduce((groups,row)=>groups.set(key(row),[...groups.get(key(row))??[],row]),new Map<unknown,Bag[]>()).values()].map(join);
/** Net of what was taken out of the queue again. */
function fishTraps(participant:Bag):Evidence<number>{
  const row=participant?.economy?.economyBuildings?.byType?.fishTraps;
  return natural(row?.count)&&row.unknownAmountCommands===0?known(row.count):pending('UNREAD_ORDER');
}
function walls(statistics:Bag,slot:number):PlayerHonourFacts['wallsInOwnHalf']{
  const rows=playerEvidence(statistics,slot,'walls');
  if(rows.status==='PENDING')return rows;
  return rows.value.some((row:Bag)=>!natural(row.newTilesInOwnHalf))?pending('PLACEMENT_UNREAD'):
    known(merged(rows.value.filter((row:Bag)=>row.newTilesInOwnHalf>0),(row:Bag)=>Math.floor(row.atMs/60_000),list=>({atMs:list.at(-1)!.atMs,tiles:list.reduce((sum,row)=>sum+row.newTilesInOwnHalf,0)})));
}
function economyAt(rows:Evidence<Bag[]>,minute:number,key:string,observed:unknown):Evidence<number>{
  if(rows.status==='PENDING')return rows;
  const value=rows.value.find(row=>row.minute===minute)?.[key];
  return natural(observed)&&observed<minute*60_000?pending('TIME_NOT_COVERED'):natural(value)?known(value):pending('EVIDENCE_NOT_RECORDED');
}
const least=(a:unknown,b:unknown)=>natural(a)&&natural(b)?Math.min(a,b):null;
/** The same calculation as the worker's `goldInfluencePercent`, field by field: the fields within reach of a starting Town Center. */
function goldBesideStarts(statistics:Bag,slot:number,row:Bag,playerOf:(slot:number)=>string|undefined):{playerIds:string[];percent:number}[]|null{
  const fields=(participant:Bag):Bag[]=>participant.mapPresence?.goldControl?.clusters??[],own:Bag[]=fields(statistics.participants.find((other:Bag)=>other.replaySlot===slot)??{});
  let deposits=0,total=0;
  const beside:{playerIds:string[];deposits:number}[]=[];
  for(const field of own){
    deposits+=field.depositCount;
    const placed=statistics.participants.map((other:Bag)=>({slot:other.replaySlot as number,rows:((fields(other).find(same=>same.clusterId===field.clusterId)?.playerContributions??[]) as Bag[]).filter(part=>part.atMs<=row.minute*60_000)}));
    const weight=(rows:Bag[])=>rows.reduce((sum,part)=>sum+part.contribution,0),mine=weight(placed.find((other:Bag)=>other.slot===slot)?.rows??[]);
    if(!mine)continue;
    const part=field.depositCount*mine/placed.reduce((sum:number,other:Bag)=>sum+weight(other.rows),0);
    total+=part;
    const starts:number[]=placed.filter((other:Bag)=>other.rows.some((building:Bag)=>building.kind==='town_center'&&building.atMs===0)).map((other:Bag)=>other.slot);
    if(starts.length&&!starts.includes(slot))beside.push({playerIds:starts.map(playerOf).filter((id):id is string=>!!id),deposits:part});
  }
  // Anything that does not add up to the measured influence was read differently.
  if(!deposits||Math.abs(100*total/deposits-row.goldInfluencePercent)>.05)return null;
  return beside.map(({playerIds,deposits:part})=>({playerIds,percent:100*part/deposits}));
}
function housing(statistics:Bag,slot:number):PlayerHonourFacts['housingBy30']{
  const layer=statistics.sharedEconomicEvidence,row=layer?.version==='AOF_SHARED_ECONOMIC_EVIDENCE_V1'?
    layer.participants?.find((own:Bag)=>own.replaySlot===slot)?.measures?.nominalAdditionalHousingCapacity:null;
  return row?.status==='QUALIFIED'&&natural(row.value)?known(row.value):
    row?.reason==='CIVILIZATION_HAS_NO_HOUSE_REQUIREMENT'?known(null):pending(row?.reason??'EVIDENCE_NOT_RECORDED');
}
function placements(participant:Bag,building:{ids:readonly number[];size:number}):Evidence<number>{
  const placed=sites(participant,building);
  return placed?known(placed.length):pending('PLACEMENT_UNREAD');
}

/** Orders the game refused look the same as real ones, so this can be too early but never counts a cancelled unit. */
function finished(statistics:Bag,slot:number,wanted:(unitId:number,instanceId:number)=>boolean):Evidence<number[]>{
  const layer=statistics.openingEvidence,own=layer?.players?.find((row:Bag)=>row.playerId===slot);
  const basis=openingEvidence(statistics,slot,'villagersSeen');
  if(basis.status==='PENDING')return basis;
  if(!own?.timesKnown||!Array.isArray(own.production))return pending('PRODUCTION_SPEED_UNKNOWN');
  const times:number[]=[];
  for(const building of own.production){
    const runs=building.runs.filter((run:Bag)=>wanted(run.unitId,building.instanceId));
    if(!runs.length)continue;
    if(building.unreadOrders>0||building.unmatchedCancellations>0)return pending('UNREAD_ORDER');
    for(const run of runs)for(let made=1;made<=Math.min(run.count,FIRST_UNITS);made++)times.push(run.startMs+made*run.eachMs);
  }
  return known(times.sort((a,b)=>a-b).slice(0,FIRST_UNITS));
}

function activity(statistics:Bag,participant:Bag,slot:number,playerOf:(slot:number)=>string|undefined):Evidence<MilitaryActivity[]>{
  const pressure=openingEvidence(statistics,slot,'pressure');
  if(pressure.status==='PENDING')return pressure;
  // Without reliable raids and fights nothing shows real opposition.
  if(conflictDecision(statistics.gameConditions,statistics.participants.length).status!=='COUNTS')return pending('RAIDS_AND_FIGHTS_NOT_MEASURED');
  const engagements=participant?.military?.engagements;
  const raids=engagements?.raidEvidence?.initiatedEpisodes,fights=engagements?.engagementEvidence?.skirmishes;
  if(!Array.isArray(raids)||!Array.isArray(fights))return pending('EVIDENCE_NOT_RECORDED');
  return known(pressure.value.flatMap((row:Bag)=>{
    const opponentPlayerId=playerOf(row.opponentPlayerId);
    if(!opponentPlayerId)return [];
    const together=(episode:Bag)=>episode.startedAtMs<=row.endedAtMs&&episode.endedAtMs>=row.startedAtMs;
    return [{opponentPlayerId,startedAtMs:row.startedAtMs,endedAtMs:row.endedAtMs,orders:row.orders,units:row.units,
      opposed:raids.some(raid=>raid.victimPlayerId===row.opponentPlayerId&&together(raid))||
        fights.some(fight=>fight.participantPlayerIds?.includes(row.opponentPlayerId)&&together(fight))}];
  }));
}

/** The starting Scout's first arrival at an opponent's base. Null when it never got there. */
function scoutArrival(scouting:Bag):number|null{
  const arrivals=scouting.bases.filter((base:Bag)=>base.opponent&&base.scoutArrivalAtMs!==null).map((base:Bag)=>base.scoutArrivalAtMs);
  return arrivals.length?Math.min(...arrivals):null;
}
function ground(marks:Evidence<Bag[]>):Evidence<number>{
  if(marks.status==='PENDING')return marks;
  const mark=marks.value.find(row=>row.minute===20);
  return mark?known(mark.crossedPercent):pending('TIME_NOT_COVERED');
}

/** Null when Spies was not completed. */
function spies(research:Evidence<Bag[]>):PlayerHonourFacts['spiesDoneAtMs']{
  if(research.status==='PENDING')return research;
  const row=research.value.find(own=>own.technologyId===SPIES);
  return row?.done===null?pending('RESEARCH_TIME_UNKNOWN'):known(row?.done?row.doneByAtMs:null);
}

/** What came out of one kind of building, whatever a civilization calls it. */
function madeIn(statistics:Bag,slot:number,buildingIds:readonly number[]):Evidence<number[]>{
  const buildings=playerEvidence(statistics,slot,'buildings');
  if(buildings.status==='PENDING')return buildings;
  const own=new Set(buildings.value.filter((row:Bag)=>buildingIds.includes(row.buildingId)).map((row:Bag)=>row.instanceId));
  return finished(statistics,slot,(_,instanceId)=>own.has(instanceId));
}

/** How much of the Villagers a Town Center could have made by then is proven. */
function provenShare(statistics:Bag,slot:number,proven:{count:number;atMs:number}):number|null{
  const made=workload(statistics,slot,VILLAGERS,proven.atMs,[DEDICATED.TOWN_CENTER]);
  return made.status==='PENDING'||!made.value.count?null:proven.count/made.value.count;
}
const AFTER_FEUDAL=[0,1,2,3,4,5];
function disciplineAfterFeudal(statistics:Bag,slot:number,ages:Evidence<Bag[]>):PlayerHonourFacts['disciplineAfterFeudal']{
  if(ages.status==='PENDING')return ages;
  const feudal=ages.value.find(row=>row.age==='feudal'&&!row.unclearCancellation);
  if(!feudal?.reached)return known([]);
  if(!natural(feudal.arrivalAtMs))return pending('RESEARCH_TIME_UNKNOWN');
  const rows=[];
  for(const minutes of AFTER_FEUDAL){
    const use=townCenterUse(statistics,slot,feudal.arrivalAtMs+minutes*60_000);
    if(use.status==='PENDING'){if(minutes)break;return use;}
    const proven=provenShare(statistics,slot,use.provenVillagers);
    if(use.unmatchedCancellations>0||proven===null)return pending('UNREAD_ORDER');
    rows.push({minutes,share:use.value.villagerShare,proven});
  }
  return known(rows);
}
function idleBy20(statistics:Bag,slot:number):PlayerHonourFacts['townCenterIdleBy20']{
  const use=townCenterUse(statistics,slot,TWENTY);
  if(use.status==='PENDING')return use;
  const proven=provenShare(statistics,slot,use.provenVillagers);
  return use.unmatchedCancellations>0||proven===null?pending('UNREAD_ORDER'):known({idleMs:use.value.idleMs,proven});
}

const OPENING_BUILDINGS=[12,45,49,50,68,82,87,101,109,...MONASTERIES];
/** 0 stands for a building the recording does not name. */
function producedBy(statistics:Bag,slot:number):Evidence<Production>{
  const own=statistics.openingEvidence?.players?.find((row:Bag)=>row.playerId===slot),basis=openingEvidence(statistics,slot,'villagersSeen'),buildings=playerEvidence(statistics,slot,'buildings');
  if(basis.status==='PENDING')return basis;
  if(buildings.status==='PENDING')return buildings;
  if(!own?.timesKnown||!Array.isArray(own.production))return pending('PRODUCTION_SPEED_UNKNOWN');
  const kinds=new Map<number,number>(buildings.value.map((row:Bag)=>[row.instanceId,row.buildingId])),kind=(row:Bag)=>kinds.get(row.instanceId)??0;
  const runs=own.production.flatMap((row:Bag)=>row.runs.filter((run:Bag)=>run.unitId!==undefined).map((run:Bag)=>({...run,buildingId:kind(row)})));
  return known({buildingIds:runs.map((run:Bag)=>run.buildingId),unitIds:runs.map((run:Bag)=>run.unitId),startMs:runs.map((run:Bag)=>run.startMs),eachMs:runs.map((run:Bag)=>run.eachMs),counts:runs.map((run:Bag)=>run.count),
    unsure:[...new Set<number>(own.production.filter((row:Bag)=>row.unreadOrders>0||row.unmatchedCancellations>0).map(kind))]});
}
function untilCastle(statistics:Bag,slot:number,ages:Evidence<Bag[]>):PlayerHonourFacts['disciplineUntilCastle']{
  if(ages.status==='PENDING')return ages;
  const castle=ages.value.find(row=>row.age==='castle'&&!row.unclearCancellation);
  if(!castle?.reached)return known(null);
  if(!natural(castle.arrivalAtMs))return pending('RESEARCH_TIME_UNKNOWN');
  const use=townCenterUse(statistics,slot,castle.arrivalAtMs);
  if(use.status==='PENDING')return use;
  const proven=provenShare(statistics,slot,use.provenVillagers);
  return use.unmatchedCancellations>0||proven===null?pending('UNREAD_ORDER'):known({share:use.value.villagerShare,proven});
}

/** Placements with where they stood towards the opponent. */
function sectorRows(participant:Bag):Evidence<Bag[]>{
  const sectors=participant?.mapPresence?.buildingSectors;
  return Array.isArray(sectors?.evidence)&&sectors.evidence.length===sectors.classifiedPlacementCount&&
    participant.mapPresence.homeAnchor?.method==='initial_town_center'?known(sectors.evidence):pending('PLACEMENT_UNREAD');
}
function forwardTownCenters(statistics:Bag,participant:Bag,slot:number):PlayerHonourFacts['forwardTownCenters']{
  const placed=sectorRows(participant),buildings=playerEvidence(statistics,slot,'buildings');
  if(placed.status==='PENDING')return placed;
  if(buildings.status==='PENDING')return buildings;
  return known(placed.value.filter(row=>[109,621].includes(row.buildingId)&&natural(Math.round(row.distanceToEnemyTownCenterTiles))&&row.distanceToEnemyTownCenterTiles<=30).map(row=>{
    const villagers=buildings.value.find((own:Bag)=>own.siteSourceEventId===row.sourceEventId)?.units.filter((unit:Bag)=>VILLAGERS.includes(unit.unitId))??[];
    return {placedAtMs:row.atMs,tiles:row.distanceToEnemyTownCenterTiles,
      villagersFromMs:villagers.length?Math.min(...villagers.map((unit:Bag)=>unit.firstAtMs)):null,villagersUntilMs:villagers.length?Math.max(...villagers.map((unit:Bag)=>unit.lastAtMs)):null};
  }));
}
function forwardCastles(statistics:Bag,participant:Bag,slot:number):PlayerHonourFacts['forwardCastles']{
  const placed=sectorRows(participant),buildings=playerEvidence(statistics,slot,'buildings'),forward=forwardBuildings(statistics);
  if(placed.status==='PENDING')return placed;
  if(buildings.status==='PENDING')return buildings;
  if(forward.status==='PENDING')return forward;
  return known(placed.value.filter(row=>row.buildingId===DEDICATED.CASTLE&&row.enemyProgressPercent>=50).flatMap(row=>{
    const used=buildings.value.find((own:Bag)=>own.siteSourceEventId===row.sourceEventId);
    // Training from it is the proof that it was finished.
    if(!used?.units.length)return [];
    const near=forward.value.find(own=>own.playerId===slot&&own.sourceEventId===row.sourceEventId);
    return [{placedAtMs:row.atMs,progressPercent:row.enemyProgressPercent,attacks:(near?.ownAttacks??[]).filter((attack:Bag)=>attack.endedAtMs>=used.firstUsedAtMs)
      .map((attack:Bag)=>({startedAtMs:attack.startedAtMs,endedAtMs:attack.endedAtMs,orders:attack.orders,
        opposed:near!.opposingAttacks.some((other:Bag)=>other.startedAtMs<=attack.endedAtMs&&other.endedAtMs>=attack.startedAtMs)}))}];
  }));
}

function assists(statistics:Bag,slot:number):PlayerHonourFacts['assists']{
  const rows=attacks(statistics);
  if(rows.status==='PENDING')return rows;
  if(statistics.deedEvidence.coverage?.limits?.length!==0)return pending('RECORDING_INCOMPLETE');
  return known(rows.value.flatMap(attack=>{
    const own=attack.support.find((row:Bag)=>row.playerId===slot&&row.allied);
    if(!own||own.firstAttackOrderAtMs===null)return [];
    return [{attackMs:attack.endedAtMs-attack.startedAtMs,attackers:attack.objects,provoked:attack.ownerStruckHereBeforeAtMs!==null,helpers:own.objectsFromOutside,
      defenders:attack.defence.objects+attack.support.filter((row:Bag)=>row.allied).reduce((sum:number,row:Bag)=>sum+row.objects,0),
      helpedMs:own.lastAttackOrderAtMs-own.firstAttackOrderAtMs,sharedGround:own.ordersOnSharedGround>0}];
  }));
}
function teamEngagements(statistics:Bag,slots:readonly number[],slot:number):PlayerHonourFacts['teamEngagements']{
  if(conflictDecision(statistics.gameConditions,statistics.participants.length).status!=='COUNTS')return pending('RAIDS_AND_FIGHTS_NOT_MEASURED');
  const of=(own:number)=>{
    const engagements=statistics.participants.find((row:Bag)=>row.replaySlot===own)?.military?.engagements,rows=engagements?.engagementEvidence?.battles;
    return Array.isArray(rows)&&rows.length===engagements.battlesFought?rows.map((row:Bag)=>row.battleId as string):null;
  };
  const lists=slots.map(of);
  return lists.includes(null)?pending('EVIDENCE_NOT_RECORDED'):known({team:new Set(lists.flat()).size,own:new Set(of(slot)).size});
}
function sentTributes(statistics:Bag):Evidence<{from:number;to:number|null;atMs:number;amount:number}[]>{
  const rows=tributes(statistics);
  if(rows.status==='PENDING')return rows;
  if(statistics.deedEvidence.coverage?.limits?.length!==0)return pending('RECORDING_INCOMPLETE');
  // The fee comes on top of the amount the order names.
  const read=rows.value.map(row=>({from:row.fromPlayerId,to:row.toPlayerId??null,atMs:row.atMs,amounts:Object.values(row.amounts)}));
  if(read.some(row=>!row.amounts.every(amount=>typeof amount==='number')))return pending('UNREAD_ORDER');
  return known(read.map(({amounts,...row})=>({...row,amount:(amounts as number[]).reduce((sum,amount)=>sum+amount,0)})));
}
function ownAlliances(statistics:Bag,slot:number,playerOf:(slot:number)=>string|undefined):PlayerHonourFacts['alliances']{
  const rows=alliances(statistics),shelters=kingShelterOrders(statistics);
  if(rows.status==='PENDING')return rows;
  if(statistics.deedEvidence.coverage?.limits?.length!==0)return pending('RECORDING_INCOMPLETE');
  return known(rows.value.filter(row=>row.playerIds.includes(slot)).flatMap(row=>{
    const other=row.playerIds.find((id:number)=>id!==slot),playerId=playerOf(other);
    if(!playerId)return [];
    const sheltered=shelters.status==='QUALIFIED'&&shelters.value.some(order=>[order.playerId,order.hostPlayerId].includes(slot)&&
      [order.playerId,order.hostPlayerId].includes(other)&&order.atMs>=row.fromMs&&order.atMs<=row.untilMs);
    return [{playerId,fromMs:row.fromMs,untilMs:row.untilMs,helped:sheltered||row.actedOn.some((act:Bag)=>act.kind!=='COMMON_ENEMY'),
      brokenByThisPlayer:row.break?.byPlayerId===slot?row.break.newStance:null}];
  }));
}

/** `statistics` is one Game's stored statistics with its episodes attached to each player. */
export function projectHonourFacts(statistics:Bag,mapping:readonly {replaySlot:number;playerId:string}[],teams:Readonly<Record<string,number|null|undefined>>={}):HonourFacts{
  const conditions=statistics.gameConditions,participants:Bag[]=statistics.participants??[];
  const playerOf=(slot:number)=>mapping.find(row=>row.replaySlot===slot)?.playerId;
  const observed=statistics.scope?.observedUntilMs,width=statistics.matchFacts?.map?.width;
  const at20=<T>(evidence:Evidence<T>):Evidence<T>=>natural(observed)&&observed>=TWENTY?evidence:pending('TIME_NOT_COVERED');
  const sent=sentTributes(statistics),departures=statistics.matchFacts?.result?.eliminationOutcomeEvidence?.departures;
  const starting=participants.map(row=>statistics.openingEvidence?.players?.find((own:Bag)=>own.playerId===row.replaySlot)?.startingTownCenters?.length);
  const input=statistics.scope?.inputVersion,method=(...names:unknown[])=>names.every(name=>typeof name==='string'&&name)?names.join('+'):'unknown';
  return {
    methods:{PLACEMENTS:method(...new Set(participants.map(row=>row.mapPresence?.modelVersion))),HONOUR:method(statistics.honourEvidence?.version),
      OPENING:method(statistics.openingEvidence?.version,input),REQUESTS:method(statistics.livingHistoryEvidence?.version,input)},
    fixedTeams:statistics.openingEvidence?.relations==='LOCKED_TEAMS',openTeams:statistics.openingEvidence?.relations==='RECORDED_STANCES',
    startingTownCenters:starting.every(natural)?Math.max(0,...starting):null,
    relicsOnMap:natural(statistics.honourEvidence?.relicsOnMap)?statistics.honourEvidence.relicsOnMap:null,
    mapTiles:natural(width)?width:null,
    usualVillagers:Object.fromEntries(mapping.map(row=>[row.playerId,
      conditions?.players?.find((own:Bag)=>own.replaySlot===row.replaySlot)?.usualVillagers?.value??null])),
    players:mapping.map(({replaySlot:slot,playerId})=>{
      const participant=participants.find(row=>row.replaySlot===slot)??{};
      const ages=playerEvidence(statistics,slot,'ages'),team=teams[playerId];
      const slots=team==null?[slot]:mapping.filter(row=>teams[row.playerId]===team).map(row=>row.replaySlot);
      const early=statistics.livingHistoryEvidence?.participants?.find((row:Bag)=>row.replaySlot===slot)?.earlyCommitment?.total;
      return {playerId,handicapPercent:recordedHandicap(conditions,slot),
        ages:map(ages,(rows:Bag[])=>Object.fromEntries(rows.filter(row=>!row.unclearCancellation)
          .map(row=>[row.age,{startsAtMs:row.startsAtMs,arrivalAtMs:row.arrivalAtMs,reached:row.reached}]))),
        farmSites:placements(participant,FARM),castleSites:placements(participant,CASTLE),
        resourcesBy20:at20(natural(early)?known(early):pending('REQUESTS_NOT_FULLY_PRICED')),
        wallTilesBy20:at20(map(playerEvidence(statistics,slot,'walls'),(rows:Bag[])=>
          rows.reduce((sum,row)=>sum+(row.atMs<=TWENTY?row.newTiles:0),0))),
        groundPercentBy20:at20(ground(playerEvidence(statistics,slot,'ground'))),
        scoutArrivalAtMs:map(playerEvidence(statistics,slot,'scouting'),scoutArrival),
        scouts:finished(statistics,slot,unit=>SCOUTS.includes(unit)),archers:finished(statistics,slot,unit=>ARCHERS.includes(unit)),fishingShips:finished(statistics,slot,unit=>FISHING_SHIPS.includes(unit)),
        townCentersPlacedAtMs:map(openingEvidence(statistics,slot,'sites'),(rows:Bag[])=>rows.find(row=>row.buildingId===TOWN_CENTER)?.placedAtMs??[]),
        militaryActivity:activity(statistics,participant,slot,playerOf),
        civilizationId:statistics.matchFacts?.players?.find((row:Bag)=>row.replaySlot===slot)?.civilization?.rawId??null,
        leftAtMs:departures?.find((row:Bag)=>row.replayPlayerId===slot)?.atMs??null,
        disciplineAfterFeudal:disciplineAfterFeudal(statistics,slot,ages),townCenterIdleBy20:idleBy20(statistics,slot),
        startingTownCenterDeletedAtMs:map(playerEvidence(statistics,slot,'deletedTownCenters'),(rows:Bag[])=>rows.find(row=>row.starting&&row.buildingId===DEDICATED.TOWN_CENTER)?.atMs??null),
        forwardTownCenters:forwardTownCenters(statistics,participant,slot),forwardCastles:forwardCastles(statistics,participant,slot),
        farmsBy20:at20(map(openingEvidence(statistics,slot,'sites'),(rows:Bag[])=>(rows.find(row=>row.buildingId===50)?.placedAtMs??[]).filter((at:number)=>at<=TWENTY).length)),
        fishTraps:fishTraps(participant),
        monks:madeIn(statistics,slot,MONASTERIES),siege:madeIn(statistics,slot,[DEDICATED.SIEGE_WORKSHOP]),
        wallsInOwnHalf:walls(statistics,slot),
        remoteZonesAt30:economyAt(playerEvidence(statistics,slot,'economy'),30,'remoteZones',observed),
        economy:map(playerEvidence(statistics,slot,'economy'),(rows:Bag[])=>rows.map(row=>({minute:row.minute,goldPercent:row.goldInfluencePercent??null,goldZones:row.remoteGoldZones??null,
          goldSpent:row.goldCommittedWithoutTradeCarts??null,tradeCarts:least(row.tradeCartRequests,row.tradeCartsFeasible),markets:row.marketSites,besideStarts:goldBesideStarts(statistics,slot,row,playerOf)}))),
        firstTradeCartSentAtMs:map(playerEvidence(statistics,slot,'trade'),(rows:Bag[])=>rows.filter(row=>row.buildingId===MARKET).reduce<number|null>((first,row)=>Math.min(first??row.atMs,row.atMs),null)),
        housingBy30:housing(statistics,slot),
        spiesDoneAtMs:spies(playerEvidence(statistics,slot,'research')),
        tradeRoutes:map(playerEvidence(statistics,slot,'trade'),(rows:Bag[])=>merged(rows.filter(row=>row.allied&&playerOf(row.partnerPlayerId)&&typeof row.distanceTiles==='number'),
          row=>[row.partnerPlayerId,row.basis,row.distanceTiles].join(),list=>({partnerPlayerId:playerOf(list[0].partnerPlayerId)!,firstAtMs:list[0].atMs,lastAtMs:list.at(-1)!.atMs,
            tiles:list[0].distanceTiles as number,units:list.reduce((sum,row)=>sum+(row.newUnits??row.units),0),byGatherPoint:list[0].basis==='GATHER_POINT'}))),
        assists:assists(statistics,slot),teamEngagements:teamEngagements(statistics,slots,slot),
        tributesSent:map(sent,rows=>rows.filter(row=>row.from===slot).map(({to,atMs,amount})=>({toPlayerId:to===null?null:playerOf(to)??null,atMs,amount}))),
        tributesReceived:map(sent,rows=>rows.flatMap(({from,to,atMs,amount})=>{const fromPlayerId=playerOf(from);return to===slot&&fromPlayerId?[{fromPlayerId,atMs,amount}]:[];})),
        alliances:ownAlliances(statistics,slot,playerOf),
        production:producedBy(statistics,slot),disciplineUntilCastle:untilCastle(statistics,slot,ages),
        placedAtMs:map(openingEvidence(statistics,slot,'sites'),(rows:Bag[])=>Object.fromEntries(rows.filter(row=>OPENING_BUILDINGS.includes(row.buildingId)).map(row=>[row.buildingId,row.placedAtMs]))),
        researchedAtMs:map(playerEvidence(statistics,slot,'research'),(rows:Bag[])=>Object.fromEntries(rows.filter(row=>row.done!==false&&OPENING_TECHNOLOGIES.includes(row.technologyId)).map(row=>[row.technologyId,row.done?row.requestedAtMs:null]))),
        provenVillagers:map(openingEvidence(statistics,slot,'villagersSeen'),(rows:Bag[])=>rows.map(row=>row.count)),
        startingVillagers:statistics.openingEvidence?.players?.find((row:Bag)=>row.playerId===slot)?.startingVillagers??null,
        deerPushedAtMs:map(openingEvidence(statistics,slot,'deer'),(rows:Bag[])=>rows.filter(row=>row.scoutOrders>0&&row.workedTiles<row.startTiles&&row.firstScoutOrderAtMs<row.workedAtMs).map(row=>row.workedAtMs)),
        forwardTowers:map(forwardBuildings(statistics),(rows:Bag[])=>rows.flatMap(row=>{const basePlayerId=playerOf(row.basePlayerId);return row.playerId===slot&&row.buildingId===79&&basePlayerId?[{placedAtMs:row.placedAtMs,basePlayerId}]:[];})),
        water:map(docks(statistics),(layer:Bag|null)=>layer&&{docks:layer.docks.filter((row:Bag)=>row.playerId===slot&&row.waterId!==null).map((row:Bag)=>({placedAtMs:row.placedAtMs,waterId:row.waterId})),
          fishing:layer.bodies.flatMap((body:Bag)=>body.fishing.filter((row:Bag)=>row.playerId===slot).map((row:Bag)=>({waterId:body.waterId,ships:row.ships})))}),
        kingsHoused:map(kingShelterOrders(statistics),(rows:Bag[])=>rows.flatMap(row=>{
          const ownerPlayerId=playerOf(row.playerId);
          return row.hostPlayerId===slot&&row.allied&&ownerPlayerId?[{ownerPlayerId,atMs:row.atMs}]:[];
        }))};
    }),
  };
}

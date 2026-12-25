import {conflictDecision,recordedHandicap} from './gameConditions.js';
import {bindingDigest} from './nativeRecordingIntegration.js';
import {CONFIRMED_BY_GENUINE_RECORDING,openingEvidence,playerEvidence,type Evidence} from './recordingEvidence.js';

/** What the honours need from one Game, measured once and never judged against a bar. The bars are in recognition.json,
 * so a new version of them reads these facts again and no recording. Times are in-game milliseconds.
 * Part of the version: confirming a method in `recordingEvidence.ts` measures every Game again. */
export const HONOUR_FACTS_VERSION='AOF_HONOUR_FACTS_V1:'+bindingDigest(CONFIRMED_BY_GENUINE_RECORDING).slice(0,16);

type Bag=Record<string,any>;
type Age={startsAtMs:number;arrivalAtMs:number|null;reached:boolean|null};
/** Attack orders at one opponent in one stretch. `opposed`: a detected raid or fight between the two at the same time. */
export interface MilitaryActivity {opponentPlayerId:string;startedAtMs:number;endedAtMs:number;orders:number;opposed:boolean}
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
}
/** The worker's method behind each kind of measure. Values of different methods are never compared (07). */
export type MeasuringMethod='PLACEMENTS'|'HONOUR'|'OPENING'|'REQUESTS';
export interface HonourFacts {
  methods:Record<MeasuringMethod,string>;
  fixedTeams:boolean;startingTownCenters:number|null;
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
const FARM=50,CASTLE=82,TOWN_CENTER=109;
const SCOUTS=[448,1755],ARCHERS=[4],FISHING_SHIPS=[13];

/** Placements of one kind on their own ground, for the whole Game. One that overlaps an earlier one is the same site,
 * such as a Farm laid again. The worker applies the same rule to the first 40 minutes. */
function sites(participant:Bag,buildingId:number,size:number):Evidence<number>{
  const sectors=participant?.mapPresence?.buildingSectors,rows=sectors?.evidence;
  if(!Array.isArray(rows)||rows.length!==sectors.classifiedPlacementCount||
    participant.mapPresence.homeAnchor?.method!=='initial_town_center')return pending('PLACEMENT_UNREAD');
  const kept:Bag[]=[];
  for(const row of rows){
    if(row.buildingId!==buildingId)continue;
    if(!kept.some(point=>Math.abs(point.x-row.position.x)<size&&Math.abs(point.y-row.position.y)<size))kept.push(row.position);
  }
  return known(kept.length);
}

/** Orders the game refused look the same as real ones, so this can be too early but never counts a cancelled unit. */
function finished(statistics:Bag,slot:number,unitIds:readonly number[]):Evidence<number[]>{
  const layer=statistics.openingEvidence,own=layer?.players?.find((row:Bag)=>row.playerId===slot);
  const basis=openingEvidence(statistics,slot,'villagersSeen');
  if(basis.status==='PENDING')return basis;
  if(!own?.timesKnown||!Array.isArray(own.production))return pending('PRODUCTION_SPEED_UNKNOWN');
  const times:number[]=[];
  for(const building of own.production){
    const runs=building.runs.filter((run:Bag)=>unitIds.includes(run.unitId));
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
    return [{opponentPlayerId,startedAtMs:row.startedAtMs,endedAtMs:row.endedAtMs,orders:row.orders,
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

/** `statistics` is one Game's stored statistics with its episodes attached to each player. */
export function projectHonourFacts(statistics:Bag,mapping:readonly {replaySlot:number;playerId:string}[]):HonourFacts{
  const conditions=statistics.gameConditions,participants:Bag[]=statistics.participants??[];
  const playerOf=(slot:number)=>mapping.find(row=>row.replaySlot===slot)?.playerId;
  const observed=statistics.scope?.observedUntilMs,width=statistics.matchFacts?.map?.width;
  const at20=<T>(evidence:Evidence<T>):Evidence<T>=>natural(observed)&&observed>=TWENTY?evidence:pending('TIME_NOT_COVERED');
  const starting=participants.map(row=>statistics.openingEvidence?.players?.find((own:Bag)=>own.playerId===row.replaySlot)?.startingTownCenters?.length);
  const input=statistics.scope?.inputVersion,method=(...names:unknown[])=>names.every(name=>typeof name==='string'&&name)?names.join('+'):'unknown';
  return {
    methods:{PLACEMENTS:method(...new Set(participants.map(row=>row.mapPresence?.modelVersion))),HONOUR:method(statistics.honourEvidence?.version),
      OPENING:method(statistics.openingEvidence?.version,input),REQUESTS:method(statistics.livingHistoryEvidence?.version,input)},
    fixedTeams:statistics.openingEvidence?.relations==='LOCKED_TEAMS',
    startingTownCenters:starting.every(natural)?Math.max(0,...starting):null,
    relicsOnMap:natural(statistics.honourEvidence?.relicsOnMap)?statistics.honourEvidence.relicsOnMap:null,
    mapTiles:natural(width)?width:null,
    usualVillagers:Object.fromEntries(mapping.map(row=>[row.playerId,
      conditions?.players?.find((own:Bag)=>own.replaySlot===row.replaySlot)?.usualVillagers?.value??null])),
    players:mapping.map(({replaySlot:slot,playerId})=>{
      const participant=participants.find(row=>row.replaySlot===slot)??{};
      const early=statistics.livingHistoryEvidence?.participants?.find((row:Bag)=>row.replaySlot===slot)?.earlyCommitment?.total;
      return {playerId,handicapPercent:recordedHandicap(conditions,slot),
        ages:map(playerEvidence(statistics,slot,'ages'),(rows:Bag[])=>Object.fromEntries(rows.filter(row=>!row.unclearCancellation)
          .map(row=>[row.age,{startsAtMs:row.startsAtMs,arrivalAtMs:row.arrivalAtMs,reached:row.reached}]))),
        farmSites:sites(participant,FARM,3),castleSites:sites(participant,CASTLE,4),
        resourcesBy20:at20(natural(early)?known(early):pending('REQUESTS_NOT_FULLY_PRICED')),
        wallTilesBy20:at20(map(playerEvidence(statistics,slot,'walls'),(rows:Bag[])=>
          rows.reduce((sum,row)=>sum+(row.atMs<=TWENTY?row.newTiles:0),0))),
        groundPercentBy20:at20(ground(playerEvidence(statistics,slot,'ground'))),
        scoutArrivalAtMs:map(playerEvidence(statistics,slot,'scouting'),scoutArrival),
        scouts:finished(statistics,slot,SCOUTS),archers:finished(statistics,slot,ARCHERS),fishingShips:finished(statistics,slot,FISHING_SHIPS),
        townCentersPlacedAtMs:map(openingEvidence(statistics,slot,'sites'),(rows:Bag[])=>rows.find(row=>row.buildingId===TOWN_CENTER)?.placedAtMs??[]),
        militaryActivity:activity(statistics,participant,slot,playerOf)};
    }),
  };
}

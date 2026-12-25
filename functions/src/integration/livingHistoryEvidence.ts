import {admitPersonalityContext,type ReviewedContextProof} from '../engines/personalityV1/contextAdmission.js';
import {automaticMilitaryOpportunity} from '../engines/personalityV1/militaryOpportunity.js';
import {PRACTICAL_BUILD_RULES,comparisonMap,qualifyPracticalBuild} from '../engines/personalityV1/buildQualification.js';
import {livingCatalogSha256,livingMilitaryUnit,livingShip,LIVING_MILITARY_TAXONOMY} from '../engines/personalityV1/livingMilitaryTaxonomy.js';
import {aggregateRequired,economyMark,leftOut,measured,militaryCommitment,militaryFamilies,militaryMarks,pending,
  prosperousMilitarist,traditionalistInnovator,type FamilyOpportunity,type MilitaryFamily,type MilitaryRequest,
  type Observation,traditions} from '../engines/personalityV1/livingHistoryMeasures.js';
import {PERSONALITY_BALANCE} from '../engines/personalityV1/livingHistoryConfig.js';
import type {LivingAxis,LivingHistoryConfig,MilitaryTradition,Tradition} from '../engines/personalityV1/livingHistoryConfig.js';
import type {PersonalityHistoryBattle} from './personalityHistory.js';
import {MONASTERIES} from '../engines/recordingEvidence.js';
import {settlementEvidence} from './personalityHistory.js';
import {projectSharedEconomicEvidence} from './sharedEconomicEvidence.js';

type Source=PersonalityHistoryBattle['sources'][number];
const {minimumObservedMinutes}=PERSONALITY_BALANCE;
/** The recording worker's fixed interval, not a setting. */
const TEN_MINUTES=600_000;
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const share=(military:unknown,total:unknown)=>typeof military==='number'&&typeof total==='number'&&
  Number.isFinite(military)&&Number.isFinite(total)&&total>0&&military>=0&&military<=total?military/total:null;
/** 08 §6.3: Castle, Krepost, Donjon, every tower, the military production buildings and the Monastery with its
 * equivalent, the Fortified Church. An Outpost only watches, so it does not count. */
export const STRATEGIC_BUILDINGS:ReadonlySet<number>=new Set([12,49,79,82,87,101,234,235,236,1251,1665,...MONASTERIES]);
/** Every other building of the catalogue is ignored. One that is in neither list is unknown and keeps the scale Pending. */
export const OTHER_BUILDINGS:ReadonlySet<number>=new Set([45,50,68,70,71,84,103,109,199,209,276,562,584,598,621,1021,1189,1734,1754,1808,1889,2556,
  // Walls and gates.
  63,64,67,72,78,80,81,85,88,90,91,92,95,117,155,487,488,490,491,...Array.from({length:16},(_,i)=>659+i),...Array.from({length:16},(_,i)=>789+i),
  // Foundations of gates that are in the game data but not in the worker's catalogue.
  1382,1582,2682]);

export type LivingSourceProof={
  spatial?:ReviewedContextProof;
  costCatalogSha256?:string;
  /** Set only by the server reader when the source is current automatic
   * progression evidence from the exact pinned producer. It never attests cost
   * by itself: the producer-side attestation in the bound artifact must also
   * reconcile (see attestedCostCoverage). */
  automaticCostProducer?:boolean;automaticOpportunityProducer?:boolean;
  militaryOpportunity?:{
    taxonomy:string;opportunityKey:string;families:FamilyOpportunity;
    traditions:readonly MilitaryTradition[];
  };
};
export type AxisMeasurement={observation:Observation;context:string};
export type LivingGameMeasurements={
  axes:Record<LivingAxis,AxisMeasurement>;marks:Record<Tradition,Observation>;
};
function verifiedPlacementPoint(point:any,bounds:any){
  return Number.isSafeInteger(bounds?.width)&&Number.isSafeInteger(bounds?.height)&&
    Number.isFinite(point?.x)&&Number.isFinite(point?.y)&&
    point.x>=0&&point.y>=0&&point.x<bounds.width&&point.y<bounds.height;
}

function layerFor(item:Source,slot:number){
  const {source,statistics,statisticsArtifact}=item,facts=statistics.matchFacts,layer=statistics.livingHistoryEvidence;
  const artifact=source.artifactRefs.find(ref=>ref.kind==='STATISTICS');
  const events=source.artifactRefs.find(ref=>ref.kind==='RECORDED_EVENTS');
  if(!artifact||!events||!statisticsArtifact||artifact.digest!==statisticsArtifact.sha256||
    artifact.generation!==String(statisticsArtifact.generation)||statistics.source?.replaySha256!==source.sourceHash||
    statistics.source?.recordedEventsSha256!==events.digest||layer?.version!=='AOF_LIVING_HISTORY_STATISTICS_V1'||
    !count(layer.observedUntilMs)||layer.observedUntilMs!==statistics.scope?.observedUntilMs||
    layer.observedUntilMs!==facts?.game?.observedDurationMs||facts?.game?.bodyParseComplete!==true||
    statistics.scope.clock!=='sum_of_observed_sync_increments'||facts?.headerFieldCandidates?.['map.restore_time']!==0||
    !Array.isArray(layer.participants)||layer.participants.length!==source.roster.length||
    !source.roster.every(player=>layer.participants.filter((row:any)=>row?.replaySlot===player.replaySlot).length===1))return null;
  return {row:layer.participants.find((row:any)=>row.replaySlot===slot),clock:layer.observedUntilMs,
    catalogSelection:layer.catalogSelection,
    catalogSha256:layer.catalogSha256};
}

export const COST_ATTESTATION_VERSION='AOF_COST_ATTESTATION_V1';
const COMPLETE_COST='COMPLETE_OBSERVED_POSITIVE_REQUEST_COVERAGE';
function completeWindow(w:any,total:unknown):boolean{
  return w?.status===COMPLETE_COST&&count(w.positiveRequests)&&w.positiveRequests>0&&
    w.covered===w.positiveRequests&&w.unknownCost===0&&w.invalid===0&&
    typeof w.coveredTotal==='number'&&w.coveredTotal>0&&w.coveredTotal===total;
}
/** PR #260 / spec 08 §5.4: actual build-exact catalogue selection by the
 * producer, the pinned catalogue digest, and coverage of every observed positive
 * request in both windows, reconciled with the measured denominators. */
export function attestedCostCoverage(layer:{catalogSha256?:unknown;catalogSelection?:any;row:any},
    build:number|null,catalogVersion:unknown,early:any,whole:any):boolean{
  const pin=livingCatalogSha256(build),selection=layer.catalogSelection,a=layer.row?.costAttestation;
  return !!pin&&catalogVersion==='AOF_ENTITY_CATALOG_V1_2'&&layer.catalogSha256===pin&&
    selection?.mode==='BUILD_EXACT'&&selection.sourceGameBuild===build&&selection.sha256===pin&&
    completeWindow(a?.early,early?.total)&&
    completeWindow(a?.whole,whole?.resourcesCommitted?.total)&&
    a.whole.covered===whole?.coverage?.pricedRequestCommands;
}

function observedTerminalInterval(item:Source,clock:number){
  const result=item.statistics.matchFacts?.result;
  const validId=(value:unknown)=>typeof value==='string'&&value.length>0;
  const postgame=result?.postgameEvidence,resignations=result?.resignationEvidence;
  return Array.isArray(postgame)&&Array.isArray(resignations)&&postgame.some(post=>
    post?.timestampMs===clock&&post.decoded?.world_time===clock&&validId(post.sourceEventId)&&
    count(post.operationOrdinal)&&resignations.some(resign=>resign?.atMs===clock&&
      resign.disconnected===false&&validId(resign.sourceEventId)&&count(resign.operationOrdinal)&&
      resign.operationOrdinal<post.operationOrdinal&&item.source.roster.some(player=>player.replaySlot===resign.replaySlot)));
}

function strategicPlacements(mp:any,slotCoverage:boolean,bounds:any,anchor:any,c:LivingHistoryConfig){
  if(!slotCoverage||mp?.modelVersion!=='AOF_MAP_PRESENCE_V8'||mp.homeAnchor?.method!=='initial_town_center'||
    !verifiedPlacementPoint(anchor,bounds)||!verifiedPlacementPoint(mp.homeAnchor,bounds)||
    Math.hypot(anchor.x-mp.homeAnchor.x,anchor.y-mp.homeAnchor.y)>.01)return pending;
  const sectors=mp.buildingSectors;
  const rows=sectors?.evidence;
  if(!Array.isArray(rows)||rows.length!==sectors.classifiedPlacementCount||rows.length>10000)return pending;
  const ids=new Set<string>(),positions=new Map<string,string>();
  for(const row of rows){
    if(typeof row.sourceEventId!=='string'||!row.sourceEventId||ids.has(row.sourceEventId)||
      !verifiedPlacementPoint(row.position,bounds)||!count(row.buildingId))return pending;
    ids.add(row.sourceEventId);
    const strategic=STRATEGIC_BUILDINGS.has(row.buildingId);
    if(!strategic&&!OTHER_BUILDINGS.has(row.buildingId))return pending;
    if(!strategic||!['home','forward'].includes(row.sector))continue;
    const key=JSON.stringify([row.position.x,row.position.y]),old=positions.get(key);
    if(old&&old!==row.sector)return pending;
    positions.set(key,row.sector);
  }
  const forward=[...positions.values()].filter(sector=>sector==='forward').length;
  return positions.size>=c.minimumStrategicPlacements?
    measured(Math.min(100,100*c.forwardShareMultiplier*forward/positions.size)):pending;
}

function militaryRows(layer:NonNullable<ReturnType<typeof layerFor>>,build:number|null,catalog:unknown,by30=false){
  const catalogSha256=livingCatalogSha256(build);
  if(!catalogSha256||layer.catalogSha256!==catalogSha256||(by30?layer.row.requestCoverage30:layer.row.requestCoverage)!==true||
    !Array.isArray(layer.row.militaryRequests)||layer.row.militaryRequests.length>10000)return null;
  const seen=new Set<string>(),rows:MilitaryRequest[]=[];
  for(const row of layer.row.militaryRequests){
    const key=JSON.stringify([row?.unitId,row?.interval,row?.by30]);
    if(!count(row?.unitId)||!count(row.interval)||row.interval>Math.floor(layer.clock/TEN_MINUTES)||
      typeof row.by30!=='boolean'||(row.by30&&row.interval>3)||(!row.by30&&row.interval<3)||
      !count(row.quantity)||row.quantity<1||row.quantity>100000||seen.has(key))return null;
    if(by30&&!row.by30)continue;
    const unit=livingMilitaryUnit(build,catalog,row.unitId);
    if(!unit)return null;
    seen.add(key);
    rows.push({unit,quantity:row.quantity,interval:row.interval,by30:row.by30});
  }
  return catalog==='AOF_ENTITY_CATALOG_V1_2'?rows:null;
}

function reviewedMilitary(opportunity:LivingSourceProof['militaryOpportunity'],key:string|null,clock:number){
  if(!opportunity||opportunity.taxonomy!==LIVING_MILITARY_TAXONOMY||opportunity.opportunityKey!==key)return null;
  const validFamilies=(values:unknown):values is MilitaryFamily[]=>Array.isArray(values)&&
    values.length<=militaryFamilies.length&&new Set(values).size===values.length&&
    values.every(value=>militaryFamilies.includes(value));
  const f=opportunity.families;
  const valid=validFamilies(f?.whole)&&f.intervals&&typeof f.intervals==='object'&&!Array.isArray(f.intervals)&&
    Object.entries(f.intervals).every(([i,values])=>/^(0|[1-9][0-9]*)$/.test(i)&&
      Number(i)<Math.floor(clock/TEN_MINUTES)&&validFamilies(values)&&values.every(value=>f.whole.includes(value)));
  const traditions=opportunity.traditions;
  return {families:valid?f:null,traditions:Array.isArray(traditions)&&new Set(traditions).size===traditions.length&&
    traditions.every(value=>Object.hasOwn(LIVING_TRADITIONS,value))?traditions:null};
}
const LIVING_TRADITIONS=Object.fromEntries(traditions.filter(key=>key!=='ECONOMY').map(key=>[key,true]));

/** 08 section 9, Settings: apply what the played settings leave out to what the Game measured. */
export function livingGameMeasurements(item:Source,owner:string,c:LivingHistoryConfig,proof?:LivingSourceProof):LivingGameMeasurements{
  const automatic=proof?.spatial?null:qualifyPracticalBuild(item,owner);
  const {axes,marks}=measureGame(item,owner,c,automatic,proof);
  if(!automatic)return {axes,marks};
  const {eligibility}=automatic;
  const admit=(status:string,observation:Observation)=>
    status==='SWITCHED_OFF'?leftOut:status==='COUNTS'?observation:pending;
  for(const axis of Object.keys(axes) as LivingAxis[])
    axes[axis].observation=admit(eligibility.axes[axis].status,axes[axis].observation);
  for(const tradition of traditions)marks[tradition]=admit(eligibility.marks.status,marks[tradition]);
  return {axes,marks};
}

function measureGame(item:Source,owner:string,c:LivingHistoryConfig,
    automatic:ReturnType<typeof qualifyPracticalBuild>|null,proof?:LivingSourceProof):LivingGameMeasurements{
  const {source,statistics}=item;
  const slot=source.roster.find(row=>row.playerId===owner)?.replaySlot;
  const base=admitPersonalityContext(item,owner,proof?.spatial);
  const context=automatic?.context??base.behaviorContext,build=base.verifiedGameBuild;
  const admitted=context?.format==='ONE_V_ONE'&&!!context.mapId&&!!context.civilizationOpportunityKey&&
    (proof?.spatial?context.mapFamily==='LAND'&&context.startFamily==='STANDARD':automatic?.admitted)&&!!slot;
  // Any civilization counts together (08 section 9). It still has to be known, and shapes the measures within the Game.
  const comparison=JSON.stringify([context?.format,'LAND',comparisonMap(build,context?.mapId),build]);
  const axes:LivingGameMeasurements['axes']={
    PROSPEROUS_MILITARIST:{observation:pending,context:comparison},
    CAUTIOUS_DARING:{observation:pending,context:comparison},
    TRADITIONALIST_INNOVATOR:{observation:pending,context:comparison},
    SETTLER_EXPANSIONIST:{observation:pending,context:comparison},
  };
  const marks=Object.fromEntries(traditions.map(tradition=>[tradition,pending])) as LivingGameMeasurements['marks'];
  if(!admitted||!item.statisticsArtifact||!slot)return {axes,marks};
  const economic=projectSharedEconomicEvidence({...item,statisticsArtifact:item.statisticsArtifact},owner,proof?.spatial);
  const settlement=settlementEvidence(item,owner,proof?.spatial,c.minimumEconomicPlacements);
  if(settlement.status==='QUALIFIED')axes.SETTLER_EXPANSIONIST={observation:measured(
    100*settlement.remote/(settlement.home+settlement.remote)),context:settlement.opportunityKey};
  const layer=layerFor(item,slot);
  if(!layer)return {axes,marks};
  const wholeObserved=observedTerminalInterval(item,layer.clock);
  const participant=statistics.participants?.find((row:any)=>row.replaySlot===slot&&row.playerId===slot);
  const anchor=economic.measures.startingTownCenter;
  if(wholeObserved&&anchor.status==='QUALIFIED'&&(livingCatalogSha256(build)!==null&&layer.catalogSha256===livingCatalogSha256(build)||
    PRACTICAL_BUILD_RULES.some(rule=>rule.gameBuild===build))){
    axes.CAUTIOUS_DARING.observation=strategicPlacements(participant?.mapPresence,layer.row.strategicPlacementCoverage===true,
      statistics.matchFacts.map,anchor.value,c);
  }
  const early=layer.row.earlyCommitment,whole=participant?.economy?.resourceCommitment,combat=participant?.military;
  const costVerified=proof?.costCatalogSha256?proof.costCatalogSha256===layer.catalogSha256:
    proof?.automaticCostProducer===true&&attestedCostCoverage(layer,build,statistics.entityCatalogVersion,early,whole);
  if(wholeObserved&&livingCatalogSha256(build)!==null&&layer.catalogSha256===livingCatalogSha256(build)&&costVerified&&
    layer.clock>=minimumObservedMinutes.prosperousMilitarist*60_000&&whole?.modelVersion==='AOF_RESOURCE_COMMITMENT_V1'&&
    combat?.modelVersion==='AOF_MILITARY_STATISTICS_V5'&&whole.coverage?.unpricedRequestCommands===0&&
    combat.militarySpend?.unpricedMilitaryCommandAmount===0){
    const earlyShare=share(early?.military,early?.total);
    const wholeShare=share(combat.militarySpend.resources,whole.resourcesCommitted?.total);
    if(earlyShare!==null&&wholeShare!==null)
      axes.PROSPEROUS_MILITARIST.observation=measured(prosperousMilitarist(earlyShare,wholeShare,c));
  }
  const rows=wholeObserved?militaryRows(layer,build,statistics.entityCatalogVersion):null;
  if(rows){
    // A reviewed opportunity takes precedence; otherwise only the current pinned
    // automatic producer's age evidence may derive the build-exact set.
    const civilization=statistics.matchFacts?.players?.find((p:any)=>p?.replaySlot===slot)?.civilization?.rawId;
    const derived=proof?.militaryOpportunity??(proof?.automaticOpportunityProducer===true?
      automaticMilitaryOpportunity(build,statistics.entityCatalogVersion,civilization,layer.row.ageEvidence,layer.clock,
        automatic?statistics.gameConditions.startingAge?.value:0)??undefined:undefined);
    const opportunity=reviewedMilitary(derived,context!.civilizationOpportunityKey,layer.clock);
    if(opportunity?.families)axes.TRADITIONALIST_INNOVATOR.observation=traditionalistInnovator(rows,
      opportunity.families,Math.floor(layer.clock/TEN_MINUTES),c);
    // An observed military request establishes an actual opportunity for its
    // primary and explicit Unique traditions. Unchosen alternatives require proof.
    const available=opportunity?.traditions??null;
    Object.assign(marks,militaryMarks(rows,available&&rows.every(row=>available.includes(row.unit.tradition)&&
      (!row.unit.unique||available.includes('UNIQUE')))?available:null,c));
  }
  // One ship makes military variety and identity progress impossible to measure, so the Game leaves them out.
  const shipRequests=(Array.isArray(layer.row.militaryRequests)?layer.row.militaryRequests:[]).filter((row:any)=>livingShip(row?.unitId));
  if(shipRequests.length){
    axes.TRADITIONALIST_INNOVATOR.observation=leftOut;
    for(const tradition of traditions)if(tradition!=='ECONOMY')marks[tradition]=leftOut;
    if(shipRequests.some((row:any)=>row.by30!==false))marks.ECONOMY=leftOut;
  }
  const {plausibleNetVillagerRequests:v,additionalTownCenterSites:tc,uniqueEconomicPlacements:p}=economic.measures;
  const bounds=economic.villagerRequestBounds,nominal=economic.nominalWorkloadBounds;
  if(layer.clock>=minimumObservedMinutes.economy*60_000&&(count(v.value)||bounds||nominal)&&count(p.value)){
    const earlyRows=militaryRows(layer,build,statistics.entityCatalogVersion,true);
    if(earlyRows){
      const placements=p.value as number,tcs=count(tc.value)?tc.value:null;
      const mark=(villagers:number)=>economyMark(villagers,tcs,placements,militaryCommitment(earlyRows,c),c);
      if(count(v.value))marks.ECONOMY=mark(v.value);
      else{
        // Every admissible schedule must reach the same mark; otherwise Pending.
        // The conservative bounds assume no competing-work duration; the
        // nominal-workload model defines it as the nominal catalogue duration.
        const agreed=(b:{lower:number;upper:number}|null)=>{
          if(!b)return null;
          const low=mark(b.lower),high=mark(b.upper);
          return low.status===high.status&&low.value===high.value?low:null;
        };
        marks.ECONOMY=agreed(bounds)??agreed(nominal)??pending;
      }
    }
  }
  return {axes,marks};
}

export function aggregateAxis(games:readonly AxisMeasurement[]):AxisMeasurement{
  const played=games.filter(row=>row.observation.status!=='LEFT_OUT');
  const rows=played.length?played:games;
  const context=rows[0]?.context??'UNAVAILABLE';
  return {context,observation:rows.every(row=>row.context===context)?
    aggregateRequired(rows.map(row=>row.observation)):pending};
}

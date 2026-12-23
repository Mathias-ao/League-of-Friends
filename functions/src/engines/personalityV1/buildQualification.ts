import {isOfficialMap} from '../../domain/officialMaps.js';
import {personalityEligibility,WATER_MAP_ABOVE_PERCENT} from '../gameConditions.js';
import {AUTOMATIC_BUILD_CONTEXT_VERSION,admitPersonalityContext,type AutomaticBuildContextProof,type ContextSourceInput} from './contextAdmission.js';

/** Independently pinned build data. Every official map counts, all in one group (08 section 9):
 * personalityEligibility leaves out the scales a start or water distorts, read from the recording.
 * The rule is pinned here, not the map list, so a new map does not change it.
 * Strategic IDs are the established land taxonomy,
 * cross-checked against the build's Tech Tree data. Cost and queue availability
 * require separately verified inputs and are deliberately absent here. */
export const PRACTICAL_BUILD_RULES=Object.freeze([Object.freeze({
  gameBuild:188329,
  reference:'https://github.com/SiegeEngineers/aoe2techtree/commit/e56728e76b7d08301fba7b18d5f16bc8554c109a',
  gameDataSha256:'e21b3d22d5101257a62fc6298377314852f929c12b0c997a9e986919658fd460',
  genieDatSha256:'d0aefd92428e2215d6f4d9b1d544901e6f171e19183f9e0b88218de5153a337f',
  maps:'EVERY_OFFICIAL_MAP',
  waterMapAbovePercent:WATER_MAP_ABOVE_PERCENT,
  gameTypeId:0,
  comparisonGroup:'OFFICIAL_MAPS',
  settings:'PERSONALITY_SETTINGS_2026_12_23',
  strategicBuildingIds:Object.freeze([12,49,79,82,87,101,598,1251]),
  expansionIds:Object.freeze([45,68,84,109,562,584,621]),
  classifiedPlacementIds:Object.freeze([12,45,49,50,68,70,79,82,84,87,101,103,104,109,209,487,490,562,584,598,621,792,796,800,1251]),
  commandModel:'AOF_RAID_V3_ENGAGEMENT_V4_ATTRIBUTION_1',
})]);

/** Official maps share one comparison group; an unknown map stands alone. */
export function comparisonMap(build:number|null,mapId:string|null|undefined){
  const rule=PRACTICAL_BUILD_RULES.find(row=>row.gameBuild===build);
  return rule&&isOfficialMap(Number(mapId))?rule.comparisonGroup:mapId;
}

/** Use the producer's V8 clusters only when the exact-build site taxonomy
 * reconciles the observed home and remote placements to those clusters. */
function verifiedExpansionPlacements(map:ContextSourceInput['statistics'],bounds:ContextSourceInput['statistics'],
    exact:typeof PRACTICAL_BUILD_RULES[number]):boolean {
  const sectors=map?.buildingSectors,zones=map?.expansionZones,home=map?.homeAnchor;
  const rows=sectors?.evidence,clusters=zones?.zones,radius=zones?.thresholds?.homeExclusionRadiusTiles;
  if(map?.modelVersion!=='AOF_MAP_PRESENCE_V8'||zones?.status!=='ok'||!Array.isArray(rows)||!Array.isArray(clusters)||
    rows.length>10000||clusters.length>rows.length||rows.length!==sectors.classifiedPlacementCount||
    !Number.isFinite(home?.x)||!Number.isFinite(home?.y)||
    !Number.isSafeInteger(bounds?.width)||!Number.isSafeInteger(bounds?.height)||radius<=0||
    radius!==Math.round(Math.min(bounds.width,bounds.height)*13)/100||zones.thresholds.clusterLinkDistanceTiles!==12)return false;
  const unique=new Set<string>(),remote=new Map<string,number>();
  let homeCount=0;
  for(const row of rows){
    const {sourceEventId,buildingId,position}=row;
    if(typeof sourceEventId!=='string'||!sourceEventId||unique.has(sourceEventId)||
      !exact.classifiedPlacementIds.includes(buildingId)||!Number.isFinite(position?.x)||!Number.isFinite(position?.y))return false;
    unique.add(sourceEventId);
    if(!exact.expansionIds.includes(buildingId))continue;
    if(Math.hypot(position.x-home.x,position.y-home.y)<radius)homeCount++;
    else remote.set(sourceEventId,buildingId);
  }
  if(homeCount!==zones.eligibleBuildingPlacementsInsideHomeRadius||remote.size!==zones.eligibleRemoteBuildingCount)return false;
  for(const cluster of clusters){
    if(!Array.isArray(cluster.buildings)||!cluster.buildings.length)return false;
    for(const row of cluster.buildings){
      if(remote.get(row.sourceEventId)!==row.buildingId||!remote.delete(row.sourceEventId))return false;
    }
  }
  return remote.size===0;
}

/** Infer build applicability from source facts. Never turn a build ID into a
 * universal context or a game into a reviewed original. */
export function qualifyPracticalBuild(input:ContextSourceInput,owner:string){
  const {statistics,source}=input;
  const base=admitPersonalityContext(input,owner);
  const facts=statistics.matchFacts;
  const rules=facts?.rules;
  const header=facts?.headerFieldCandidates;
  const decoded=(key:string,value:unknown)=>rules?.[key]?.status==='DECODED'&&rules[key].value===value;
  const exact=PRACTICAL_BUILD_RULES.find(rule=>rule.gameBuild===base.verifiedGameBuild);
  const conditions=statistics.gameConditions;
  const eligibility=personalityEligibility(conditions,source.roster.map(p=>p.replaySlot));
  const mapId=Number(base.fields.mapId.value);
  const complete=facts?.game?.bodyParseComplete===true&&header?.['map.restore_time']===0&&
    statistics.scope?.observedUntilMs===facts.game.observedDurationMs;
  const reviewed=complete&&exact&&isOfficialMap(mapId)&&base.behaviorContext?.format==='ONE_V_ONE'&&
    eligibility.axes.TRADITIONALIST_INNOVATOR.status==='COUNTS'&&decoded('gameTypeId',exact.gameTypeId)&&
    decoded('multiplayer',true)&&facts.map.rmsFileName==null&&facts.map.rmsModId==null;
  const proof:AutomaticBuildContextProof|null=reviewed?{
    version:AUTOMATIC_BUILD_CONTEXT_VERSION,status:'SOURCE_MATCHES_APPROVED_BUILD_CONTEXT',
    referenceId:exact.reference,sourceHash:source.sourceHash,gameBuild:exact.gameBuild,
    mapId,startingAgeId:conditions.startingAge?.value,startingResourcesId:conditions.resources?.value,
    mapFamily:eligibility.land.status==='SWITCHED_OFF'?'WATER':eligibility.land.status==='COUNTS'?'LAND':null,
    startFamily:eligibility.start.status==='COUNTS'?'STANDARD':
      eligibility.start.status==='SWITCHED_OFF'&&eligibility.start.setting==='no starting Town Center'?'NOMAD':'CHANGED',
  }:null;
  const admission=proof?admitPersonalityContext(input,owner,proof):base;
  const context=admission.behaviorContext;
  // Unread water leaves the map family unknown and holds only the measures that need it.
  const admitted=admission.fields.startFamily.value!==null;
  // Ordinary settings throughout, for the consumers that assume a standard economy.
  const spatial=admitted&&admission.fields.mapFamily.value==='LAND'&&admission.fields.startFamily.value==='STANDARD'&&eligibility.marks.status==='COUNTS';
  const slot=source.roster.find(p=>p.playerId===owner)?.replaySlot;
  const player=statistics.participants?.find((p:Record<string,unknown>)=>p.replaySlot===slot);
  const engagement=player?.military?.engagements;
  const raids=engagement?.raidEvidence?.initiatedEpisodes;
  const command=spatial&&engagement?.engagementModelVersion==='AOF_ENGAGEMENT_STATISTICS_V4'&&
    Array.isArray(raids)&&raids.every(row=>row.modelVersion==='AOF_RAID_DETECTION_V3');
  const expansion=spatial&&!!exact&&verifiedExpansionPlacements(player?.mapPresence,facts.map,exact);
  return {context,eligibility,complete,supported:!!exact,admitted,spatial,command,expansion,
    strategicBuildingIds:spatial&&exact?[...exact.strategicBuildingIds]:[]};
}

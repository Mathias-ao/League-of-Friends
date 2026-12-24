import {HttpsError} from 'firebase-functions/v2/https';
import {admitPersonalityContext,type ReviewedContextProof} from '../engines/personalityV1/contextAdmission.js';
import {qualifyPracticalBuild} from '../engines/personalityV1/buildQualification.js';
import {loadMyCurrentSocialSource} from '../queries/getMySocialExperience.js';
import {assertProgressionSource} from './progressionSourceExclusion.js';

const VERSION='AOF_SHARED_ECONOMIC_EVIDENCE_V1';
const WINDOW_MS=1_800_000;
const fields=['startingVillagers','startingTownCenter','plausibleNetVillagerRequests',
  'additionalTownCenterSites','nominalAdditionalHousingCapacity','remoteEconomicClusters',
  'homeEconomicClusters','uniqueEconomicPlacements'] as const;
/** With several starting Town Centers, the worker takes the one on the recorded start position as home.
 * No genuine recording has confirmed that yet, so what depends on it stays Pending. */
const SEVERAL_TOWN_CENTERS_CONFIRMED=false;
// Where the player settled. Every other measure assumes a standard economy.
const siteFields:readonly string[]=['startingTownCenter','remoteEconomicClusters','homeEconomicClusters','uniqueEconomicPlacements'];
type Field=typeof fields[number];
type Value=number|{x:number;y:number};
type Measure={status:'PENDING';value:null;reason:string;sourceEventIds:[]}
  |{status:'QUALIFIED';value:Value;reason:null;sourceEventIds:string[]};
type Bound=Awaited<ReturnType<typeof loadMyCurrentSocialSource>>;
export type BoundEconomicSource=Pick<Bound,'source'|'statistics'|'statisticsArtifact'|'match'|'game'>;
const pending=(reason:string):Measure=>({status:'PENDING',value:null,reason,sourceEventIds:[]});
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=200;

function measure(field:Field,raw:any,width:number,height:number):Measure{
  if(raw?.status==='PENDING'&&raw.value===null&&typeof raw.reason==='string'&&/^[A-Z_]{1,100}$/.test(raw.reason))
    return pending(raw.reason);
  const value=raw?.value;
  const valid=field==='startingTownCenter'?
    Number.isFinite(value?.x)&&value.x>=0&&value.x<width&&
    Number.isFinite(value?.y)&&value.y>=0&&value.y<height:count(value);
  const ids=raw?.sourceEventIds;
  if(raw?.status!=='QUALIFIED'||raw.reason!==null||!valid||!Array.isArray(ids)||ids.length>10000||
    !ids.every(validId)||new Set(ids).size!==ids.length||
    (field==='startingTownCenter'||value!==0)&&!ids.length)
    return pending('PRODUCER_MEASURE_UNVERIFIED');
  return {status:'QUALIFIED',value:field==='startingTownCenter'?{x:value.x,y:value.y}:value,
    reason:null,sourceEventIds:[...ids]};
}

/** Call only with verified, current source input. A reviewed context proof,
 * when supplied, must already have been authorized by the caller's existing
 * source-classification policy. Neither argument comes from client input. */
export function projectSharedEconomicEvidence(bound:BoundEconomicSource,owner:string,reviewed?:ReviewedContextProof){
  const {source,statistics}=bound;
  const slot=source.roster.find(row=>row.playerId===owner)?.replaySlot;
  if(!slot)throw new HttpsError('permission-denied','Game participant required.');
  const facts=statistics.matchFacts,layer=statistics.sharedEconomicEvidence;
  const basis=admitPersonalityContext(bound,owner,reviewed);
  const mapped=basis.fields.startFamily.value==='STANDARD'&&basis.fields.mapFamily.value==='LAND';
  const automatic=!mapped&&!reviewed?qualifyPracticalBuild(bound,owner):null;
  const context=!!basis.behaviorContext&&(mapped||!!automatic?.spatial);
  // Changed starts and larger populations keep only the settlement evidence (08 section 9).
  const sites=context||!!basis.behaviorContext&&!!automatic?.admitted&&
    automatic.eligibility.axes.SETTLER_EXPANSIONIST.status==='COUNTS';
  const artifact=source.artifactRefs.find(ref=>ref.kind==='STATISTICS');
  const eventArtifact=source.artifactRefs.find(ref=>ref.kind==='RECORDED_EVENTS');
  const provenance=!!artifact&&!!eventArtifact&&statistics.source?.replaySha256===source.sourceHash&&
    statistics.source?.recordedEventsSha256===eventArtifact.digest&&
    artifact.digest===bound.statisticsArtifact.sha256&&artifact.generation===String(bound.statisticsArtifact.generation);
  const layerSlots=Array.isArray(layer?.participants)?layer.participants.map((row:any)=>row?.replaySlot):[];
  const report=layer?.version===VERSION&&layer.windowMs===WINDOW_MS&&layerSlots.length===source.roster.length&&
    new Set(layerSlots).size===layerSlots.length&&source.roster.every(row=>layerSlots.includes(row.replaySlot))?
    layer.participants.find((row:any)=>row.replaySlot===slot):null;
  const civ=Array.isArray(facts?.players)?facts.players.find((row:any)=>row.replaySlot===slot)?.civilization?.rawId:null;
  const clock=layer?.observedUntilMs===statistics.scope?.observedUntilMs&&
    layer?.observedUntilMs===facts?.game?.observedDurationMs&&count(layer?.observedUntilMs)&&
    statistics.scope?.clock==='sum_of_observed_sync_increments'&&facts?.headerFieldCandidates?.['map.restore_time']===0;
  const severalHomes=(statistics.participants?.find((row:any)=>row?.replaySlot===slot)
    ?.mapPresence?.startingTownCenters?.observedCount??0)>1;
  const measures={} as Record<Field,Measure>;
  for(const field of fields){
    if(!provenance){measures[field]=pending('STATISTICS_REVISION_UNVERIFIED');continue;}
    if(!report){measures[field]=pending('PRODUCER_LAYER_UNAVAILABLE');continue;}
    if(!(siteFields.includes(field)?sites:context)){measures[field]=pending('STANDARD_LAND_CONTEXT_UNQUALIFIED');continue;}
    if(severalHomes&&!SEVERAL_TOWN_CENTERS_CONFIRMED&&field!=='startingVillagers'){
      measures[field]=pending('INITIAL_TOWN_CENTER_ANCHOR_UNVERIFIED');continue;
    }
    const starting=field==='startingVillagers'||field==='startingTownCenter';
    const needsCiv=field==='startingVillagers'||field==='plausibleNetVillagerRequests'||
      field==='nominalAdditionalHousingCapacity';
    if(needsCiv&&(!count(civ)||civ===0||report.civilizationRawId!==civ)){
      measures[field]=pending('CIVILIZATION_BINDING_UNVERIFIED');continue;
    }
    if(!starting&&(!clock||layer.observedUntilMs<WINDOW_MS||facts.game.bodyParseComplete!==true)){
      measures[field]=pending('OBSERVED_CLOCK_OR_BODY_INCOMPLETE');continue;
    }
    measures[field]=measure(field,report.measures?.[field],facts.map?.width,facts.map?.height);
  }
  // Bounded Villager evidence (AOF_VILLAGER_REQUEST_BOUNDS_V1): the same gates as
  // the exact measure; consumers must reach the same result at both bounds.
  // The nominal-workload variant (AOF_VILLAGER_REQUEST_BOUNDS_NOMINAL_WORKLOAD_V1)
  // is a separately defined counting model under the same gates.
  const boundsOf=(raw:any,version:string)=>{
    const ids=raw?.sourceEventIds;
    return provenance&&report&&context&&count(civ)&&civ!==0&&report.civilizationRawId===civ&&
      clock&&layer.observedUntilMs>=WINDOW_MS&&facts.game.bodyParseComplete===true&&
      raw?.status==='QUALIFIED'&&raw.version===version&&raw.reason===null&&
      count(raw.lower)&&count(raw.upper)&&raw.lower<=raw.upper&&Array.isArray(ids)&&ids.length<=10000&&
      ids.every(validId)&&new Set(ids).size===ids.length&&(raw.upper===0||ids.length>0)?
      {lower:raw.lower as number,upper:raw.upper as number,sourceEventIds:[...ids] as string[]}:null;
  };
  const villagerRequestBounds=boundsOf(report?.villagerRequestBounds,'AOF_VILLAGER_REQUEST_BOUNDS_V1');
  const nominalWorkloadBounds=boundsOf(report?.villagerRequestNominalWorkloadBounds,
    'AOF_VILLAGER_REQUEST_BOUNDS_NOMINAL_WORKLOAD_V1');
  const comparability=sites&&provenance?{startFamily:context?'STANDARD' as const:automatic!.context!.startFamily,mapFamily:'LAND',
    format:basis.behaviorContext!.format,mapId:basis.fields.mapId.value,gameBuild:basis.verifiedGameBuild,
    civilizationOpportunityKey:basis.fields.civilizationOpportunityKey.value}:null;
  return {version:VERSION,windowMs:WINDOW_MS,observedUntilMs:clock&&provenance?layer.observedUntilMs:null,
    comparability,subjectPlayerId:owner,battleId:source.battleId,
    gameId:source.gameId,gameGuid:source.gameGuid,statisticsRevision:source.statisticsRevision,
    authorityRevision:source.authorityRevision,sourceHash:source.sourceHash,measures,villagerRequestBounds,nominalWorkloadBounds};
}

/** Internal read entry point, with the same participant and correction fence as
 * other private evidence. No callable, writes or feature activation. */
export async function readCurrentSharedEconomicEvidence(
  input:Parameters<typeof loadMyCurrentSocialSource>[0], reviewed?:ReviewedContextProof,
){
  const bound=await loadMyCurrentSocialSource(input);
  assertProgressionSource(input.env,bound.source.sourceHash);
  const result=projectSharedEconomicEvidence(bound,input.actor.playerId,reviewed);
  await bound.revalidate();
  return result;
}

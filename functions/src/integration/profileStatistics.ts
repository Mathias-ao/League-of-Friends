import {strictMeasurements} from './strictBetrayal.js';
import {linkedMeasurements} from './relationshipEvidence.js';
import type {nativeContestedCommandEvidence} from '../engines/nativeStatisticsDetail.js';

type Bag=Record<string,any>;
export type ProfileProjection='PERSONALITY'|'LIVING_HISTORY'|'SOCIAL'|'LINKED_SOCIAL';
/** The shared episode fields that {@link nativeContestedCommandEvidence} resolves. */
const contested=['contributionSourceEventIdsByPlayer','unitClassEvidenceByPlayer'] as const;

function contestedEpisodes(delivery:Bag|undefined){
  const {producerGroups:groups,sharedEvidence:shared}=delivery??{};
  if(!Array.isArray(groups?.battles)||!shared)return delivery;
  const needed=new Set<string>(groups.battles.flatMap((row:Bag)=>contested.map(field=>row?.shared?.[field]).filter(Boolean)));
  return {...delivery,
    // Keep every group present: the reader requires the complete registry before it resolves one Battle.
    producerGroups:Object.fromEntries(Object.entries(groups).map(([name,rows])=>[name,name==='battles'||!Array.isArray(rows)?rows:[]])),
    sharedEvidence:Object.fromEntries([...needed].filter(key=>Object.hasOwn(shared,key)).map(key=>[key,shared[key]]))};
}

/** A complete career holds every Game at once. Keep only what the named projection reads from the verified
 * artifact, so memory follows the evidence used and not the size of the recording. */
export function profileStatistics(raw:Bag,slot:number|undefined,projection:ProfileProjection):Bag{
  const {source,matchFacts,scope,entityCatalogVersion,gameConditions}=raw;
  const common={source,matchFacts,scope,entityCatalogVersion,gameConditions};
  if(projection==='LINKED_SOCIAL'){
    const participants=Array.isArray(raw.participants)?raw.participants.map((p:Bag)=>{
      const raids=p.military?.engagements?.raidEvidence?.initiatedEpisodes;
      const initiatedEpisodes=Array.isArray(raids)?raids.map(({victimPlayerId,startedAtMs,endedAtMs}:Bag)=>
        ({victimPlayerId,startedAtMs,endedAtMs})):null;
      return {replaySlot:p.replaySlot,military:{engagements:{raidEvidence:{initiatedEpisodes}}}};
    }):null;
    return {...common,participants,strictMeasurements:strictMeasurements(raw),linkedMeasurements:linkedMeasurements(raw),pairSocialEvidence:{deeds:raw.pairSocialEvidence?.deeds}};
  }
  if(projection==='SOCIAL')return {...common,pairSocialEvidence:{deeds:raw.pairSocialEvidence?.deeds}};
  const participants=Array.isArray(raw.participants)?raw.participants.map((row:Bag)=>
    row.replaySlot===slot?row:{playerId:row.playerId,replaySlot:row.replaySlot}):raw.participants;
  const economy={...common,participants,sharedEconomicEvidence:raw.sharedEconomicEvidence};
  return projection==='LIVING_HISTORY'?{...economy,livingHistoryEvidence:raw.livingHistoryEvidence}:
    {...economy,sharedEpisodeDelivery:contestedEpisodes(raw.sharedEpisodeDelivery)};
}

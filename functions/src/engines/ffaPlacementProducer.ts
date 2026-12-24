import {verifiedFFAPlacements,type PlacementSourceBinding} from './ffaPlacements.js';
/** The worker's resignation order (replay-tools/elimination_evidence.py). */
export const FFA_RESIGNATION_ORDER='AOF_FFA_RESIGNATION_ORDER_V1';
/** Register adapters validated against known results for their supported recording formats and rules.
 * FFA_RESIGNATION_ORDER stays out until genuine standard FFA recordings with a known finishing order confirm it. */
export const QUALIFIED_FFA_ELIMINATION_ADAPTERS:readonly string[]=Object.freeze([]);
/** Why the worker could not prove the order, most fundamental first. */
const LIMITS:Readonly<Record<string,string>>=Object.freeze({
  NOT_A_FREE_FOR_ALL:'The recording is not a free-for-all of at least three players without teams.',
  DIPLOMACY_NOT_EXCLUDED:'The recording does not rule out diplomacy: teams were not locked, or a stance was changed.',
  RESTORED_OR_UNKNOWN_START:'The Game was restored from a save, or its start could not be read.',
  INCOMPLETE_RECORDING:'The recording is incomplete.',
  DISCONNECTED_OR_UNREAD_DEPARTURE:'A player was disconnected, or a departure could not be read.',
  CONTRADICTORY_DEPARTURE:'The recorded departures contradict each other.',
  RESIGNATION_MISSING:'A player besides the winner has no recorded resignation. They may have been beaten without resigning, or the recording may have ended early.',
  NO_SURVIVOR:'Every player has a recorded resignation.',
  END_NOT_AT_LAST_RESIGNATION:'The recording does not end with the last resignation.',
  ORDER_NOT_PROVEN:'Two players left so close together that the recording does not prove who was out first.',
});
export function produceFFAPlacements(facts:any,binding:PlacementSourceBinding,qualifiedAdapters:readonly string[]=QUALIFIED_FFA_ELIMINATION_ADAPTERS) {
  const pending=(reason:string)=>({state:'PENDING' as const,reason,qualifiedFFAPlacements:null});
  if(binding.policy!=='ELIMINATION_ORDER')return pending('This objective ranking policy requires separate qualification.');
  const witness=facts?.result?.eliminationOutcomeEvidence;
  if(!witness||!qualifiedAdapters.includes(witness.adapterVersion))return pending('This recording has not yet supplied a validated, complete elimination order.');
  if(binding.winnerIds.length!==1)return pending('Places need exactly one official winner.');
  if(witness.coverage!=='COMPLETE'){
    const limit=Object.keys(LIMITS).find(key=>Array.isArray(witness.limits)&&witness.limits.includes(key));
    if(limit)return pending(LIMITS[limit]);
  }
  if(facts.source?.replaySha256!==binding.replaySha256||witness.sourceHash!==binding.replaySha256||witness.coverage!=='COMPLETE'||witness.diplomacyEnabled!==false||witness.restoredGame!==false||!Number.isFinite(facts.game?.observedDurationMs)||!Array.isArray(witness.eliminations))return pending('Elimination evidence has incomplete or incompatible coverage.');
  const roster=facts.players?.map((p:any)=>p.playerId)??[],mapping=binding.replayPlayerMapping;
  if(!Array.isArray(mapping)||mapping.length!==binding.rosterIds.length||new Set(mapping.map((p:any)=>p.replayPlayerId)).size!==mapping.length||new Set(mapping.map((p:any)=>p.playerId)).size!==mapping.length||mapping.some((p:any)=>!roster.includes(p.replayPlayerId)||!binding.rosterIds.includes(p.playerId)))return pending('Elimination evidence does not bind every approved player uniquely.');
  const events=witness.eliminations;
  if(events.length!==binding.rosterIds.length-1||new Set(events.map((e:any)=>e.replayPlayerId)).size!==events.length||new Set(events.map((e:any)=>e.sourceEventId)).size!==events.length||events.some((e:any)=>!roster.includes(e.replayPlayerId)||typeof e.sourceEventId!=='string'||!e.sourceEventId||!Number.isInteger(e.operationOrdinal)||!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>facts.game?.observedDurationMs||e.outcome!=='ELIMINATED'))return pending('Elimination outcomes are missing, duplicated or outside the observed Game.');
  const winner=binding.winnerIds[0];
  if(events.some((e:any)=>mapping.find((p:any)=>p.replayPlayerId===e.replayPlayerId)?.playerId===winner))return pending('Elimination evidence conflicts with the official winner.');
  const ordered=[...events].sort((a,b)=>b.atMs-a.atMs||b.operationOrdinal-a.operationOrdinal);
  const ranks=[{playerId:winner,rank:1}];
  for(let i=0;i<ordered.length;i++) {
    // Equal qualified outcome times share the occupied places; command order does not break the tie.
    const first=ordered.findIndex(e=>e.atMs===ordered[i].atMs);
    ranks.push({playerId:mapping.find((p:any)=>p.replayPlayerId===ordered[i].replayPlayerId)!.playerId,rank:first+2});
  }
  const qualifiedFFAPlacements={modelVersion:'AOF_FFA_PLACEMENTS_V1' as const,qualification:'VERIFIED' as const,policy:'ELIMINATION_ORDER' as const,sourceStatisticsId:binding.sourceStatisticsId,replaySha256:binding.replaySha256,resultRevision:binding.resultRevision,ranks};
  if(!verifiedFFAPlacements(qualifiedFFAPlacements,binding))return pending('Finishing-order validation failed.');
  return {state:'VERIFIED' as const,reason:null,qualifiedFFAPlacements};
}

import {verifiedFFAPlacements,type PlacementSourceBinding,type PlayerPlace,type VerifiedFFAPlacements} from './ffaPlacements.js';
/** The worker's resignation order (replay-tools/elimination_evidence.py). */
export const FFA_RESIGNATION_ORDER='AOF_FFA_RESIGNATION_ORDER_V1';
/** Second place when another loser has no recorded resignation. It relies on the recording stopping once the Game is
 * decided, so it has its own switch beside FFA_RESIGNATION_ORDER. */
export const FFA_LAST_OPPONENT='AOF_FFA_LAST_OPPONENT_V1';
/** Register adapters validated against known results for their supported recording formats and rules.
 * FFA_RESIGNATION_ORDER stays out until genuine standard FFA recordings with a known finishing order confirm it.
 * FFA_LAST_OPPONENT needs one more: the last opponent beaten without resigning while someone beaten earlier still
 * watches. If such a recording runs on, a silent player could hide the truth, and it must never be registered. */
export const QUALIFIED_FFA_ELIMINATION_ADAPTERS:readonly string[]=Object.freeze([]);
/** Why the worker found no usable order, most fundamental first. */
const LIMITS:Readonly<Record<string,string>>=Object.freeze({
  NOT_A_FREE_FOR_ALL:'The recording is not a free-for-all of at least three players without teams.',
  DIPLOMACY_NOT_EXCLUDED:'The recording does not rule out diplomacy: teams were not locked, or a stance was changed.',
  RESTORED_OR_UNKNOWN_START:'The Game was restored from a save, or its start could not be read.',
  INCOMPLETE_RECORDING:'The recording is incomplete.',
  DISCONNECTED_OR_UNREAD_DEPARTURE:'A player was disconnected, or a departure could not be read.',
  CONTRADICTORY_DEPARTURE:'The recorded departures contradict each other.',
  RESIGNATION_MISSING:'A player besides the winner has no recorded resignation. They may have been beaten without resigning, the Game may have ended by a special victory, or the recording may have ended early.',
  NO_SURVIVOR:'Every player has a recorded resignation.',
  END_NOT_AT_LAST_RESIGNATION:'The recording does not end with the last resignation.',
});
/** A command proves a player outlasted another only this long after the other's exit. */
const COMMAND_MARGIN_MS=2000;
const SPECIAL_VICTORIES=['WONDER','RELICS','KING_OF_THE_HILL'];
/** Random Map won by conquest alone: no Wonder, relic or King of the Hill victory can end it. Genuine recordings
 * have shown resignations only under this setting, so every other setting waits for one of its own. */
const conquestOnly=(facts:any)=>facts.rules?.victoryTypeId?.value===1&&facts.headerFieldCandidates?.['lobby.game_type_id']===0;

/** Warmups say nothing about places until an adapter is qualified. */
export function shownPlacementReason(match:any,source:any,qualifiedAdapters:readonly string[]=QUALIFIED_FFA_ELIMINATION_ADAPTERS):string|null {
  if(match?.scoringSnapshot?.rules?.act==='WARMUP'&&!qualifiedAdapters.length)return null;
  return source?.placementQualification?.reason??null;
}

export function produceFFAPlacements(facts:any,binding:PlacementSourceBinding,qualifiedAdapters:readonly string[]=QUALIFIED_FFA_ELIMINATION_ADAPTERS) {
  const pending=(reason:string)=>({state:'PENDING' as const,reason,qualifiedFFAPlacements:null});
  if(binding.policy!=='ELIMINATION_ORDER')return pending('This objective ranking policy requires separate qualification.');
  const witness=facts?.result?.eliminationOutcomeEvidence;
  if(!witness||!qualifiedAdapters.includes(witness.adapterVersion))return pending('This recording has not yet supplied a validated elimination order.');
  if(binding.winnerIds.length!==1)return pending('Places need exactly one official winner.');
  if(facts.source?.replaySha256!==binding.replaySha256||witness.sourceHash!==binding.replaySha256||!Array.isArray(witness.limits)||
    !Array.isArray(witness.departures)||!Array.isArray(witness.withoutResignation)||!Array.isArray(witness.unprovenPairs))return pending('Elimination evidence is incomplete or belongs to another recording.');
  const roster=facts.players?.map((p:any)=>p.playerId)??[],mapping=binding.replayPlayerMapping;
  if(!Array.isArray(mapping)||mapping.length!==binding.rosterIds.length||new Set(mapping.map((p:any)=>p.replayPlayerId)).size!==mapping.length||new Set(mapping.map((p:any)=>p.playerId)).size!==mapping.length||mapping.some((p:any)=>!roster.includes(p.replayPlayerId)||!binding.rosterIds.includes(p.playerId)))return pending('Elimination evidence does not bind every approved player uniquely.');
  const winner=binding.winnerIds[0];
  const verified=(place:(slot:number)=>PlayerPlace)=>{
    const players=mapping.map((p:any)=>({playerId:p.playerId as string,...(p.playerId===winner?{state:'VERIFIED' as const,place:1 as const}:place(p.replayPlayerId))}));
    const qualifiedFFAPlacements:VerifiedFFAPlacements={modelVersion:'AOF_FFA_PLACEMENTS_V2',qualification:'VERIFIED',policy:'ELIMINATION_ORDER',sourceStatisticsId:binding.sourceStatisticsId,replaySha256:binding.replaySha256,resultRevision:binding.resultRevision,players};
    if(!verifiedFFAPlacements(qualifiedFFAPlacements,binding))return pending('Finishing-order validation failed.');
    // The Battle page shows this while any place is still open.
    const reason=players.flatMap(row=>row.state==='PENDING'?[row.reason]:[])[0]??null;
    return {state:'VERIFIED' as const,reason,qualifiedFFAPlacements};
  };
  // The owner's rule, 24 December 2026: such a win leaves no places. The worker cannot prove one yet and never says so.
  if(SPECIAL_VICTORIES.includes(witness.specialVictory))return verified(()=>({state:'NO_PLACE'}));
  if(!conquestOnly(facts))return pending('This victory setting allows a win by Wonder, relics or King of the Hill, which leaves no places. The recording does not rule that out.');
  const left=witness.departures,end=facts.game?.observedDurationMs;
  // A player beaten without resigning leaves no entry. The last to resign can still prove second place, unless that
  // player made the recording: then it may simply have stopped there.
  const recorders=(facts.players??[]).filter((p:any)=>p.isRecorder===true).map((p:any)=>p.playerId),enders=left.filter((e:any)=>e?.atMs===end);
  const beatenUnseen=qualifiedAdapters.includes(FFA_LAST_OPPONENT)&&witness.limits.length===1&&witness.limits[0]==='RESIGNATION_MISSING'&&
    recorders.length===1&&enders.length>0&&!enders.some((e:any)=>e.replayPlayerId===recorders[0]);
  if(witness.limits.length&&!beatenUnseen)return pending(LIMITS[Object.keys(LIMITS).find(key=>witness.limits.includes(key))??'']??'Elimination evidence has an unknown limit.');
  if(witness.diplomacyEnabled!==false||witness.restoredGame!==false||!Number.isFinite(end)||
    (beatenUnseen?left.length>=binding.rosterIds.length-1:left.length!==binding.rosterIds.length-1)||new Set(left.map((e:any)=>e.replayPlayerId)).size!==left.length||new Set(left.map((e:any)=>e.sourceEventId)).size!==left.length||left.some((e:any)=>!roster.includes(e.replayPlayerId)||typeof e.sourceEventId!=='string'||!e.sourceEventId||!Number.isInteger(e.operationOrdinal)||!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>end||e.disconnected!==false)||
    witness.unprovenPairs.some((pair:any)=>![pair?.replayPlayerId,pair?.otherReplayPlayerId].every(id=>left.some((e:any)=>e.replayPlayerId===id)))||
    left.length+witness.withoutResignation.length!==roster.length||new Set([...left,...witness.withoutResignation].map((e:any)=>e.replayPlayerId)).size!==roster.length)return pending('Elimination outcomes are missing, duplicated or outside the observed Game.');
  if(left.some((e:any)=>mapping.find((p:any)=>p.replayPlayerId===e.replayPlayerId)?.playerId===winner))return pending('Elimination evidence conflicts with the official winner.');
  // The recording may run on after the last opponent is beaten, so someone beaten long before can be the last to leave.
  // Leaving last therefore proves nothing by itself: a command given well after another player had left does.
  const commanded=(e:any):number=>Number.isFinite(e.lastOwnCommand?.atMs)?e.lastOwnCommand.atMs:-1;
  const last=enders.length===1?enders[0]:null;
  // The margin covers a beaten player's last command being recorded just after the defeat. Two players who leave at the
  // same time therefore never share a proven place. The worker's own named doubts, which use no margin, still count.
  const stayed=(a:any,b:any)=>commanded(a)>=b.atMs+COMMAND_MARGIN_MS&&
    !witness.unprovenPairs.some((pair:any)=>pair?.replayPlayerId===a.replayPlayerId&&pair.otherReplayPlayerId===b.replayPlayerId);
  // Nobody recorded when an unseen loser was out. The last to leave counts as staying longer only when their last command
  // is later than that player's by the same margin (see FFA_LAST_OPPONENT).
  const endedGame=!!last&&witness.withoutResignation.every((e:any)=>mapping.some((p:any)=>p.replayPlayerId===e.replayPlayerId&&p.playerId===winner)||
    commanded(last)>=commanded(e)+COMMAND_MARGIN_MS);
  return verified(slot=>{
    const own=left.find((e:any)=>e.replayPlayerId===slot);
    if(!own)return {state:'PENDING',bestPlace:endedGame?3:2,reason:'This player has no recorded resignation, so the recording does not show when they were out.'};
    const others=left.filter((e:any)=>e!==own);
    const outlastedBy=others.filter((e:any)=>e.atMs>own.atMs&&stayed(e,own)).length;
    const known=others.every((e:any)=>e.atMs>own.atMs?stayed(e,own):stayed(own,e));
    // Whoever was beaten unseen was out before the end, but nobody knows how long before.
    const seen=!beatenUnseen||own===last&&endedGame;
    if(outlastedBy>=2)return {state:'NO_PLACE'};
    const place=outlastedBy?3:2;
    return known&&seen?{state:'VERIFIED',place}:{state:'PENDING',bestPlace:place,reason:known?'Another player was beaten without resigning, so the recording does not prove who was out first.':'The recording does not prove who of two players was out first.'};
  });
}

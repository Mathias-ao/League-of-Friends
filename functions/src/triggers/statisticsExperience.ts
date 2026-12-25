import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {competitiveRecordsChanged} from '../services/competitiveRecordsProjection.js';

/** A result's own job rebuilds the records. These cover what has no job: a withdrawn or replaced recording, a dispute,
 * a changed roster. They only leave a mark, and the five-minute schedule rebuilds once for all of them. */
export const rebuildStatisticsOnGameChange=onDocumentWritten({document:'matches/{matchId}/games/{gameId}',region:'europe-west1',retry:true},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  const signature=(g:any)=>JSON.stringify([g?.status,g?.canonicalResult,g?.activeResultDisputeId,g?.activeReplayStatisticsId,g?.replayStatisticsRevision,g?.players,g?.completedAt]);
  if(signature(before)!==signature(after))await competitiveRecordsChanged();
});
export const rebuildStatisticsOnMatchChange=onDocumentWritten({document:'matches/{matchId}',region:'europe-west1',retry:true},async event=>{
  const signature=(m:any)=>JSON.stringify([m?.status,m?.opponentKind,m?.activeResultDisputeId,m?.seasonId,m?.context,m?.completedAt,m?.format]);
  if(signature(event.data?.before.data())!==signature(event.data?.after.data()))await competitiveRecordsChanged();
});
export const rebuildStatisticsOnSourceChange=onDocumentWritten({document:'matches/{matchId}/games/{gameId}/replaySources/{sourceId}',region:'europe-west1',retry:true},async event=>{
  const signature=(s:any)=>JSON.stringify([s?.state,s?.playerMapping,s?.opponentMapping,s?.sourceHash,s?.statistics]);
  if(signature(event.data?.before.data())!==signature(event.data?.after.data()))await competitiveRecordsChanged();
});

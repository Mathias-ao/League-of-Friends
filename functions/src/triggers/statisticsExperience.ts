import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {db} from '../config/firebase.js';
import {competitiveRecordsChanged} from '../services/competitiveRecordsProjection.js';
import {markPages,pageId} from '../services/storedPages.js';

/** The ladder reads the results and recordings of every Battle in the Season. */
const seasonPages=(...seasonIds:unknown[])=>markPages(seasonIds.filter((id):id is string=>typeof id==='string'&&!!id).map(id=>pageId('season',id)));
const seasonOf=async(matchId:string)=>(await db.collection('matches').doc(matchId).get()).data()?.seasonId;

/** A result's own job rebuilds the records. These cover what has no job: a withdrawn or replaced recording, a dispute,
 * a changed roster. They only leave a mark, and the five-minute schedule rebuilds once for all of them. */
export const rebuildStatisticsOnGameChange=onDocumentWritten({document:'matches/{matchId}/games/{gameId}',region:'europe-west1',retry:true},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  const signature=(g:any)=>JSON.stringify([g?.status,g?.canonicalResult,g?.activeResultDisputeId,g?.activeReplayStatisticsId,g?.replayStatisticsRevision,g?.players,g?.completedAt]);
  const points=(g:any)=>JSON.stringify([signature(g),g?.gameNumber,g?.recordingResultBinding,g?.replayStatisticsState]);
  if(points(before)!==points(after))await seasonPages(await seasonOf(event.params.matchId));
  if(signature(before)!==signature(after))await competitiveRecordsChanged();
});
export const rebuildStatisticsOnMatchChange=onDocumentWritten({document:'matches/{matchId}',region:'europe-west1',retry:true},async event=>{
  const signature=(m:any)=>JSON.stringify([m?.status,m?.opponentKind,m?.activeResultDisputeId,m?.seasonId,m?.context,m?.completedAt,m?.format]);
  const before=event.data?.before.data(),after=event.data?.after.data();
  const points=(m:any)=>JSON.stringify([signature(m),m?.participants,m?.canonicalResult,m?.aiOpponent,m?.seriesRule,m?.scoringSnapshot,m?.scoringResultRevision]);
  if(points(before)!==points(after))await seasonPages(before?.seasonId,after?.seasonId);
  if(signature(before)!==signature(after))await competitiveRecordsChanged();
});
export const rebuildStatisticsOnSourceChange=onDocumentWritten({document:'matches/{matchId}/games/{gameId}/replaySources/{sourceId}',region:'europe-west1',retry:true},async event=>{
  const signature=(s:any)=>JSON.stringify([s?.state,s?.playerMapping,s?.opponentMapping,s?.sourceHash,s?.statistics]);
  const before=event.data?.before.data(),after=event.data?.after.data();
  const points=(s:any)=>JSON.stringify([signature(s),s?.replayStatisticsRevision,s?.matchId,s?.gameId,s?.processorRevision,s?.originalRecording]);
  if(points(before)!==points(after))await seasonPages(await seasonOf(event.params.matchId));
  if(signature(before)!==signature(after))await competitiveRecordsChanged();
});

import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {resolveRecordingResult} from '../services/recordingResult.js';
export const resolveResultsOnRecordingSource=onDocumentWritten({document:'matches/{matchId}/games/{gameId}/replaySources/{sourceId}',region:'europe-west1',retry:true},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  // The same file read again under other names is a new reading: only its candidate differs.
  if(!after||after.state!=='READY'||before?.state==='READY'&&before.sourceHash===after.sourceHash&&before.nativeValidationCandidateId===after.nativeValidationCandidateId)return;
  await resolveRecordingResult(event.params.matchId,event.params.gameId);
});
export const resolveResultsOnActiveRecording=onDocumentWritten({document:'matches/{matchId}/games/{gameId}',region:'europe-west1',retry:true},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  if(!after?.activeReplayStatisticsId||before?.activeReplayStatisticsId===after.activeReplayStatisticsId&&before?.replayStatisticsState===after.replayStatisticsState)return;
  await resolveRecordingResult(event.params.matchId,event.params.gameId);
});

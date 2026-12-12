/** Admin callables and the drift trigger for the Match `participantIds` migration (all default off:
 * AOF_PARTICIPANT_INDEX_BACKFILL=v1). Nothing here runs by itself and no reader depends on it. */
import {Timestamp} from 'firebase-admin/firestore';
import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {writeAdminAudit} from '../../services/audit.js';
import {backfillMatchParticipantIndex} from '../../services/participantIndexBackfill.js';
import {driftPath,driftOf,recordMatchIndexCoverage} from '../../services/participantIndexCoverage.js';

const heavy={...callableOptions,timeoutSeconds:300,memory:'512MiB' as const};

export const adminBackfillMatchParticipantIndex=onCall(heavy,async request=>{
  const actor=await requireAdmin(request);
  return backfillMatchParticipantIndex(db,process.env,request.data??{},{
    audit:(tx,entry)=>writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'BACKFILL_MATCH_PARTICIPANT_INDEX',
      targetType:'match',targetId:entry.matchId,before:{participantIds:entry.before},after:{participantIds:entry.after}})});
});

export const adminRecordMatchIndexCoverage=onCall(heavy,async request=>{
  const actor=await requireAdmin(request);
  return recordMatchIndexCoverage(db,process.env,request.data??{},{
    audit:(tx,summary)=>writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'RECORD_MATCH_INDEX_COVERAGE',
      targetType:'matches',targetId:'participantIds',after:summary})});
});

/** Any write that leaves a Match without a correct index revokes recorded coverage (fail closed). */
export const flagMatchIndexDrift=onDocumentWritten({document:'matches/{matchId}',region:'europe-west1',retry:true},async event=>{
  if(process.env.AOF_PARTICIPANT_INDEX_BACKFILL!=='v1')return;
  const state=driftOf(event.data?.after.exists?event.data.after.data():null);
  if(!state)return;
  // One of several shards, so a burst of unindexed writes does not contend on one document. Never skipped:
  // a later drift must stay newer than any scan that started before it.
  await db.doc(driftPath(event.params.matchId)).set({lastDriftAtMs:Date.now(),matchId:event.params.matchId,state,recordedAt:Timestamp.now()});
});

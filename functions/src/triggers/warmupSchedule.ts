import {declarations} from '../services/evidenceReader.js';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {concludeReadyEvent} from '../services/eventFinalisation.js';
import {advanceEventWarmups} from '../services/warmupLifecycle.js';
import {applyPowerRatingConfiguration} from '../commands/processing/processPowerRatings.js';
import {SYSTEM_RESULT_PROCESSING_ACTOR} from '../services/resultProcessingActor.js';
import {catchUpReopenedSeasons} from '../services/seasonSettlement.js';
import {refreshCompetitiveRecords} from '../services/competitiveRecordsProjection.js';
import {refreshStoredPages} from '../services/storedPages.js';
import {resumeResultProcessingJobs} from './processResultJob.js';
import {advanceFinalReckoning} from '../services/reckoningAuthority.js';
/** Small private league: scan published/active Events, retry each failed Event next tick. */
export const scheduleEventWarmups=onSchedule({schedule:'every 5 minutes',timeZone:'Europe/Copenhagen',region:'europe-west1',retryCount:3,timeoutSeconds:540,memory:'1GiB'},async()=>{
  const snapshots=await Promise.all(['PUBLISHED','ACTIVE'].map(status=>db.collection('events').where('status','==',status).get()));
  const failures=[];
  for(const snap of snapshots)for(const event of snap.docs)try{await advanceEventWarmups(event.id);await concludeReadyEvent(event.id);}catch(error){failures.push(event.id);console.error('Warm-up scheduling failed',event.id,error);}
  if(process.env.AOF_RECKONING_V1==='enabled'){
    const due=await declarations.reckoning.collection(db).where('pendingRevealAt','>',Timestamp.fromMillis(0))
      .where('pendingRevealAt','<=',Timestamp.now()).orderBy('pendingRevealAt').limit(50).get();
    for(const entry of due.docs)try{await advanceFinalReckoning(entry.data().matchId,Date.now(),entry.ref);}catch(error){
      failures.push(entry.id);console.error('Reckoning scheduling failed',entry.id,error);
    }
  }
  try{await applyPowerRatingConfiguration(SYSTEM_RESULT_PROCESSING_ACTOR);}
  catch(error){failures.push('Power Rating');console.error('Power Rating numbers are not applied yet; the previous ratings stay.',error);}
  // Last, so a long rebuild never delays an Event. A failed job keeps its own retry state.
  await resumeResultProcessingJobs();
  failures.push(...await catchUpReopenedSeasons());
  try{await refreshCompetitiveRecords();}
  catch(error){failures.push('Records');console.error('The records are not rebuilt yet; the previous ones stay.',error);}
  failures.push(...await refreshStoredPages().catch(error=>{console.error('The stored pages are not checked.',error);return ['Pages'];}));
  if(failures.length)throw new Error('Warm-up scheduling needs retry: '+failures.join(', '));
});

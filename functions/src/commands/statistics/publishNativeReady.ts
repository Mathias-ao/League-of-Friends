import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {executeNativeReadyPublication,type NativeReadyPublicationRequest} from '../../services/nativeReadyPublication.js';
import {selectLegacyProgression} from '../../services/legacyProgressionEnrichment.js';

type SelectPrivateEvidence={operation:'SELECT_PRIVATE_PROGRESSION_EVIDENCE';candidateId:string|null;expectedRevision:number};

/** Explicit admin review workflow, disabled by default and never production.
 * The source is published by the transaction only after pinned evidence checks.
 * CORRECT_REBIND_V1 alone can correct a disputed recording-bound official result;
 * it reuses canonical acceptance/jobs and never writes points or social scores.
 */
export const adminPublishNativeReady=onCall<NativeReadyPublicationRequest|SelectPrivateEvidence>(
  {...callableOptions,memory:'1GiB',timeoutSeconds:120},async request=>{
    const actor=await requireAdmin(request);
    const configured=process.env.REPLAY_BUCKET?.trim();
    const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
    const bucket=getStorage().bucket(configured??(project?project+'.appspot.com':''));
    if(request.data?.operation==='SELECT_PRIVATE_PROGRESSION_EVIDENCE'){
      const {candidateId,expectedRevision}=request.data;
      if(Object.keys(request.data).length!==3||!Object.hasOwn(request.data,'candidateId')||!Object.hasOwn(request.data,'expectedRevision'))
        throw new HttpsError('invalid-argument','Use an exact candidate or null, and the expected selection revision.');
      return selectLegacyProgression({db,bucket,actor,env:process.env,candidateId,expectedRevision});
    }
    return executeNativeReadyPublication({
      db,bucket,
      actor,request:request.data,env:process.env,
    });
  },
);

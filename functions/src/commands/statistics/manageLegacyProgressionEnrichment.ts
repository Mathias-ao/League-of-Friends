import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {selectLegacyProgression} from '../../services/legacyProgressionEnrichment.js';

export const adminManageLegacyProgressionEnrichment=onCall({...callableOptions,memory:'1GiB',timeoutSeconds:150},async request=>{
  const actor=await requireAdmin(request),env=process.env;
  const data=request.data;
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||
    !Object.hasOwn(data,'candidateId')||!Object.hasOwn(data,'expectedRevision'))
    throw new HttpsError('invalid-argument','Use an exact candidate or null, and the expected selection revision.');
  return selectLegacyProgression({db,actor,env,bucket:getStorage().bucket(env.REPLAY_BUCKET||
    (env.GCLOUD_PROJECT||env.GOOGLE_CLOUD_PROJECT)+'.appspot.com'),
    candidateId:data.candidateId,expectedRevision:data.expectedRevision});
});

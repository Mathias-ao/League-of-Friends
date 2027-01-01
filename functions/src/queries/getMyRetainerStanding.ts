/** The Retainer surface over the owner-private historical read. Reputation is open from the start; the
 * Relationships carry only once the Grand Opening authority is open, checked before any history is touched
 * and again before anything is returned. Default off; owner only. */
import {linkedPath,linkedEnabled,previewPolicy} from '../integration/linkedHistoryPolicy.js';
import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {isolatedStagingProject} from '../config/stagingProject.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import {grandOpening} from '../domain/grandOpening.js';
import {projectRetainerStanding} from '../domain/retainerStanding.js';
import {readMyCommonSocialHistory} from './getMyCommonSocialHistory.js';

type Input=Parameters<typeof readMyCommonSocialHistory>[0]&{
  /** Isolated server-test boundary, never callable input. */
  history?:typeof readMyCommonSocialHistory;
};
const sealed=()=>new HttpsError('failed-precondition','Retainer standing is not open.');

export async function readMyRetainerStanding(input:Input){
  if(input.env.AOF_RETAINER_REVELATION_V1!=='v1'||!isolatedStagingProject(input.env,false))throw sealed();
  if(!input.request||typeof input.request!=='object'||Array.isArray(input.request)||Object.keys(input.request).length)
    throw new HttpsError('invalid-argument','Retainer standing takes no player or policy arguments.');
  const opening=async()=>{
    const reveal=(await input.db.doc('leagueState/'+leagueStateDocumentId).get()).data()?.personalityRevelation;
    return grandOpening(reveal).open?JSON.stringify([reveal.revision,reveal.authorizationRef]):null;
  };
  const before=await opening();
  const preview=before!==null&&linkedEnabled(input.env)&&previewPolicy(input.env,
    (await input.db.doc(linkedPath).get()).data(),input.actor.playerId);
  let view;
  try{view=await (input.history??readMyCommonSocialHistory)({...input,linkedPreview:!!preview});}
  catch(error){
    // A hard ceiling or a gap in a linked career is not an empty career.
    // Authorization failures and changed membership still fail the request.
    if(!(error instanceof HttpsError)||!['resource-exhausted','deadline-exceeded'].includes(error.code)&&
       !(preview&&error.code==='failed-precondition'&&(error.details as {linkedHistory?:string})?.linkedHistory==='PENDING'))throw error;
    if(await opening()!==before)throw sealed();
    return projectRetainerStanding({ownerPlayerId:input.actor.playerId,rows:[],coverage:{complete:false}},before!==null);
  }
  // An opening or reopening during the read changes what may leave: ask again rather than guess.
  if(view.ownerPlayerId!==input.actor.playerId||await opening()!==before)throw sealed();
  return projectRetainerStanding(view,before!==null,!!preview&&preview.ownerHostility===true);
}

export const getMyRetainerStanding=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB',secrets:['REPLAY_WORKER_AUTH_TOKEN']},async request=>{
  const actor=await requireLeaguePlayer(request),project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return readMyRetainerStanding({db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),
    actor,request:request.data,env:process.env});
});

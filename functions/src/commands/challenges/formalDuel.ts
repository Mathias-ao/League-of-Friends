import {getStorage} from 'firebase-admin/storage';
import {onDocumentWritten} from 'firebase-functions/v2/firestore';
import {onCall} from 'firebase-functions/v2/https';
import {requireAdmin,requireLeaguePlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {answerFormalDuel,invalidateFormalDuel,issueFormalDuel,readMyFormalDuels,reconcileFormalDuel,reviewHeldDuel} from '../../services/formalDuel.js';

const heavy={...callableOptions,timeoutSeconds:120,memory:'1GiB' as const,secrets:['REPLAY_WORKER_AUTH_TOKEN']};
const context=()=>{const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return {db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),env:process.env};};

export const warRoomIssueDuel=onCall(heavy,async request=>
  issueFormalDuel(context(),await requireLeaguePlayer(request),request.data));
export const warRoomAnswerDuel=onCall(heavy,async request=>
  answerFormalDuel(context(),await requireLeaguePlayer(request),request.data));
export const getMyWarRoomDuels=onCall(callableOptions,async request=>
  readMyFormalDuels({db},await requireLeaguePlayer(request)));
export const adminInvalidateWarRoomDuel=onCall(callableOptions,async request=>
  invalidateFormalDuel({db},await requireAdmin(request),request.data));
export const adminReviewHeldWarRoomDuel=onCall(callableOptions,async request=>
  reviewHeldDuel({db},await requireAdmin(request),request.data));

// Settlement follows the canonical Battle and its recordings. It stays on for existing contracts even if
// new challenges are switched off, so reservations are never stranded.
export const settleWarRoomDuelOnMatch=onDocumentWritten({document:'matches/{matchId}',region:'europe-west1',retry:true},async event=>{
  const contractId=event.data?.after.data()?.warRoomContractId;
  if(typeof contractId==='string')await reconcileFormalDuel({db},contractId);
});
export const settleWarRoomDuelOnGame=onDocumentWritten({document:'matches/{matchId}/games/{gameId}',region:'europe-west1',retry:true},async event=>{
  const contractId=(await db.collection('matches').doc(event.params.matchId).get()).data()?.warRoomContractId;
  if(typeof contractId==='string')await reconcileFormalDuel({db},contractId);
});

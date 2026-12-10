import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {callableOptions} from '../config/runtime.js';
import {readSocialHistory} from './socialHistoryRead.js';

/** Review-only surface over the shadow ledger, which carries concealed progression for the viewer's
 * pairs. Default off, with no administrator exception; players read their Chronicle instead. */
export const getSocialHistory=onCall({...callableOptions,timeoutSeconds:120},async request=>{
  const actor=await requireLeaguePlayer(request);
  if(process.env.AOF_SOCIAL_HISTORY_REVIEW!=='v1')
    throw new HttpsError('failed-precondition','Social history review is disabled.');
  return readSocialHistory(actor.playerId);
});

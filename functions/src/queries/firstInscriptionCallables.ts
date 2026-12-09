import {onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {readMyFirstInscription,saveMyFirstInscriptionAnswer as saveAnswer,completeMyFirstInscription as complete}
  from './firstInscriptionService.js';

/** Owner-private First Inscription callables. Each is disabled unless AOF_FIRST_INSCRIPTION_V1=enabled and accepts
 * no player argument; the actor is the authenticated, actively linked league member. */
const options={...callableOptions,timeoutSeconds:30};
const handler=(fn:typeof readMyFirstInscription)=>onCall(options,async request=>
  fn({db,actor:await requireLeaguePlayer(request),request:request.data,env:process.env}));
export const getMyFirstInscription=handler(readMyFirstInscription);
export const saveMyFirstInscriptionAnswer=handler(saveAnswer);
export const completeMyFirstInscription=handler(complete);

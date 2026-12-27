import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {grandOpening} from '../domain/grandOpening.js';
import {recordShown} from '../engines/competitiveRecords.js';
import {assertBookUnlocked} from './firstInscriptionService.js';

export const SHOWCASED_RECORD_LIMIT=3;

/** Default off: choosing records stays unexposed until the owner authorizes it. */
export function assertShowcasedRecordsEnabled(env:NodeJS.ProcessEnv){
  if(env.AOF_SHOWCASED_RECORDS_V1!=='enabled')throw new HttpsError('failed-precondition','Record selection is disabled.');
}

function selection(request:unknown):string[]{
  const codes=(request as {codes?:unknown}|null)?.codes;
  if(!request||typeof request!=='object'||Object.keys(request).some(key=>key!=='codes')||!Array.isArray(codes)||
     codes.length>SHOWCASED_RECORD_LIMIT||codes.some(code=>typeof code!=='string'||!/^[A-Za-z0-9_]{1,80}$/.test(code))||
     new Set(codes).size!==codes.length)
    throw new HttpsError('invalid-argument','Choose at most three different records.');
  return codes as string[];
}

/** The owner's explicit choice of records for their Personal Leaf (design 11 §12). It replaces the whole
 * selection, accepts only records the owner currently holds, and grants or ranks nothing. */
export async function selectShowcasedRecords(input:{db:any;actor:{playerId:string};env:NodeJS.ProcessEnv;request:unknown}){
  assertShowcasedRecordsEnabled(input.env);
  const codes=selection(input.request);
  await assertBookUnlocked(input);
  await input.db.runTransaction(async(transaction:any)=>{
    const state=await transaction.get(input.db.collection(collections.leagueState).doc(leagueStateDocumentId));
    const opened=grandOpening(state.data()?.personalityRevelation).open;
    for(const code of codes){
      const record=await transaction.get(input.db.collection(collections.leagueRecords).doc(code));
      // As everyone sees it: an answer never tells that a War Room contest took a record.
      if(!(record.data()&&recordShown(record.data(),opened)?.holders||[]).some((holder:any)=>holder?.playerId===input.actor.playerId))
        throw new HttpsError('failed-precondition','You do not currently hold that record.');
    }
    transaction.update(input.db.collection(collections.players).doc(input.actor.playerId),{showcasedRecordCodes:codes});
  });
  return {success:true,codes};
}

export const setMyShowcasedRecords=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  return selectShowcasedRecords({db,actor,env:process.env,request:request.data});
});

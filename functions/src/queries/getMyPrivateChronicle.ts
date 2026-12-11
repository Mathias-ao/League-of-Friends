import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {readSocialHistory} from './socialHistoryRead.js';
import {playerChronicleResponse} from './getPlayerChronicle.js';
import {assertIntBEnabled} from './getMyPersonalityHistory.js';
import {assertBookUnlocked,readInscriptionLeaf} from './firstInscriptionService.js';
import {readUnbrokenRemembrance} from './getMyUnbroken.js';

export async function readMyPrivateChronicle(input:{db:any;actor:{playerId:string;authUid:string};
  request:Record<string,never>;env:NodeJS.ProcessEnv;readFactual?:typeof readSocialHistory;
  /** Isolated server-test boundary, never callable input. */
  readUnbroken?:typeof readUnbrokenRemembrance}){
  assertIntBEnabled(input.env);
  if(!input.request||typeof input.request!=='object'||Array.isArray(input.request)||Object.keys(input.request).length)
    throw new HttpsError('invalid-argument','Private Chronicle accepts no target player or source.');
  const access=async(tx:any)=>{
    const [p,l]=await Promise.all([tx.get(input.db.doc('players/'+input.actor.playerId)),tx.get(input.db.doc('authLinks/'+input.actor.authUid))]);
    if(p.data()?.membershipStatus!=='ACTIVE'||l.data()?.playerId!==input.actor.playerId)
      throw new HttpsError('permission-denied','Active linked membership is required.');
    return bindingDigest([p.data(),l.data()]);
  };
  const before=await input.db.runTransaction(access);
  await assertBookUnlocked(input);
  const result=await (input.readFactual??readSocialHistory)(input.actor.playerId);
  if(result.chronicle.ownerPlayerId!==input.actor.playerId)throw new HttpsError('data-loss','Chronicle owner mismatch.');
  const response=playerChronicleResponse(result,input.actor.playerId);
  await input.db.runTransaction(async(tx:any)=>{
    if(await access(tx)!==before)throw new HttpsError('aborted','Chronicle access changed during the read.');
  });
  const firstInscription=await readInscriptionLeaf(input);
  const unbroken=await (input.readUnbroken??readUnbrokenRemembrance)(input.db,input.actor.playerId,input.env);
  // Authorization is re-established after every optional read, so nothing read while membership, the account link
  // or the book lock changed can leave in a response.
  await input.db.runTransaction(async(tx:any)=>{
    if(await access(tx)!==before)throw new HttpsError('aborted','Chronicle access changed during the read.');
  });
  await assertBookUnlocked(input);
  return {...response,...(firstInscription?{firstInscription}:{}),...(unbroken?{unbroken}:{})};
}
export const getMyPrivateChronicle=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB'},async request=>{
  const actor=await requireLeaguePlayer(request);
  return readMyPrivateChronicle({db,actor,request:request.data,env:process.env});
});

/** The owner closes a Season (owner, 24 December 2026). Its results and settled standings, points, Gold and
 * Season statistics then stay as they are until the owner reopens it. Career values are not part of the lock. */
import {HttpsError} from 'firebase-functions/v2/https';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';

type Read=(ref:FirebaseFirestore.DocumentReference)=>Promise<FirebaseFirestore.DocumentSnapshot>;
export const seasonClosed=(season:FirebaseFirestore.DocumentData|undefined):boolean=>
  season?.status==='COMPLETED'||season?.status==='ARCHIVED';

/** Read inside the caller's transaction, so that closing the Season at the same moment cannot slip past. */
export async function seasonIsClosed(read:Read,seasonId:unknown,firestore:FirebaseFirestore.Firestore=db):Promise<boolean>{
  if(typeof seasonId!=='string'||!seasonId)return false;
  return seasonClosed((await read(firestore.collection(collections.seasons).doc(seasonId))).data());
}

export async function assertSeasonOpen(read:Read,seasonId:unknown,firestore?:FirebaseFirestore.Firestore):Promise<void>{
  if(await seasonIsClosed(read,seasonId,firestore))
    throw new HttpsError('failed-precondition','This Season is closed. Its results can change only after the owner reopens it.');
}

/** Opening, closing and reopening belong to the reigning Emperor. The first Season is opened before there is one. */
export function requireReigningEmperor(currentEmperorPlayerId:unknown,playerId:string):void{
  if(currentEmperorPlayerId!=null&&currentEmperorPlayerId!==playerId)
    throw new HttpsError('permission-denied','Only the reigning Emperor may open, close or reopen a Season.');
}

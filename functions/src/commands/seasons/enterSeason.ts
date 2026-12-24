import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {collections,leagueStateDocumentId} from '../../domain/collections.js';
import {assertInscribedForSeasonEntry} from '../../queries/firstInscriptionService.js';

export const enterSeason=onCall<{seasonId:string}>(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  const seasonId=request.data.seasonId;
  if(typeof seasonId!=='string'||!seasonId.trim()||seasonId.includes('/'))throw new HttpsError('invalid-argument','A valid season is required.');
  const seasonRef=db.collection(collections.seasons).doc(seasonId);
  const participantRef=seasonRef.collection('participants').doc(actor.playerId);
  await db.runTransaction(async transaction=>{
    const [seasonDoc,participantDoc,league]=await Promise.all([transaction.get(seasonRef),transaction.get(participantRef),
      transaction.get(db.collection(collections.leagueState).doc(leagueStateDocumentId))]);
    if(!seasonDoc.exists)throw new HttpsError('not-found','Season not found.');
    const season=seasonDoc.data()!;
    // An older Season that was reopened for corrections takes no new entries.
    if(season.status!=='ACTIVE'||league.data()?.activeSeasonId!==seasonId)throw new HttpsError('failed-precondition','Season entry is not open.');
    if(participantDoc.data()?.status==='ENTERED')return;
    await assertInscribedForSeasonEntry(transaction,db,actor.playerId,process.env);
    const now=Timestamp.now();
    transaction.set(participantRef,{playerId:actor.playerId,seasonId,status:'ENTERED',enteredAt:now,updatedAt:now});
  });
  return {success:true,seasonId,playerId:actor.playerId,status:'ENTERED'};
});

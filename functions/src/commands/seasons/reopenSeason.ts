import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {collections,leagueStateDocumentId} from '../../domain/collections.js';
import {writeAdminAudit} from '../../services/audit.js';
import {competitionId} from '../../services/competitionInput.js';
import {revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {reserveIdempotencyKey} from '../../services/idempotency.js';
import {requireReigningEmperor,seasonClosed} from '../../services/seasonLock.js';

/** During the break the last Season simply goes on. Once another Season has opened, an older one is reopened for
 * corrections only: without being the current Season it takes no Events, entries or play. */
export const adminReopenSeason=onCall<{seasonId:string;requestId:string;reason:string}>(callableOptions,async request=>{
  const actor=await requireAdmin(request),{seasonId,requestId}=request.data,reason=request.data.reason?.trim?.();
  competitionId(seasonId,'Season');
  if(typeof reason!=='string'||reason.length<8||reason.length>1000)throw new HttpsError('invalid-argument','Explain why the Season is reopened.');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const ref=db.collection(collections.seasons).doc(seasonId);
    const [row,league]=await Promise.all([tx.get(ref),tx.get(db.collection(collections.leagueState).doc(leagueStateDocumentId))]);
    const season=row.data(),state=league.data();
    requireReigningEmperor(state?.currentEmperorPlayerId,actor.playerId);
    if(!season)throw new HttpsError('not-found','Season not found.');
    if(!seasonClosed(season))throw new HttpsError('failed-precondition','This Season is not closed.');
    await reserveIdempotencyKey(tx,requestId,'adminReopenSeason',actor.authUid);
    const now=Timestamp.now(),current=!state?.activeSeasonId&&state?.lastClosedSeasonId===seasonId;
    // The final standings stay as announced until the Season is closed again.
    const change={status:'ACTIVE' as const,reopenedAt:now,reopenedBy:actor.playerId,catchUp:'PENDING' as const,updatedAt:now};
    tx.update(ref,change);
    if(current)tx.update(league.ref,{activeSeasonId:seasonId,updatedAt:now});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'SEASON_REOPENED',targetType:'SEASON',targetId:seasonId,
      reason,before:{status:season.status,revision:season.finalSnapshot?.revision??null},after:{...change,correctionsOnly:!current}});
    return {success:true,correctionsOnly:!current};
  });
});

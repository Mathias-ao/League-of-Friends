import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin,type AuthenticatedPlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {readSeasonCompetitionRecords} from '../../queries/seasonCompetitionRecord.js';
import {writeAdminAudit} from '../../services/audit.js';
import {competitionId} from '../../services/competitionInput.js';
import {closingApproval} from '../../services/eventGoldApproval.js';
import {revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {reserveIdempotencyKey} from '../../services/idempotency.js';
import {readSeasonClosing,type FinalStandings} from '../../services/seasonClosing.js';
import {requireReigningEmperor,seasonClosed} from '../../services/seasonLock.js';
import {settleSeason} from '../../services/seasonSettlement.js';
import {oweSeasonRecords} from '../../services/competitiveRecordsProjection.js';

const heavy={...callableOptions,timeoutSeconds:540,memory:'1GiB' as const};
const order=(final:Pick<FinalStandings,'standings'>)=>final.standings.map(row=>[row.rank,row.playerId]);
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

const review=(seasonId:string)=>db.runTransaction(tx=>readSeasonClosing(tx,seasonId),{readOnly:true});

function openSeason(season:FirebaseFirestore.DocumentSnapshot){
  if(!season.exists)throw new HttpsError('not-found','Season not found.');
  if(season.data()!.status!=='ACTIVE')throw new HttpsError('failed-precondition','Only an open Season can be closed.');
}

/** What the Emperor reviews before confirming. Changes nothing. */
export const adminGetSeasonClosing=onCall<{seasonId:string}>(heavy,async request=>{
  await requireAdmin(request);
  const {seasonId}=request.data;competitionId(seasonId,'Season');
  const state=await review(seasonId);
  openSeason(state.season);
  return {seasonId,name:String(state.season.data()!.name??seasonId),blockers:state.blockers,notices:state.notices,
    mainEventsPlayed:state.mainEventsPlayed,plannedMainEvents:state.plannedMainEvents,
    ...state.final(await readSeasonCompetitionRecords(state.matches.docs))};
});

export const adminCloseSeason=onCall<{seasonId:string;requestId:string}>(heavy,async request=>{
  const actor=await requireAdmin(request),{seasonId,requestId}=request.data;
  competitionId(seasonId,'Season');
  return closeSeason(actor,seasonId,requestId);
});

export async function closeSeason(actor:Pick<AuthenticatedPlayer,'playerId'|'authUid'>,seasonId:string,requestId:string){
  for(let attempt=0;attempt<3;attempt++){
    const before=await review(seasonId);
    requireReigningEmperor(before.league.data()?.currentEmperorPlayerId,actor.playerId);
    if(seasonClosed(before.season.data()))return {success:true,alreadyClosed:true,revision:before.season.data()!.finalSnapshot?.revision??null};
    openSeason(before.season);
    refuse(before.blockers);
    // Pay everything owed before the lock. If that, or anyone else, changed something, look again.
    await settleSeason(seasonId);
    const records=await readSeasonCompetitionRecords(before.matches.docs).catch(error=>{
      if(error instanceof HttpsError&&error.code==='aborted')return null;
      throw error;
    });
    const closed=records&&await db.runTransaction(async tx=>{
      await revalidateEventAdministrator(tx,actor as AuthenticatedPlayer);
      const state=await readSeasonClosing(tx,seasonId),season=state.season.data()!;
      requireReigningEmperor(state.league.data()?.currentEmperorPlayerId,actor.playerId);
      if(seasonClosed(season))return {success:true,alreadyClosed:true,revision:season.finalSnapshot?.revision??null};
      openSeason(state.season);
      refuse(state.blockers);
      if(state.revision!==before.revision)return null;
      if(season.catchUp)throw new HttpsError('failed-precondition','The reopened Season is still catching up. Try again in a few minutes.');
      await reserveIdempotencyKey(tx,requestId,'adminCloseSeason',actor.authUid);
      const now=Timestamp.now(),final=state.final(records),previous=season.finalSnapshot??null;
      // The note stays for as long as the standings differ from those first announced.
      const first=previous?.first??{championPlayerIds:final.championPlayerIds,order:order(final).map(([rank,playerId])=>({rank,playerId}))};
      const championChanged=!same(first.championPlayerIds,final.championPlayerIds);
      const standingsChanged=!same(first.order.map((row:{rank:number;playerId:string})=>[row.rank,row.playerId]),order(final));
      const finalSnapshot={revision:Number(previous?.revision??0)+1,closedAt:now,...final,
        mainEventsPlayed:state.mainEventsPlayed,plannedMainEvents:state.plannedMainEvents,first,
        correction:championChanged||standingsChanged?{championChanged,standingsChanged}:null};
      const change={status:'COMPLETED' as const,finalSnapshot,closedAt:now,closedBy:actor.playerId,
        goldApproval:closingApproval(seasonId,season),updatedAt:now};
      tx.update(state.season.ref,change);
      oweSeasonRecords(tx,seasonId);
      if(state.league.data()?.activeSeasonId===seasonId)tx.update(state.league.ref,{activeSeasonId:null,featuredEventId:null,
        lastClosedSeasonId:seasonId,updatedAt:now});
      writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'SEASON_CLOSED',targetType:'SEASON',targetId:seasonId,
        before:{status:season.status,finalSnapshot:previous},after:change});
      return {success:true,alreadyClosed:false,revision:finalSnapshot.revision};
    });
    if(closed)return closed;
  }
  throw new HttpsError('aborted','The Season is still changing. Review it again and retry.');
}

function refuse(blockers:readonly unknown[]){
  if(blockers.length)throw new HttpsError('failed-precondition','Finish everything on the list before closing the Season.',{blockers});
}

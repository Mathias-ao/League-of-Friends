/** The Last Standard (design 14 §15.1): sole individual victories in official FFA Battles, counted once
 * per canonical Battle. Derived on every read from the current official result, so a correction or
 * dispute changes the entitlement without a stored award. Owner only; default off. */
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import {callableOptions} from '../config/runtime.js';
import {readCurrentBattleWinners} from '../services/currentBattleWinners.js';

export const LAST_STANDARD_ID='AR2_HIGH_LAST_STANDARD';
/** Victories for the four grades. */
export const LAST_STANDARD_GRADES=RECOGNITION.highDistinctions.AR2_HIGH_LAST_STANDARD.victories;

export async function readMyHighDistinctions(database:any,playerId:string,env:NodeJS.ProcessEnv){
  if(env.AOF_LAST_STANDARD_V1!=='v1')throw new HttpsError('failed-precondition','High Distinctions are not available yet.');
  const rows=(await database.collection('matches').where('format','==','FFA').get()).docs;
  const victories:Array<{battleId:string;atMs:number|null}>=[];
  let pending=0;
  for(const row of rows){
    const match=row.data();
    if(!match.participants?.some((p:any)=>p.playerId===playerId)||typeof match.eventId!=='string'||
      match.opponentKind==='AI'||match.replacementMatchId)continue;
    if(match.activeResultDisputeId||match.status==='DISPUTED'){pending++;continue;}
    if(match.status!=='COMPLETED'||match.canonicalResult?.type!=='PLAYER_WIN')continue;
    const winners=await readCurrentBattleWinners(row);
    if(!winners){pending++;continue;}
    if(winners.length!==1||winners[0]!==playerId)continue;
    victories.push({battleId:row.id,atMs:(match.firstCompletedAt??match.completedAt)?.toMillis?.()??null});
  }
  victories.sort((a,b)=>(a.atMs??Infinity)-(b.atMs??Infinity)||a.battleId.localeCompare(b.battleId));
  const grade=LAST_STANDARD_GRADES.filter(needed=>victories.length>=needed).length;
  return {distinctions:[{id:LAST_STANDARD_ID,name:'The Last Standard',grade,victories:victories.length,
    nextGradeAt:LAST_STANDARD_GRADES[grade]??null,
    // The deed that reached each grade; an undated Battle claims no date.
    milestones:LAST_STANDARD_GRADES.slice(0,grade).map((needed,index)=>({grade:index+1,...victories[needed-1]}))}],
    pendingBattles:pending};
}

export const getMyHighDistinctions=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  return readMyHighDistinctions(db,actor.playerId,process.env);
});

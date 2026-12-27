/** The player's own view of The Last Standard: every victory, the next grade and what is still open. Derived on every
 * read from the current official results. What everyone sees is the stored award of `services/lastStandard.ts`. */
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {LAST_STANDARD,LAST_STANDARD_GRADES,lastStandardOn,soleVictor,wonAtMs} from '../services/lastStandard.js';

export async function readMyHighDistinctions(database:any,playerId:string,env:NodeJS.ProcessEnv){
  if(!lastStandardOn(env))throw new HttpsError('failed-precondition','High Distinctions are not available yet.');
  const rows=(await database.collection('matches').where('format','==','FFA').get()).docs;
  const victories:Array<{battleId:string;atMs:number|null}>=[];
  let pending=0;
  for(const row of rows){
    if(!row.data().participants?.some((p:any)=>p.playerId===playerId))continue;
    const victor=await soleVictor(row);
    if(victor===undefined)pending++;
    else if(victor===playerId)victories.push({battleId:row.id,atMs:wonAtMs(row.data())});
  }
  victories.sort((a,b)=>(a.atMs??Infinity)-(b.atMs??Infinity)||a.battleId.localeCompare(b.battleId));
  const grade=LAST_STANDARD_GRADES.filter(needed=>victories.length>=needed).length;
  return {distinctions:[{...LAST_STANDARD,grade,victories:victories.length,
    nextGradeAt:LAST_STANDARD_GRADES[grade]??null,
    // The deed that reached each grade; an undated Battle claims no date.
    milestones:LAST_STANDARD_GRADES.slice(0,grade).map((needed,index)=>({grade:index+1,...victories[needed-1]}))}],
    pendingBattles:pending};
}

export const getMyHighDistinctions=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  return readMyHighDistinctions(db,actor.playerId,process.env);
});

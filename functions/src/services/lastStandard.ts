import type {DocumentSnapshot,Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {HIGH_DISTINCTIONS_VERSION,type HighDistinctionAward} from '../engines/highDistinctions.js';
import {RECOGNITION} from '../engines/recognitionBalance.js';
import {readCurrentBattleWinners} from './currentBattleWinners.js';

/** The Last Standard (design 14 §15.1): sole individual victories in official FFA Battles of Events, counted once for each
 * Battle, with a grade that rises with their number. Off until the owner switches it on. */
export const LAST_STANDARD={id:'AR2_HIGH_LAST_STANDARD',name:'The Last Standard'} as const;
/** Victories for the four grades. */
export const LAST_STANDARD_GRADES=RECOGNITION.highDistinctions.AR2_HIGH_LAST_STANDARD.victories;
export const lastStandardOn=(env:NodeJS.ProcessEnv)=>env.AOF_LAST_STANDARD_V1==='v1';

/** Who alone won an FFA Battle. Null: nobody did, or it does not count. Undefined: its result is not settled. */
export async function soleVictor(row:DocumentSnapshot,tx?:Transaction):Promise<string|null|undefined>{
  const match=row.data();
  if(!match||typeof match.eventId!=='string'||match.opponentKind==='AI'||match.replacementMatchId)return null;
  if(match.activeResultDisputeId||match.status==='DISPUTED')return undefined;
  if(match.status!=='COMPLETED'||match.canonicalResult?.type!=='PLAYER_WIN')return null;
  const winners=await readCurrentBattleWinners(row,tx);
  return winners?winners.length===1?winners[0]:null:undefined;
}
export const wonAtMs=(match:FirebaseFirestore.DocumentData|undefined):number|null=>(match?.firstCompletedAt??match?.completedAt)?.toMillis?.()??null;

/** The medal of every player who holds it, as one award with its victories and the steps to its grade. */
export async function buildLastStandard(tx:Transaction):Promise<Map<string,HighDistinctionAward[]>>{
  const rows=(await tx.get(db.collection(collections.matches).where('format','==','FFA'))).docs;
  const victors=await Promise.all(rows.map(row=>soleVictor(row,tx))),won=new Map<string,HighDistinctionAward['battles']>();
  for(const [i,row] of rows.entries()){
    // A Battle without a time of its own cannot be placed in turn.
    const victor=victors[i],earnedAtMs=wonAtMs(row.data());
    if(victor&&earnedAtMs!==null)won.set(victor,[...won.get(victor)??[],{eventId:row.data().eventId,configuration:RECOGNITION.version,matchId:row.id,gameId:null,earnedAtMs}]);
  }
  return new Map([...won].map(([playerId,unordered])=>{
    const battles=unordered.sort((a,b)=>a.earnedAtMs-b.earnedAtMs||(a.matchId<b.matchId?-1:1)),{matchId,gameId,configuration,earnedAtMs}=battles[0];
    const rises=LAST_STANDARD_GRADES.flatMap((needed,i)=>battles.length>=needed?[{rank:i+1,name:LAST_STANDARD.name,...battles[needed-1]}]:[]);
    return [playerId,rises.length?[{schemaVersion:HIGH_DISTINCTIONS_VERSION,awardId:LAST_STANDARD.id,achievementId:LAST_STANDARD.id,name:LAST_STANDARD.name,
      description:'The last standard upon the field: the only victor of a free-for-all Battle.',tab:'High Distinctions',scope:'LIFETIME',status:'ACTIVE',rank:rises.length,
      configuration,matchId,gameId,earnedAtMs,battles,rises:rises.map(({rank,name,matchId,eventId,earnedAtMs})=>({rank,name,matchId,eventId,earnedAtMs}))}]:[]];
  }));
}

/** Which Matches are one player's own, for the complete history read (behind AOF_PARTICIPANT_HISTORY_DISCOVERY,
 * unset by default). Completeness comes from every Match's authoritative `participants` (bounded, projected,
 * paginated), never from the `participantIds` index. Only own Matches are then read, so the caller's change token
 * binds their data alone. Above the bound the read is explicitly unavailable, never truncated.
 *
 * An indexed query is deliberately absent: it can silently omit a Match whose roster was edited outside the
 * application writers, and needs independently proven synchronous coverage first. */
import {HttpsError} from 'firebase-functions/v2/https';

/** Provisional: a bound on the whole League, not a lifetime scalability answer. */
export const DISCOVERY_SCAN_MAX=1000;
const PAGE=200;
export type DiscoveryMode='complete-scan';
export const discoveryMode=(env:NodeJS.ProcessEnv):DiscoveryMode|null=>
  env.AOF_PARTICIPANT_HISTORY_DISCOVERY==='complete-scan'?'complete-scan':null;
const owns=(data:any,playerId:string)=>Array.isArray(data?.participants)&&data.participants.some((p:any)=>p?.playerId===playerId);

export async function discoverOwnMatches(database:any,playerId:string,read:(target:any)=>Promise<any>,
  scanMax=DISCOVERY_SCAN_MAX):Promise<any[]>{
  const roster:any[]=[];let after:any=null;
  for(;;){
    let page=database.collection('matches').select('participants').orderBy('__name__').limit(PAGE);
    if(after)page=page.startAfter(after);
    const rows=(await read(page)).docs;
    for(const row of rows){
      if(after&&row.id<=after.id)throw new HttpsError('aborted','Private history changed during the read. Refresh your history.');
      roster.push(row);
      if(roster.length>scanMax)throw new HttpsError('resource-exhausted','Private history cannot be read completely yet.');
      after=row;
    }
    if(rows.length<PAGE)break;
  }
  const docs=await Promise.all(roster.filter(row=>owns(row.data(),playerId)).map(row=>read(database.collection('matches').doc(row.id))));
  if(docs.some(row=>!row.exists||!owns(row.data(),playerId)))
    throw new HttpsError('aborted','Private history changed during the read. Refresh your history.');
  return docs;
}

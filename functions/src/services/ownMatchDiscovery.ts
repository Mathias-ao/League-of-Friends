/** Which Matches are one player's own, for the complete history read (behind AOF_PARTICIPANT_HISTORY_DISCOVERY,
 * unset by default). Completeness is never taken from the index on trust:
 *  - 'complete-scan' reads every Match's authoritative `participants` (bounded, projected). No index, no coverage.
 *  - 'indexed' queries `participantIds` only while the synchronous fence holds, otherwise falls back to the scan.
 * Above the scan bound, a read without a holding fence is explicitly unavailable, never truncated.
 *
 * The fence: coverage is current (no drift marker), and the live Match count equals the certified count plus the
 * Matches that upgraded writers created since, so a Match created or deleted outside those writers is seen in the
 * same read. NOT seen synchronously: an in-place roster edit of an existing Match made outside the application
 * writers; only the delayed drift trigger sees that. Such edits must revoke coverage first. */
import {FieldValue} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {classifyParticipantIndex} from '../domain/matchParticipants.js';
import {COVERAGE_PATH,DRIFT_PATHS,FENCE_PATH,coverageCurrent} from './participantIndexCoverage.js';

export const DISCOVERY_SCAN_MAX=1000;
const PAGE=200;
export type DiscoveryMode='complete-scan'|'indexed';
/** Only the complete scan can be configured. 'indexed' is not authorized (it can miss an out-of-band roster edit)
 * and stays reachable from tests alone until coverage is proven synchronous, bypass writes included. */
export const discoveryMode=(env:NodeJS.ProcessEnv):DiscoveryMode|null=>
  env.AOF_PARTICIPANT_HISTORY_DISCOVERY==='complete-scan'?'complete-scan':null;
const ref=(database:any,path:string)=>{const [collection,document]=path.split('/');return database.collection(collection).doc(document);};

/** For every writer that creates Matches: counted in the same transaction as the create. */
export function countCreatedMatches(database:any,tx:any,count:number){
  if(count>0)tx.set(ref(database,FENCE_PATH),{created:FieldValue.increment(count)},{merge:true});
}

export async function indexFenceHolds(database:any,read:(target:any)=>Promise<any>){
  const [coverage,fence,...drifts]=await Promise.all([COVERAGE_PATH,FENCE_PATH,...DRIFT_PATHS].map(path=>read(ref(database,path))));
  const record=coverage.data(),created=fence.data()?.created??0;
  if(!coverageCurrent(record,drifts.map(row=>row.data())))return false;
  if(!Number.isSafeInteger(record.matchCount)||!Number.isSafeInteger(record.createdAtScan)||!Number.isSafeInteger(created)||created<record.createdAtScan)return false;
  const live=(await read(database.collection('matches').count())).data().count;
  return live===record.matchCount+(created-record.createdAtScan);
}

async function pages(query:any,read:(target:any)=>Promise<any>,limit:number){
  const docs:any[]=[];let after:any=null;
  for(;;){
    let page=query.orderBy('__name__').limit(PAGE);
    if(after)page=page.startAfter(after);
    const rows=(await read(page)).docs;
    for(const row of rows){
      if(after&&row.id<=after.id)throw new HttpsError('aborted','Private history changed during the read. Refresh your history.');
      docs.push(row);
      if(docs.length>limit)throw new HttpsError('resource-exhausted','Private history cannot be read completely yet.');
      after=row;
    }
    if(rows.length<PAGE)return docs;
  }
}
const owns=(data:any,playerId:string)=>Array.isArray(data?.participants)&&data.participants.some((p:any)=>p?.playerId===playerId);

export async function discoverOwnMatches(database:any,playerId:string,mode:DiscoveryMode,read:(target:any)=>Promise<any>,
  scanMax=DISCOVERY_SCAN_MAX):Promise<{docs:any[];source:'INDEX'|'COMPLETE_SCAN'}>{
  if(mode==='indexed'&&await indexFenceHolds(database,read)){
    const docs=await pages(database.collection('matches').where('participantIds','array-contains',playerId),read,scanMax);
    // Any returned Match whose index disagrees with its roster disproves coverage: distrust the whole index.
    if(docs.every(row=>classifyParticipantIndex(row.data())==='CORRECT'&&owns(row.data(),playerId)))return {docs,source:'INDEX'};
  }
  const roster=await pages(database.collection('matches').select('participants'),read,scanMax);
  const docs=await Promise.all(roster.filter(row=>owns(row.data(),playerId)).map(row=>read(database.collection('matches').doc(row.id))));
  if(docs.some(row=>!row.exists||!owns(row.data(),playerId)))
    throw new HttpsError('aborted','Private history changed during the read. Refresh your history.');
  return {docs,source:'COMPLETE_SCAN'};
}

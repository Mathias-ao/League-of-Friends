/** The versioned coverage authority for the Match `participantIds` index. A coverage record says "a complete scan
 * found every Match correct, starting at scanStartedAtMs"; a separate drift marker (written by a trigger whenever
 * a Match is written without a correct index) revokes it. A reader may use the indexed query only while
 * `coverageCurrent` holds. This is fail-closed but not instantaneous: between a rogue write and its trigger there
 * is a short window, which the cutover reader must close by also verifying what it reads. */
import {HttpsError} from 'firebase-functions/v2/https';
import {classifyParticipantIndex} from '../domain/matchParticipants.js';

export const COVERAGE_VERSION='AOF_MATCH_PARTICIPANT_INDEX_COVERAGE_V1' as const;
export const COVERAGE_PATH='matchIndexCoverage/current';
/** Matches created by upgraded writers, counted in their own transactions. */
export const FENCE_PATH='matchIndexCoverage/fence';
export const DRIFT_SHARDS=8;
const shard=(n:number)=>'matchIndexCoverage/drift-'+n;
export const DRIFT_PATHS=Array.from({length:DRIFT_SHARDS},(_,n)=>shard(n));
export const driftPath=(matchId:string)=>shard([...matchId].reduce((sum,c)=>(sum*31+c.charCodeAt(0))>>>0,0)%DRIFT_SHARDS);
export const COVERAGE_MAX_MATCHES=5000;
export const COVERAGE_CONFIRMATION='RECORD_MATCH_INDEX_COVERAGE';
/** Clock-skew margin between the scanning function and the drift trigger. */
export const DRIFT_MARGIN_MS=5000;

export interface CoverageRecord{version:string;status:'COMPLETE';revision:number;matchCount:number;createdAtScan:number;scanStartedAtMs:number;verifiedAtMs:number}
export interface DriftMarker{lastDriftAtMs:number;matchId:string;state:string}

const ref=(database:any,path:string)=>{const [collection,document]=path.split('/');return database.collection(collection).doc(document);};

/** Pure: is this coverage still a valid proof, given the drift marker? */
export function coverageCurrent(coverage:Partial<CoverageRecord>|null|undefined,
  drift:Partial<DriftMarker>|null|undefined|ReadonlyArray<Partial<DriftMarker>|null|undefined>){
  if(!coverage||coverage.version!==COVERAGE_VERSION||coverage.status!=='COMPLETE'||!Number.isSafeInteger(coverage.scanStartedAtMs))return false;
  for(const marker of (Array.isArray(drift)?drift:[drift]) as Array<Partial<DriftMarker>|null|undefined>){
    if(!marker)continue;
    // A marker whose time cannot be read revokes rather than being ignored.
    if(!Number.isFinite(marker.lastDriftAtMs)||(marker.lastDriftAtMs as number)>=(coverage.scanStartedAtMs as number)-DRIFT_MARGIN_MS)return false;
  }
  return true;
}
/** Trigger decision: a Match written without a correct index revokes coverage. Deletions do not. */
export function driftOf(after:any|null|undefined){
  if(!after)return null;
  const state=classifyParticipantIndex(after);
  return state==='CORRECT'?null:state;
}

export async function recordMatchIndexCoverage(database:any,env:NodeJS.ProcessEnv,request:unknown,
  hooks:{now?:()=>number;audit?:(tx:any,summary:Record<string,unknown>)=>void;afterScan?:()=>Promise<void>}={}){
  if(env.AOF_PARTICIPANT_INDEX_BACKFILL!=='v1')throw new HttpsError('failed-precondition','The participant index tooling is not available.');
  const body=request&&typeof request==='object'?request as Record<string,unknown>:{};
  if(Object.keys(body).some(key=>key!=='confirm')||body.confirm!==COVERAGE_CONFIRMATION)
    throw new HttpsError('failed-precondition','Recording coverage needs the exact confirmation.');
  const now=hooks.now??Date.now,scanStartedAtMs=now();
  const createdAtScan=(await ref(database,FENCE_PATH).get()).data()?.created??0;
  const counts:Record<string,number>={};let scanned=0,after:any=null;const offenders:string[]=[];
  for(;;){
    let query=database.collection('matches').orderBy('__name__').limit(200);
    if(after)query=query.startAfter(after);
    const page=await query.get();
    for(const doc of page.docs){
      scanned++;
      if(scanned>COVERAGE_MAX_MATCHES)throw new HttpsError('resource-exhausted','Too many Matches to certify in one pass.');
      const state=classifyParticipantIndex(doc.data());
      counts[state]=(counts[state]??0)+1;
      if(state!=='CORRECT'&&offenders.length<10)offenders.push(doc.id);
    }
    if(page.docs.length<200)break;
    after=page.docs.at(-1);
  }
  await hooks.afterScan?.();
  if(scanned===0||Object.keys(counts).some(state=>state!=='CORRECT'))
    return {version:COVERAGE_VERSION,recorded:false,reason:scanned===0?'NO_MATCHES':'NOT_COMPLETE',scanned,counts,offenders};
  return database.runTransaction(async(tx:any)=>{
    const [coverageRow,fenceRow,...driftRows]=await Promise.all([COVERAGE_PATH,FENCE_PATH,...DRIFT_PATHS].map(path=>tx.get(ref(database,path))));
    // Creations or removals during the scan leave its count unprovable; certify only a still scan.
    const live=(await tx.get(database.collection('matches').count())).data().count;
    if((fenceRow.data()?.created??0)!==createdAtScan||live!==scanned)
      return {version:COVERAGE_VERSION,recorded:false,reason:'CHANGED_DURING_SCAN',scanned,counts,offenders};
    // A write that bypassed the index after the scan began makes this scan stale; refuse rather than certify.
    if(!coverageCurrent({version:COVERAGE_VERSION,status:'COMPLETE',scanStartedAtMs},driftRows.map((row:any)=>row.data())))
      return {version:COVERAGE_VERSION,recorded:false,reason:'DRIFT_DURING_SCAN',scanned,counts,offenders};
    const revision=(coverageRow.data()?.revision??0)+1;
    const record:CoverageRecord={version:COVERAGE_VERSION,status:'COMPLETE',revision,matchCount:scanned,createdAtScan,scanStartedAtMs,verifiedAtMs:now()};
    tx.set(ref(database,COVERAGE_PATH),record);
    hooks.audit?.(tx,{version:COVERAGE_VERSION,revision,matchCount:scanned});
    return {version:COVERAGE_VERSION,recorded:true,revision,scanned,counts,offenders};
  });
}

/** Read-only coverage audit of the Match `participantIds` index (default off). It measures each Match against its
 * own `participants` and reports counts and bounded examples per page; it writes nothing, repairs nothing and is
 * NOT proof that today's index is complete: a clean pass describes only the documents it read at that time. */
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {classifyParticipantIndex,type ParticipantIndexState} from '../../domain/matchParticipants.js';

export const PARTICIPANT_INDEX_AUDIT_VERSION='AOF_MATCH_PARTICIPANT_INDEX_AUDIT_V1' as const;
export const AUDIT_MAX_PAGE=200;
const EXAMPLES_PER_STATE=10;
const STATES:ParticipantIndexState[]=['CORRECT','MISSING','MALFORMED','DUPLICATE','STALE','NO_PARTICIPANTS'];
const id=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);

export async function auditMatchParticipantIndex(database:any,env:NodeJS.ProcessEnv,request:unknown){
  if(env.AOF_PARTICIPANT_INDEX_AUDIT!=='v1')throw new HttpsError('failed-precondition','The participant index audit is not available.');
  const body=request&&typeof request==='object'?request as Record<string,unknown>:{};
  if(Object.keys(body).some(key=>key!=='after'&&key!=='pageSize'))throw new HttpsError('invalid-argument','Unknown audit option.');
  const pageSize=body.pageSize===undefined?AUDIT_MAX_PAGE:body.pageSize;
  if(!Number.isSafeInteger(pageSize)||(pageSize as number)<1||(pageSize as number)>AUDIT_MAX_PAGE)
    throw new HttpsError('invalid-argument','Page size is out of range.');
  if(body.after!==undefined&&body.after!==null&&!id(body.after))throw new HttpsError('invalid-argument','Invalid cursor.');
  let query=database.collection('matches').orderBy('__name__').limit(pageSize as number);
  if(body.after)query=query.startAfter(database.collection('matches').doc(body.after as string));
  const page=await query.get();
  const counts:Record<string,number>=Object.fromEntries(STATES.map(state=>[state,0]));
  const examples:Record<string,string[]>=Object.fromEntries(STATES.map(state=>[state,[]]));
  for(const doc of page.docs){
    const state=classifyParticipantIndex(doc.data());
    counts[state]++;
    if(state!=='CORRECT'&&examples[state].length<EXAMPLES_PER_STATE)examples[state].push(doc.id);
  }
  const done=page.docs.length<(pageSize as number);
  return {version:PARTICIPANT_INDEX_AUDIT_VERSION,scanned:page.docs.length,counts,examples,
    nextCursor:done?null:page.docs.at(-1)!.id,done,
    // A page is a point-in-time read; completeness needs every writer upgraded and a current fence at cutover.
    proof:'PAGE_SNAPSHOT_ONLY'};
}

export const adminAuditMatchParticipantIndex=onCall({...callableOptions,timeoutSeconds:120},async request=>{
  await requireAdmin(request);
  return auditMatchParticipantIndex(db,process.env,request.data??{});
});

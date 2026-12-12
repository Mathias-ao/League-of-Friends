/** Idempotent backfill of the Match `participantIds` index (default off; dry run unless explicitly applied).
 * Per Match, inside one transaction that re-reads the document, it writes ONLY `participantIds`, derived from that
 * Match's own current `participants`; it never invents or edits a roster, so a concurrent roster correction simply
 * wins and the index is re-derived from it. Matches whose roster cannot be indexed are reported, never guessed. */
import {HttpsError} from 'firebase-functions/v2/https';
import {canonicalParticipantIds,classifyParticipantIndex} from '../domain/matchParticipants.js';

export const BACKFILL_VERSION='AOF_MATCH_PARTICIPANT_INDEX_BACKFILL_V1' as const;
export const BACKFILL_CONFIRMATION='BACKFILL_MATCH_PARTICIPANT_INDEX';
export const BACKFILL_MAX_PAGE=100;
const id=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value);

export interface BackfillHooks{
  /** Isolated test boundary: runs after the page is planned and before each write transaction. */
  beforeWrite?:(matchId:string)=>Promise<void>;
  /** Records the admin audit entry for one write inside that write's own transaction: the write and its audit
   * commit together or not at all, so an interrupted page leaves no unaudited change. */
  audit?:(tx:any,entry:{matchId:string;before:unknown;after:string[]})=>void;
}

export async function backfillMatchParticipantIndex(database:any,env:NodeJS.ProcessEnv,request:unknown,hooks:BackfillHooks={}){
  if(env.AOF_PARTICIPANT_INDEX_BACKFILL!=='v1')throw new HttpsError('failed-precondition','The participant index backfill is not available.');
  const body=request&&typeof request==='object'?request as Record<string,unknown>:{};
  if(Object.keys(body).some(key=>!['apply','confirm','after','pageSize'].includes(key)))throw new HttpsError('invalid-argument','Unknown backfill option.');
  if(body.apply!==undefined&&typeof body.apply!=='boolean')throw new HttpsError('invalid-argument','apply must be true or false.');
  const apply=body.apply===true;
  if(apply&&body.confirm!==BACKFILL_CONFIRMATION)throw new HttpsError('failed-precondition','Applying the backfill needs the exact confirmation.');
  const pageSize=body.pageSize===undefined?BACKFILL_MAX_PAGE:body.pageSize;
  if(!Number.isSafeInteger(pageSize)||(pageSize as number)<1||(pageSize as number)>BACKFILL_MAX_PAGE)throw new HttpsError('invalid-argument','Page size is out of range.');
  if(body.after!==undefined&&body.after!==null&&!id(body.after))throw new HttpsError('invalid-argument','Invalid cursor.');

  let query=database.collection('matches').orderBy('__name__').limit(pageSize as number);
  if(body.after)query=query.startAfter(database.collection('matches').doc(body.after as string));
  const page=await query.get();
  const counts={alreadyCorrect:0,planned:0,written:0,unindexable:0,changedSincePlanned:0};
  const planned:string[]=[],unindexable:string[]=[];
  for(const doc of page.docs){
    const state=classifyParticipantIndex(doc.data());
    if(state==='CORRECT'){counts.alreadyCorrect++;continue;}
    if(state==='NO_PARTICIPANTS'){counts.unindexable++;if(unindexable.length<10)unindexable.push(doc.id);continue;}
    counts.planned++;if(planned.length<10)planned.push(doc.id);
    if(!apply)continue;
    await hooks.beforeWrite?.(doc.id);
    const outcome=await database.runTransaction(async(tx:any)=>{
      const current=(await tx.get(doc.ref)).data();
      if(classifyParticipantIndex(current)==='CORRECT')return 'CORRECT' as const;
      const ids=canonicalParticipantIds(current?.participants);
      if(!ids)return 'UNINDEXABLE' as const;
      tx.update(doc.ref,{participantIds:ids});
      hooks.audit?.(tx,{matchId:doc.id,before:current?.participantIds??null,after:ids});
      return 'WRITTEN' as const;
    });
    if(outcome==='WRITTEN')counts.written++;
    else if(outcome==='CORRECT')counts.changedSincePlanned++;
    else counts.unindexable++;
  }
  const done=page.docs.length<(pageSize as number);
  const nextCursor=done?null:page.docs.at(-1)!.id;
  return {version:BACKFILL_VERSION,mode:apply?'APPLY' as const:'DRY_RUN' as const,scanned:page.docs.length,counts,planned,unindexable,nextCursor,done};
}

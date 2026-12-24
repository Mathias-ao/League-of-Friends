import {isDeepStrictEqual} from 'node:util';
import type {DocumentReference,DocumentSnapshot,Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';

type Data=FirebaseFirestore.DocumentData;
export interface ProjectionRow {ref:DocumentReference;data:Data}
/** Firestore refuses a commit over 10 MiB. Leave room for index entries, the job, the Battle and the audit. */
const MAX_COMMIT_BYTES=6*1024*1024;

const without=(data:Data,times:readonly string[])=>Object.fromEntries(Object.entries(data).filter(([key])=>!times.includes(key)));

/** The writes that turn the stored rows into the rebuilt ones, all inside the caller's transaction. A row that
 * differs only in when it was rebuilt is left alone. Until the commit, and after any failure, the old rows stand.
 * Read everything first: Firestore allows no read after a write. */
export function replaceProjection(stored:readonly DocumentSnapshot[],rebuilt:readonly ProjectionRow[],times:readonly string[]=['rebuiltAt']){
  const before=new Map(stored.filter(row=>row.exists).map(row=>[row.ref.path,row]));
  const wanted=new Set(rebuilt.map(row=>row.ref.path));
  const changed=rebuilt.filter(({ref,data})=>{
    const old=before.get(ref.path)?.data();
    return !old||!isDeepStrictEqual(without(old,times),without(data,times));
  });
  const removed=[...before.values()].filter(row=>!wanted.has(row.ref.path));
  const bytes=changed.reduce((sum,row)=>sum+row.ref.path.length+Buffer.byteLength(JSON.stringify(row.data)),0)+
    removed.reduce((sum,row)=>sum+row.ref.path.length,0);
  if(bytes>MAX_COMMIT_BYTES)throw new HttpsError('failed-precondition','This rebuild is too large for one step. The previous result stays in place.');
  return {writes:changed.length+removed.length,bytes,apply(transaction:Transaction){
    for(const {ref,data} of changed)transaction.set(ref,data);
    for(const row of removed)transaction.delete(row.ref);
  }};
}

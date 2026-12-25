import {randomUUID} from 'node:crypto';
import * as logger from 'firebase-functions/logger';
import {Timestamp,type Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {buildPlayerPage,type OwnPlayerPart,type PlayerPart,type VeiledPlayerPart} from '../pages/playerPage.js';
import {buildSeasonPage,type SeasonPart} from '../pages/seasonPage.js';

/** Stored pages (System Map, step 6). `pages/{kind}_{id}` holds what every member may read, and its `private/{player}`
 * what only that player may read. `veiled/part` holds what everyone may read once the veil on it is lifted; until then no
 * answer opens it. All are server-only copies of one calculation: safe to delete, never an authority.
 *
 * - Pages hold player IDs. Names, ratings, roles, membership and choices are read live, because a right that is taken
 *   away must not wait for a rebuild.
 * - A change marks its pages (`markPages`), and the mark starts `runStoredPage`. A failed build leaves the old page and
 *   its mark, and the five-minute schedule tries again.
 * - A reader calculates live when a page is missing, comes from another release, or has been marked for too long. */
interface Kinds {
  season:{shared:SeasonPart;own:never;veiled:never};
  player:{shared:PlayerPart;own:OwnPlayerPart;veiled:VeiledPlayerPart};
}
type Kind=keyof Kinds;
export interface PageParts<Shared,Own,Veiled>{shared:Shared;private:Record<string,Own>;veiled?:Veiled}
type Parts<K extends Kind>=PageParts<Kinds[K]['shared'],Kinds[K]['own'],Kinds[K]['veiled']>;
/** null: the subject does not exist (any more). */
const builders:{[K in Kind]:(tx:Transaction,id:string)=>Promise<Parts<K>|null>}={
  season:buildSeasonPage,player:buildPlayerPage,
};
export const pageId=(kind:Kind,id:string)=>kind+'_'+id;

/** How long a page may still show its previous content after a change was marked. */
export const MARKED_LIMIT_MS=60_000;
const LEASE_MS=120_000;
/** Firestore allows 1 MiB per document. */
const MAX_PART_BYTES=900_000;

interface StoredPage {
  version:string;payload:string|null;build:string|null;builtAt:Timestamp|null;
  /** The newest change that this page does not contain yet, and since when. */
  mark:string|null;markedAt:Timestamp|null;staleSince:Timestamp|null;
  /** The mark a running build will settle. */
  building:string|null;leaseUntil:Timestamp|null;
}
const pages=()=>db.collection('pages');
const page=(id:string)=>pages().doc(id);
/** Without the deployed source revision, a page could outlive the code that built it, so none is stored. */
const release=()=>/^[0-9a-f]{40}$/.test(process.env.AOF_DEPLOY_GIT_SHA??'')?process.env.AOF_DEPLOY_GIT_SHA!:null;
const waiting=(row:StoredPage)=>!!row.mark&&row.mark!==row.building;

/** Call after the change is committed. Several changes before one build share a mark. */
export async function markPages(ids:Iterable<string>):Promise<void>{
  if(!release())return;
  await Promise.all([...new Set(ids)].map(async id=>{
    const ref=page(id),seen=(await ref.get()).data() as StoredPage|undefined;
    // No page has nothing to correct. A mark no build has taken yet covers this change too, because every build reads after taking it.
    if(!seen||waiting(seen))return;
    await db.runTransaction(async tx=>{
      const row=(await tx.get(ref)).data() as StoredPage|undefined;
      if(!row||waiting(row))return;
      const now=Timestamp.now();
      tx.update(ref,{mark:randomUUID(),markedAt:now,staleSince:row.staleSince??now});
    });
  }));
}

/** Take the build, unless another one is running or nothing is to be done. */
async function claim(id:string,outdated=false):Promise<string|null>{
  return db.runTransaction(async tx=>{
    const ref=page(id),row=(await tx.get(ref)).data() as StoredPage|undefined,now=Timestamp.now();
    if(row?.building&&row.leaseUntil!.toMillis()>now.toMillis())return null;
    if(row?.payload&&row.version===release()&&!row.mark&&!outdated)return null;
    const mark=row?.mark??randomUUID();
    tx.set(ref,{...(row??{version:'',payload:null,build:null,builtAt:null}),mark,markedAt:row?.markedAt??now,staleSince:row?.staleSince??now,
      building:mark,leaseUntil:Timestamp.fromMillis(now.toMillis()+LEASE_MS)} satisfies StoredPage);
    return mark;
  });
}

/** Replace the page in one step. False: something changed after the build had begun, so its mark stays. */
async function store(id:string,mark:string,parts:PageParts<unknown,unknown,unknown>|null):Promise<boolean>{
  const own=[...Object.entries(parts?.private??{}).map(([player,part])=>['private/'+player,JSON.stringify(part)] as const),
    ...(parts?.veiled?[['veiled/part',JSON.stringify(parts.veiled)] as const]:[])];
  const payload=parts&&JSON.stringify(parts.shared);
  if([payload??'',...own.map(([,part])=>part)].some(part=>Buffer.byteLength(part)>MAX_PART_BYTES))throw new Error('A page part is too large to store.');
  return db.runTransaction(async tx=>{
    const ref=page(id),[doc,...old]=await Promise.all([tx.get(ref),tx.get(ref.collection('private')),tx.get(ref.collection('veiled'))]);
    const row=doc.data() as StoredPage|undefined;
    if(row?.building!==mark)return true; // Another build took over after this one ran out of time.
    const settled=row.mark===mark,kept=new Set(own.map(([path])=>path));
    for(const part of old.flatMap(rows=>rows.docs))if(!kept.has(part.ref.parent.id+'/'+part.id))tx.delete(part.ref);
    if(!parts){tx.delete(ref);return true;}
    for(const [path,part] of own){const [kind,id]=path.split('/');tx.set(ref.collection(kind).doc(id),{build:mark,payload:part});}
    tx.set(ref,{version:release()!,payload,build:mark,builtAt:Timestamp.now(),building:null,leaseUntil:null,
      ...(settled?{mark:null,markedAt:null,staleSince:null}:{mark:row.mark,markedAt:row.markedAt,staleSince:row.markedAt})} satisfies StoredPage);
    return settled;
  });
}
async function giveBack(id:string,mark:string){
  await db.runTransaction(async tx=>{
    const ref=page(id),row=(await tx.get(ref)).data() as StoredPage|undefined;
    if(row?.building===mark)tx.update(ref,{building:null,leaseUntil:null});
  });
}

function split(id:string):[Kind,string]|null{
  const at=id.indexOf('_'),kind=id.slice(0,at);
  return Object.hasOwn(builders,kind)?[kind as Kind,id.slice(at+1)]:null;
}
const build=<K extends Kind>(kind:K,id:string)=>
  db.runTransaction(tx=>builders[kind](tx,id),{readOnly:true}) as Promise<Parts<K>|null>;

/** Bring one stored page up to date. `settleMs` lets the other changes of the same result arrive first. */
export async function runStoredPage(id:string,settleMs=0):Promise<void>{
  const subject=split(id);
  if(!release()||!subject)return;
  for(let run=0;run<5;run++){
    const mark=await claim(id);
    if(!mark)return;
    try{
      if(settleMs)await new Promise(done=>setTimeout(done,settleMs));
      if(await store(id,mark,await build(...subject)))return;
    }catch(error){await giveBack(id,mark).catch(()=>{});throw error;}
  }
}

/** The five-minute schedule: pages whose build failed or was cut off, and pages of an earlier release. */
export async function refreshStoredPages(limit=60):Promise<string[]>{
  const version=release();
  if(!version)return [];
  const [marked,older]=await Promise.all([
    pages().where('staleSince','<=',Timestamp.fromMillis(Date.now()-MARKED_LIMIT_MS)).limit(limit).get(),
    pages().where('version','!=',version).limit(limit).get()]);
  const failed:string[]=[];
  for(const id of new Set([...marked.docs,...older.docs].map(row=>row.id)))
    try{await runStoredPage(id);}catch(error){failed.push('Page');console.error('A stored page is not rebuilt yet',id,error);}
  return failed;
}

interface Wanted<Shared> {
  /** This player's own part too. */
  owner?:string;
  /** The veiled part too: only after the caller has seen, live, that the veil is lifted. */
  veiled?:boolean;
  /** Refuses a stored page that no longer fits something read live. */
  current?:(shared:Shared)=>boolean;
}
/** One page: its shared part, and the other parts only when they are asked for. */
export async function readPage<K extends Kind>(kind:K,id:string,{owner,veiled=false,current}:Wanted<Kinds[K]['shared']>={}):
  Promise<{shared:Kinds[K]['shared'];own:Kinds[K]['own']|null;veiled:Kinds[K]['veiled']|null}|null>{
  const answer=(parts:Parts<K>|null)=>
    parts&&{shared:parts.shared,own:owner===undefined?null:parts.private[owner]??null,veiled:veiled?parts.veiled??null:null};
  if(!release())return answer(await build(kind,id));
  const key=pageId(kind,id),ref=page(key);
  // The stored copy only saves time. Losing it must never lose the answer.
  const optional=async<R>(step:string,run:()=>Promise<R>)=>{
    try{return await run();}
    catch(error){logger.warn('Stored page '+step+' failed',{kind,code:(error as {code?:unknown})?.code??null});return null;}
  };
  let outdated=false;
  const stored=await optional('read',async()=>{
    const [doc,...parts]=await Promise.all([ref.get(),owner===undefined?null:ref.collection('private').doc(owner).get(),
      veiled?ref.collection('veiled').doc('part').get():null]);
    const row=doc.data() as StoredPage|undefined;
    if(!row?.payload||row.version!==release()||row.staleSince&&Date.now()-row.staleSince.toMillis()>=MARKED_LIMIT_MS||
      parts.some(part=>part&&part.data()?.build!==row.build))return null;
    const shared=JSON.parse(row.payload) as Kinds[K]['shared'];
    if(current&&!current(shared)){outdated=true;return null;}
    const [own,lifted]=parts.map(part=>part&&JSON.parse(part.data()!.payload));
    return {shared,own:own as Kinds[K]['own']|null,veiled:lifted as Kinds[K]['veiled']|null};
  });
  if(stored)return stored;
  const mark=await optional('claim',()=>claim(key,outdated));
  try{
    const parts=await build(kind,id);
    // A copy that could not be written leaves the build to the trigger and the schedule.
    if(mark&&await optional('write',()=>store(key,mark,parts))===null)await optional('release',()=>giveBack(key,mark));
    return answer(parts);
  }catch(error){
    if(mark)await optional('release',()=>giveBack(key,mark));
    throw error;
  }
}

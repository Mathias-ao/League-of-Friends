import {randomUUID} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import * as logger from 'firebase-functions/logger';
import {Timestamp,type Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {buildPlayerPage,type OwnPlayerPart,type PlayerPart,type VeiledPlayerPart} from '../pages/playerPage.js';
import {buildSeasonPage,type SeasonPart} from '../pages/seasonPage.js';
import {buildBattlePage,buildSeasonStatisticsPage,type StatisticsPart} from '../pages/statisticsPages.js';
import {buildWornPage,WORN_PAGE,type WornPart} from '../pages/wornPage.js';
import {buildEventPage,type EventPart,type OwnEventPart,type VerdictPart} from '../pages/eventPage.js';
import type {GameStatistics} from '../engines/statisticsExperience.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';

/** Stored pages (System Map, step 6). `pages/{kind}_{id}` holds what every member may read, and its `private/{player}`
 * what only that player may read, and `parts/{id}` more of the shared part. `veiled/part` holds what everyone may read
 * once the veil on it is lifted; until then no answer opens it. All are server-only copies of one calculation: safe to delete, never an authority.
 *
 * - Pages hold player IDs. Names, ratings, roles, membership and choices are read live, because a right that is taken
 *   away must not wait for a rebuild.
 * - A change marks its pages (`markPages`), and the mark starts `runStoredPage`. A failed build leaves the old page and
 *   its mark, and the five-minute schedule tries again. The schedule also renews the pages in use from time to time,
 *   for a change whose trigger never came.
 * - A reader calculates live when a page is missing, comes from another release, or has been marked for too long. */
interface Kinds {
  season:{shared:SeasonPart;own:never;veiled:never;part:never};
  player:{shared:PlayerPart;own:OwnPlayerPart;veiled:VeiledPlayerPart;part:never};
  worn:{shared:WornPart;own:never;veiled:WornPart;part:never};
  event:{shared:EventPart;own:OwnEventPart;veiled:VerdictPart;part:never};
  battle:{shared:StatisticsPart;own:never;veiled:never;part:GameStatistics[]};
  /** The statistics of a Season. */
  statistics:{shared:StatisticsPart;own:never;veiled:never;part:GameStatistics[]};
}
type Kind=keyof Kinds;
/** `parts`: more of what every member may read, in documents of their own and compressed because of their size. */
export interface PageParts<Shared,Own,Veiled,Part>{shared:Shared;private:Record<string,Own>;veiled?:Veiled;parts?:Record<string,Part>}
type Parts<K extends Kind>=PageParts<Kinds[K]['shared'],Kinds[K]['own'],Kinds[K]['veiled'],Kinds[K]['part']>;
/** null: the subject does not exist (any more). */
const builders:{[K in Kind]:(tx:Transaction,id:string)=>Promise<Parts<K>|null>}={
  season:buildSeasonPage,player:buildPlayerPage,event:buildEventPage,worn:buildWornPage,battle:buildBattlePage,
  statistics:buildSeasonStatisticsPage,
};
export const pageId=(kind:Kind,id:string)=>kind+'_'+id;

/** How long a page may still show its previous content after a change was marked. */
export const MARKED_LIMIT_MS=60_000;
const LEASE_MS=120_000;
/** The schedule renews a page in use this long after its last build, a few pages at a time. */
const RENEW_MS=6*3_600_000,RENEWED_AT_ONCE=5;
/** While a release arrives, its triggers may start later than its readers. A page first built then is built once more after this time. */
const ARRIVAL_MS=30*60_000;
/** One page in each run of the schedule: the oldest of all others, such as Battles and the Events of past Seasons. */
const ROUND_MS=24*3_600_000;
/** Firestore allows 1 MiB per document. */
const MAX_PART_BYTES=900_000;

interface StoredPage {
  version:string;payload:string|null;build:string|null;builtAt:Timestamp|null;
  /** When this release first built the page. */
  versionSince:Timestamp|null;
  /** Who has a private part. */
  owners:string[];
  parts:string[];
  /** The newest change that this page does not contain yet, and since when. */
  mark:string|null;markedAt:Timestamp|null;staleSince:Timestamp|null;
  /** The mark a running build will settle. */
  building:string|null;leaseUntil:Timestamp|null;
}
const pages=()=>db.collection('pages');
const page=(id:string)=>pages().doc(id);
/** The deployed source revision and the switches that decide what a page contains. Without a revision, a page could outlive
 * the code that built it, so none is stored. */
const release=()=>/^[0-9a-f]{40}$/.test(process.env.AOF_DEPLOY_GIT_SHA??'')?[process.env.AOF_DEPLOY_GIT_SHA,
  process.env.AOF_ACTIVE_NATIVE_PLAYER_READS==='1'?1:0,process.env.AOF_RECKONING_V1==='enabled'?1:0].join('-'):null;
const waiting=(row:StoredPage)=>!!row.mark&&row.mark!==row.building;
/** Whether a write to a page asks for a build: a new mark, or one that a finished build left. A build that failed changes
 * neither, so it never starts itself again and waits for the schedule. */
export const asksForBuild=(before:Partial<StoredPage>|undefined,after:Partial<StoredPage>|undefined)=>
  !!after&&waiting(after as StoredPage)&&(before?.mark!==after.mark||before?.build!==after.build);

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
    tx.set(ref,{...(row??{version:'',payload:null,build:null,builtAt:null,versionSince:null,owners:[],parts:[]}),mark,markedAt:row?.markedAt??now,staleSince:row?.staleSince??now,
      building:mark,leaseUntil:Timestamp.fromMillis(now.toMillis()+LEASE_MS)} satisfies StoredPage);
    return mark;
  });
}

/** Replace the page in one step. False: something changed after the build had begun, so its mark stays. */
async function store(id:string,mark:string,parts:PageParts<unknown,unknown,unknown,unknown>|null):Promise<boolean>{
  const own=[...Object.entries(parts?.private??{}).map(([player,part])=>['private/'+player,JSON.stringify(part)] as const),
    ...(parts?.veiled?[['veiled/part',JSON.stringify(parts.veiled)] as const]:[]),
    ...Object.entries(parts?.parts??{}).map(([id,part])=>['parts/'+id,gzipSync(JSON.stringify(part))] as const)];
  const payload=parts&&JSON.stringify(parts.shared);
  if([payload??'',...own.map(([,part])=>part)].some(part=>Buffer.byteLength(part)>MAX_PART_BYTES))throw new Error('A page part is too large to store.');
  return db.runTransaction(async tx=>{
    const ref=page(id),[doc,...old]=await Promise.all([tx.get(ref),tx.get(ref.collection('private')),tx.get(ref.collection('veiled')),tx.get(ref.collection('parts'))]);
    const row=doc.data() as StoredPage|undefined;
    if(row?.building!==mark)return true; // Another build took over after this one ran out of time.
    const settled=row.mark===mark,kept=new Set(own.map(([path])=>path));
    for(const part of old.flatMap(rows=>rows.docs))if(!kept.has(part.ref.parent.id+'/'+part.id))tx.delete(part.ref);
    if(!parts){tx.delete(ref);return true;}
    for(const [path,part] of own){const [kind,id]=path.split('/');tx.set(ref.collection(kind).doc(id),{build:mark,payload:part});}
    const now=Timestamp.now();
    tx.set(ref,{version:release()!,payload,build:mark,builtAt:now,owners:Object.keys(parts.private),parts:Object.keys(parts.parts??{}),versionSince:row.version===release()&&row.versionSince||now,building:null,leaseUntil:null,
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

/** Bring one stored page up to date. `settleMs` lets the other changes of the same result arrive first, `renew` builds
 * without a mark. */
export async function runStoredPage(id:string,settleMs=0,renew=false):Promise<void>{
  const subject=split(id);
  if(!release()||!subject)return;
  for(let run=0;run<5;run++){
    const mark=await claim(id,renew&&run===0);
    if(!mark)return;
    try{
      if(settleMs)await new Promise(done=>setTimeout(done,settleMs));
      if(await store(id,mark,await build(...subject)))return;
    }catch(error){await giveBack(id,mark).catch(()=>{});throw error;}
  }
}

/** What the schedule builds again although nothing marked it. First the pages that were built only while the release arrived,
 * then those players open now, the running Season before its Events, and in the end the oldest of all. */
async function pagesToRenew():Promise<string[]>{
  const [league,players]=await Promise.all([db.collection(collections.leagueState).doc(leagueStateDocumentId).get(),
    db.collection(collections.players).select('membershipStatus').get()]);
  const seasonId=league.data()?.activeSeasonId,season=typeof seasonId==='string'&&seasonId?pageId('season',seasonId):null;
  const events=season?await db.collection(collections.events).where('seasonId','==',seasonId).select().get():null;
  const used=[pageId('worn',WORN_PAGE),...(season?[season,pageId('statistics',seasonId)]:[]),...(events?.docs??[]).map(row=>pageId('event',row.id)),...players.docs.filter(row=>row.data().membershipStatus!=='SUSPENDED').map(row=>pageId('player',row.id))];
  const now=Date.now(),ago=(ms:number)=>Timestamp.fromMillis(now-ms),fields=['version','builtAt','versionSince','mark'] as const;
  type Row=Pick<StoredPage,typeof fields[number]>;
  const [inUse,arrived,oldest]=await Promise.all([used.length?db.getAll(...used.map(page),{fieldMask:[...fields]}):[],
    pages().where('versionSince','<=',ago(ARRIVAL_MS)).where('versionSince','>=',ago(6*ARRIVAL_MS)).select(...fields).limit(300).get().then(rows=>rows.docs),
    pages().where('builtAt','<=',ago(ROUND_MS)).orderBy('builtAt').select(...fields).limit(20).get().then(rows=>rows.docs)]);
  const due=(rows:readonly FirebaseFirestore.DocumentSnapshot[],when:(built:number,row:Row)=>boolean)=>rows.flatMap(doc=>{
    const row=doc.data() as Row|undefined;
    // Without a page nobody opened it. A mark or another version has its own turn.
    return row?.builtAt&&!row.mark&&row.version===release()&&when(row.builtAt.toMillis(),row)?[{id:doc.id,built:row.builtAt.toMillis()}]:[];
  }).sort((a,b)=>Number(b.id===season)-Number(a.id===season)||a.built-b.built).map(row=>row.id);
  const first=[...due(arrived,(built,row)=>built<row.versionSince!.toMillis()+ARRIVAL_MS),...due(inUse,built=>now-built>=RENEW_MS)];
  return [...new Set([...[...new Set(first)].slice(0,RENEWED_AT_ONCE),
    // Several are read, so that one that cannot be built never holds up the others.
    ...oldest.flatMap(row=>due([row],()=>true)).slice(0,1)])];
}

/** The five-minute schedule: pages whose build failed or was cut off, pages of an earlier release, and a few to renew. */
export async function refreshStoredPages(limit=60):Promise<string[]>{
  const version=release();
  if(!version)return [];
  const [marked,older]=await Promise.all([
    pages().where('staleSince','<=',Timestamp.fromMillis(Date.now()-MARKED_LIMIT_MS)).limit(limit).get(),
    pages().where('version','!=',version).limit(limit).get()]);
  const failed:string[]=[];
  for(const id of new Set([...marked.docs,...older.docs].map(row=>row.id)))
    try{await runStoredPage(id);}catch(error){failed.push('Page');console.error('A stored page is not rebuilt yet',id,error);}
  for(const id of await pagesToRenew())
    try{await runStoredPage(id,0,true);}catch(error){failed.push('Page');console.error('A stored page is not renewed yet',id,error);}
  return failed;
}

interface Wanted<Shared> {
  /** This player's own part too. */
  owner?:string;
  /** The veiled part too: only after the caller has seen, live, that the veil is lifted. */
  veiled?:boolean;
  /** Every one of its `parts` too. */
  parts?:boolean;
  /** Refuses a stored page that no longer fits something read live. */
  current?:(shared:Shared)=>boolean;
}
/** One page: its shared part, and the other parts only when they are asked for. */
export async function readPage<K extends Kind>(kind:K,id:string,{owner,veiled=false,parts:wantsParts=false,current}:Wanted<Kinds[K]['shared']>={}):
  Promise<{shared:Kinds[K]['shared'];own:Kinds[K]['own']|null;veiled:Kinds[K]['veiled']|null;parts:Record<string,Kinds[K]['part']>}|null>{
  const answer=(parts:Parts<K>|null)=>
    parts&&{shared:parts.shared,own:owner===undefined?null:parts.private[owner]??null,veiled:veiled?parts.veiled??null:null,parts:wantsParts?parts.parts??{}:{}};
  if(!release())return answer(await build(kind,id));
  const key=pageId(kind,id),ref=page(key);
  // The stored copy only saves time. Losing it must never lose the answer.
  const optional=async<R>(step:string,run:()=>Promise<R>)=>{
    try{return await run();}
    catch(error){logger.warn('Stored page '+step+' failed',{kind,code:(error as {code?:unknown})?.code??null});return null;}
  };
  let outdated=false;
  const stored=await optional('read',async()=>{
    const [doc,more,...parts]=await Promise.all([ref.get(),wantsParts?ref.collection('parts').get():null,
      owner===undefined?null:ref.collection('private').doc(owner).get(),veiled?ref.collection('veiled').doc('part').get():null]);
    const row=doc.data() as StoredPage|undefined;
    if(!row?.payload||row.version!==release()||row.staleSince&&Date.now()-row.staleSince.toMillis()>=MARKED_LIMIT_MS)return null;
    // Parts of another build: read during its write, or damaged. Building once more settles both.
    if(parts.some((part,i)=>part&&part.data()?.build!==row.build&&(i>0||row.owners?.includes(owner!)!==false))||
      more&&(more.size!==row.parts?.length||more.docs.some(part=>part.data().build!==row.build))){outdated=true;return null;}
    const shared=JSON.parse(row.payload) as Kinds[K]['shared'];
    if(current&&!current(shared)){outdated=true;return null;}
    // Not everyone has a private part, such as an Event's onlooker.
    const [own,lifted]=parts.map(part=>part?.data()?.build===row.build?JSON.parse(part!.data()!.payload):null);
    return {shared,own:own as Kinds[K]['own']|null,veiled:lifted as Kinds[K]['veiled']|null,
      parts:Object.fromEntries((more?.docs??[]).map(part=>[part.id,JSON.parse(gunzipSync(part.data().payload).toString('utf8')) as Kinds[K]['part']]))};
  });
  if(stored)return stored;
  const mark=await optional('claim',()=>claim(key,outdated));
  try{
    const parts=await build(kind,id);
    // A copy that could not be written leaves the build to the schedule.
    if(mark&&await optional('write',()=>store(key,mark,parts))===null)await optional('release',()=>giveBack(key,mark));
    return answer(parts);
  }catch(error){
    if(mark)await optional('release',()=>giveBack(key,mark));
    throw error;
  }
}

import {gzipSync,gunzipSync} from 'node:zlib';
import {isDeepStrictEqual} from 'node:util';
import {CollectionReference} from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import {bindingDigest,digest} from '../engines/nativeRecordingIntegration.js';
import {discoveryMode,DISCOVERY_SCAN_MAX} from './ownMatchDiscovery.js';

type Kind='history'|'living'|'social';
type Context={db:any;actor:{playerId:string;authUid:string};env:NodeJS.ProcessEnv;request:Record<string,never>};
type Revision=[path:string,seconds:number|null,nanoseconds:number|null];
type SetKey={path:string;where:[field:string,value:string]|null};
type Stamp={scope:string;matches:Revision[];sets:(SetKey&{rows:Revision[]})[];documents:Revision[]};
const VERSION='AOF_FINISHED_PROFILE_2',MAX_BYTES=4*1024*1024;
const revision=(doc:any):Revision=>[doc.ref.path,doc.updateTime?.seconds??null,doc.updateTime?.nanoseconds??null];
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

const completeSets=new WeakMap<object,SetKey&{limit:number}>();
/** Every member of one collection, or every member with one field value. The result is complete only below the
 * limit. Queries built any other way still work, but keep the profile that used them from being stored. */
export function completeSet(collection:any,limit:number,where:SetKey['where']=null){
  const query:FirebaseFirestore.Query=(where?collection.where(where[0],'==',where[1]):collection.orderBy('__name__')).limit(limit);
  completeSets.set(query,{path:collection.path,where,limit});
  return query;
}

/** Another player's Battle counts only as present: this history never uses its contents. */
const matchRows=(docs:any[],playerId:string,ownOnly:boolean):Revision[]=>docs.flatMap(doc=>
  doc.data()?.participants?.some((p:any)=>p?.playerId===playerId)?[revision(doc)]:
    ownOnly?[]:[[doc.ref.path,null,null] as Revision]);

/** Records what the read's own final transaction depended on, not a second, potentially newer set. */
export class ProfileFence {
  private readonly documents=new Map<string,Revision>();
  private readonly sets=new Map<string,SetKey&{rows:Revision[]}>();
  private matches:Revision[]|null=null;
  private complete=true;

  capture(tx:any){
    this.documents.clear();this.sets.clear();this.matches=null;this.complete=true;
    const documents=new Map<string,Promise<any>>();
    const readSet=async(ref:any)=>{
      const key=ref instanceof CollectionReference?{path:ref.path,where:null,limit:Infinity}:completeSets.get(ref);
      const result=await tx.get(ref);
      if(key&&result.docs.length<key.limit)
        this.sets.set(JSON.stringify([key.path,key.where]),{path:key.path,where:key.where,rows:result.docs.map(revision)});
      else this.complete=false;
      return result;
    };
    const readDocument=async(ref:any)=>{
      const result=await tx.get(ref);
      this.documents.set(ref.path,revision(result));
      return result;
    };
    return {get:(ref:any)=>{
      if(completeSets.has(ref)||ref instanceof CollectionReference||!ref.path)return readSet(ref);
      let pending=documents.get(ref.path);
      if(!pending){pending=readDocument(ref);documents.set(ref.path,pending);}
      return pending;
    }};
  }
  league(docs:any[],{actor,env}:Context){this.matches=matchRows(docs,actor.playerId,!!discoveryMode(env));}
  /** Part of the answer came from something that cannot be checked again. */
  incomplete(){this.complete=false;}

  stamp(scope:string,{playerId,authUid}:Context['actor']):Stamp|null{
    if(!this.complete||!this.matches||!this.documents.has('authLinks/'+authUid)||!this.documents.has('players/'+playerId))return null;
    const sets=[...this.sets.values()];
    const listed=new Set([this.matches,...sets.map(set=>set.rows)].flat().filter(row=>row[1]!==null).map(row=>JSON.stringify(row)));
    return {scope,matches:this.matches,sets,documents:[...this.documents.values()].filter(row=>!listed.has(JSON.stringify(row)))};
  }
}

/** Everything the stored answer depended on is still exactly as it was. Lists detect insertions and removals,
 * and an absent document must still be absent. */
async function current(tx:any,{db,actor,env}:Context,stamp:Stamp){
  const ownOnly=!!discoveryMode(env),limit=ownOnly?DISCOVERY_SCAN_MAX:256;
  const page=await tx.get(db.collection('matches').select('participants').orderBy('__name__').limit(limit+1));
  if(page.size>limit||!same(matchRows(page.docs,actor.playerId,ownOnly),stamp.matches))return false;
  for(let i=0;i<stamp.sets.length;i+=16){
    const checked=await Promise.all(stamp.sets.slice(i,i+16).map(async({path,where,rows})=>{
      const collection=db.collection(path),members=where?collection.where(where[0],'==',where[1]):collection.orderBy('__name__');
      return same((await tx.get(members.select().limit(rows.length+1))).docs.map(revision),rows);
    }));
    if(checked.includes(false))return false;
  }
  for(let i=0;i<stamp.documents.length;i+=100){
    const expected=stamp.documents.slice(i,i+100);
    const docs=await tx.getAll(...expected.map(([path])=>db.doc(path)),{fieldMask:['revision']});
    if(!same(docs.map(revision),expected))return false;
  }
  return true;
}

/** Everything outside Firestore that decides an answer. Every Function of one release shares these values. */
function profileScope({actor,env}:Context,kind:Kind){
  return bindingDigest([VERSION,kind,actor.playerId,actor.authUid,env.GCLOUD_PROJECT,env.GOOGLE_CLOUD_PROJECT,
    env.FUNCTION_REGION,env.FUNCTIONS_EMULATOR,env.REPLAY_BUCKET,env.REPLAY_WORKER_URL,
    env.FIRESTORE_EMULATOR_HOST,env.FIREBASE_AUTH_EMULATOR_HOST,env.FIREBASE_STORAGE_EMULATOR_HOST,env.STORAGE_EMULATOR_HOST,
    // Includes the processor revision, the deployed source revision and every activation setting.
    Object.fromEntries(Object.entries(env).filter(([name])=>name.startsWith('AOF_')))]);
}

/** One server-only document per player with a separate payload for each private projection. It is a copy of an
 * answer, never an authority: callers keep their own access, veil and disclosure checks around it. */
export async function finishedProfile<T extends {ownerPlayerId:string}>(input:Context,kind:Kind,
  build:(fence?:ProfileFence)=>Promise<T>):Promise<T>{
  const {db,env,actor}=input;
  // Without the deployed source revision, a stored answer could outlive the code that produced it.
  if(!/^[0-9a-f]{40}$/.test(env.AOF_DEPLOY_GIT_SHA??'')||!input.request||typeof input.request!=='object'||
     Array.isArray(input.request)||Object.keys(input.request).length)return build();
  const ref=db.collection('finishedProfiles').doc(actor.playerId),scope=profileScope(input,kind);
  // The stored copy only saves time. Losing it must never lose the answer, and the log names no player.
  const optional=async<R>(step:string,run:()=>Promise<R>)=>{
    try{return await run();}
    catch(error){logger.warn('Stored profile '+step+' failed',{projection:kind,code:(error as {code?:unknown})?.code??null});return null;}
  };
  const stored=await optional('read',()=>db.runTransaction(async(tx:any)=>{
    const row=(await tx.get(ref)).data()?.[kind];
    if(!Buffer.isBuffer(row?.payload)||digest(row.payload)!==row.sha256)return null;
    const entry:{stamp:Stamp;response:T}=JSON.parse(gunzipSync(row.payload,{maxOutputLength:MAX_BYTES}).toString('utf8'));
    return entry.stamp.scope===scope&&entry.response.ownerPlayerId===actor.playerId&&
      await current(tx,input,entry.stamp)?entry.response:null;
  },{readOnly:true}));
  if(stored)return stored as T;

  const fence=new ProfileFence(),response=await build(fence),stamp=fence.stamp(scope,actor);
  if(!stamp||response.ownerPlayerId!==actor.playerId)return response;
  await optional('write',async()=>{
    const bytes=Buffer.from(JSON.stringify({stamp,response}));
    // An answer that JSON would change is computed every time rather than served differently.
    if(!isDeepStrictEqual(JSON.parse(bytes.toString('utf8')).response,response))
      throw Object.assign(new Error('Profile does not survive storage'),{code:'not-exact'});
    const payload=bytes.length<=MAX_BYTES?gzipSync(bytes):null;
    // Three payloads share Firestore's 1 MiB document limit. Never shorten a career to fit.
    if(!payload||payload.length>320_000)throw Object.assign(new Error('Profile too large to store'),{code:'too-large'});
    await ref.set({[kind]:{sha256:digest(payload),payload}},{merge:true});
  });
  return response;
}

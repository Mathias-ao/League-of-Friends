import {gzipSync,gunzipSync} from 'node:zlib';
import {bindingDigest,digest} from '../engines/nativeRecordingIntegration.js';
import {discoveryMode,DISCOVERY_SCAN_MAX} from './ownMatchDiscovery.js';

type Kind='history'|'living'|'social';
type Context={db:any;actor:{playerId:string;authUid:string};env:NodeJS.ProcessEnv;request:Record<string,never>};
type Revision=[string,number|null,number|null];
type Stamp={scope:string;matches:Revision[];games:[string,Revision[]][];documents:Revision[]};
export const profileRevision=(doc:any):Revision=>[doc.ref.path,doc.updateTime?.seconds??null,doc.updateTime?.nanoseconds??null];
const same=(a:Revision[],b:Revision[])=>JSON.stringify(a)===JSON.stringify(b);
const version='AOF_FINISHED_PROFILE_1';

// Capture the actual final transaction, not a second, potentially newer set of
// dependencies. A new query without an explicit membership check disables reuse.
export class ProfileFence {
  readonly documents=new Map<string,Revision>();
  readonly games=new Map<string,Revision[]>();
  matches:Revision[]=[];
  complete=true;

  capture(tx:any){
    this.documents.clear();this.games.clear();this.complete=true;
    const reads=new Map<string,Promise<any>>();
    return {set:tx.set.bind(tx),get:async(ref:any)=>{
      if(!ref.path){this.complete=false;return tx.get(ref);}
      let pending=reads.get(ref.path);
      if(!pending){pending=tx.get(ref);reads.set(ref.path,pending!);}
      const doc=await pending;
      if(doc.docs){this.complete=false;return doc;}
      this.documents.set(ref.path,profileRevision(doc));
      return doc;
    }};
  }

  stamp(scope:string):Stamp{
    const sets=new Set([...this.matches,...[...this.games.values()].flat()].map(row=>row[0]));
    return {scope,matches:this.matches,games:[...this.games],
      documents:[...this.documents.values()].filter(row=>!sets.has(row[0]))};
  }
}

// Queries detect insertions and removals, including out-of-band edits. For the
// remaining dependencies a projected batch needs only existence and updateTime.
async function current(tx:any,input:Context,stamp:Stamp){
  const {db,actor,env}=input;
  const scoped=discoveryMode(env);
  const page=await tx.get(db.collection('matches').select('participants').orderBy('__name__')
    .limit(scoped?DISCOVERY_SCAN_MAX+1:257));
  if(scoped&&page.size>DISCOVERY_SCAN_MAX)return false;
  const matches=scoped?page.docs.filter((d:any)=>d.data()?.participants?.some((p:any)=>p.playerId===actor.playerId)):page.docs;
  if(!same(matches.map(profileRevision),stamp.matches))return false;
  for(let i=0;i<stamp.games.length;i+=16){
    const checked=await Promise.all(stamp.games.slice(i,i+16).map(async ([path,expected])=>{
      const rows=await tx.get(db.collection(path).select('gameNumber').orderBy('__name__').limit(expected.length+1));
      return same(rows.docs.map(profileRevision),expected);
    }));
    if(checked.includes(false))return false;
  }
  for(let i=0;i<stamp.documents.length;i+=100){
    const expected=stamp.documents.slice(i,i+100);
    const docs=await tx.getAll(...expected.map(([path])=>db.doc(path)),{fieldMask:['revision']});
    if(!same(docs.map(profileRevision),expected))return false;
  }
  return true;
}

/** One server-only document per player, separate payloads for each private
 * projection. The caller still enforces the existing revelation boundary. */
export async function finishedProfile<T extends {ownerPlayerId:string}>(input:Context,kind:Kind,
  build:(fence?:ProfileFence)=>Promise<T>):Promise<T>{
  const {db,env,actor}=input;
  if(!db.getAll||!input.request||typeof input.request!=='object'||Array.isArray(input.request)||
     Object.keys(input.request).length)return build();
  const ref=db.collection('finishedProfiles').doc(actor.playerId);
  const scope=bindingDigest([version,kind,actor.playerId,actor.authUid,env.GCLOUD_PROJECT,env.GOOGLE_CLOUD_PROJECT,
    env.FUNCTION_REGION,env.FUNCTIONS_EMULATOR,env.K_REVISION,env.REPLAY_BUCKET,env.REPLAY_WORKER_URL,
    env.FIRESTORE_EMULATOR_HOST,env.FIREBASE_AUTH_EMULATOR_HOST,env.FIREBASE_STORAGE_EMULATOR_HOST,env.STORAGE_EMULATOR_HOST,
    Object.fromEntries(Object.entries(env).filter(([name])=>name.startsWith('AOF_')))]);
  const hit=await db.runTransaction(async(tx:any)=>{
    const row=(await tx.get(ref)).data()?.[kind];
    if(!Buffer.isBuffer(row?.payload)||digest(row.payload)!==row.sha256)return null;
    let entry:{stamp:Stamp;response:T};
    try{entry=JSON.parse(gunzipSync(row.payload,{maxOutputLength:4*1024*1024}).toString('utf8'));}
    catch{return null;}
    if(entry?.stamp?.scope!==scope||entry.response?.ownerPlayerId!==actor.playerId)return null;
    return await current(tx,input,entry.stamp)?entry.response:null;
  },{readOnly:true});
  if(hit)return hit as T;

  const fence=new ProfileFence();
  const response=await build(fence);
  if(!fence.complete||!fence.documents.has('authLinks/'+actor.authUid)||
     !fence.documents.has('players/'+actor.playerId)||response.ownerPlayerId!==actor.playerId)return response;
  const bytes=Buffer.from(JSON.stringify({stamp:fence.stamp(scope),response}));
  if(bytes.length>4*1024*1024)return response;
  const payload=gzipSync(bytes);
  // Three slots share Firestore's 1 MiB document limit. Never truncate a career.
  if(payload.length<=320_000)
    await ref.set({[kind]:{sha256:digest(payload),payload}},{merge:true});
  return response;
}

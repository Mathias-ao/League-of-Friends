import {grievanceOpeners} from '../integration/relationshipEvidence.js';
import {readQualifiedEventEvidence} from '../integration/eventEvidence.js';
import {roster,councilAudience} from './councilAudience.js';
import {sharedDeed,linkedPath,linkedEnabled,previewPolicy,disclosureExtension} from '../integration/linkedHistoryPolicy.js';
import {Timestamp} from 'firebase-admin/firestore';
import {declare} from '../services/evidenceWriter.js';
import {declarations} from '../services/evidenceReader.js';
import {proceedings} from './councilSpeech.js';
import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {projectSharedSocialSourceEvidence,type SourceQualifiedSocialDeed} from '../integration/socialEvidenceV1.js';
import {collectV1Sources} from './getMyCommonSocialHistory.js';
import {isolatedStagingProject,EU_STAGING_PROJECT} from '../config/stagingProject.js';
import {grandOpening} from '../domain/grandOpening.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import type {Transaction} from 'firebase-admin/firestore';

const speechActions={RIVALRY:['Worthy Adversary'],BOND:['Faithful Companion','Olive Branch'],
 HOSTILITY:['Broken Trust','Malice','Other grievance']};
const honours={RIVALRY:'Worthy Adversary',BOND:'Faithful Companion'};
type Battle={id:string;players:string[];result:string};
type Seal={words?:string;recipient:string;name:string;revision:string};
const namedChoices=new Set(['Honourable Conduct','Reply',...Object.values(speechActions).flat()]);
const privateChoices=new Set(['Honourable Conduct',...Object.values(honours)]);
const invalid=()=>new HttpsError('failed-precondition','The Council has changed. Refresh before sealing.');

export function opportunities(eventId:string,owner:string,battles:Battle[],deeds:readonly SourceQualifiedSocialDeed[],speech=false,linked=false){
 if(!battles.some(b=>b.players.includes(owner)))return [];
 const choices=[];
 for(const recipient of [...new Set(battles.flatMap(b=>b.players))].sort()){
  if(recipient===owner)continue;
  const basis=battles.filter(b=>b.players.includes(owner)&&b.players.includes(recipient));
  if(!basis.length)continue;
  const choice=(name:string,incident:null|{battleId:string;gameId:string;claimId:string;claimRevision:string;contributionKey:string;authorityRevision:string;sharedDeed?:string},context?:{game:number;second:number})=>{
   const revision=bindingDigest(['council-v2',eventId,owner,recipient,name,incident]);
   return {recipient,name,revision,incident,...(context?{context}:{})};
  };
  choices.push(choice('Honourable Conduct',null));
  for(const [track,names] of Object.entries(speech?speechActions:honours)){
   const qualifying=deeds.filter(d=>d.eventId===eventId&&d.actorPlayerId===recipient&&d.counterpartPlayerId===owner&&
    d.track===track&&d.decision==='SOURCE_ADMITTED'&&d.methodCoverage==='ADMITTED'&&d.gradeBandId==='ORDINARY'&&
    basis.some(b=>b.id===d.battleId&&b.players.includes(owner)&&b.players.includes(recipient)));
   qualifying.sort((a,b)=>(a.historicalOrder?.leagueOrderKey??'').localeCompare(b.historicalOrder?.leagueOrderKey??'')||
    (a.historicalOrder?.gameNumber??0)-(b.historicalOrder?.gameNumber??0)||
    (a.originalPosition?.recordingAtMs??0)-(b.originalPosition?.recordingAtMs??0)||
    a.contributionKey.localeCompare(b.contributionKey)||a.claimId.localeCompare(b.claimId));
   for(const name of typeof names==='string'?[names]:names)for(const deed of qualifying)choices.push(choice(name,{battleId:deed.battleId,gameId:deed.gameId,claimId:deed.claimId,
    claimRevision:deed.claimRevision,contributionKey:deed.contributionKey,authorityRevision:deed.authorityRevision,...(linked?{sharedDeed:sharedDeed(deed)}:{})},
    speech&&deed.historicalOrder&&deed.originalPosition?{game:deed.historicalOrder.gameNumber,second:Math.floor(deed.originalPosition.recordingAtMs/1000)}:undefined));
  }
 }
 return [...new Map(choices.map(c=>[c.revision,c])).values()];
}

// One immutable author/Event honour. No grievance predicate is admitted on this base.
export function councilState(options:ReturnType<typeof opportunities>,previous:Seal|undefined,seal?:Seal){
 const find=(s:Seal)=>options.find(o=>o.recipient===s.recipient&&o.name===s.name&&o.revision===s.revision);
 if(seal&&(!find(seal)||previous&&previous.revision!==seal.revision))throw invalid();
 const selected=previous??seal;
 // Keep every qualifying revision for validation. Offer only one choice per recipient and honour.
 const shown=new Set<string>();
 const visible=options.filter(o=>{
  if(selected)return o.revision===selected.revision;
  const key=JSON.stringify([o.recipient,o.name]);
  if(shown.has(key))return false;
  shown.add(key);return true;
 });
 return {write:!previous&&seal?find(seal):undefined,
  state:selected?find(selected)?'SEALED':'STALE':'OPEN',
  choices:visible.map(({recipient,name,revision})=>({recipient,name,revision}))};
}


const universal='Honourable Conduct';
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[-\w]{1,128}$/.test(id);
type Actor={playerId:string;authUid:string};
type Request={eventId:string;seal?:Seal;details?:true};
export function councilRequest(env:NodeJS.ProcessEnv,data:any){
 const project=isolatedStagingProject(env);
 const demo=project?.startsWith('demo-')&&['preview-v1','speech-v2'].includes(env.AOF_COUNCIL??'')&&
  /^127\.0\.0\.1:\d+$/.test(env.FIREBASE_STORAGE_EMULATOR_HOST??'')&&
  /^(localhost|127\.0\.0\.1):\d+$/.test(env.FIRESTORE_EMULATOR_HOST??'');
 if(!demo&&!(project===EU_STAGING_PROJECT&&['private-e2e-v1','speech-v2'].includes(env.AOF_COUNCIL??'')))throw invalid();
 if(!data||!validId(data.eventId)||!['eventId','eventId,seal','details,eventId'].includes(Object.keys(data).sort().join(','))||
   ('details' in data&&data.details!==true)||
   ('seal' in data&&(!data.seal||!(env.AOF_COUNCIL==='speech-v2'?namedChoices:privateChoices).has(data.seal.name)||Object.keys(data.seal).sort().join(',') !==(env.AOF_COUNCIL==='speech-v2'?'name,recipient,revision,words':'name,recipient,revision')||
     Object.values(data.seal).some(v=>typeof v!=='string'||!v||v.length>256))))throw invalid();
 return data as Request;
}

// A separate expiring, Event-scoped approval is mandatory even after Grand Opening.
// Never derive disclosure rights from a grade, the web build, or an administrator role.
export function disclosureAllowed(doc:any,project:string,eventId:string,owner:string,opened:boolean,now=Date.now()){
 return opened&&doc?.version==='COUNCIL_DISCLOSURE_V1'&&doc.status==='APPROVED'&&
  doc.projectId===project&&doc.eventId===eventId&&Array.isArray(doc.readers)&&doc.readers.includes(owner)&&
  typeof doc.decisionRef==='string'&&!!doc.decisionRef.trim()&&!/pending|placeholder|todo/i.test(doc.decisionRef)&&
  doc.incomingR2B1G2===true&&typeof doc.socialPolicyRevision==='string'&&!!doc.socialPolicyRevision&&
  doc.startsAt?.toMillis?.()<=now&&doc.expiresAt?.toMillis?.()>now;
}


type Sources=Awaited<ReturnType<typeof collectV1Sources>>;
// Only relationship deeds can open a pair-specific declaration.
export function incoming(owner:string,{bound,qualified}:Pick<Sources,'bound'|'qualified'>,allowHostility=false){
 const shared=projectSharedSocialSourceEvidence(owner,bound);
 let allowed:Set<string>|undefined;
 return shared.deeds.filter(d=>{
  if(d.counterpartPlayerId!==owner||d.actorPlayerId===owner||!(Object.hasOwn(honours,d.track)||allowHostility&&d.track==='HOSTILITY'))return false;
  allowed??=new Set(qualified(owner).effects.map(r=>r.effect.claim.claimId));
  return allowed.has(d.claimId);
 });
}

async function basePermit(tx:Transaction,eventId:string,owner:string,env:NodeJS.ProcessEnv,now:()=>number){
 const project=isolatedStagingProject(env,false);
 if(!project||env.AOF_COUNCIL_DISCLOSURE!=='after-opening-v1')return null;
 const [approval,league]=await tx.getAll(db.doc(declarations.council.path('disclosure-'+eventId)),db.doc('leagueState/'+leagueStateDocumentId));
 const doc=approval.data();
 return disclosureAllowed(doc,project,eventId,owner,grandOpening(league.data()?.personalityRevelation,now()).open,now())?doc:null;
}

const extensionRef=(eventId:string,owner:string)=>db.doc(declarations.council.path('access-'+bindingDigest([eventId,owner])));
async function permit(tx:Transaction,eventId:string,owner:string,env:NodeJS.ProcessEnv,now:()=>number,write=false){
 const base=await basePermit(tx,eventId,owner,env,now);
 if(!base||!linkedEnabled(env)||env.AOF_COUNCIL!=='speech-v2')return base;
 const [policyDoc,existing]=await tx.getAll(db.doc(linkedPath),extensionRef(eventId,owner));
 const policy=previewPolicy(env,policyDoc.data(),owner,now());
 if(!policy)return base;
 const ext=disclosureExtension(policy,base,owner);
 const active=ext&&existing.exists&&bindingDigest(existing.data())===bindingDigest(ext);
 if(write&&ext&&!active)tx.set(existing.ref,ext);
 if(!active)return base;
 return {...base,incomingH1:base.incomingH1===true||ext.incomingH1,
   seriousAttacks:policy.seriousAttacks===true&&ext.incomingH1&&ext.incidentContext,
   acceptedEliminations:policy.acceptedEliminations===true&&ext.incomingH1&&ext.incidentContext,
   incidentContext:base.incidentContext===true||ext.incidentContext,
   expiresAt:Timestamp.fromMillis(Math.min(policy.expiresMs,base.expiresAt.toMillis()))};
}

// Internal dependency injection for controlled source tests. Never an onCall parameter.
export async function serveCouncil(actor:Actor,input:Request,env:NodeJS.ProcessEnv,collect=collectV1Sources,now=()=>Date.now()){
 const {eventId,seal}=input,owner=actor.playerId;
 const ref=db.doc(declarations.seal.path(bindingDigest([eventId,owner])));
 const speech=env.AOF_COUNCIL==='speech-v2';
 const needsEvidence=input.details||seal&&(speech?seal.name!==universal&&seal.name!=='Reply':seal.name!==universal);
 const transact=async(tx:Transaction,sources?:Sources,expected?:string)=>{
  const battles=await roster(db,tx,actor,eventId);
  const grant=await permit(tx,eventId,owner,env,now);
  const previous=(await declarations.seal.read(ref,tx)).payload as Seal|undefined;
  const base={eventId,owner,detailsAvailable:!!grant,...(previous?.name===universal?{universalSeal:true}:{}),...(grant?{expiresAt:grant.expiresAt.toMillis()}: {})};
  if(sources){
   if(!grant||grant.socialPolicyRevision!==sources.policy.revision||
      bindingDigest([grant,battles])!==expected)throw invalid();
   await sources.policy.revalidate(tx);
  }
  if(!sources&&needsEvidence&&grant&&expected===undefined){
   if(speech)await proceedings(tx,eventId,owner,actor.authUid,isolatedStagingProject(env)!,battles,[],undefined,undefined,false,now);
   return {collect:battles.map(b=>b.id),witness:bindingDigest([grant,battles])};
  }
  const pending=!!grant&&(!sources||sources.pendingSources.length>0||
    sources.current.progressionExcludedBattles.length>0||!sources.bound.length);
  const options=opportunities(eventId,owner,battles,sources?incoming(owner,sources,speech&&grant?.incomingH1===true):[],speech,speech&&linkedEnabled(env));
  if(speech){
   const additional=[];
   if(sources&&!pending&&linkedEnabled(env)&&(grant?.seriousAttacks||grant?.acceptedEliminations)){
    const facts=grant.acceptedEliminations?await readQualifiedEventEvidence(tx,
      await Promise.all(battles.map(b=>tx.get(db.doc('matches/'+b.id)))),owner,
      {occurrenceEnabled:true,reckoningEnabled:env.AOF_RECKONING_V1==='enabled'}):[];
    for(const row of grievanceOpeners(sources.current,facts,grant)){
     const {battleId,gameId,actor:recipient,kind,revision:opener}=row;
     if(row.eventId!==eventId||row.victim!==owner)continue;
     const game=sources.current.battles.find(b=>b.battleId===battleId)?.sources.find(g=>g.source.gameId===gameId);
     if(!game)continue;
     const incident={battleId,gameId,kind,opener};
     const context=row.startedAtMs===undefined?undefined:
      {game:game.game.gameNumber,second:Math.floor(row.startedAtMs/1000)};
     for(const name of speechActions.HOSTILITY){
      // An admitted H1 already carries the recorded episode and its grade.
      if(options.some(o=>o.recipient===recipient&&o.name===name&&o.incident?.battleId===battleId&&o.incident.gameId===gameId&&
         (!context||!o.context||o.context.second>=context.second&&o.context.second<=Math.floor(row.endedAtMs!/1000))))continue;
      additional.push({recipient,name,incident,context,revision:bindingDigest(incident)});
     }
    }
   }
   if(needsEvidence&&seal&&!sources)throw invalid();
   return proceedings(tx,eventId,owner,actor.authUid,isolatedStagingProject(env)!,battles,[...options,...additional],seal,
    grant?.expiresAt.toMillis(),pending,now,!!sources,grant?.incidentContext===true);
  }
  // Withhold both identity and validity of a conditional seal while the veil is closed.
  if(previous&&previous.name!==universal&&!sources){
   if(seal)throw invalid();
   return {...base,state:'HELD',choices:[],pending};
  }
  const {write,...view}=councilState(options,previous,seal);
  // A grant can expire during policy I/O or projection, even in a consistent transaction.
  if(sources&&!(grant!.expiresAt.toMillis()>now()))throw invalid();
  if(write)declare(tx,db,'seal',owner).create(ref,{...write,eventId,author:owner,visibility:'OWNER_ONLY',version:2,testOnly:true});
  if(view.state==='STALE'&&pending&&previous?.name!==universal)return {...base,state:'HELD',choices:[],pending};
  return {...base,...view,pending,...(write?.name===universal?{universalSeal:true}:{})};
 };
 if(speech&&input.details&&linkedEnabled(env))await db.runTransaction(async tx=>{
  const battles=await roster(db,tx,actor,eventId);
  await councilAudience(db,tx,eventId,owner,actor.authUid,isolatedStagingProject(env)!,battles,now);
  await permit(tx,eventId,owner,env,now,true);
 });
 const first=await db.runTransaction(tx=>transact(tx));
 if(speech&&'expiresAt' in first&&!(first.expiresAt!>now()))throw invalid();
 if(!('collect' in first)||!first.collect)return first;
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),90000);
 const check=()=>{if(controller.signal.aborted)throw invalid();};
 try{
  const sources=await collect({actor,db,env,linkedPreview:speech&&linkedEnabled(env),request:{},
   bucket:getStorage().bucket(env.REPLAY_BUCKET||EU_STAGING_PROJECT+'.appspot.com')},controller,Date.now(),check,first.collect);
  check();
  let result,expiresAt=0;
  await sources.current.revalidate(async tx=>{
   check();
   const response=await transact(tx,sources,first.witness);
   if(!('expiresAt' in response)||!response.expiresAt)throw invalid();
   expiresAt=response.expiresAt;result=response;
  });
  // An acknowledgement may arrive after expiry. Suppress the payload even if a timely write committed.
  if(!(expiresAt>now()))throw invalid();
  return result;
 }catch{
  if(seal)throw invalid();
  // Re-authorize even the universal fallback. Never return worker errors or source identifiers.
  const fallback=await db.runTransaction(tx=>transact(tx,undefined,'fallback'));
  if(speech&&'expiresAt' in fallback&&!(fallback.expiresAt!>now()))throw invalid();
  return fallback;
 }finally{clearTimeout(timer);controller.abort();}
}

export const myCouncil=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB',secrets:['REPLAY_WORKER_AUTH_TOKEN']},async request=>{
 const input=councilRequest(process.env,request.data);
 const actor=await requireLeaguePlayer(request);
 try{return await serveCouncil(actor,input,process.env);}catch{throw invalid();}
});

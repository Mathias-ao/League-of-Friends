import {declare} from '../services/evidenceWriter.js';
import {declarations} from '../services/evidenceReader.js';
/** Owner-private First Inscription service (design 11 section 3). Internal and unexported as a callable:
 * the declaration is stored once, resumably, under the owner's own player document and never alters
 * gameplay, progression, measured Personality or eligibility. Every function is fenced on active linked
 * membership inside its own transaction, accepts no player argument and never reads another Retainer. */
import {HttpsError} from 'firebase-functions/v2/https';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {FIRST_INSCRIPTION_VERSION,firstInscriptionCatalogue,validAnswer,withAnswer,unanswered,isComplete,
  composeOpeningPassage,declaredPersonality,inscriptionName,FIRST_INSCRIPTION_PROMPT_IDS,
  type Answers,type PromptId} from '../engines/firstInscription.js';

type Bag=Record<string,any>;
type Input={db:any;actor:{playerId:string;authUid:string};request:unknown;env:NodeJS.ProcessEnv;now?:()=>Date};
/** Top-level and server-only: firestore.rules deny every client read and write, administrators included, so the
 * answers, mechanical leanings and digest are never readable through the SDK. Callables are the only door. */
export const FIRST_INSCRIPTION_COLLECTION=declarations.inscription.store;
const inscriptionPath=(playerId:string)=>declarations.inscription.path(playerId);
export const firstInscriptionEnabled=(env:NodeJS.ProcessEnv)=>env.AOF_FIRST_INSCRIPTION_V1==='enabled';

export function assertFirstInscriptionEnabled(env:NodeJS.ProcessEnv){
  if(env.AOF_FIRST_INSCRIPTION_V1!=='enabled')throw new HttpsError('failed-precondition','The First Inscription is disabled.');
}
function closed(request:unknown,fields:readonly string[]):Bag{
  if(!request||typeof request!=='object'||Array.isArray(request))throw new HttpsError('invalid-argument','A request object is required.');
  const keys=Object.keys(request as Bag);
  if(keys.some(k=>!fields.includes(k))||fields.some(k=>!keys.includes(k)))
    throw new HttpsError('invalid-argument','Only '+(fields.join(', ')||'no fields')+' are accepted; no player or identity argument.');
  return request as Bag;
}
const revisionOf=(value:unknown)=>{
  if(!Number.isSafeInteger(value)||(value as number)<0)throw new HttpsError('invalid-argument','expectedRevision must be a non-negative integer.');
  return value as number;
};
async function access(tx:any,input:Input){
  const [p,l]=await Promise.all([tx.get(input.db.doc('players/'+input.actor.playerId)),tx.get(input.db.doc('authLinks/'+input.actor.authUid))]);
  if(p.data()?.membershipStatus!=='ACTIVE'||l.data()?.playerId!==input.actor.playerId)
    throw new HttpsError('permission-denied','Active linked membership is required.');
  return p.data() as Bag;
}
/** Owner-facing state. The book stays locked until completion; prompt wording is returned. Mappings and the
 * declared leanings never are (design 11 section 3.2); they stay server-side until authorised revelation. */
function present(doc:Bag|undefined){
  const answers:Answers=doc?.answers??{};
  const status:'NOT_STARTED'|'IN_PROGRESS'|'COMPLETED'=doc?.status==='COMPLETED'?'COMPLETED':doc?'IN_PROGRESS':'NOT_STARTED';
  return {version:FIRST_INSCRIPTION_VERSION,status,revision:doc?.revision??0,bookLocked:status!=='COMPLETED',
    prompts:firstInscriptionCatalogue(),
    answered:FIRST_INSCRIPTION_PROMPT_IDS.filter(id=>answers[id]).map(id=>({promptId:id,answerId:answers[id]!})),
    remaining:unanswered(answers),
    declaration:status==='COMPLETED'?{openingPassage:doc!.declaration.openingPassage,
      inscribedAtMs:doc!.completedAt.toMillis?doc!.completedAt.toMillis():new Date(doc!.completedAt).getTime()}:null};
}

export async function readMyFirstInscription(input:Input){
  assertFirstInscriptionEnabled(input.env);closed(input.request,[]);
  return input.db.runTransaction(async(tx:any)=>{
    await access(tx,input);
    return present((await declarations.inscription.read(input.db.doc(inscriptionPath(input.actor.playerId)),tx)).payload);
  });
}

/** Save or change one answer before completion. Revision-fenced so two devices resume, never overwrite. */
export async function saveMyFirstInscriptionAnswer(input:Input){
  assertFirstInscriptionEnabled(input.env);
  const r=closed(input.request,['promptId','answerId','expectedRevision']);
  if(!validAnswer(r.promptId,r.answerId))throw new HttpsError('invalid-argument','Unknown prompt or answer.');
  const expected=revisionOf(r.expectedRevision);
  return input.db.runTransaction(async(tx:any)=>{
    await access(tx,input);
    const ref=input.db.doc(inscriptionPath(input.actor.playerId)),doc=(await declarations.inscription.read(ref,tx)).payload;
    if(doc?.status==='COMPLETED')throw new HttpsError('failed-precondition','The First Inscription is already complete and cannot be rewritten.');
    if((doc?.revision??0)!==expected)throw new HttpsError('aborted','The inscription changed on another device. Reload to resume.');
    const now=(input.now??(()=>new Date()))();
    const next:Bag={version:FIRST_INSCRIPTION_VERSION,status:'IN_PROGRESS',revision:expected+1,
      answers:withAnswer(doc?.answers??{},r.promptId as PromptId,r.answerId),createdAt:doc?.createdAt??now,updatedAt:now};
    declare(tx,input.db,'inscription',input.actor.playerId,doc).set(ref,next);
    return present(next);
  });
}

/** One-time completion: all six answers, the declaration composed deterministically and stored dated and
 * attributed. Completing again returns the stored inscription unchanged (idempotent); it is never rewritten. */
export async function completeMyFirstInscription(input:Input){
  assertFirstInscriptionEnabled(input.env);
  const r=closed(input.request,['expectedRevision']),expected=revisionOf(r.expectedRevision);
  return input.db.runTransaction(async(tx:any)=>{
    const player=await access(tx,input);
    const ref=input.db.doc(inscriptionPath(input.actor.playerId)),doc=(await declarations.inscription.read(ref,tx)).payload;
    if(doc?.status==='COMPLETED')return present(doc);
    if((doc?.revision??0)!==expected)throw new HttpsError('aborted','The inscription changed on another device. Reload to resume.');
    const answers:Answers=doc?.answers??{};
    if(!isComplete(answers))throw new HttpsError('failed-precondition','Every prompt needs one answer; uncertainty is a valid answer.');
    const now=(input.now??(()=>new Date()))(),name=inscriptionName(player.steamName);
    const declaration={nameAtInscription:name,openingPassage:composeOpeningPassage(name,answers),declared:declaredPersonality(answers),
      sourceDigest:bindingDigest([FIRST_INSCRIPTION_VERSION,answers,name])};
    // The stored version is the one whose composition produced this passage, not the one a draft was begun under.
    const next:Bag={...doc,version:FIRST_INSCRIPTION_VERSION,status:'COMPLETED',revision:expected+1,completedAt:now,updatedAt:now,declaration};
    declare(tx,input.db,'inscription',input.actor.playerId,doc).set(ref,next);
    return present(next);
  });
}

const ownDoc=(input:{db:any;actor:{playerId:string}})=>input.db.runTransaction(async(tx:any)=>
  (await declarations.inscription.read(input.db.doc(inscriptionPath(input.actor.playerId)),tx)).payload);

/** Book lock (design 11 section 3.1). With the gate off nothing changes. With it on, the private book and every
 * player-facing Chronicle read or submission stays locked until the First Inscription is complete. Reads only
 * the owner's own document; never throws for a missing inscription other than the locked error. */
export async function assertBookUnlocked(input:{db:any;actor:{playerId:string};env:NodeJS.ProcessEnv}){
  if(!firstInscriptionEnabled(input.env))return;
  const doc=await ownDoc(input);
  if(doc?.status!=='COMPLETED')throw new HttpsError('failed-precondition','FIRST_INSCRIPTION_REQUIRED');
}
/** The only inscription fields the Personal Leaf may show before authorised revelation: attributed passage and date. */
export async function readInscriptionLeaf(input:{db:any;actor:{playerId:string};env:NodeJS.ProcessEnv}){
  if(!firstInscriptionEnabled(input.env))return null;
  const doc=await ownDoc(input);
  if(doc?.status!=='COMPLETED')return null;
  const at=doc.completedAt;
  return {openingPassage:doc.declaration.openingPassage as string,inscribedAtMs:at.toMillis?at.toMillis():new Date(at).getTime()};
}

/** Season-entry enforcement (design 11 section 3.1): inside the caller's own transaction, a Retainer who has not yet
 * completed the First Inscription cannot newly enter a Season. Inert with the gate off; an existing ENTERED
 * participant is never re-checked here, so existing history and access are preserved. Read-only. */
export async function assertInscribedForSeasonEntry(tx:any,db:any,playerId:string,env:NodeJS.ProcessEnv){
  if(!firstInscriptionEnabled(env))return;
  const doc=(await declarations.inscription.read(db.doc(inscriptionPath(playerId)),tx)).payload;
  if(doc?.status!=='COMPLETED')throw new HttpsError('failed-precondition','FIRST_INSCRIPTION_REQUIRED');
}

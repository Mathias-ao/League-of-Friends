import type {SourceSnapshot} from '../domain/socialV1.js';
import type {SourceQualifiedSocialDeed} from './socialEvidenceV1.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {hostedSkillEnvironment} from '../engines/chronicleHostedSkill.js';
import {EU_STAGING_PROJECT} from '../config/stagingProject.js';
import {HttpsError} from 'firebase-functions/v2/https';

export const linkedPath='runtimePolicies/linkedHistoryV1';
export const skillChoices=['GREATER_COMMAND','MAY_SURPASS','EQUALS','UNCERTAIN'];
export const linkedEnabled=(env:NodeJS.ProcessEnv)=>env.AOF_LINKED_HISTORY==='private-v1'&&hostedSkillEnvironment(env);
export const unavailable=()=>new HttpsError('failed-precondition','Linked history is awaiting current private evidence.',{linkedHistory:'PENDING'});
type Grant={eventId:string;decisionRef:string;incomingH1:boolean;incidentContext:boolean;
 reader?:string;author?:string;incomingQ01?:boolean;incomingCouncil?:boolean};
export type PairGrant={players:Array<{playerId:string;authUid:string}>;events:string[];decisionRef:string;
 purpose:'PRIVATE_Q12';authorizeBothHistories:true};
export type LinkedPolicy={revision:string;decisionRef:string;socialPolicyRevision:string;skillPolicyRevision:string;
 contestVersion?:'PLAYED_CONTEST_1';ownerHostility?:boolean;strictProofs?:string[];bilateral?:PairGrant[];reconciliation?:boolean;seriousAttacks?:boolean;acceptedEliminations?:boolean;questionCodes:string[];readers:string[];disclosures:Grant[];expiresMs:number};

// An independent authority for private simulation. Older skill invitations explicitly
// excluded relationship interpretation and cannot be upgraded by changing a flag.
export function linkedPolicy(env:NodeJS.ProcessEnv,p:any,owner:string,now=Date.now()):LinkedPolicy{
 const revision=env.AOF_LINKED_HISTORY_SHA256;
 if(!linkedEnabled(env)||!revision||!p||digest(p)!==revision||p.version!=='LINKED_HISTORY_1'||
   p.status!=='APPROVED'||p.ownerApproved!==true||p.projectId!==EU_STAGING_PROJECT||p.region!=='europe-west1'||
   p.officialWrites!==false||p.privatePreview!==true||p.publicDisclosure!==false||
   !Number.isSafeInteger(p.startsMs)||!Number.isSafeInteger(p.expiresMs)||!(p.startsMs<=now&&now<p.expiresMs)||
   !Array.isArray(p.readers)||!p.readers.includes(owner)||!Array.isArray(p.disclosures)||
   typeof p.decisionRef!=='string'||!p.decisionRef.trim()||/pending|placeholder|todo/i.test(p.decisionRef)||
   !env.AOF_CHRONICLE_PRIVATE_POLICY_SHA256||p.skillPolicyRevision!==env.AOF_CHRONICLE_PRIVATE_POLICY_SHA256||
   !p.socialPolicyRevision||p.q01Version!=='Q01_V1')throw unavailable();
 return {revision,decisionRef:p.decisionRef,socialPolicyRevision:p.socialPolicyRevision,skillPolicyRevision:p.skillPolicyRevision,
   ...(p.contestVersion==='PLAYED_CONTEST_1'?{contestVersion:p.contestVersion}:{}),
   ...(p.ownerHostility===true?{ownerHostility:true}:{}),
   ...(Array.isArray(p.strictProofs)&&p.strictProofs.every((x:any)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))?
     {strictProofs:p.strictProofs}:{}),
   ...(p.bilateral!==undefined?{bilateral:p.bilateral}:{}),
   ...(p.reconciliation===true?{reconciliation:true}:{}),
   ...(p.seriousAttacks===true?{seriousAttacks:true}:{}),
   ...(p.acceptedEliminations===true?{acceptedEliminations:true}:{}),
   questionCodes:Array.isArray(p.questionCodes)?p.questionCodes.filter((c:unknown)=>typeof c==='string'&&['Q02','Q03','Q04','Q07','Q08','Q11','Q12'].includes(c)):[],
   readers:p.readers,disclosures:p.disclosures,expiresMs:p.expiresMs};
}

// An optional preview cannot revoke the underlying Chronicle or standing.
export function previewPolicy(...args:Parameters<typeof linkedPolicy>){
 try{return linkedPolicy(...args);}
 catch(error){if(error instanceof HttpsError)return null;throw error;}
}

// Incoming testimony can affect even the reader's own direction. An Event
// grant to see a recorded incident never implies permission to apply someone
// else's words. Author and reader must both be named for the specific use.
export function mayReplay(policy:LinkedPolicy,reader:string,author:string,eventId:string,
 decisionRef:string,use:'incomingQ01'|'incomingCouncil',grievance=false){
 if(reader===author)return true;
 const grants=policy.disclosures.filter(d=>d.eventId===eventId&&d.reader===reader&&
   d.author===author&&d.decisionRef===decisionRef);
 return policy.readers.includes(reader)&&policy.readers.includes(author)&&grants.length===1&&
   grants[0][use]===true&&(!grievance||grants[0].incomingH1===true);
}

// Materialise only the intersection of two explicit permissions. Never modify
// the original grant or its reader list. Recompute on every use, including seals.
export function disclosureExtension(policy:LinkedPolicy,grant:any,owner:string){
 const rows=policy.disclosures.filter(d=>!d.reader&&!d.author&&d.eventId===grant.eventId&&d.decisionRef===grant.decisionRef);
 if(rows.length!==1||!policy.readers.includes(owner)||!grant.readers.includes(owner)||
    policy.socialPolicyRevision!==grant.socialPolicyRevision)return null;
 return {version:'COUNCIL_LINKED_DISCLOSURE_1',eventId:grant.eventId,owner,policyRevision:policy.revision,
   baseRevision:digest(grant),incomingH1:rows[0].incomingH1===true,incidentContext:rows[0].incidentContext===true,
   expiresMs:Math.min(grant.expiresAt.toMillis(),policy.expiresMs)};
}

// The per-reader token includes that reader's account link. Never copy it
// across accounts. Each reader must independently pass the existing binder.
export function sharedRecording(source:SourceSnapshot){
 const {authorityRevision,eventAdmissionDigest,...recording}=source;
 return digest(['LINKED_RECORDING_1',recording]);
}
export function sharedDeed(deed:SourceQualifiedSocialDeed){
 const {authorityRevision,claimRevision,historicalOrder,...facts}=deed;
 return digest(['LINKED_DEED_1',facts]);
}

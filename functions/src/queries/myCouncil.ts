import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {projectSharedSocialSourceEvidence,type SourceQualifiedSocialDeed} from '../integration/socialEvidenceV1.js';
import {readCurrentBattleWinners} from '../services/currentBattleWinners.js';
import {collectPrivateGrades} from './getMySocialProgression.js';

const honours={RIVALRY:'Worthy Adversary',BOND:'Faithful Companion',GALLANTRY:'Undaunted Spirit'};
type Battle={id:string;players:string[];result:string};
type Seal={recipient:string;name:string;revision:string};
const invalid=()=>new HttpsError('failed-precondition','The Council has changed. Refresh before sealing.');

export function opportunities(eventId:string,owner:string,battles:Battle[],deeds:readonly SourceQualifiedSocialDeed[]){
 if(!battles.some(b=>b.players.includes(owner)))return [];
 const choices=[];
 for(const recipient of [...new Set(battles.flatMap(b=>b.players))].sort()){
  if(recipient===owner)continue;
  const basis=battles.filter(b=>b.players.includes(owner)||b.players.includes(recipient));
  const choice=(name:string,incident:unknown)=>{
   const revision=bindingDigest(['council-v1',eventId,owner,recipient,name,basis,incident]);
   return {recipient,name,revision,incident};
  };
  choices.push(choice('Honourable Conduct',null));
  for(const [track,name] of Object.entries(honours)){
   const deed=deeds.find(d=>d.eventId===eventId&&d.actorPlayerId===recipient&&d.counterpartPlayerId===owner&&
    d.track===track&&d.decision==='SOURCE_ADMITTED'&&d.methodCoverage==='ADMITTED'&&d.gradeBandId==='ORDINARY'&&
    basis.some(b=>b.id===d.battleId&&b.players.includes(owner)&&b.players.includes(recipient)));
   if(deed)choices.push(choice(name,{battleId:deed.battleId,gameId:deed.gameId,claimId:deed.claimId,
    claimRevision:deed.claimRevision,contributionKey:deed.contributionKey,authorityRevision:deed.authorityRevision}));
  }
 }
 return choices;
}

// One immutable author/Event honour. No grievance predicate is admitted on this base.
export function councilState(options:ReturnType<typeof opportunities>,previous:Seal|undefined,seal?:Seal){
 const find=(s:Seal)=>options.find(o=>o.recipient===s.recipient&&o.name===s.name&&o.revision===s.revision);
 if(seal&&(!find(seal)||previous&&previous.revision!==seal.revision))throw invalid();
 const selected=previous??seal;
 return {write:!previous&&seal?find(seal):undefined,
  state:selected?find(selected)?'SEALED':'STALE':'OPEN',
  choices:options.filter(o=>!selected||o.revision===selected.revision).map(({recipient,name,revision})=>({recipient,name,revision}))};
}

export function councilRequest(env:NodeJS.ProcessEnv,data:any){
 if(!/^127\.0\.0\.1:\d+$/.test(env.FIREBASE_STORAGE_EMULATOR_HOST??'')||
    env.AOF_COUNCIL!=='preview-v1'||env.FUNCTIONS_EMULATOR!=='true'||!env.GCLOUD_PROJECT?.startsWith('demo-')||
    !/^(localhost|127\.0\.0\.1):\d+$/.test(env.FIRESTORE_EMULATOR_HOST??''))throw invalid();
 if(!data||typeof data.eventId!=='string'||!/^[-\w]{1,128}$/.test(data.eventId)||
   !['eventId','eventId,seal'].includes(Object.keys(data).sort().join(','))||
   ('seal' in data&&(!data.seal||Object.keys(data.seal).sort().join(',')!=='name,recipient,revision'||
     Object.values(data.seal).some(v=>typeof v!=='string'||!v||v.length>256))))throw invalid();
 return data as {eventId:string;seal?:Seal};
}

export const myCouncil=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB',secrets:['REPLAY_WORKER_AUTH_TOKEN']},async request=>{
 const env=process.env,{eventId,seal}=councilRequest(env,request.data);
 const actor=await requireLeaguePlayer(request),owner=actor.playerId;
 const {current,bound,pending}=await collectPrivateGrades({actor,db,env,request:{},
  bucket:getStorage().bucket(env.REPLAY_BUCKET||env.GCLOUD_PROJECT+'.appspot.com')});
 const {deeds}=projectSharedSocialSourceEvidence(owner,bound.filter(b=>b.source.roster.some(p=>p.playerId===owner)));
 let response;
 // This transaction also rechecks membership, UID link, roster discovery and source revisions.
 await current.revalidate(async tx=>{
  const event=(await tx.get(db.doc('events/'+eventId))).data();
  if(!['ACTIVE','PUBLISHED','COMPLETED'].includes(event?.status))throw invalid();
  const matches=await tx.get(db.collection('matches').where('eventId','==',eventId));
  const battles:Battle[]=[];
  for(const row of matches.docs){
   const m=row.data();
   if(m.scoringSnapshot?.rules?.act!=='MAIN'||['VOID','CANCELLED','SUPERSEDED','PROPOSED'].includes(m.status))continue;
   if(m.replacementMatchId||!(await readCurrentBattleWinners(row,tx))?.length)throw invalid();
   if(m.opponentKind==='AI')continue;
   battles.push({id:row.id,players:m.participants.map((p:{playerId:string})=>p.playerId).sort(),
    result:bindingDigest(m.canonicalResult)});
  }
  if(!battles.some(b=>b.players.includes(owner)))throw invalid();
  const ref=db.doc('privateCouncil/'+bindingDigest([eventId,owner]));
  const previous=(await tx.get(ref)).data();
  const {write,...view}=councilState(opportunities(eventId,owner,battles,deeds),previous,seal);
  if(write)tx.create(ref,{...write,eventId,author:owner,visibility:'OWNER_ONLY',version:1,testOnly:true});
  response={...view,eventId,owner,pending:pending.some(p=>battles.some(b=>b.id===p.battleId))};
 });
 return response;
});

import {resultProcessingJobId} from '../commands/results/resultSupport.js';
import {declare} from '../services/evidenceWriter.js';
import {declarations} from '../services/evidenceReader.js';
import type {Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';

const day=86400000;
export function deadline(start:number,end:number){
 return Math.min(start+7*day,end+14*day);
}
const accounts=new Map([
 ['Honourable Conduct',['I respected your conduct.']],
 ['Faithful Companion',['I valued your help in this Battle.']],
 ['Broken Trust',['This attack shook my trust in you.']],
 ['Malice',['I felt singled out during this Battle.','I felt the pursuit went too far.']],
 // Abandonment requires a verified lone stand. A missing assist is insufficient.
 ['Other grievance',['I took this action against me personally.']],
 ['Worthy Adversary',['I valued our contest.']],
 ['Olive Branch',['Your help softened how I felt about our conflict.']]
]);
const replies=['My base was under attack.','I understood our agreement differently.','I regret how it affected you.','I could not reach you in time.'];
const grievances=new Set(['Broken Trust','Malice','Other grievance']);
const conditional=(name:string)=>name!=='Honourable Conduct'&&name!=='Reply';
type Battle={id:string;players:string[];result:string};
type Speech={roster:string;decisionRef:string;id:string;author:string;recipient:string;name:string;battleId:string;at:number;words:string;
 eventId:string;seasonId:string;end:number;available:number;result:string;revision:string;incident:unknown;slot:string};
type Request={recipient:string;name:string;revision:string;words?:string};
type Context={game:number;second:number};
type Evidence={context?:Context;recipient:string;name:string;revision:string;incident:null|{battleId:string}};
function check(ok:unknown):asserts ok {if(!ok)throw Error('Council unavailable');}
const slotId=(eventId:string,author:string,slot:string)=>digest(['speech-v2',eventId,author,slot]);
const doc=(id:string)=>db.doc(declarations.council.path('speech-'+id));
export async function proceedings(tx:Transaction,eventId:string,owner:string,uid:string,project:string,battles:Battle[],
 options:Evidence[],seal:Request|undefined,grantEnd:number|undefined,pending:boolean,now:()=>number,verified=false,showContext=false){
 const [event,authority]=await tx.getAll(db.doc('events/'+eventId),db.doc(declarations.council.path('audience-'+eventId)));
 const e=event.data(),a=authority.data(),conclusion=e?.finalisedAt?.toMillis();
 // Existing approvals pin Event conclusion. A Main-settlement audience instead
 // pins the last original completion, so finalisation cannot restart a window.
 const early=a?.windowBasis==='MAIN_SETTLED';
 const end=early?a.endMs:conclusion;
 const audience=[...new Set(battles.flatMap(b=>b.players))].sort();
 check(a&&a.version==='COUNCIL_SPEECH_V2'&&a.status==='APPROVED'&&a.projectId===project&&a.eventId===eventId&&
  typeof a.decisionRef==='string'&&a.decisionRef.trim()&&!/pending|todo|placeholder/i.test(a.decisionRef)&&
  a.namedSpeech===true&&a.books===true&&e&&Number.isSafeInteger(end)&&
  (e.status==='COMPLETED'?Number.isSafeInteger(conclusion)&&end<=conclusion:
    early&&['PUBLISHED','ACTIVE'].includes(e.status)&&conclusion==null)&&
  a.endMs===end&&a.seasonId===e.seasonId&&a.roster===digest(battles.map(b=>[b.id,b.players]))&&
  audience.length<=64&&audience.includes(owner)&&a.links?.[owner]===uid);
 if(early){
  // roster() has already checked every canonical winner in this transaction.
  // Check all official Main jobs, including those outside the caller's Battle.
  const mains=await tx.getAll(...(e.officialMatchIds as string[]).map((id:string)=>db.doc('matches/'+id)));
  let latest=0;
  for(const main of mains){
   const m=main.data(),revision=m?.canonicalResult?.revision;
   const at=(m?.firstCompletedAt??m?.completedAt)?.toMillis();
   check(Number.isSafeInteger(at)&&at>0&&Number.isSafeInteger(revision)&&revision>0&&
    m&&m.scoringResultRevision===revision&&m.scoringState==='COMPLETE');
   const games=await tx.get(main.ref.collection('games'));
   check(games.docs.every(g=>!g.data().activeResultDisputeId&&
    ['COMPLETED','CANCELLED','VOID','REMAKE','NO_CONTEST'].includes(g.data().status)));
   let job=await tx.get(db.doc('processingJobs/'+resultProcessingJobId(main.id,revision)));
   if(!job.exists&&revision===1)job=await tx.get(db.doc('processingJobs/'+main.id));
   const result=job.data();
   check(result?.matchId===main.id&&result.resultRevision===revision&&result.status==='COMPLETED'&&!result.pendingSteps?.length);
   latest=Math.max(latest,at);
  }
  check(latest===end);
 }
 // Pin both ends of each authorized link. A role alone cannot read proceedings.
 const links=audience.map(id=>a.links[id]);
 check(links.every(u=>typeof u==='string'&&u&&!u.includes('/'))&&new Set(links).size===links.length);
 const people=await tx.getAll(...audience.map(id=>db.doc('players/'+id)),...links.map(u=>db.doc('authLinks/'+u)));
 check(audience.every((id,i)=>people[i].data()?.membershipStatus==='ACTIVE'&&people[i+audience.length].data()?.playerId===id));
 const ids=audience.flatMap(id=>['honour','grievance'].map(slot=>slotId(eventId,id,slot)));
 const speeches=await tx.getAll(...ids.flatMap(id=>[doc(id),doc('reply-'+id)]));
 const rows=await Promise.all(speeches.filter(s=>s.exists).map(async s=>
   (await declarations.council.verified(s,tx)).payload as Speech));
 // Re-admission after a roster change needs explicit historical audience review.
 check(rows.every(r=>r.roster===a.roster&&r.eventId===eventId&&r.seasonId===e.seasonId&&r.end===end));
 const shared=(author:string,recipient:string,battleId:string)=>battles.find(b=>b.id===battleId&&author!==recipient&&b.players.includes(author)&&b.players.includes(recipient));
 const time=now(),until=a.expiresAt.toMillis(),start=a.startsAt.toMillis();
 check(start<=time&&end<=time&&time<until&&(!grantEnd||time<grantEnd));
 const choices:{context?:Context;recipient:string;name:string;revision:string;battleId:string;phrases:string[];until:number}[]=[];
 const sources=new Map<string,unknown>();
 const starts=new Map<string,number>();
 const add=(recipient:string,name:string,battleId:string,phrases:string[],available:number,source:unknown=null,context?:Context)=>{
  const closes=deadline(available,conclusion??Infinity);
  if(!Number.isSafeInteger(available)||!(end<=available&&available<=time&&time<closes))return;
  const revision=digest([eventId,owner,recipient,name,battleId,available,a.roster,end,e.seasonId,source]);
  choices.push({recipient,name,battleId,phrases,revision,until:closes,...(context?{context}:{})});
  sources.set(revision,source);starts.set(revision,available);
 };
 for(const b of battles)for(const recipient of b.players){
  if(!shared(owner,recipient,b.id))continue;
  for(const [name,phrases] of accounts){
   const slot=grievances.has(name)?'grievance':'honour';
   if(rows.some(r=>r.id===slotId(eventId,owner,slot))&&!seal)continue;
   if(!conditional(name))add(recipient,name,b.id,phrases,a.firstNamedAt??end);
   else if(grantEnd){
    const matching=options.filter(o=>o.recipient===recipient&&o.name===name&&o.incident?.battleId===b.id);
    // First disclosure is attested independently of reads, retries and source revisions.
    const available=a.firstAvailable?.[digest([owner,recipient,b.id,name])];
    if(!Number.isSafeInteger(available))continue;
    // Never choose between several incidents on the player's behalf.
    for(const source of matching){
     const context=showContext?source.context:undefined;
     if(matching.length>1&&(!context||matching.filter(o=>o.context?.game===context.game&&o.context.second===context.second).length!==1))continue;
     add(recipient,name,b.id,phrases,available,source.incident,context);
    }
   }
  }
 }
 for(const r of rows)if(r.slot==='grievance'&&r.recipient===owner&&!rows.some(x=>x.id==='reply-'+r.id)&&shared(owner,r.author,r.battleId))
  add(r.author,'Reply',r.battleId,replies,r.at,r.id);
 if(seal){
  const c=choices.find(c=>c.name===seal.name&&c.recipient===seal.recipient&&c.revision===seal.revision);
  const slot=seal.name==='Reply'?'reply':grievances.has(seal.name)?'grievance':'honour';
  const id=slot==='reply'?'reply-'+slotId(eventId,seal.recipient,'grievance'):slotId(eventId,owner,slot);
  const prior=rows.find(r=>r.id===id);
  if(prior)check(prior.author===owner&&prior.recipient===seal.recipient&&prior.name===seal.name&&prior.revision===seal.revision&&prior.words===seal.words);
  else{
   check(c&&seal.words&&c.phrases.includes(seal.words));
   const b=shared(owner,c.recipient,c.battleId);
   const at=now();
   check(b&&at<c.until&&at<until&&(!grantEnd||at<grantEnd));
   const record:Speech={roster:a.roster,decisionRef:a.decisionRef,id,eventId,end,available:starts.get(c.revision)!,seasonId:e.seasonId,author:owner,recipient:c.recipient,name:c.name,
    battleId:b.id,at,words:seal.words,result:b.result,revision:c.revision,slot,incident:sources.get(c.revision)};
   declare(tx,db,'council',owner).create(doc(id),record);
   rows.push(record);
  }
 }
 // Whitelist the projection. No source refs, raw records, hidden eligibility or history.
 const entries=rows.filter(r=>shared(r.author,r.recipient,r.battleId)&&(!['Worthy Adversary','Undaunted Spirit'].includes(r.name)||grantEnd&&verified))
  .map(r=>({author:r.author,recipient:r.recipient,name:r.name,battleId:r.battleId,at:r.at,words:r.words,slot:r.slot,
   corrected:r.result!==shared(r.author,r.recipient,r.battleId)?.result||a.corrections?.[r.id]===true}))
  .sort((x,y)=>x.at-y.at);
 const expiresAt=Math.min(until,grantEnd??Infinity,time+60000);
 check(now()<expiresAt);
 return {owner,eventId,audience,entries,expiresAt,detailsAvailable:!!grantEnd,pending,state:'OPEN',
  choices:seal?[]:choices};
}

import type {Firestore,Transaction} from 'firebase-admin/firestore';
import type {HistoricalResult,LinkedHistory} from '../engines/socialV1History/history.js';
import {grandOpening} from '../domain/grandOpening.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import {declare} from '../services/evidenceWriter.js';
import {declarations} from '../services/evidenceReader.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {unavailable,type LinkedPolicy} from './linkedHistoryPolicy.js';

type Question=NonNullable<HistoricalResult['questions']>[number];
type Actor={playerId:string;authUid:string};
type Bag=Record<string,any>;
// chronicleRareControls and all descendants are callable-only, including
// for the owner. Reuse the respondent's existing offer marker as the parent.
const controls=(db:Firestore,owner:string)=>db.collection('players').doc(owner).collection('chronicleRareControls').doc('v1');
const collection=(db:Firestore,owner:string)=>declarations.chronicle.collection(controls(db,owner));
const reflection=(code:string)=>code==='Q02'||code==='Q03';
const version='LINKED_QUESTION_1';
const account=(actor:Actor)=>digest([version,actor.playerId,actor.authUid]);
const identity=(s:Bag)=>digest([version,s.id,s.account,s.policyRevision,s.battleId,s.gameId,s.eventId,
 s.respondent,s.counterpart,s.code,s.track,s.choices,s.sourceRevision]);
const slotId=(id:string)=>'linked-'+id;

// Read only the respondent's restricted declarations. Neither a grant to read
// Council speech nor a shared Battle permits a second player's answer here.
export async function readQuestionRecords(db:Firestore,tx:Transaction,actor:Actor,policy:LinkedPolicy,
 history:LinkedHistory,position:(at:number,battleId:string,sourceRevision:string)=>number[]|null){
 const slots=new Map<string,Bag>();
 if(!policy.questionCodes.length)return slots;
 const rows=await tx.get(collection(db,actor.playerId).limit(513));
 if(rows.docs.length>512)throw unavailable();
 for(const snap of rows.docs){
  const s=(await declarations.chronicle.verified(snap,tx)).payload as Bag;
  if(s.version!==version||s.respondent!==actor.playerId||snap.id!==slotId(s.id)||
    s.opportunityRevision!==identity(s)||!Number.isSafeInteger(s.revision)||s.revision<1)throw unavailable();
  slots.set(s.id,s);
  if(reflection(s.code))history.issued!.push({id:s.id,code:s.code,respondent:s.respondent,
    counterpart:s.counterpart,eventId:s.eventId,eventNumber:s.eventNumber});
  if(s.account!==account(actor)||s.policyRevision!==policy.revision||!policy.questionCodes.includes(s.code)||
    s.state!=='SUBMITTED')continue;
  const j=(await declarations.chronicle.read(snap.ref.collection('judgments').doc('v1'),tx)).payload;
  if(!j||j.explicitBindingConfirmation!==true||j.authorPlayerId!==actor.playerId||
     j.opportunityRevision!==s.opportunityRevision||s.judgmentRef!==digest(j)||!s.choices.includes(j.choiceId)||
     !Number.isSafeInteger(j.at)||j.at<s.issuedAt)throw unavailable();
  const at=position(j.at,s.battleId,s.sourceRevision);
  if(at)history.answers!.push({id:s.id,respondent:s.respondent,status:'CURRENT',choice:j.choiceId,
    position:at,judgmentRef:s.judgmentRef});
 }
 return slots;
}

type Frame={policy:LinkedPolicy;slots:Map<string,Bag>;
 anchors:{battleId:string;eventId:string;eventNumber:number;sourceRevision:string;games:string[]}[];
 expiresMs:number};
function visible(s:Bag){
 return {slotId:slotId(s.id),battleId:s.battleId,respondentPlayerId:s.respondent,revision:s.revision,
  state:s.state,opportunityRevision:s.opportunityRevision,family:s.code+(s.track?'_'+s.track:''),
  counterpartPlayerId:s.counterpart,questionContext:version,choices:s.choices,sourceCurrent:true,
  speaker:null,effects:{relationshipDelta:null,officialWrites:false,negativeForSilence:false}};
}

// A question exists only if this exact transaction reconstructed its qualifying
// prefix. Multiple binding questions may share a Battle. No standing or answers
// of the other participant are returned in this projection.
export async function interact(db:Firestore,tx:Transaction,actor:Actor,frame:Frame,questions:Question[],
 mode:'offer'|'list'|'act',r:Bag,now=Date.now()){
 const {policy,slots,anchors}=frame,owner=actor.playerId;
 if(now>=frame.expiresMs||!policy.readers.includes(owner))throw unavailable();
 const opened=questions.some(q=>q.code==='Q08'&&q.respondent===owner)&&
  grandOpening((await tx.get(db.doc('leagueState/'+leagueStateDocumentId))).data()?.personalityRevelation,now).open;
 const candidates=questions.flatMap(q=>{
  if(q.code==='Q08'&&!opened)return [];
  if(q.respondent!==owner||!policy.questionCodes.includes(q.code)||q.counterpart===owner)return [];
  const position=q.anchor??q.after;
  const anchor=anchors[position[0]-1];
  if(!anchor)return [];
  const {battleId,eventId,eventNumber,sourceRevision,games}=anchor;
  const gameId=position[1]===1?games[position[2]-1]:null;
  if(gameId===undefined)return [];
  const base={version,id:q.id,code:q.code,choices:q.choices,track:q.track,account:account(actor),
   policyRevision:policy.revision,respondent:owner,counterpart:q.counterpart,battleId,eventId,eventNumber,sourceRevision,gameId};
  const opportunityRevision=identity(base),prior=slots.get(q.id);
  if(prior&&prior.opportunityRevision!==opportunityRevision)return [];
  return [{q,prior,slot:prior??{...base,opportunityRevision,revision:1,state:'OFFERED',issuedAt:now}}];
 });
 if(mode==='list')return candidates.filter(c=>c.prior).map(c=>visible(c.slot));
 if(mode==='offer'){
  const marker=controls(db,owner);
  const used=(await tx.get(marker)).data()?.occasions??{};
  const selected=candidates.filter(({prior,q,slot})=>!prior&&q.status==='PENDING'&&
    (!reflection(q.code)||!used[slot.eventId]?.length))
   .sort((a,b)=>Number(['Q04','Q07'].includes(b.q.code))-Number(['Q04','Q07'].includes(a.q.code))||
    Number(reflection(a.q.code))-Number(reflection(b.q.code))||
    a.q.after[0]-b.q.after[0]||a.q.id.localeCompare(b.q.id))[0];
  if(!selected)return null;
  const {slot}=selected;
  if(slots.size>=512)throw unavailable();
  if(reflection(slot.code))tx.set(marker,{occasions:{...used,[slot.eventId]:[slot.battleId]}},{merge:true});
  declare(tx,db,'chronicle',owner).create(collection(db,owner).doc(slotId(slot.id)),slot);
  return {offered:true,invitation:visible(slot)};
 }
 const found=candidates.find(c=>c.prior&&slotId(c.slot.id)===r.linkedSlotId);
 if(!found||Object.keys(r).some(k=>!['linkedSlotId','battleId','requestId','expectedRevision','opportunityRevision',
     'action','choiceId','confirmed'].includes(k))||typeof r.requestId!=='string'||!/^[-\w]{1,128}$/.test(r.requestId))throw unavailable();
 const {slot,q}=found;
 if(slot.battleId!==r.battleId||slot.opportunityRevision!==r.opportunityRevision)throw unavailable();
 const requestDigest=digest(r);
 if(slot.lastRequest===requestDigest)return {success:true,revision:slot.revision,state:slot.state,idempotent:true};
 if(slot.revision!==r.expectedRevision||!['OFFERED','DEFERRED'].includes(slot.state)||q.status!=='PENDING'||
    !['SUBMIT','DECLINE','DEFER'].includes(r.action)||now<slot.issuedAt)throw unavailable();
 const ref=collection(db,owner).doc(slotId(slot.id));
 const next:Bag={...slot,revision:slot.revision+1,lastRequest:requestDigest,state:r.action==='DEFER'?'DEFERRED':'DECLINED'};
 if(r.action==='SUBMIT'){
  if(r.confirmed!==true||!q.choices.includes(r.choiceId))throw unavailable();
  const judgment={authorPlayerId:owner,opportunityRevision:slot.opportunityRevision,choiceId:r.choiceId,
    explicitBindingConfirmation:true,at:now,requestId:r.requestId};
  next.state='SUBMITTED';next.judgmentRef=digest(judgment);
  declare(tx,db,'chronicle',owner).create(ref.collection('judgments').doc('v1'),judgment);
 }else if('choiceId' in r||'confirmed' in r)throw unavailable();
 declare(tx,db,'chronicle',owner,slot,r.action).set(ref,next);
 return {success:true,revision:next.revision,state:next.state,idempotent:false};
}

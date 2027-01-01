/** Pure Social V1 historical allocator. Consumes SHARED_1 Claim records with server-authenticated chapter wrappers.
 * Synthetic policy values are injected; there are deliberately no numerical defaults or Firestore writes.
 */
import {turningPoints} from './turningPoints.js';
import {linkedVoices} from './linkedVoices.js';
import {admitSpeech,trialGates} from './councilTrial.js';
import {createHash} from 'node:crypto';
export const VERSION='AOF_SOCIAL_V1_HISTORY_1';
const TRACKS={REPUTATION:['GALLANTRY','CRUELTY','CHIVALRY'],RELATIONSHIP:['RIVALRY','HOSTILITY','BOND']};
const sorted=x=>Array.isArray(x)?x.map(sorted):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])])):x;
const encode=x=>JSON.stringify(sorted(x));
const hash=x=>createHash('sha256').update(encode(x)).digest('hex');
const key=s=>s.system==='REPUTATION'?encode(['R',s.track,s.playerId]):encode(['D',s.track,s.fromPlayerId,s.toPlayerId]);
const reverse=s=>key({...s,fromPlayerId:s.toPlayerId,toPlayerId:s.fromPlayerId});
const pair=s=>encode([s.fromPlayerId,s.toPlayerId].sort());
// Game document IDs are scoped to their authoritative league Battle/Match.
const gameKey=row=>encode([row.battleId,row.gameId]);
const cmp=(a,b)=>{for(let i=0;i<a.length;i++) if(a[i]!==b[i])return a[i]-b[i];return 0;};
const nonnegative=n=>Number.isFinite(n)&&n>=0;
const positive=n=>nonnegative(n)&&n>0;
const trusted=(p,approvals)=>p?.status==='APPROVED'&&!!p.approvalRef&&approvals.some(a=>a.status==='APPROVED'&&
  a.policyVersion===p.policyVersion&&a.configurationVersion===p.configurationVersion&&a.approvalRef===p.approvalRef);
const refKey=r=>[r.kind,r.id,r.revision,r.digest].join(':');
function ensure(cond,reason){if(!cond)throw Error(reason);}
export function validateCalibration(c){
 ensure(c&&typeof c.version==='string'&&c.version&&c.policy&&['PROPOSED','APPROVED'].includes(c.policy.status),'CALIBRATION_REQUIRED');
 for(const [system,names] of Object.entries(TRACKS))for(const track of names){
  const t=c.stages?.[system]?.[track],budget=system==='REPUTATION'?c.budgets?.reputationBattle?.[track]:c.budgets?.relationshipEvent?.[track];
  const extraDown=system==='RELATIONSHIP'&&track==='HOSTILITY'&&c.budgets?.reputationEvent?1:0;
  ensure(t&&Array.isArray(t.up)&&t.up.length&&Array.isArray(t.down)&&t.up.length+extraDown===t.down.length&&
   t.up.every(positive)&&t.down.every(positive)&&budget&&nonnegative(budget.STRENGTHEN)&&nonnegative(budget.WEAKEN),'CALIBRATION_'+track);
  if(c.budgets?.reputationEvent&&system==='REPUTATION')
   ensure(positive(c.budgets.reputationEvent[track])&&budget.WEAKEN===0,'PERMANENT_REPUTATION_'+track);
  if(system==='RELATIONSHIP'){
   ensure(t.up.length>=3&&t.up.every((v,i)=>i===0||v>t.up[i-1]),'BOUNDARIES_'+track);
   for(let n=3;n<=t.up.length;n++)ensure(Number.isSafeInteger(t.reciprocity?.[n])&&t.reciprocity[n]>=1&&
    (n===3||t.reciprocity[n]>=t.reciprocity[n-1]),'RECIPROCITY_'+track+'_'+n);
  }
 }
 ensure(c.treachery&&nonnegative(c.treachery.consumptionUnits)&&Number.isSafeInteger(c.treachery.maximumStage)&&
  c.treachery.maximumStage>=3&&c.treachery.maximumStage<=c.stages.RELATIONSHIP.HOSTILITY.down.length,'TREACHERY_CALIBRATION');
 for(const [id,r] of Object.entries(c.rules??{}))ensure(id&&TRACKS[r.system]?.includes(r.track)&&['STRENGTHEN','WEAKEN'].includes(r.effect)&&
  r.bands&&Object.values(r.bands).length&&Object.values(r.bands).every(positive),'RULE_'+id);
 return c;
}
function select(chapters){const map=new Map();for(const c of chapters){
 ensure(c.battleId===c.matchId&&c.battleId&&c.gameId&&c.eventId&&c.seasonId&&c.sourceAuthority&&
  Number.isSafeInteger(c.revision)&&c.revision>=0&&['READY','DISPUTED','WITHDRAWN'].includes(c.state),'INVALID_CHAPTER');
 const id=gameKey(c),prev=map.get(id);if(!prev||prev.revision<c.revision)map.set(id,c);
 else if(prev.revision===c.revision&&encode(prev)!==encode(c))throw Error('CONFLICTING_CHAPTER');
 }const guids=new Map();for(const c of map.values())if(c.state==='READY'&&c.gameGuid){
 const prior=guids.get(c.gameGuid);ensure(!prior||prior===gameKey(c),'DUPLICATE_POV_GAME');guids.set(c.gameGuid,gameKey(c));
 }return map;}
function subjectState(subject){return {subject,stage:0,peak:0,upBank:0,downBank:0,transitions:[],status:'VERIFIED',
 careerUnits:subject.system==='REPUTATION'?0:null,
 currentStage:0,lastVerifiedHistoricalStage:0,pendingReasons:[]};}
function canUp(s,t,credits,at){const level=s.stage+1;if(level>t.up.length)return false;if(s.subject.system==='REPUTATION'||level<3)return true;
 if(credits.recognise)return credits.recognise(s,t,at);
 if(credits.opposing?.(s.subject)?.stage>=3)return false;
 if(level===3&&credits.unilateral?.(s.subject))return true;
 const minimum=t.reciprocity[level];return (credits.get(key(s.subject))?.size??0)>=minimum&&
 (credits.get(reverse(s.subject))?.size??0)>=minimum;}
function cross(s,t,credits,at,ack,approved){
 while(s.stage<t.up.length&&s.upBank+1e-9>=t.up[s.stage]&&canUp(s,t,credits,at)){
 credits.spend?.(s,t.up[s.stage]);
 s.upBank=Math.max(0,s.upBank-t.up[s.stage]);s.stage++;s.peak=Math.max(s.peak,s.stage);s.transitions.push({kind:'UP',stage:s.stage,at});}
 while(s.stage>0&&s.downBank+1e-9>=t.down[s.stage-1]){
 if(s.subject.system==='RELATIONSHIP'&&s.subject.track==='RIVALRY'&&s.stage===3&&!ack.has(pair(s.subject)))break;
 s.downBank=Math.max(0,s.downBank-t.down[s.stage-1]);s.stage--;s.transitions.push({kind:'DOWN',stage:s.stage,at});}
 if(approved&&s.subject.system==='RELATIONSHIP'&&s.stage===0)s.downBank=0;
 s.lastVerifiedHistoricalStage=s.stage;
}
function movement(s,n,direction,t,credits,at,ack,approved){
 const directed=s.subject.system==='RELATIONSHIP';
 if(direction==='STRENGTHEN'){
  if(!directed)s.careerUnits+=n;
  const offset=Math.min(n,s.downBank);s.downBank-=offset;
  if(!approved||!directed||s.stage<t.up.length)s.upBank+=n-offset;
 }else {const offset=Math.min(n,s.upBank);credits.spend?.(s,offset);s.upBank-=offset;
  if(!approved||!directed||s.stage>0)s.downBank+=n-offset;}
 cross(s,t,credits,at,ack,approved);
}
function recordReceipt(e,kind,requested,allocated,stage,revision,inputDigest,config,budgetKey=null,reciprocityKey=null){
 const claim=e.claim, signed=kind==='MOVEMENT'?(claim.effect==='STRENGTHEN'?allocated:-allocated):null;
 return {receiptId:hash([revision,claim.claimRevision,kind,budgetKey,reciprocityKey]),projectionRevision:revision,inputDigest,
 ruleSetVersion:config.version,policy:config.policy,claimRevision:claim.claimRevision,incidentId:claim.incidentId,
 subject:claim.subject,kind,state:kind==='MOVEMENT'&&!allocated?'CAPPED':'APPLIED',budgetKey,
 requestedUnits:requested,allocatedUnits:allocated,signedDelta:signed,reciprocityKey,stageAfter:stage,
 exceptionalAuthority:kind==='EXCEPTIONAL_STAGE'?'STRICT_TREACHERY':null,historicalPosition:claim.historicalPosition,
 reasonCodes:kind==='MOVEMENT'&&!allocated?['BUDGET_EXHAUSTED']:[]};
}
/** Evaluate the full current authoritative history. An approved policy requires a trusted external approval registry. */
export function evaluateHistory(input={}){
 if(!input.linkedHistory?.reconciliation&&!input.linkedHistory?.ruptures?.length&&
   !input.linkedHistory?.escalations?.some(e=>e.kind==='GRUDGE_MATCH'))return replay(input);
 // Eligibility depends on the earlier directed standing. Reuse this same
 // allocator until all the earlier help and its interpretations are stable.
 let prior=new Map();
 for(let i=0;i<=(input.effects?.length??0)+(input.linkedHistory.statements?.length??0)+1;i++){
  const next=new Map();
  const result=replay(input,{prior,next});
  if(encode([...next])===encode([...prior]))return result;
  prior=next;
 }
 throw Error('UNRESOLVED_HELP_HISTORY');
}
function replay({linkedHistory,councilTrial,chapters=[],effects=[],actorWitnesses=[],eventContributions=[],treachery=[],acknowledgments=[],calibration,trustedApprovals=[]},help){
 const cfg=validateCalibration(calibration),active=select(chapters),publishable=trusted(cfg.policy,trustedApprovals);
 const approved=!!cfg.budgets.reputationEvent;
 ensure((!approved||!publishable)&&(!eventContributions.length||approved),'EVENT_CONTRIBUTIONS_PRIVATE_ONLY');
 const contextual=!!(linkedHistory||councilTrial);
 if(linkedHistory)ensure(!councilTrial&&linkedHistory.version==='LINKED_HISTORY_1'&&linkedHistory.complete===true,'INVALID_LINKED_HISTORY');
 if(contextual)ensure(approved&&!publishable&&cfg.version==='AOF_LIVING_HISTORY_SOCIAL_CALIBRATION_V1','PRIVATE_TRIAL_ONLY');
 const unique=a=>[...new Map(a.map(v=>[encode(v),v])).values()].sort((a,b)=>encode(a).localeCompare(encode(b)));
 const inputDigest=hash({...(linkedHistory?{linkedHistory:Object.fromEntries(Object.entries(linkedHistory).map(([k,v])=>[k,Array.isArray(v)?unique(v):v]))}:{}),...(councilTrial?{councilTrial:{...councilTrial,statements:unique(councilTrial.statements),battles:unique(councilTrial.battles)}}:{}),chapters:unique([...active.values()]),effects:unique(effects),actorWitnesses:unique(actorWitnesses),
 ...(eventContributions.length?{eventContributions:unique(eventContributions)}:{}),
 treachery:unique(treachery),acknowledgments:unique(acknowledgments),calibration});
 const revision=hash([VERSION,inputDigest]),states=new Map(),pending=new Map(),barriers=new Map(),verifiedPrefixes=new Set(),credits=new Map(),ack=new Set();

 const receipts=[],audit=[],claims=[],extras=[],consumption=[];
 const state=s=>{const k=key(s);if(!states.has(k))states.set(k,subjectState(s));return states.get(k);};
 const voices=linkedHistory&&linkedVoices(linkedHistory,{key,hash,encode,cmp,credits,audit,states,state,unique,help});
 const limit=voices?.limit??(councilTrial?trialGates(states,key,credits):null);
 // Unknown Game-local order blocks only that Game and its dependent successors.
 const unknownAt=c=>c?.order&&[c.order.event,c.order.battle,c.order.game].every(Number.isSafeInteger)
  ?[c.order.event,c.order.battle,c.order.game,-1,-1]:[-Infinity,-Infinity,-Infinity,-Infinity,-Infinity];
 const pend=(s,reason,at=null)=>{const k=key(s);state(s);const p=pending.get(k)??new Set();p.add(reason);pending.set(k,p);
  const b=at??[-Infinity,-Infinity,-Infinity,-Infinity,-Infinity],old=barriers.get(k);
  if(!old||cmp(b,old)<0)barriers.set(k,b);};
 const blocked=(s,at)=>{
  const b=barriers.get(key(s));
  if(b&&cmp(at,b)>=0)return true;
  if(contextual&&['BOND','HOSTILITY'].includes(s.track)){
   const opposing=barriers.get(key({...s,track:s.track==='BOND'?'HOSTILITY':'BOND'}));
   if(opposing&&cmp(at,opposing)>=0){pend(s,'OPPOSING_HISTORY_PENDING',at);return true;}
  }
  return false;
 };
 const source=(row)=>{const c=active.get(gameKey(row));return c&&c.state==='READY'&&c.sourceAuthority===row.sourceAuthority&&
 c.battleId===row.battleId&&c.eventId===row.eventId?c:null;};
 const position=(c,p)=>c?.order&&[c.order.event,c.order.battle,c.order.game].every(Number.isSafeInteger)&&
 p?.order==='ORDERED'&&p.leagueOrderKey===c.order.key&&Number.isSafeInteger(p.recordingAtMs)&&
 Number.isSafeInteger(p.operationOrdinal)?[c.order.event,c.order.battle,c.order.game,p.recordingAtMs,p.operationOrdinal]:null;
 const turning=linkedHistory&&turningPoints(linkedHistory,{key,encode,unique,state,source,position,blocked,credits});
 const observed=new Map();
 for(const row of effects){const c=row.claim,s=c?.subject;
 ensure(s&&TRACKS[s.system]?.includes(s.track)&&
 (s.system==='REPUTATION'?!!s.playerId:!!s.fromPlayerId&&!!s.toPlayerId&&s.fromPlayerId!==s.toPlayerId),'INVALID_SUBJECT');
 const ch=source(row);if(!ch){audit.push({claimId:c.claimId,reason:'INACTIVE_SOURCE'});continue;}
 if(c.decision!=='QUALIFIED'){audit.push({claimId:c.claimId,reason:'NOT_ADMITTED'});continue;}
 if(c.policy.policyVersion!==cfg.policy.policyVersion||c.policy.configurationVersion!==cfg.policy.configurationVersion||
 c.policy.status!==cfg.policy.status||c.policy.approvalRef!==cfg.policy.approvalRef){pend(s,'POLICY_MISMATCH',unknownAt(ch));continue;}
 const rule=cfg.rules[c.ruleId];if(!rule||rule.eventDerived||rule.system!==s.system||rule.track!==s.track||rule.effect!==c.effect||
 !positive(rule.bands[c.significanceBandId])){pend(s,'UNCONFIGURED_EFFECT',unknownAt(ch));continue;}
 const mayReciprocate=s.system==='RELATIONSHIP'&&c.effect==='STRENGTHEN'&&(!approved||rule.reciprocityEligible===true);
 const at=position(ch,c.historicalPosition);if(!at){
  pend(s,'ORDER_UNAVAILABLE',unknownAt(ch));
  if(mayReciprocate&&c.reciprocity?.decision!=='INELIGIBLE')
   pend({...s,fromPlayerId:s.toPlayerId,toPlayerId:s.fromPlayerId},'RECIPROCITY_ORDER_UNAVAILABLE',unknownAt(ch));
  continue;}
 const old=observed.get(c.claimId);if(old&&encode(old)!==encode(row))throw Error('CONFLICTING_CLAIM_ID');observed.set(c.claimId,row);
 if(voices&&['H3','B4'].includes(c.ruleId)){audit.push({claimId:c.claimId,reason:'REQUIRES_CONTEXT'});continue;}
 if(councilTrial&&['H3','B4'].includes(c.ruleId)){
  const meaning=councilTrial.interpretations?.find(i=>i.incidentId===c.incidentId&&i.revision===c.claimRevision&&
   i.battleId===row.battleId&&i.respondent===s.fromPlayerId&&i.counterpart===s.toPlayerId&&i.status==='CURRENT'&&
   i.answer===(c.ruleId==='H3'?'SOFTENED':'RUPTURE')&&i.qualifiedLaterDevelopment===true);
  if(!meaning){audit.push({claimId:c.claimId,reason:'NO_AFFECTED_INTERPRETATION'});continue;}
  if(meaning.at?.length!==5||!meaning.at.every(Number.isSafeInteger)||cmp(meaning.at,at)<=0){pend(s,'ANSWER_ORDER_UNKNOWN',at);continue;}
  at.splice(0,5,...meaning.at);
 }
 const own=mayReciprocate&&c.reciprocity?.decision==='ELIGIBLE'&&
 c.reciprocity.independentActorRefs?.some(ref=>actorWitnesses.some(w=>w.qualification==='QUALIFIED'&&
 w.claimId===c.claimId&&w.incidentId===c.incidentId&&w.battleId===row.battleId&&
 w.actorPlayerId===s.fromPlayerId&&refKey(ref)===refKey(w.ref)));
 claims.push({kind:'MOVE',claim:c,row,ch,at,units:rule.bands[c.significanceBandId],own,
 group:encode([row.battleId,c.contributionKey,key(s),c.effect]),subject:s});}
 const eventByBattle=new Map();
 for(const row of unique(eventContributions)){
  const rule=cfg.rules[row.ruleId],ch=source(row);
  ensure(rule?.eventDerived&&rule.effect==='STRENGTHEN'&&positive(rule.bands[row.significanceBandId])&&
   row.actorPlayerId&&row.targetPlayerId&&row.actorPlayerId!==row.targetPlayerId&&row.contributionKey&&
   /^[a-f0-9]{64}$/.test(row.evidenceRevision),'INVALID_EVENT_CONTRIBUTION');
  if(!ch)continue;
  const subject=rule.system==='REPUTATION'?{system:rule.system,track:rule.track,playerId:row.actorPlayerId}:
   {system:rule.system,track:rule.track,fromPlayerId:row.actorPlayerId,toPlayerId:row.targetPlayerId};
  const at=position(ch,{order:'ORDERED',leagueOrderKey:ch.order?.key,
   recordingAtMs:Number.MAX_SAFE_INTEGER,operationOrdinal:0});
  if(!at){pend(subject,'ORDER_UNAVAILABLE',unknownAt(ch));continue;}
  // Design 10 §9.4 is a separately pinned private interpretation of
  // completed choices. Leave the existing approved calibration untouched.
  const role=linkedHistory?.contestVersion==='PLAYED_CONTEST_1'?row.contestRole:null;
  const played=row.ruleId==='R1'&&['ISSUER','ACCEPTOR'].includes(role);
  const contest=played||role==='ELIMINATOR'&&row.ruleId==='R3'||role==='SERVICE'&&row.ruleId==='B3';
  const units=contest?(role==='ISSUER'&&row.significanceBandId==='1'?2:1):rule.bands[row.significanceBandId];
  const move={kind:'MOVE',claim:{claimId:'event-'+hash(row),effect:rule.effect,...(contest?{ruleId:row.ruleId}:{})},row,ch,at,subject,
   units,played,own:false,
   group:encode([row.battleId,row.contributionKey,key(subject),rule.effect]),
   contest:contest?encode([row.eventId,key(subject)]):rule.voluntaryContest?encode([row.eventId,row.actorPlayerId,row.targetPlayerId]):null};
  const k=contest?move.contest:encode([row.battleId,key(subject)]),past=eventByBattle.get(k);
  if(!past||move.units>past.units||contest&&move.units===past.units&&cmp(at,past.at)<0)eventByBattle.set(k,move);
 }
 claims.push(...eventByBattle.values());
 if(councilTrial)admitSpeech(councilTrial,claims,hash,key,encode,pend,audit);
 // V2 testimony may raise an incident's total only from the moment of speech.
 // Keep the accepted non-speech selector intact, including its independent actor proof.
 const byGroup=new Map();for(const e of claims){
 if(e.speech)continue;
 const prev=byGroup.get(e.group);
 if(!prev){byGroup.set(e.group,{...e,reciprocityProof:e.own?e:null});continue;}
 const winner=e.units>prev.units||(e.units===prev.units&&cmp(e.at,prev.at)<0)?e:prev;
 const ownProof=[prev.reciprocityProof,e.own?e:null].filter(Boolean).sort((a,b)=>cmp(a.at,b.at))[0]??null;
 byGroup.set(e.group,{...winner,reciprocityProof:ownProof});}
 const movements=[...byGroup.values()];
 if(voices)voices.resolve(claims,byGroup,movements,pend,extras);
 if(councilTrial)for(const e of claims.filter(x=>x.speech)){
  const earlier=byGroup.get(e.group);
  if(!earlier){movements.push(e);continue;}
  if(cmp(earlier.at,e.at)>=0){pend(e.subject,'SPEECH_OVERLAP_ORDER',e.at);continue;}
  movements.push({...e,total:e.units,units:Math.max(0,e.units-earlier.units)});
 }
 for(const row of treachery){const s={system:'RELATIONSHIP',track:'HOSTILITY',fromPlayerId:row.victimPlayerId,toPlayerId:row.responsiblePlayerId};
 const ch=source(row);if(!ch)continue;const at=position(ch,row.historicalPosition);if(!at){pend(s,'TREACHERY_ORDER_UNKNOWN',unknownAt(ch));continue;}
 const required=['effectiveMutualAlliance','unilateralRupture','orderedHostility','kingLoss','responsibility','associatedIncident','eligibleModeAndIdentity'];
 if(!row.qualifierVersion||!row.incidentId||!row.incidentRevision||row.qualifiedByStrictResolver!==true||
 row.strictProofRef?.kind!=='STRICT_PROOF'||!required.every(k=>row.strictGates?.[k]===true)||
 (voices?!voices.betrayal(row,ch,at):row.victimJudgment!=='BETRAYED'||row.bindingVictimJudgmentRef?.kind!=='JUDGMENT')){
 audit.push({incidentId:row.incidentId,reason:'STRICT_TREACHERY_NOT_QUALIFIED'});continue;}
 const incidentKey=encode([row.incidentId,row.victimPlayerId,row.responsiblePlayerId]);
 const duplicate=extras.find(e=>e.kind==='TREACHERY'&&e.incidentKey===incidentKey);
 if(duplicate){ensure(encode(duplicate.row)===encode(row),'CONFLICTING_TREACHERY');continue;}
 extras.push({kind:'TREACHERY',subject:s,row,ch,at,incidentKey});}
 for(const row of acknowledgments){const ch=source(row);if(!ch)continue;const s={system:'RELATIONSHIP',track:'RIVALRY',fromPlayerId:row.fromPlayerId,toPlayerId:row.toPlayerId};
 const at=position(ch,row.historicalPosition);if(!at){pend(s,'ACK_ORDER_UNKNOWN',unknownAt(ch));
  pend({...s,fromPlayerId:s.toPlayerId,toPlayerId:s.fromPlayerId},'ACK_ORDER_UNKNOWN',unknownAt(ch));continue;}
 if(row.qualification==='QUALIFIED'&&row.acknowledgedSuperiorPlayerId===row.toPlayerId&&row.explicitStructuredJudgmentRef?.kind==='JUDGMENT')
 extras.push({kind:'ACK',subject:s,row,ch,at});}
 if(contextual)for(const e of (voices?movements:claims).filter(x=>!x.adjustment&&x.speech?.slot==='grievance'))
  extras.push({...e,kind:'ANCHOR'});
 const seenCredits=new Set();for(const e of movements.flatMap(m=>m.reciprocityProof?[m.reciprocityProof]:[]).sort((a,b)=>cmp(a.at,b.at))){
 const recipKey=encode([e.ch.eventId,pair(e.subject),e.subject.track,e.subject.fromPlayerId,e.subject.toPlayerId]);
 if(seenCredits.has(recipKey))continue;seenCredits.add(recipKey);
 extras.push({kind:'RECIP',subject:e.subject,row:e.row,claim:e.claim,ch:e.ch,at:e.at,recipKey});}
 // Event allocation reserves all Treachery claims ahead of ordinary Hostility strengthening.
 const spent=new Map(),eventSpent=new Map(),voluntaryContests=new Set();const budgetKey=e=>e.subject.system==='REPUTATION'
 ?encode(['REPUTATION',e.row.battleId,e.subject.playerId,e.subject.track,e.claim.effect])
 :encode(['RELATIONSHIP',e.row.eventId,pair(e.subject),e.subject.track,e.subject.fromPlayerId,e.subject.toPlayerId,e.claim.effect]);
 for(const x of extras.filter(e=>e.kind==='TREACHERY').sort((a,b)=>cmp(a.at,b.at))){
 const k=encode(['RELATIONSHIP',x.row.eventId,pair(x.subject),'HOSTILITY',x.subject.fromPlayerId,x.subject.toPlayerId,'STRENGTHEN']);
 const cap=cfg.budgets.relationshipEvent.HOSTILITY.STRENGTHEN,used=spent.get(k)??0;
 const n=Math.max(0,Math.min(cap-used,cfg.treachery.consumptionUnits));spent.set(k,used+n);
 consumption.push({incidentId:x.row.incidentId,budgetKey:k,requestedUnits:cfg.treachery.consumptionUnits,
 allocatedUnits:n,unappliedUnits:cfg.treachery.consumptionUnits-n});}
 for(const e of movements.sort((a,b)=>cmp(a.at,b.at)||(contextual?encode(a).localeCompare(encode(b)):0))){const k=budgetKey(e),budget=e.subject.system==='REPUTATION'
 ?cfg.budgets.reputationBattle[e.subject.track]:cfg.budgets.relationshipEvent[e.subject.track];
 const used=spent.get(k)??0;
 const eventKey=encode([e.row.eventId,key(e.subject)]);
 const inEvent=eventSpent.get(eventKey)??0;
 const eventCap=approved&&e.subject.system==='REPUTATION'?cfg.budgets.reputationEvent[e.subject.track]:Infinity;
 const repeated=e.contest&&voluntaryContests.has(e.contest);
 if(e.contest)voluntaryContests.add(e.contest);
 e.budgetKey=k;e.allocated=repeated?0:Math.max(0,Math.min(e.units,budget[e.claim.effect]-used,eventCap-inEvent));
 if(limit)e.allocated=limit(e,e.allocated);
 if(contextual)audit.push({claimId:e.claim.claimId,reason:voices?'LINKED_ALLOCATION':'TRIAL_ALLOCATION',track:e.subject.track,
  ...(voices?{subject:e.subject,source:e.sourceId,adjustment:!!e.adjustment}:{}),origin:e.reflection?'CHRONICLE':e.speech?'SPEECH':voices&&e.row.contestRole?'CONTEST':'INDEPENDENT',at:e.at,total:e.total??e.units,units:e.units,allocated:e.allocated});
 spent.set(k,used+e.allocated);eventSpent.set(eventKey,inEvent+e.allocated);}
// Own-episode movement and reciprocity are atomic, not an invented tie.
 // Otherwise, kind/lexical sorting never resolves consequential same-instant order.
 const timelineItems=[...movements,...extras,...(turning?.entries()??[]),...(voices?.escalations(source,position)??[])];
 function dependent(a,b){
  // A single grievance resolves the linked weakening and grade together.
  if(a.speech?.slot==='grievance'&&a.speech===b.speech&&a.kind==='MOVE'&&b.kind==='MOVE'&&
    a.claim.incidentId===b.claim.incidentId&&a.subject.track!==b.subject.track)return false;
  if((a.claim?.ruleId==='H3'&&b.claim?.ruleId==='B1'||a.claim?.ruleId==='B1'&&b.claim?.ruleId==='H3')&&
    a.claim.incidentId===b.claim.incidentId&&a.row.sourceAuthority===b.row.sourceAuthority&&
    a.subject.fromPlayerId===b.subject.fromPlayerId&&a.subject.toPlayerId===b.subject.toPlayerId)return false;
  if(a.kind==='TURNING_POINT'||b.kind==='TURNING_POINT')
   return pair(a.subject)===pair(b.subject)&&a.subject.track===b.subject.track;
  if(a.kind==='ESCALATION'||b.kind==='ESCALATION')return a.kind===b.kind&&pair(a.subject)===pair(b.subject)&&a.subject.track===b.subject.track;
  if(a.speech&&b.speech&&a.subject.track==='CHIVALRY'&&b.subject.track==='CHIVALRY'&&a.row.eventId===b.row.eventId)return false;
  if(a.kind==='ANCHOR'||b.kind==='ANCHOR')return false;
  if(contextual&&credits.opposing&&a.subject.fromPlayerId&&a.subject.fromPlayerId===b.subject.fromPlayerId&&
     a.subject.toPlayerId===b.subject.toPlayerId&&a.subject.track!==b.subject.track&&
     [a.subject.track,b.subject.track].every(t=>['BOND','HOSTILITY'].includes(t)))return true;
  if(a.kind==='RECIP'&&b.kind==='MOVE'&&a.claim.claimId===b.claim.claimId)return false;
  if(b.kind==='RECIP'&&a.kind==='MOVE'&&a.claim.claimId===b.claim.claimId)return false;
  if(key(a.subject)===key(b.subject))return true;
  const x=a.subject,y=b.subject;
  if(x.system!=='RELATIONSHIP'||y.system!=='RELATIONSHIP'||x.track!==y.track||pair(x)!==pair(y))return false;
  return a.kind==='RECIP'||b.kind==='RECIP'||(x.track==='RIVALRY'&&(a.kind==='ACK'||b.kind==='ACK'));
 }
 for(let i=0;i<timelineItems.length;i++)for(let j=0;j<i;j++){
  const a=timelineItems[i],b=timelineItems[j];
  if(cmp(a.at,b.at)===0&&dependent(a,b)){
   pend(a.subject,'AMBIGUOUS_SAME_MOMENT',a.at);
   pend(b.subject,'AMBIGUOUS_SAME_MOMENT',b.at);
  }
 }
 const rank={TURNING_POINT:5,ESCALATION:4,ANCHOR:-1,RECIP:0,MOVE:1,TREACHERY:2,ACK:3};const timeline=timelineItems
 .sort((a,b)=>cmp(a.at,b.at)||rank[a.kind]-rank[b.kind]||encode(a).localeCompare(encode(b)));
 for(const e of timeline){const s=state(e.subject);if(blocked(e.subject,e.at))continue;
 verifiedPrefixes.add(key(e.subject));
 const t=cfg.stages[e.subject.system][e.subject.track];
 if(e.kind==='TURNING_POINT'){turning.apply(e);continue;}
 turning?.contact(e);
 if(voices)voices.observe(e);
 if(e.kind==='ESCALATION'){voices.reckoning(e,cfg,blocked);continue;}
 if(e.kind==='ANCHOR'){
  credits.anchor(e);cross(s,t,credits,e.at,ack,approved);
 }else if(e.kind==='RECIP'){
 const k=key(e.subject),set=credits.get(k)??new Set();set.add(e.row.eventId);credits.set(k,set);
 if(publishable)receipts.push(recordReceipt(e,'RECIPROCITY',null,null,null,revision,inputDigest,cfg,null,e.recipKey));
 for(const dir of [k,reverse(e.subject)]){const other=states.get(dir);if(other&&!blocked(other.subject,e.at))cross(other,cfg.stages.RELATIONSHIP[other.subject.track],credits,e.at,ack,approved);}
 }else if(e.kind==='MOVE'){
 if(e.allocated)movement(s,e.allocated,e.claim.effect,t,credits,e.at,ack,approved);
 if(e.played){
  // The chosen contest may complete the final missing Event in
  // either direction even when the drama budget is already exhausted.
  for(const dir of [key(e.subject),reverse(e.subject)]){
   const other=states.get(dir);
   if(other&&!blocked(other.subject,e.at))cross(other,t,credits,e.at,ack,approved);
  }
 }
 if(s.dormant&&!s.stage)s.dormant=false;
 if(contextual&&e.claim.effect==='WEAKEN'&&s.stage<3){
  const other=credits.opposing(e.subject);
  if(other&&!blocked(other.subject,e.at))cross(other,cfg.stages.RELATIONSHIP[other.subject.track],credits,e.at,ack,approved);
 }
 if(publishable)receipts.push(recordReceipt(e,'MOVEMENT',e.units,e.allocated,s.stage,revision,inputDigest,cfg,e.budgetKey));
 }else if(e.kind==='ACK'){
 ack.add(pair(e.subject));for(const dir of [key(e.subject),reverse(e.subject)]){
 const other=states.get(dir);if(other&&!blocked(other.subject,e.at))cross(other,cfg.stages.RELATIONSHIP.RIVALRY,credits,e.at,ack,approved);}
 }else if(e.kind==='TREACHERY'){
 if(contextual&&credits.opposing(s.subject)?.stage>=3&&!voices?.crossing(s,e.at)){
  pend(e.subject,'STRICT_TREACHERY_AWAITING_BOND_RESOLUTION',e.at);continue;
 }
 const after=s.stage<3?3:Math.min(cfg.treachery.maximumStage,s.stage+1);
 if(after>s.stage&&s.downBank>0){
  // Earlier qualified cooling cannot be silently erased or carried into the
  // exceptional stage without approved semantics. Preserve historical prefix.
  pend(e.subject,'TREACHERY_PREEXCEPTION_WEAKENING_UNCONFIGURED',e.at);continue;
 }
 if(after>s.stage){s.stage=after;
 s.peak=Math.max(s.peak,after);s.transitions.push({kind:'EXCEPTIONAL_UP',stage:after,at:e.at});}
 if(publishable){const synthetic={claim:{claimRevision:e.row.incidentRevision,incidentId:e.row.incidentId,
 subject:e.subject,effect:'STRENGTHEN',historicalPosition:e.row.historicalPosition}};
 receipts.push(recordReceipt(synthetic,'EXCEPTIONAL_STAGE',null,null,s.stage,revision,inputDigest,cfg));}
 }}
 const projections=[...states].map(([k,{careerUnits,...s}])=>({...s,...(approved?{careerUnits}:{}),currentStage:pending.has(k)?null:s.stage,
 lastVerifiedHistoricalStage:pending.has(k)&&!verifiedPrefixes.has(k)?null:s.stage,status:pending.has(k)?'PENDING':'VERIFIED',
 pendingReasons:[...(pending.get(k)??[])],reciprocityEvents:s.subject.system==='RELATIONSHIP'?(credits.get(k)?.size??0):null}))
 .sort((a,b)=>key(a.subject).localeCompare(key(b.subject)));
 return {...(voices?{questions:voices.questions,pairCandidates:voices.pairCandidates}:{}),version:VERSION,sharedContract:'AOF_SOCIAL_V1_SHARED_1',inputDigest,projectionRevision:revision,
 policy:cfg.policy,publicationAllowed:publishable,officialWrites:false,projections,receipts:publishable?receipts:[],
 simulation:publishable?null:{receiptPublicationBlocked:true},consumption,audit};
}

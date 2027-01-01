import type {Transaction,Firestore} from 'firebase-admin/firestore';
import type {LinkedHistory} from '../engines/socialV1History/history.js';
import type {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {qualifiedHostedSkillMoment,readHostedSkillPolicy} from '../engines/chronicleHostedSkill.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {declarations,readEvidence} from '../services/evidenceReader.js';
import {invitationSlotId} from '../domain/socialV1.js';
import {FORMAL_DUEL_VERSION} from '../domain/formalDuel.js';
import {contractNamesBattle,standaloneBattle,qualifyThreeBattleLosses,verifiedOccurrence,occasionId} from './battleOccurrence.js';
import {deriveScopedOccurrenceOrders} from './socialScheduleOrder.js';
import {projectSharedSocialSourceEvidence} from './socialEvidenceV1.js';
import {readQuestionRecords} from './linkedQuestions.js';
import {roster,councilAudience,CouncilUnavailable} from '../queries/councilAudience.js';
import {type LinkedPolicy,mayReplay,sharedRecording,sharedDeed,linkedPath,linkedPolicy,skillChoices,unavailable} from './linkedHistoryPolicy.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
type Input=Parameters<typeof collectMyCurrentBattleHistory>[0];
type Bag=Record<string,any>;
const millis=(v:any)=>v instanceof Date?v.getTime():v?.toMillis?.();
const same=(a:unknown,b:unknown)=>digest(a??null)===digest(b??null);
const id=(s:unknown):s is string=>typeof s==='string'&&/^[-\w]{1,200}$/.test(s);

// A common occurrence axis for all tracks. A testimony between two Battles
// occupies its own later slot, even if its subject is a much earlier Battle.
export function voicePosition(times:{startMs:number;endMs:number}[],at:number,anchor:number){
 if(!Number.isSafeInteger(at)||anchor<1||anchor>times.length||times[anchor-1].endMs>=at)throw unavailable();
 let rank=0;
 for(const t of times){
  if(t.endMs<at){rank++;continue;}
  if(t.startMs<=at)throw unavailable();
 }
 if(rank<anchor||times.slice(rank).some(t=>t.endMs<at))throw unavailable();
 return [rank,2,0,at,0];
}

// The narrow, immutable subset of an explicit answer. In particular neither
// free text, an older skill choice nor an unconfirmed correction is evidence.
export function boundSkillAnswer(slot:Bag,j:Bag|undefined,revision:string){
 const s=slot.selected,a=slot.judgment;
 if(!j||slot.testOnly!==false||slot.state!=='SUBMITTED'||slot.withdrawnAt||
   slot.correction&&!['RESOLVED','REJECTED'].includes(slot.correction.state)||
   s?.deliveryMode!=='hosted'||s.family!=='SKILL_ACKNOWLEDGMENT'||s.q01?.version!=='Q01_V1'||
   s.q01.policyRevision!==revision||!same(s.q01,a?.q01)||!same(s.q01,j.q01)||
   !a||!Number.isSafeInteger(a.version)||a.version<1||j.version!==a.version||
   j.explicitBindingConfirmation!==true||
   !slot.currentOpportunityRevision||slot.currentOpportunityRevision!==a.opportunityRevision||
   j.opportunityRevision!==a.opportunityRevision||slot.firstOpportunityRevision!==a.opportunityRevision||
   j.choiceId!==a.choiceId||!skillChoices.includes(a.choiceId)||
   j.provenance?.battleId!==slot.battleId||j.provenance.gameId!==s.gameId||j.provenance.sourceHash!==s.sourceHash||
   ![a,j].every(row=>row.authorPlayerId===slot.respondentPlayerId&&row.incidentId===s.incidentId&&
     row.incidentRevision===s.incidentRevision&&row.sourceAuthority===s.sourceAuthority&&row.status==='PENDING'))return null;
 const at=millis(j.at);
 if(!Number.isSafeInteger(at)||!Number.isSafeInteger(millis(slot.createdAt))||at<millis(slot.createdAt))return null;
 return {choice:a.choiceId as string,at,judgmentRef:digest([slot.slotId,a.opportunityRevision,a.version,a.choiceId,at])};
}

// An old Event can lose its audience or its attested roster. This is a
// gap in linked history. Do not convert an access failure or transport error.
export async function replayAudience(db:Firestore,tx:Transaction,actor:Input['actor'],eventId:string,project:string){
 try{
  const battles=await roster(db,tx,actor,eventId);
  return await councilAudience(db,tx,eventId,actor.playerId,actor.authUid,project,battles,Date.now);
 }catch(error){
  if(error instanceof CouncilUnavailable)throw unavailable();
  throw error;
 }
}

/** Only call after councilAudience and roster have been revalidated in tx. */
export async function currentCouncilStatements(db:Firestore,tx:Transaction,policy:LinkedPolicy,owner:string,
 authority:Bag,battle:LinkedHistory['battles'][number],deeds:ReturnType<typeof projectSharedSocialSourceEvidence>['deeds'],
 times:Parameters<typeof voicePosition>[0],anchor:number){
 const {humans,eventId,battleId,seasonId}=battle;
 const statements:LinkedHistory['statements']=[];
 for(const author of humans)for(const slot of ['honour','grievance']){
  if(!mayReplay(policy,owner,author,eventId,authority.decisionRef,'incomingCouncil',slot==='grievance'))continue;
  const key=digest(['speech-v2',eventId,author,slot]);
  const snap=await tx.get(db.doc(declarations.council.path('speech-'+key)));
  if(!snap.exists)continue;
  const r=(await declarations.council.verified(snap,tx)).payload as Bag;
  if(r.battleId!==battleId||r.author!==owner&&r.recipient!==owner)continue;
  if(r.id!==key||r.slot!==slot||r.author!==author||r.eventId!==eventId||r.seasonId!==seasonId||
    r.roster!==authority.roster||r.decisionRef!==authority.decisionRef||r.end!==authority.endMs||
    !humans.includes(r.recipient)||r.author===r.recipient)throw unavailable();
  if(authority.corrections?.[key]===true||r.result!==battle.result)continue;
  if(r.revision!==digest([eventId,author,r.recipient,r.name,battleId,r.available,r.roster,r.end,seasonId,r.incident]))throw unavailable();
  let incident=r.incident;
  if(incident?.sharedDeed){
   const deed=deeds.find(d=>d.actorPlayerId===r.recipient&&d.counterpartPlayerId===author&&d.eventId===eventId&&
     d.battleId===battleId&&d.gameId===incident.gameId&&d.claimId===incident.claimId&&
     d.contributionKey===incident.contributionKey&&d.decision==='SOURCE_ADMITTED'&&sharedDeed(d)===incident.sharedDeed);
   if(!deed)continue;
   // The signed record stays immutable. Resolve its current reader-local
   // commitments for the allocator only after matching the common evidence.
   incident={...incident,authorityRevision:deed.authorityRevision,claimRevision:deed.claimRevision};
  }
  statements.push({id:key,slot,author,recipient:r.recipient,eventId,seasonId,battleId,name:r.name,
   result:r.result,revision:r.revision,at:r.at,available:r.available,end:r.end,words:r.words,incident,
   validity:'CURRENT',position:voicePosition(times,r.at,anchor)});
 }
 return statements;
}

// Occurrence history checks contract identity only. Contest credit needs
// the current verified settlement as well. Never use a dispute, voided
// outcome, earlier revision or uncharged reservation as proof of play.
export function settledDuel(battleId:string,m:Bag,c:Bag|undefined){
 const result=m.canonicalResult;
 if(!c||!contractNamesBattle(battleId,m,c)||c.version!==FORMAL_DUEL_VERSION||c.kind!=='FORMAL_DUEL'||
   c.status!=='RESOLVED'||c.reservation!=='SPENT'||c.feeReview||!c.activatedQualification||
   m.status!=='COMPLETED'||m.activeResultDisputeId||m.replacementMatchId||m.format!=='ONE_V_ONE'||
   !Array.isArray(result?.winningPlayerIds)||result.winningPlayerIds.length!==1||
   ![c.issuerPlayerId,c.opponentPlayerId].includes(result.winningPlayerIds[0])||
   c.outcome?.resultRevision!==(result.revision??1)||!same(c.outcome.winningPlayerIds,result.winningPlayerIds))return null;
 return {battleId,eventId:m.warRoomContractId,issuer:c.issuerPlayerId,opponent:c.opponentPlayerId,
   revision:digest([FORMAL_DUEL_VERSION,m.warRoomContractId,c.revision,c.outcome,c.activatedQualification])};
}

/** Called inside the same transaction that checks the full owner roster, every
 * READY Game, current results, schedules and the social policy. No DTO input. */
export async function collectLinkedReplay(input:Input,tx:Transaction,current:Current,socialRevision:string,
 bound:Parameters<typeof projectSharedSocialSourceEvidence>[1]=[],privateSurface=true){
 const {env,actor}=input,owner=actor.playerId,db:Firestore=input.db;
 const policy=linkedPolicy(env,(await tx.get(db.doc(linkedPath))).data(),owner);
 const skill=readHostedSkillPolicy(env,(await tx.get(db.doc('runtimePolicies/chroniclePrivateSkillV1'))).data());
 if(input.officialBattleIds||!skill||skill.revision!==policy.skillPolicyRevision||socialRevision!==policy.socialPolicyRevision||
   !current.coverage.completeEnumeration||current.pending.length||current.progressionExcludedBattles.length)throw unavailable();
 const deeds=projectSharedSocialSourceEvidence(owner,bound).deeds;
 const all=current.occurrenceBattles;
 if(all.length!==current.battles.length||all.some(b=>!verifiedOccurrence(b)||
   !current.battles.some(row=>row.battleId===b.battleId&&row.gameManifestComplete&&
    row.sources.length===row.gameIds.length&&row.sources.length>0)))throw unavailable();
 const orders=deriveScopedOccurrenceOrders(all,all.map(b=>b.battleId));
 if(orders.some(o=>!o.order))throw unavailable();
 const ranks=new Map(orders.map(o=>[o.battleId,o.order!.event]));
 const ordered=[...all].sort((a,b)=>ranks.get(a.battleId)!-ranks.get(b.battleId)!);
 if(ordered.some((b,i)=>ranks.get(b.battleId)!==i+1))throw unavailable();
 const times=ordered.map(b=>verifiedOccurrence(b)!);
 // Keep a chapter's identity stable when a later Battle is added. A changed
 // ordering or a corrected earlier source still invalidates dependent gates.
 let prefix='LINKED_CHAPTER_1';
 for(const [index,b] of ordered.entries()){
  prefix=digest([prefix,b.battleId,times[index].binding,times[index].revision]);
  for(const order of orders)if(order.battleId===b.battleId&&order.order)
    order.order={...order.order,key:'linked-'+prefix};
 }
 const result:LinkedHistory={version:'LINKED_HISTORY_1',complete:true,pairOwner:owner,reconciliation:policy.reconciliation===true,battles:[],statements:[],issued:[],answers:[],findings:[],escalations:[],skillReflections:[]};
 if(policy.contestVersion)result.contestVersion=policy.contestVersion;
 const reviewedLosses:Bag[]=[];
 const occasions=[...new Set(ordered.map(b=>occasionId(b.match)))];
 const audiences=new Map<string,Bag|null>();
 let expiresMs=policy.expiresMs;
 const losses=new Map<string,ReturnType<typeof qualifyThreeBattleLosses>>();
 for(const [index,b] of ordered.entries()){
  const {match:m,battleId,event}=b,eventId=occasionId(m),seasonId=m.seasonId;
  if(!id(eventId)||!id(seasonId)||m.status!=='COMPLETED'||m.activeResultDisputeId)throw unavailable();
  const humans:string[]=m.participants.map((p:Bag)=>p.playerId);
  if(!humans.every(id)||!humans.includes(owner)||new Set(humans).size!==humans.length)throw unavailable();
  if(m.scoringSnapshot?.rules?.act==='MAIN'&&event?.officialMatchIds?.includes(battleId)&&
    !event.warmupMatchIds?.includes(battleId)&&m.opponentKind!=='AI'&&!m.replacementMatchId){
   if(!audiences.has(eventId)){
    const ref=db.doc(declarations.council.path('audience-'+eventId));
    if(!(await tx.get(ref)).exists)audiences.set(eventId,null);
    else{
     const {a,until}=await replayAudience(db,tx,actor,eventId,(env.GCLOUD_PROJECT||env.GOOGLE_CLOUD_PROJECT)!);
     audiences.set(eventId,a);
     expiresMs=Math.min(expiresMs,until);
    }
   }
   const authority=audiences.get(eventId);
   // An Event without a Council still contributes all its independent recorded deeds.
   if(!m.canonicalResult)throw unavailable();
   const conclusion=event.finalisedAt?.toMillis?.();
   const emperor=m.scoringSnapshot?.rules?.emperorPlayerId;
   const battle={...(humans.includes(emperor)?{emperor}:{}),battleId,eventId,seasonId,humans,officialMain:true,settled:event.status==='COMPLETED',
    result:digest(m.canonicalResult),end:authority?.endMs??conclusion??times[index].endMs,
    ...(Number.isSafeInteger(conclusion)?{conclusion}:{})};
   result.battles.push(battle);
   const code=emperor===owner?'Q07':'Q04';
   if((emperor===null||id(emperor))&&
      (m.eventEconomyTerms?.agreement?.emperorPlayerId===undefined||m.eventEconomyTerms.agreement.emperorPlayerId===emperor)&&
      policy.strictProofs?.length&&policy.questionCodes.includes(code)&&battle.settled&&
      m.scoringSnapshot?.rules?.diplomacyEnabled===true&&['FFA','FFA_DIPLOMACY'].includes(m.format)&&
      m.seriesRule?.maxGames===1&&current.battles.find(x=>x.battleId===battleId)?.sources[0]?.statistics.strictMeasurements){
    const refs=await tx.get(db.doc('matches/'+battleId).collection('chronicleRareReviewedMoments').limit(65));
    if(refs.size>=65)throw unavailable();
    const matching=refs.docs.map(doc=>doc.data()).filter(row=>row.version==='EX1_KING_LOSS_1'&&
      row.battleId===battleId&&row.victim===owner&&policy.strictProofs!.includes(digest(row)));
    if(matching.length===1)reviewedLosses.push(matching[0]);
   }
   if(authority){
    result.statements.push(...await currentCouncilStatements(db,tx,policy,owner,authority,battle,deeds,times,index+1));
   }
  }
  if(result.contestVersion&&standaloneBattle(m)){
   const contract=(await declarations.duel.read(db.doc(declarations.duel.path(eventId)),tx)).payload;
   const played=settledDuel(battleId,m,contract);
   if(played)(result.duels??=[]).push(played);
  }
  if(m.format!=='ONE_V_ONE'||humans.length!==2)continue;
  // Both directions of the same official 1v1 are present in the owner's
  // complete pair history. Never collect an unrelated opponent's answers.
  for(const respondent of humans){
   // An incoming answer is restricted to internal reconciliation. A player's
   // standing, invitations and summaries must be invariant to an opponent's reply.
   if(privateSurface&&respondent!==owner)continue;
   if(!mayReplay(policy,owner,respondent,eventId,policy.decisionRef,'incomingQ01'))continue;
   const slotId=invitationSlotId(battleId,respondent);
   const ref=db.doc('matches/'+battleId+'/'+declarations.chronicle.path(slotId));
   const snap=await tx.get(ref);
   if(!snap.exists)continue;
   const slot=(await declarations.chronicle.verified(snap,tx)).payload as Bag,s=slot.selected;
   if(slot.testOnly!==false||s?.deliveryMode!=='hosted'||s.family!=='SKILL_ACKNOWLEDGMENT')continue;
   const counterpart=humans.find(p=>p!==respondent)!;
   if(slot.slotId!==slotId||slot.respondentPlayerId!==respondent||slot.battleId!==battleId||
     s.counterpartPlayerId!==counterpart||!id(s.incidentId))throw unavailable();
   result.issued!.push({id:slotId,code:'Q01',respondent,counterpart,eventId,eventNumber:occasions.indexOf(eventId)+1});
   if(m.eventId&&event?.status!=='COMPLETED')continue;
   if(!slot.judgment||!s.q01||!policy.readers.includes(respondent))continue;
   const key=JSON.stringify([seasonId,respondent]);
   if(!losses.has(key))losses.set(key,qualifyThreeBattleLosses(all.filter(x=>x.match.seasonId===seasonId),respondent));
   const proof=losses.get(key)!.find(x=>x.anchorBattleId===battleId);
   if(!proof||proof.revision!==s.hostedLossRevision||s.policyRevision!==skill.revision||
     digest(m)!==s.matchDigest||digest(b.occurrence)!==s.occurrenceToken)continue;
   const reviews=await tx.get(db.doc('matches/'+battleId).collection('chronicleRareReviewedMoments').limit(65));
   if(reviews.size>=65)throw unavailable();
   const sources=current.battles.find(x=>x.battleId===battleId)!.sources;
   if(!same(s.q01.recordings,sources.map(x=>sharedRecording(x.source))))continue;
   const candidates=reviews.docs.flatMap(row=>{
    const candidate=qualifiedHostedSkillMoment({battle:b,proof,review:row.data(),reviewDocId:row.id,
     policy:skill,respondent,sourceAuthority:sources[0]?.source.authorityRevision??''});
    return candidate?[{candidate,review:row.data()}]:[];
   });
   if(candidates.length!==1)continue;
   const {candidate,review}=candidates[0];
   if(digest(review)!==s.reviewedDigest||candidate.incidentId!==s.incidentId||
      candidate.incidentRevision!==s.incidentRevision||
      candidate.gameId!==s.gameId||b.games.find(g=>g.gameId===s.gameId)?.source?.sourceHash!==s.sourceHash)continue;
   const bindings=await Promise.all(sources.map(async x=>{
    const game=db.doc('matches/'+battleId+'/games/'+x.source.gameId);
    const doc=(await readEvidence(game,x.source.sourceHash,tx)).row;
    if(!doc||doc.state!=='READY')throw unavailable();
    return {gameId:x.source.gameId,gameDigest:digest(x.game),sourceDigest:digest(doc)};
   }));
   if(!same(bindings.sort((a,b)=>a.gameId.localeCompare(b.gameId)),s.battleAuthorities?.map((row:Bag)=>({
      gameId:row.gameId,gameDigest:row.gameDigest,sourceDigest:row.sourceDigest}))))continue;
   const version=slot.judgment.version;
   if(!Number.isSafeInteger(version)||version<1)throw unavailable();
   const j=(await declarations.chronicle.read(ref.collection('judgments').doc('v'+version),tx)).payload;
   if((review.rivalryClaimId!==undefined||review.rivalryClaimRevision!==undefined)&&
      !(id(review.rivalryClaimId)&&id(review.rivalryClaimRevision)))throw unavailable();
   const answer=boundSkillAnswer(slot,j,policy.revision);
   if(!answer)continue;
   result.skillReflections!.push({...answer,id:slotId,battleId,eventId,gameId:s.gameId,respondent,counterpart,
    lossRevision:proof.revision,sourceAuthority:candidate.sourceAuthority,position:voicePosition(times,answer.at,index+1),
    ...(id(review.rivalryClaimId)&&id(review.rivalryClaimRevision)?
      {claimId:review.rivalryClaimId,claimRevision:review.rivalryClaimRevision}:{})});
  }
 }
 if(Date.now()>=expiresMs)throw unavailable();
 const anchors=ordered.map((b,index)=>{
  const eventId=occasionId(b.match);
  return {battleId:b.battleId,eventId,eventNumber:occasions.indexOf(eventId)+1,
   sourceRevision:digest([times[index].binding,times[index].revision]),
   games:orders.filter(o=>o.battleId===b.battleId).sort((a,b)=>a.order!.game-b.order!.game).map(o=>o.gameId)};
 });
 const slots=await readQuestionRecords(db,tx,actor,policy,result,(at,battleId,sourceRevision)=>{
  const index=anchors.findIndex(b=>b.battleId===battleId&&b.sourceRevision===sourceRevision);
  return index<0?null:voicePosition(times,at,index+1);
 });
 if(Date.now()>=expiresMs)throw unavailable();
 return {linkedHistory:result,reviewedLosses,times,orders,expiresMs,anchors,slots,policy};
}

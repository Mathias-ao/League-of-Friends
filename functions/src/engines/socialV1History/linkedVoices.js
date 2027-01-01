// Private input to the historical allocator. All snapshots are server-resolved,
// never callable arguments. No writes, publication, or implicit method approvals.
const actions=new Map([
 ['Worthy Adversary','R2'],['Faithful Companion','B1'],['Olive Branch','B1'],
 ['Broken Trust','H1'],['Malice','H1'],['Other grievance','H1']
]);
const grades=[.5,1,2,3],day=86400000;
const check=ok=>{if(!ok)throw Error('INVALID_LINKED_HISTORY');};
const position=p=>Array.isArray(p)&&p.length===5&&p.every(Number.isSafeInteger);
const directed=(track,fromPlayerId,toPlayerId)=>({system:'RELATIONSHIP',track,fromPlayerId,toPlayerId});
const opposite=s=>directed(s.track,s.toPlayerId,s.fromPlayerId);
const episode=c=>[c.row.battleId,c.row.gameId,c.claim.incidentId];
const positive=n=>Number.isSafeInteger(n)&&n>0;
const assist=f=>f.unprovokedBaseAttack===true&&f.sentFromOutsideAfterStart===true&&f.sharedChoke===false&&
 positive(f.attackSeconds)&&f.attackSeconds>=60&&positive(f.attackers)&&f.attackers>=20&&
 positive(f.fightingSeconds)&&f.fightingSeconds>=30&&positive(f.helpers)&&positive(f.defenders)&&
 f.helpers<=f.defenders&&(f.helpers>=15||3*f.helpers>=f.defenders);
const focused=f=>f.earlierFellowshipAndDistinctiveHostility===true||
 (f.otherTargetsAvailable===true&&positive(f.raids)&&f.raids>=5&&positive(f.directed)&&
 f.directed<=f.raids&&4*f.directed>=3*f.raids);

export function linkedVoices(input,{key,hash,encode,cmp,credits,audit,states,state,unique,help}){
 const escalationEvidence=new Map(),pairCandidates=[],honours=new Map();
 const questions=[],answers=unique(input.answers??[]),battles=unique(input.battles);
 const eligible=(battleId,eventId)=>battles.find(b=>b.battleId===battleId&&b.eventId===eventId&&b.officialMain===true);
 check(new Set(battles.map(b=>b.battleId)).size===battles.length);
 const ask=(code,respondent,counterpart,basis,choices,after,track,anchor)=>{
  const id=hash([input.version,code,respondent,counterpart,basis]);
  const rows=answers.filter(a=>a.id===id&&a.respondent===respondent&&a.status==='CURRENT'&&a.judgmentRef);
  check(rows.length<=1);
  const answer=rows.find(a=>position(a.position)&&cmp(after,a.position)<0);
  if(answer)check(choices.includes(answer.choice));
  if(!questions.some(q=>q.id===id))questions.push({id,code,respondent,counterpart,after,...(anchor?{anchor}:{}),track:track??null,choices,status:answer?'ANSWERED':'PENDING'});
  return answer;
 };
 const anchors=new Map(),lifetime=new Map(),drama=new Map(),events=new Set(),seasons=new Set();
 const opponent=s=>['BOND','HOSTILITY'].includes(s.track)?
  states.get(key({...s,track:s.track==='BOND'?'HOSTILITY':'BOND'})):undefined;
 credits.opposing=opponent;
 credits.anchor=e=>{
  const k=key(e.subject),set=anchors.get(k)??new Set();
  set.add(e.row.eventId);anchors.set(k,set);
 };
 function limit(e,n){
  if(e.suppressed)n=0;
  if(!e.speech&&!e.reflection&&!e.contest&&!(e.row.evidenceRevision&&e.subject.system==='RELATIONSHIP'))return n;
  const k=key(e.subject),used=lifetime.get(k)??0;
  if(e.subject.system==='REPUTATION'){
   if(!e.speech)return n;
   const season=encode([k,e.row.author,e.ch.seasonId]),event=encode([k,e.row.eventId]);
   if(seasons.has(season))return 0;
   seasons.add(season);
   if(events.has(event)||used>=6)return 0;
   if(n)events.add(event);
   lifetime.set(k,used+n);
   return n;
  }
  const season=encode([k,e.ch.seasonId]),spent=drama.get(season)??0;
  n=Math.min(n,4-spent);
  if(e.speech?.name==='Faithful Companion'&&!e.adjustment){
   n=Math.min(n,4-used);lifetime.set(k,used+n);
  }
  drama.set(season,spent+n);
  return n;
 }
 function resolve(claims,byGroup,movements,pend,extras){
  const slots=new Set(),adjustments=new Map(),grievances=new Set(),feelings=new Map();
  const adjust=(c,voice,step,at,reflected=false)=>{
   const list=adjustments.get(c.group)??[];
   check(!list.some(a=>a.reflected===reflected));
   list.push({voice,step,at,reflected});adjustments.set(c.group,list);
  };
  const feel=(c,voice,track,units,at,reflected=false,effect='STRENGTHEN')=>{
   const subject=directed(track,c.subject.toPlayerId,c.subject.fromPlayerId);
   const id=encode([...episode(c),key(subject),effect]);
   const old=feelings.get(id);
   if(old&&old.units>=units)return;
   feelings.set(id,{kind:'MOVE',subject,row:c.row,ch:c.ch,at,own:false,units,sourceId:c.claim.claimId,
    ...(reflected?{reflection:voice}:{speech:voice}),
    claim:{claimId:voice.id,incidentId:c.claim.incidentId,effect},
    group:encode([c.row.battleId,c.claim.contributionKey,key(subject),effect])});
  };
  for(const r of unique(input.statements)){
   if(r.slot==='reply'||r.validity==='INVALID')continue;
   const {author,recipient,eventId,battleId,seasonId,name}=r;
   const b=eligible(battleId,eventId),rule=actions.get(name);
   const slot=rule==='H1'?'grievance':'honour';
   if(!rule&&name!=='Honourable Conduct')continue;
   check(author&&recipient&&author!==recipient&&r.words?.trim()&&r.slot===slot&&
    r.id===hash(['speech-v2',eventId,author,slot])&&!slots.has(r.id)&&r.revision&&r.validity==='CURRENT');
   slots.add(r.id);
   if(!b||b.seasonId!==seasonId||!b.humans.includes(author)||!b.humans.includes(recipient)||
      b.result!==r.result||!b.result||b.corrections?.includes(r.id)||b.end!==r.end){
    audit.push({claimId:r.id,reason:'CORRECTED_BATTLE'});continue;
   }
   check(position(r.position)&&r.at>=r.available&&r.available>=r.end&&
    r.at<Math.min(r.available+7*day,(b.conclusion??b.end)+14*day));
   if(name==='Honourable Conduct'){
    honours.set(encode([battleId,author,recipient]),r);
    if(help?.prior.has('honour:'+r.id)){
     const subject=directed('RIVALRY',author,recipient);
     movements.push({kind:'MOVE',subject,row:r,ch:b,at:r.position,own:false,units:1,speech:r,
      claim:{claimId:r.id,incidentId:r.id,effect:'STRENGTHEN'},group:encode(['settled',r.id])});
    }
   }
   if(!rule){
    const subject={system:'REPUTATION',track:'CHIVALRY',playerId:recipient};
    const suppressed=claims.some(c=>c.row.battleId===battleId&&key(c.subject)===key(subject));
    movements.push({kind:'MOVE',subject,row:r,ch:b,at:r.position,own:false,units:1,speech:r,suppressed,
     claim:{claimId:r.id,incidentId:r.id,effect:'STRENGTHEN'},group:encode(['recognition',r.id])});
    continue;
   }
   const i=r.incident;
   if(rule==='H1'&&i?.opener){
    const opening=input.openers?.find(x=>x.battleId===battleId&&x.eventId===eventId&&x.actor===recipient&&
      x.victim===author&&x.gameId===i.gameId&&x.revision===i.opener&&x.kind===i.kind);
    if(!opening||i.battleId!==battleId)continue;
    const subject=directed('HOSTILITY',author,recipient);
    movements.push({kind:'MOVE',subject,row:r,ch:b,at:r.position,own:false,units:1,speech:r,
     claim:{claimId:r.id,incidentId:i.opener,effect:'STRENGTHEN'},group:encode(['grievance',i.opener,author])});
    // A lighter opener proves no H1. Do not re-ask about this encounter.
    for(const x of claims)if(x.row.battleId===battleId&&x.row.gameId===i.gameId&&
     x.subject.fromPlayerId===recipient&&x.subject.toPlayerId===author&&
     (opening.startedAtMs===undefined||x.at[3]>=opening.startedAtMs&&x.at[3]<=opening.endedAtMs))
      grievances.add(encode([...episode(x),author,recipient]));
    continue;
   }
   // Reconstruct both binder and schedule commitments. A replacement recording
   // of the same Battle cannot inherit the original declaration.
   const c=i&&i.battleId===battleId&&claims.find(x=>x.claim.ruleId===rule&&
    x.row.battleId===battleId&&x.row.eventId===eventId&&x.ch.seasonId===seasonId&&x.row.gameId===i.gameId&&
    x.row.sourceAuthority===i.authorityRevision&&x.claim.claimId===i.claimId&&x.claim.contributionKey===i.contributionKey&&
    x.subject.fromPlayerId===recipient&&x.subject.toPlayerId===author&&
    x.claim.claimRevision===hash([hash([i.claimRevision,'AOF_LIVING_HISTORY_RECORDING_COMPETITION_1',rule,x.claim.policy]),x.ch.order.key]));
   if(!c||cmp(c.at,r.position)>=0){audit.push({claimId:r.id,reason:'NO_CURRENT_EPISODE'});continue;}
   if(name==='Worthy Adversary')honours.set(encode([battleId,author,recipient]),r);
   adjust(c,r,1,r.position);
   if(rule==='H1'){
    grievances.add(encode([...episode(c),author,recipient]));
    // A complaint is never itself evidence of a rupture.
    const rupture=input.ruptures?.find(x=>x.proofRevision&&x.status==='SOURCE_ADMITTED'&&
     x.battleId===battleId&&x.gameId===i.gameId&&x.sourceAuthority===i.authorityRevision&&
     x.claimRevision===c.claim.claimRevision&&x.incidentId===c.claim.incidentId&&
     x.victim===author&&x.actor===recipient&&x.effectiveAlliance===true&&
     x.unilateralBreak===true&&x.hostileAftermath===true);
    if(rupture){
     escalationEvidence.set(encode(['LOCKED_RUPTURE',...episode(c),author,recipient]),r.position);
     if(help?.prior.has('breach:'+c.group)){
      const bond=directed('BOND',recipient,author);
     movements.push({kind:'MOVE',subject:bond,row:c.row,ch:c.ch,at:r.position,own:false,units:1,speech:r,
      claim:{claimId:r.id,incidentId:c.claim.incidentId,effect:'WEAKEN'},group:encode(['rupture',r.id])});
     }
    }
   }
   const olive=name==='Olive Branch';
   feel(c,r,olive?'HOSTILITY':c.subject.track,1,r.position,false,olive?'WEAKEN':'STRENGTHEN');
  }
  // Only new, expressly bound Q01 answers from a re-qualified third loss.
  // Never pick a contest by order or infer an answer from a result.
  const skills=unique(input.skillReflections??[]);
  for(const a of skills){
   const {respondent, counterpart, battleId, gameId, eventId, sourceAuthority}=a;
   if(!position(a.position)||!a.judgmentRef||!a.lossRevision||!a.id||!respondent||!counterpart||
     respondent===counterpart||!['GREATER_COMMAND','MAY_SURPASS'].includes(a.choice))continue;
   // A conflicting double offer has no trustworthy winner. Preserve all
   // independent deeds and avoid letting array order select an answer.
   if(skills.some(b=>b!==a&&b.respondent===respondent&&b.eventId===eventId))continue;
   const subject=directed('RIVALRY',respondent,counterpart);
   if(a.choice==='GREATER_COMMAND')extras.push({kind:'ACK',subject,row:a,at:a.position});
   const c=claims.find(x=>x.row.battleId===battleId&&x.row.gameId===gameId&&x.row.eventId===eventId&&
     x.row.sourceAuthority===sourceAuthority&&x.claim.ruleId==='R2'&&x.claim.claimId===a.claimId&&
     x.claim.claimRevision===a.claimRevision&&x.subject.fromPlayerId===counterpart&&x.subject.toPlayerId===respondent);
   if(!c||cmp(c.at,a.position)>=0)continue;
   adjust(c,a,a.choice==='GREATER_COMMAND'?-1:1,a.position,true);
   if(a.choice==='MAY_SURPASS')feel(c,a,'RIVALRY',1,a.position,true);
  }
  // Threat-linked B1 is already independently admitted. H3 for the
  // helper additionally needs their earlier Hostility. A recipient's
  // interpretation can never serve as the helper's evidence.
  const turning=new Set();
  for(const c of byGroup.values()){
   const prior=help?.prior.get(c.group);
   if(!prior)continue;
   const {fromPlayerId:other,toPlayerId:owner}=c.subject;
   if(prior.helper){
    const subject=directed('HOSTILITY',other,owner);
    movements.push({...c,subject,own:false,reciprocityProof:null,units:1,
     claim:{...c.claim,ruleId:'H3',claimId:hash(['H3',c.claim.claimId]),effect:'WEAKEN'},
     group:encode(['H3',c.group])});
   }
   if(!prior.recipient||input.statements.some(r=>r.name==='Olive Branch'&&r.validity==='CURRENT'&&
      r.incident?.claimId===c.claim.claimId&&r.author===owner&&r.recipient===other))continue;
   turning.add(c.group);
   const a=ask('Q08',owner,other,['HELP',...episode(c),c.claim.claimRevision,prior.recipient],
    ['SOFTENED','DID_NOT','UNCERTAIN'],c.at,'HELP');
   if(!a||a.choice==='UNCERTAIN')continue;
   adjust(c,a,a.choice==='SOFTENED'?1:-1,a.position,true);
   if(a.choice==='SOFTENED')feel(c,a,'HOSTILITY',1,a.position,true,'WEAKEN');
  }
  reflections(claims.filter(c=>!turning.has(c.group)),grievances,adjust,feel);
  for(const [group,list] of adjustments){
   const c=byGroup.get(group),grade=grades.indexOf(c.units);
   check(grade>=0);
   // Opposing interpretations cancel before allocation. Only the increase
   // consumes the drama allowance. The original actor proof stays independent.
   const net=list.reduce((n,a)=>n+a.step,0);
   if(net<0)c.units=grades[Math.max(0,grade+net)];
   if(net<=0)continue;
   for(const [j,a] of list.sort((a,b)=>cmp(a.at,b.at)).entries()){
    const total=grades[Math.min(3,grade+j+1)],prior=grades[Math.min(3,grade+j)];
    movements.push({...c,reciprocityProof:null,own:false,adjustment:true,sourceId:c.claim.claimId,
     ...(a.reflected?{reflection:a.voice}:{speech:a.voice}),at:a.at,total,units:total-prior,
     claim:{...c.claim,claimId:a.voice.id}});
   }
  }
  for(const e of feelings.values()){
   const earlier=byGroup.get(e.group);
   if(earlier&&cmp(earlier.at,e.at)>=0){pend(e.subject,'SPEECH_OVERLAP_ORDER',e.at);continue;}
   movements.push({...e,total:e.units,units:Math.max(0,e.units-(earlier?.units??0))});
  }
 }
 // Trusted finding snapshots are measurements, never a request to grant units.
 function reflections(claims,grievances,adjust,feel){
  const candidates=[],issued=unique(input.issued??[]);
  for(const f of unique(input.findings??[])){
   const c=claims.find(x=>x.claim.claimId===f.claimId&&x.claim.claimRevision===f.claimRevision);
   if(!c||f.status!=='SOURCE_ADMITTED'||!f.revision||!positive(f.eventNumber))continue;
   const {fromPlayerId:other,toPlayerId:owner}=c.subject;
   const b=eligible(c.row.battleId,c.row.eventId);
   if(!b?.settled||!b.humans.includes(owner)||!b.humans.includes(other))continue;
   let code;
   if(c.claim.ruleId==='B1'&&f.mercenary===false&&
     (assist(f)||positive(f.earlierOpposedBattles)&&f.earlierOpposedBattles>=3))code='Q02';
   if(['H1','R2'].includes(c.claim.ruleId)&&focused(f)&&
     !grievances.has(encode([...episode(c),owner,other])))code='Q03';
   if(!code)continue;
   const basis=[...episode(c),c.claim.claimRevision,f.revision];
   const id=hash([input.version,code,owner,other,basis]);
   candidates.push({code,owner,other,basis,id,c,f});
  }
  const picked=new Set(),recent=[...issued];
  for(const {code,owner,other,basis,id,c,f} of candidates.sort((a,b)=>a.f.eventNumber-b.f.eventNumber||
    b.code.localeCompare(a.code)||cmp(a.c.at,b.c.at)||a.id.localeCompare(b.id))){
   const eventId=c.row.eventId,slot=encode([eventId,owner]);
   if(picked.has(slot)||issued.some(r=>r.respondent===owner&&r.eventId===eventId&&r.id!==id))continue;
   if(!issued.some(r=>r.id===id)&&recent.some(r=>r.respondent===owner&&r.counterpart===other&&r.code===code&&
     r.eventNumber<f.eventNumber&&r.eventNumber>=f.eventNumber-2))continue;
   picked.add(slot);recent.push({respondent:owner,counterpart:other,code,eventNumber:f.eventNumber});
   const a=ask(code,owner,other,basis,code==='Q02'?['IMPORTANT','WELCOME','ORDINARY','UNCERTAIN']:
    ['WORTHY','PERSONAL','BOTH','ORDINARY','UNCERTAIN'],c.at);
   if(!a)continue;
   if(code==='Q02'&&a.choice==='IMPORTANT'&&assist(f))
    escalationEvidence.set(encode(['IMPORTANT_ASSIST',...episode(c),owner,other]),a.position);
   const related=claims.filter(x=>encode(episode(x))===encode(episode(c))&&x.row.sourceAuthority===c.row.sourceAuthority);
   for(const x of new Map(related.map(x=>[x.group,x])).values()){
    const rule=x.claim.ruleId;
    if(rule==='CH1'&&x.subject.playerId===other&&code==='Q02'&&a.choice==='IMPORTANT'){
     adjust(x,a,1,a.position,true);continue;
    }
    if(x.subject.fromPlayerId!==other||x.subject.toPlayerId!==owner)continue;
    if(code==='Q02'&&rule==='B1'){
     if(['IMPORTANT','ORDINARY'].includes(a.choice))adjust(x,a,a.choice==='IMPORTANT'?1:-1,a.position,true);
    }else if(code==='Q03'&&['R2','H1'].includes(rule)){
     if(a.choice==='ORDINARY')adjust(x,a,-1,a.position,true);
     if(a.choice==='BOTH'||a.choice===(rule==='H1'?'PERSONAL':'WORTHY')){
      adjust(x,a,1,a.position,true);feel(x,a,x.subject.track,.5,a.position,true);
     }
    }
   }
  }
 }
 function betrayal(r,ch,at){
  const b=eligible(ch.battleId,ch.eventId);
  if(!b?.settled||!b.humans.includes(r.victimPlayerId)||!b.humans.includes(r.responsiblePlayerId)||
    r.victimPlayerId===r.responsiblePlayerId)return false;
  const code=b.emperor===r.victimPlayerId?'Q07':'Q04';
  const a=ask(code,r.victimPlayerId,r.responsiblePlayerId,
   [ch.battleId,ch.gameId,ch.sourceAuthority,r.incidentId,r.incidentRevision,r.strictProofRef],
   ['BETRAYED','FAIR_GAME','WITHHOLD'],at);
  return a?.choice==='BETRAYED'&&(
   r.victimJudgment==='PENDING'&&r.bindingVictimJudgmentRef===null||
   r.victimJudgment==='BETRAYED'&&
   r.bindingVictimJudgmentRef?.kind==='JUDGMENT'&&a.judgmentRef===r.bindingVictimJudgmentRef.id);
 }
 // Rebuild every gate from its qualifying prefix. Future or corrected testimony
 // cannot unlock an earlier question with a different evidence commitment.
 const contests=new Map(),prefixes=new Map(),banks=new Map(),pending=new Map();
 // Keep the unspent units in historical order. Earlier stages and cooling
 // consume the oldest entries, so their independent deeds cannot fund IV again.
 credits.spend=(s,cost)=>{
  const bank=banks.get(key(s.subject));
  while(bank?.length&&cost>0){
   const part=Math.min(cost,bank[0].units);
   cost-=part;bank[0].units-=part;
   if(!bank[0].units)bank.shift();
  }
 };
 function observe(e){
  const s=e.subject;
  if(help&&input.ruptures?.length&&e.kind==='MOVE'&&!e.adjustment&&e.claim.ruleId==='H1'&&
    states.get(key({...s,track:'BOND'}))?.stage>0)help.next.set('breach:'+e.group,true);
  if(help&&input.reconciliation&&e.kind==='MOVE'&&!e.adjustment&&e.claim.ruleId==='B1'&&eligible(e.row.battleId,e.row.eventId)?.settled){
   const prior=d=>{
    const k=key({...d,track:'HOSTILITY'}),h=states.get(k);
    if(!h?.stage||h.transitions.at(-1)?.at[0]>=e.at[0])return null;
    return prefixes.get(k);
   };
   const helper=prior(s),recipient=prior(opposite(s));
   if(helper||recipient)help.next.set(e.group,{helper,recipient});
  }
  if(s.system!=='RELATIONSHIP'||e.kind==='ESCALATION'||e.kind==='MOVE'&&!e.allocated&&!e.played)return;
  if(e.played){
   const events=contests.get(key(s))??new Set();
   events.add(e.row.eventId);contests.set(key(s),events);
  }
  const k=key(s);
  prefixes.set(k,hash([prefixes.get(k),e.kind,e.at,e.claim?.claimId,e.claim?.claimRevision,e.row.sourceAuthority,
   e.row.incidentRevision,e.speech?.revision,e.allocated,e.reflection?.judgmentRef]));
  if(e.kind==='MOVE'&&e.claim.effect==='STRENGTHEN'){
   const current=state(s),units=e.allocated-current.downBank;
   if(units<=0||current.stage>=4)return;
   const bank=banks.get(k)??[];
   bank.push({units,independent:!e.speech&&!e.reflection&&!e.contest&&!e.row.evidenceRevision});
   banks.set(k,bank);
  }
 }
 function crossing(s,at){
  const o=opponent(s.subject);
  if(!o||o.stage<3)return true;
  const {fromPlayerId,toPlayerId}=s.subject;
  const a=ask('Q08',fromPlayerId,toPlayerId,[key(s.subject),prefixes.get(key(s.subject)),prefixes.get(key(o.subject))],
   ['SOFTENED','DID_NOT','UNCERTAIN'],at,s.subject.track);
  if(a?.choice!=='SOFTENED')return false;
  transition(o,2,at);
  return true;
 }
 function transition(s,stage,at){
  if(stage===s.stage)return;
  s.transitions.push({kind:s.stage<stage?'UP':'DOWN',stage,at});
  banks.delete(key(s.subject));
  s.stage=stage;s.peak=Math.max(stage,s.peak);s.upBank=0;s.downBank=0;s.lastVerifiedHistoricalStage=stage;
 }
 credits.recognise=(s,t,at)=>{
  if(s.stage!==2)return false;
  const {track,fromPlayerId,toPlayerId}=s.subject,k=key(s.subject),reverse=key(opposite(s.subject));
  const n=t.reciprocity[3];
  const creditCount=dir=>{
   const deeds=credits.get(dir)??new Set();
   const extra=[...contests.get(dir)??[]].some(id=>!deeds.has(id));
   return deeds.size+Number(extra);
  };
  const mutual=creditCount(k)>=n&&creditCount(reverse)>=n;
  if(!mutual&&!(track==='HOSTILITY'&&anchors.get(k)?.size>=4))return false;
  const basis=[k,prefixes.get(k),prefixes.get(reverse)];
  if(pending.has(k))return false;
  const a=ask('Q11',fromPlayerId,toPlayerId,basis,['YES','NOT_YET'],at,track);
  if(!a)pending.set(k,true);
  if(a?.choice!=='YES'||!crossing(s,at))return false;
  return true;
 };
 function escalations(source,where){
  const out=[];
  for(const r of unique(input.escalations??[])){
   const ch=source(r),at=ch&&where(ch,r.historicalPosition);
   const b=eligible(r.battleId,r.eventId);
   if(!at||!r.revision||r.status!=='QUALIFIED'||!b?.settled||!b.humans.includes(r.a)||!b.humans.includes(r.b)||r.a===r.b)continue;
   const track=new Map([['NEMESIS','RIVALRY'],['STREAK_ENDED_CLOSE','RIVALRY'],['GRUDGE_MATCH','HOSTILITY'],
    ['LOCKED_RUPTURE','HOSTILITY'],['BROTHERS_IN_ARMS','BOND'],['IMPORTANT_ASSIST','BOND']]).get(r.kind);
   if(!track)continue;
   if(['LOCKED_RUPTURE','IMPORTANT_ASSIST'].includes(r.kind)){
    const linked=(a,b)=>escalationEvidence.get(encode([r.kind,r.battleId,r.gameId,r.incidentId,a,b]));
    const direct=linked(r.a,r.b),reverse=r.kind==='IMPORTANT_ASSIST'?linked(r.b,r.a):undefined;
    if(direct&&reverse)continue;
    const evidence=direct??reverse;
    if(!evidence&&input.pairOwner===r.b&&r.kind==='IMPORTANT_ASSIST'){
     // The beneficiary alone supplies the interpretation. The server
     // joins this witness only with the beneficiary's matching candidate.
     out.push({kind:'ESCALATION',row:r,subject:directed(track,r.a,r.b),at:input.peerTimes?.[r.revision]??at,ch});
     continue;
    }
    if(!evidence||cmp(at,evidence)>0)continue;
    // Canonicalise the beneficiary first, irrespective of how a pair was enumerated.
    const row=reverse?{...r,a:r.b,b:r.a}:r;
    out.push({kind:'ESCALATION',row,subject:directed(track,row.a,row.b),at:evidence,ch});
   }else out.push({kind:'ESCALATION',row:r,subject:directed(track,r.a,r.b),at,ch});
  }
  return out;
 }
 function reckoning({subject,row,at,ch},cfg,blocked){
  const {track}=subject,dirs=[subject,opposite(subject)],cost=cfg.stages.RELATIONSHIP[track].up[3];
  if(dirs.some(d=>blocked(d,at)))return;
  const ready=d=>states.get(key(d))?.stage===3&&states.get(key(d)).upBank>=cost&&
   (banks.get(key(d))??[]).reduce((n,part)=>n+(part.independent?part.units:0),0)>=cost/2;
  // For NEMESIS row.a is the challenger. Only that direction can open the pair.
  const challenge=row.kind==='NEMESIS';
  const canOpen=d=>(!challenge||d===subject)&&ready(d);
  if(track==='RIVALRY'&&![row.a,row.b].includes(row.winner))return;
  const choices=track==='RIVALRY'?['SUPERIOR','EASY','WORTH','NEITHER']:['YES','NO'];
  const own=dirs.find(d=>d.fromPlayerId===input.pairOwner);
  let replies;
  if(input.pairOwner){
   if(!own)return;
   const id=hash([row.eventId,row.battleId,row.gameId,row.revision,row.kind,row.a,row.b,row.winner]);
   const prefix=hash([id,key(own),prefixes.get(key(own)),row.sourceAuthority,at]);
   const requiresAnswer=row.kind==='IMPORTANT_ASSIST'&&input.pairOwner===row.a;
   pairCandidates.push({id,prefix,owner:input.pairOwner,peer:own.toPlayerId,track,ready:canOpen(own),at,
    battleId:row.battleId,eventId:row.eventId,revision:row.revision,requiresAnswer,...(requiresAnswer?{when:at[3]}:{})});
   const decision=input.decisions?.[id];
   if(!decision)return;
   const answer=ask('Q12',own.fromPlayerId,own.toPlayerId,[id,decision.basis],choices,at,track,[ch.order.event,ch.order.battle,ch.order.game]);
   replies=dirs.map(d=>d===own?answer?.choice:decision.peerChoice);
  }else{
   if(track==='RIVALRY'?!dirs.some(canOpen):!dirs.every(ready))return;
   const basis=[row.battleId,row.gameId,row.sourceAuthority,row.revision,row.kind,row.winner,at,...dirs.map(d=>prefixes.get(key(d)))];
   replies=dirs.map(d=>ask('Q12',d.fromPlayerId,d.toPlayerId,basis,choices,at,track)?.choice);
  }
  if(track==='HOSTILITY'&&row.kind==='GRUDGE_MATCH')dirs.forEach((d,i)=>{
   const honour=honours.get(encode([row.battleId,d.fromPlayerId,d.toPlayerId]));
   if(honour&&cmp(at,honour.position)<0){
    replies[i]='YES';
    if(honour.name==='Honourable Conduct')help.next.set('honour:'+honour.id,true);
   }
  });
  function settle(d,stage){
   const s=state(d);
   const surplus=stage===4&&s.stage===3?Math.max(0,s.upBank-cost):0;
   transition(s,stage,at);
   s.upBank=surplus;
   s.dormant=false;
   prefixes.set(key(d),hash([prefixes.get(key(d)),row.revision,stage,at]));
   banks.delete(key(d));
  }
  // Acceptance precedes the answers. A subsequent cooling still leaves an IV peak.
  if(challenge)for(const d of own?[own]:dirs){
   if(state(d).stage<4)settle(d,4);
  }
  if(replies.some(a=>!choices.includes(a)))return;
  const loser=row.a===row.winner?1:0,friendly=replies.every(a=>a==='WORTH');
  dirs.forEach((d,i)=>{
   if(own&&d!==own)return;
   // Mutual worth grants Bond both ways, even when only one Rivalry bank opened Q12.
   if(track==='RIVALRY'&&friendly){
    const bond=state({...d,track:'BOND'});
    if(bond.stage<3&&crossing(bond,at))transition(bond,3,at);
   }
   const stage=track==='BOND'?(replies[i]==='YES'?4:3):track==='HOSTILITY'?(replies[i]==='YES'?2:4):
    friendly||replies[loser]==='SUPERIOR'||i!==loser&&replies[i]==='EASY'?3:4;
   if(track==='RIVALRY'){
    // Standing IV can cool without paying again. Lower stages need their own bank.
    const coolingFromIV=states.get(key(d))?.stage===4&&stage===3;
    if(!coolingFromIV&&!ready(d))return;
   }
   settle(d,stage);
  });
 }
 return {questions,pairCandidates,resolve,limit,observe,crossing,escalations,reckoning,betrayal};
}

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

export function linkedVoices(input,{key,hash,encode,cmp,credits,audit,states,state,unique}){
 const escalationEvidence=new Map();
 const questions=[],answers=unique(input.answers??[]),battles=unique(input.battles);
 const eligible=(battleId,eventId)=>battles.find(b=>b.battleId===battleId&&b.eventId===eventId&&b.officialMain===true);
 check(new Set(battles.map(b=>b.battleId)).size===battles.length);
 const ask=(code,respondent,counterpart,basis,choices,after,track)=>{
  const id=hash([input.version,code,respondent,counterpart,basis]);
  const rows=answers.filter(a=>a.id===id&&a.respondent===respondent&&a.status==='CURRENT'&&a.judgmentRef);
  check(rows.length<=1);
  const answer=rows.find(a=>position(a.position)&&cmp(after,a.position)<0);
  if(answer)check(choices.includes(answer.choice));
  if(!questions.some(q=>q.id===id))questions.push({id,code,respondent,counterpart,after,track:track??null,choices,status:answer?'ANSWERED':'PENDING'});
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
   if(!rule){
    const subject={system:'REPUTATION',track:'CHIVALRY',playerId:recipient};
    const suppressed=claims.some(c=>c.row.battleId===battleId&&key(c.subject)===key(subject));
    movements.push({kind:'MOVE',subject,row:r,ch:b,at:r.position,own:false,units:1,speech:r,suppressed,
     claim:{claimId:r.id,incidentId:r.id,effect:'STRENGTHEN'},group:encode(['recognition',r.id])});
    continue;
   }
   const i=r.incident;
   // Reconstruct both binder and schedule commitments. A replacement recording
   // of the same Battle cannot inherit the original declaration.
   const c=i&&i.battleId===battleId&&claims.find(x=>x.claim.ruleId===rule&&
    x.row.battleId===battleId&&x.row.eventId===eventId&&x.ch.seasonId===seasonId&&x.row.gameId===i.gameId&&
    x.row.sourceAuthority===i.authorityRevision&&x.claim.claimId===i.claimId&&x.claim.contributionKey===i.contributionKey&&
    x.subject.fromPlayerId===recipient&&x.subject.toPlayerId===author&&
    x.claim.claimRevision===hash([hash([i.claimRevision,'AOF_LIVING_HISTORY_RECORDING_COMPETITION_1',rule,x.claim.policy]),x.ch.order.key]));
   if(!c||cmp(c.at,r.position)>=0){audit.push({claimId:r.id,reason:'NO_CURRENT_EPISODE'});continue;}
   adjust(c,r,1,r.position);
   if(rule==='H1'){
    grievances.add(encode([...episode(c),author,recipient]));
    escalationEvidence.set(encode(['LOCKED_RUPTURE',...episode(c),author,recipient]),r.position);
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
  reflections(claims,grievances,adjust,feel);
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
  if(!b||!b.humans.includes(r.victimPlayerId)||!b.humans.includes(r.responsiblePlayerId)||
    r.victimPlayerId===r.responsiblePlayerId)return false;
  const code=b.emperor===r.victimPlayerId?'Q07':'Q04';
  const a=ask(code,r.victimPlayerId,r.responsiblePlayerId,
   [ch.battleId,ch.gameId,ch.sourceAuthority,r.incidentId,r.incidentRevision,r.strictProofRef],
   ['BETRAYED','FAIR_GAME','WITHHOLD'],at);
  return a?.choice==='BETRAYED'&&r.victimJudgment==='BETRAYED'&&
   r.bindingVictimJudgmentRef?.kind==='JUDGMENT'&&a.judgmentRef===r.bindingVictimJudgmentRef.id;
 }
 // Rebuild every gate from its qualifying prefix. Future or corrected testimony
 // cannot unlock an earlier question with a different evidence commitment.
 const prefixes=new Map(),banks=new Map(),pending=new Map();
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
  if(s.system!=='RELATIONSHIP'||e.kind==='ESCALATION'||e.kind==='MOVE'&&!e.allocated)return;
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
  const mutual=(credits.get(k)?.size??0)>=n&&(credits.get(reverse)?.size??0)>=n;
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
   if(!at||!r.revision||r.status!=='QUALIFIED'||!b||!b.humans.includes(r.a)||!b.humans.includes(r.b)||r.a===r.b)continue;
   const track=new Map([['NEMESIS','RIVALRY'],['STREAK_ENDED_CLOSE','RIVALRY'],['GRUDGE_MATCH','HOSTILITY'],
    ['LOCKED_RUPTURE','HOSTILITY'],['BROTHERS_IN_ARMS','BOND'],['IMPORTANT_ASSIST','BOND']]).get(r.kind);
   if(!track)continue;
   if(['LOCKED_RUPTURE','IMPORTANT_ASSIST'].includes(r.kind)){
    const linked=(a,b)=>escalationEvidence.get(encode([r.kind,r.battleId,r.gameId,r.incidentId,a,b]));
    const direct=linked(r.a,r.b),reverse=r.kind==='IMPORTANT_ASSIST'?linked(r.b,r.a):undefined;
    if(direct&&reverse)continue;
    const evidence=direct??reverse;
    if(!evidence||cmp(at,evidence)>0)continue;
    // Canonicalise the beneficiary first, irrespective of how a pair was enumerated.
    const row=reverse?{...r,a:r.b,b:r.a}:r;
    out.push({kind:'ESCALATION',row,subject:directed(track,row.a,row.b),at:evidence,ch});
   }else out.push({kind:'ESCALATION',row:r,subject:directed(track,r.a,r.b),at,ch});
  }
  return out;
 }
 function reckoning({subject,row,at},cfg,blocked){
  const {track}=subject,dirs=[subject,opposite(subject)],cost=cfg.stages.RELATIONSHIP[track].up[3];
  if(dirs.some(d=>blocked(d,at)))return;
  const ready=d=>states.get(key(d))?.stage===3&&states.get(key(d)).upBank>=cost&&
   (banks.get(key(d))??[]).reduce((n,part)=>n+(part.independent?part.units:0),0)>=cost/2;
  if(track==='RIVALRY'?!dirs.some(ready):!dirs.every(ready))return;
  if(track==='RIVALRY'&&![row.a,row.b].includes(row.winner))return;
  const basis=[row.battleId,row.gameId,row.sourceAuthority,row.revision,row.kind,row.winner,at,...dirs.map(d=>prefixes.get(key(d)))];
  const replies=dirs.map(d=>ask('Q12',d.fromPlayerId,d.toPlayerId,basis,
    track==='RIVALRY'?['SUPERIOR','EASY','WORTH','NEITHER']:['YES','NO'],at,track)?.choice);
  if(replies.some(a=>!a))return;
  const loser=row.a===row.winner?1:0,friendly=replies.every(a=>a==='WORTH');
  dirs.forEach((d,i)=>{
   const s=state(d);
   const stage=track==='BOND'?(replies[i]==='YES'?4:3):track==='HOSTILITY'?(replies[i]==='YES'?2:4):
    friendly||replies[loser]==='SUPERIOR'||i!==loser&&replies[i]==='EASY'?3:4;
   if(stage===s.stage)s.upBank=0;
   transition(s,stage,at);
   banks.delete(key(d));
   if(track==='RIVALRY'&&friendly){
    const bond=state({...d,track:'BOND'});
    if(bond.stage<3&&crossing(bond,at))transition(bond,3,at);
   }
  });
 }
 return {questions,resolve,limit,observe,crossing,escalations,reckoning,betrayal};
}

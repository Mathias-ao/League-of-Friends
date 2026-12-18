// Private calibration input only. These are server-resolved snapshots, never client DTOs.
// Occurrence order is shared with the historical scheduler. Speech has its own later position.
export const TRIAL='COUNCIL_SENTIMENT_TRIAL_2';
const offenses=['Broken Trust','Malice','Abandonment','Other grievance'];
const requireValid=x=>{if(!x)throw Error('INVALID_COUNCIL_HISTORY');};
export function objectiveContext(r,p){
 if(!p||p.status!=='SOURCE_ADMITTED'||!p.currentRevision||p.battleId!==r.battleId||
    p.eventId!==r.eventId||p.actor!==r.recipient||p.target!==r.author||p.incidentId!==r.join)return false;
 const commitment=p.independentAgreement===true&&p.beforeAction===true&&p.aware===true&&p.materialOpportunity===true;
 if(r.name==='Broken Trust')return commitment&&p.method==='B4'&&p.deliberateRupture===true;
 if(r.name==='Abandonment')return commitment&&p.method==='B4'&&p.observedRefusal===true&&p.excuseExcluded===true;
 if(r.name==='Malice')return p.method==='H1'&&p.distinctiveAggression===true&&p.independentCruelty==='C1'&&p.ordinaryWarfareExcluded===true;
 return false;
}
export function admitSpeech(trial,claims,hash,key,encode,pend,audit){
 requireValid(trial.version===TRIAL&&trial.mode==='OFFLINE'&&trial.complete===true);
 const slots=new Map(),origins=new Map();
 for(const r of trial.statements){
  if(r.slot==='reply'||r.validity==='INVALID')continue;
  const {author,recipient,eventId,battleId,seasonId,name}=r;
  const grievance=offenses.includes(name);
  requireValid(author&&recipient&&author!==recipient&&eventId&&battleId&&seasonId&&r.words?.trim()&&
   r.slot===(grievance?'grievance':'honour')&&r.id===hash(['speech-v2',eventId,author,r.slot])&&
   r.revision&&r.validity==='CURRENT'&&r.at>=r.available&&r.available>=r.end&&r.at<Math.min(r.available+604800000,r.end+1209600000));
  const b=trial.battles.find(x=>x.battleId===battleId&&x.eventId===eventId&&x.seasonId===seasonId);
  requireValid(b?.officialMain&&b.humans.includes(author)&&b.humans.includes(recipient)&&b.end===r.end);
  if(slots.has(r.id)){requireValid(slots.get(r.id)===encode(r));continue;}
  slots.set(r.id,encode(r));
  const track=grievance?'HOSTILITY':name==='Faithful Companion'?'BOND':name==='Honourable Conduct'?'CHIVALRY':
   name==='Worthy Adversary'?'RIVALRY':null;
  if(!track)continue;
  const subject=track==='CHIVALRY'?{system:'REPUTATION',track,playerId:recipient}:
   {system:'RELATIONSHIP',track,fromPlayerId:author,toPlayerId:recipient};
  const subjectKey=key(subject),origin=r.join||r.id;
  const lineage=encode([origin,subjectKey]);
  if(origins.has(lineage)&&origins.get(lineage)!==r.id)throw Error('INCIDENT_REUSED');
  origins.set(lineage,r.id);
  if(!Array.isArray(r.position)||r.position.length!==5||!r.position.every(Number.isSafeInteger)){
   pend(subject,'SPEECH_ORDER_OR_JOIN_PENDING');continue;
  }
  if(r.joinPending){pend(subject,'SPEECH_ORDER_OR_JOIN_PENDING',r.position);continue;}
  if(track==='RIVALRY'&&!claims.some(c=>c.row.battleId===battleId&&c.claim.ruleId==='R2'&&
    c.subject.fromPlayerId===recipient&&c.subject.toPlayerId===author&&(c.claim.incidentId===origin||c.claim.contributionKey===origin)))continue;
  const same=claims.filter(c=>!c.speech&&c.row.battleId===battleId&&key(c.subject)===subjectKey&&c.claim.effect==='STRENGTHEN');
  const matched=same.filter(c=>c.claim.incidentId===origin||c.claim.contributionKey===origin);
  const overlap=matched[0];
  if(new Set(matched.map(c=>c.group)).size>1){
   pend(subject,'AMBIGUOUS_SPEECH_JOIN',r.position);continue;
  }
  if(!r.join&&same.length&&grievance){pend(subject,'UNRESOLVED_GRIEVANCE_OVERLAP',r.position);continue;}
  const enhanced=grievance&&r.join&&objectiveContext(r,r.proof);
  const units=grievance?(enhanced?2:1):track==='CHIVALRY'?1:.5;
  const suppressed=track==='CHIVALRY'&&same.length||track==='BOND'&&same.length&&!r.join;
  claims.push({kind:'MOVE',subject,row:r,ch:b,at:r.position,own:false,units,speech:r,
   claim:{claimId:r.id,incidentId:origin,effect:'STRENGTHEN'},
   group:overlap?.group??encode([battleId,origin,subjectKey,'STRENGTHEN']),suppressed:!!suppressed});
  if(overlap)audit.push({claimId:r.id,reason:'SAME_INCIDENT_TOTAL'});
 }
}
export function trialGates(states,key,credits){
 const anchors=new Map();
 const opposing=s=>['HOSTILITY','BOND'].includes(s.track)?states.get(key({...s,track:s.track==='BOND'?'HOSTILITY':'BOND'})):null;
 credits.opposing=opposing;
 credits.anchor=r=>{
  const k=key(r.subject),set=anchors.get(k)??new Set();
  set.add(r.row.eventId);anchors.set(k,set);
 };
 credits.unilateral=s=>s.track==='HOSTILITY'&&anchors.get(key(s))?.size>=4;
 const seasons=new Set(),events=new Set(),lifetime=new Map();
 return (e,n)=>{
  const r=e.speech;
  if(!r)return n;
  const k=key(e.subject),used=lifetime.get(k)??0;
  if(e.suppressed)n=0;
  if(e.subject.track==='CHIVALRY'){
   const season=JSON.stringify([r.author,r.recipient,r.seasonId]),event=JSON.stringify([r.recipient,r.eventId]);
   if(seasons.has(season)||events.has(event)||used>=4)n=0;
   seasons.add(season);if(n)events.add(event);
  }
  if(e.subject.track==='BOND'&&used>=3)n=0;
  lifetime.set(k,used+n);
  return n;
 };
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {evaluateHistory} from '../lib/engines/socialV1History/history.js';
import {TRIAL,objectiveContext} from '../lib/engines/socialV1History/councilTrial.js';
import {SOCIAL_EVENT_CALIBRATION as calibration} from '../lib/integration/socialEventCalibration.js';

function season(n,size=2){
 const battles=Array.from({length:n},(_,i)=>({eventId:'e'+i,battleId:'b'+i,officialMain:true,end:i*864000000,
  seasonId:'s'+Math.floor(i/10),humans:'abcdefgh'.slice(0,size).split('')}));
 const chapters=battles.map((b,i)=>({...b,matchId:b.battleId,gameId:'g',sourceAuthority:'v',state:'READY',
  revision:1,order:{event:i,battle:0,game:0,key:'k'+i}}));
 const statements=[],effects=[],actorWitnesses=[],treachery=[],interpretations=[];
 function speak(i,name='Broken Trust',author='a',recipient='b',enhance=false){
  const {eventId,battleId,seasonId,end}=battles[i],slot=['Broken Trust','Malice','Abandonment'].includes(name)?'grievance':'honour';
  const id=createHash('sha256').update(JSON.stringify(['speech-v2',eventId,author,slot])).digest('hex');
  const r={eventId,battleId,seasonId,id,revision:'seal',end,available:end,at:end+1,position:[i,1,0,1,0],
   author,recipient,slot,name,words:'I remember this Battle.',validity:'CURRENT'};
  if(enhance)Object.assign(r,{join:'origin'+i,proof:{eventId,battleId,actor:recipient,target:author,incidentId:'origin'+i,
   method:'B4',currentRevision:'current',status:'SOURCE_ADMITTED',independentAgreement:true,beforeAction:true,
   aware:true,materialOpportunity:true,deliberateRupture:true}});
  statements.push(r);return r;
 }
 function conduct(i,ruleId='H1',fromPlayerId='a',toPlayerId='b',units=1){
  const rule=calibration.rules[ruleId],claimId=ruleId+i+fromPlayerId,incidentId='origin'+i;
  const ref={kind:'SOURCE',id:claimId,revision:'r',digest:'d'};
  const subject={system:rule.system,track:rule.track,fromPlayerId,toPlayerId};
  const claim={claimId,incidentId,contributionKey:incidentId,claimRevision:'r'+i,subject,ruleId,
   significanceBandId:String(units),effect:rule.effect,policy:calibration.policy,decision:'QUALIFIED',
   historicalPosition:{order:'ORDERED',leagueOrderKey:'k'+i,recordingAtMs:fromPlayerId==='a'?1:2,operationOrdinal:0},
   reciprocity:{decision:'ELIGIBLE',independentActorRefs:[ref]}};
  actorWitnesses.push({ref,incidentId,battleId:'b'+i,qualification:'QUALIFIED',actorPlayerId:fromPlayerId,claimId});
  effects.push({...chapters[i],claim});return claim;
 }
 function betray(i){
  treachery.push({...chapters[i],victimPlayerId:'a',responsiblePlayerId:'b',qualifierVersion:'strict',
   historicalPosition:{order:'ORDERED',leagueOrderKey:'k'+i,recordingAtMs:7,operationOrdinal:1},
   incidentId:'t'+i,incidentRevision:'r',qualifiedByStrictResolver:true,victimJudgment:'BETRAYED',
   strictProofRef:{kind:'STRICT_PROOF'},bindingVictimJudgmentRef:{kind:'JUDGMENT'},
   strictGates:Object.fromEntries('effectiveMutualAlliance unilateralRupture orderedHostility kingLoss responsibility associatedIncident eligibleModeAndIdentity'.split(' ').map(k=>[k,true]))});
 }
 function run(){
  const result=evaluateHistory({calibration,chapters,effects,actorWitnesses,treachery,
   councilTrial:{version:TRIAL,mode:'OFFLINE',complete:true,statements,battles,interpretations}});
  assert.equal(result.publicationAllowed,false);assert.equal(result.officialWrites,false);
  const get=(track='HOSTILITY',author='a')=>result.projections.find(x=>x.subject.track===track&&
   (x.subject.fromPlayerId===author||x.subject.playerId===author));
  return {get,...result};
 }
 return {speak,conduct,run,statements,interpretations,chapters,betray};
}

test('10/20/50 Event calibration, including careers with silence and no recordings',()=>{
 for(const n of [10,20,50]){
  const grievances=season(n),recognition=season(n),gratitude=season(n,4),mutual=season(n),conduct=season(n,8);
  assert.deepEqual(grievances.run().projections,[]);
  for(let i=0;i<n;i++){
   grievances.speak(i);gratitude.speak(i,'Faithful Companion');
   for(const [x,y] of [['a','b'],['b','a']]){
    recognition.speak(i,'Honourable Conduct',x,y);mutual.speak(i,'Malice',x,y);conduct.conduct(i,'H1',x,y);
   }
  }
  grievances.chapters.length=0;
  const h=grievances.run(),g=gratitude.run().get('BOND'),c=recognition.run().get('CHIVALRY','b');
  assert.equal(h.projections.length,1);assert.equal(h.get().stage,3);assert.equal(h.get().reciprocityEvents,0);
  assert.equal(h.get().transitions[2].at[0],7);
  assert.equal(g.stage,2);assert.equal(g.upBank,0);assert.equal(g.reciprocityEvents,0);
  assert.equal(c.careerUnits,Math.min(4,n/10));assert.equal(c.stage,n>=40?1:0);
  assert.ok(mutual.run().projections.every(p=>p.stage===3&&!p.reciprocityEvents));
  assert.equal(conduct.run().get().stage,n>=20?4:3);
  assert.equal(h.get().upBank,n-8);
  console.log(JSON.stringify({events:n,ordinary:n,enmity:h.get().stage,unspent:h.get().upBank,gratitude:g.stage,
   recognition:c.careerUnits,mutualConduct:conduct.run().get().stage}));
 }
});
test('joint recognition, source overlap, correction, unilateral anchors and reordering',()=>{
 const s=season(10,4);
 for(const a of ['a','c','d'])s.speak(0,'Honourable Conduct',a);
 assert.equal(s.run().get('CHIVALRY','b').careerUnits,1);
 const x=season(10);
 for(let i=0;i<4;i++)x.speak(i,'Broken Trust','a','b',true);
 const r=x.run();assert.equal(r.get().stage,3);
 x.statements.reverse();assert.equal(x.run().projectionRevision,r.projectionRevision);
 const first=x.statements[0];
 for(const k of ['independentAgreement','aware','beforeAction','materialOpportunity','deliberateRupture'])
  assert.equal(objectiveContext(first,{...first.proof,[k]:false}),false);
 for(const name of ['Malice','Abandonment'])assert.equal(objectiveContext({...first,name},first.proof),false);
 delete first.proof;
 assert.equal(x.run().get().stage,2);
 x.conduct(3,'H2','a','b',.5);x.statements.push(first);
 assert.equal(x.run().get().upBank,4);
 assert.ok(x.run().audit.some(row=>row.reason==='SAME_INCIDENT_TOTAL'));
 first.validity='INVALID';assert.equal(x.run().get().upBank,3.5);
 const y=season(10);y.speak(0).join='old';y.speak(1).join='old';
 assert.throws(y.run,/INCIDENT_REUSED/);
});
test('opposed banks, affected meaning, strict Treachery and historical peaks',()=>{
 const s=season(20);
 for(let i=0;i<7;i++){s.conduct(i,'B1');s.conduct(i,'B1','b','a');}
 for(let i=7;i<15;i++)s.speak(i);
 assert.equal(s.run().get('BOND').stage,3);assert.equal(s.run().get().stage,2);
 const c=s.conduct(15,'B4','a','b',3);
 s.conduct(16,'B4');
 for(const i of [15,16])s.interpretations.push({incidentId:'origin'+i,revision:'r'+i,battleId:'b'+i,respondent:'b',
  counterpart:'a',status:'CURRENT',answer:'RUPTURE',qualifiedLaterDevelopment:true,at:[i,1,0,1,0]});
 assert.equal(s.run().get().stage,2);
 for(const a of s.interpretations)Object.assign(a,{respondent:'a',counterpart:'b'});
 const resolved=s.run();assert.equal(resolved.get('BOND').peak,3);assert.equal(resolved.get('BOND').stage,2);
 assert.equal(resolved.get().stage,3);assert.equal(resolved.get().transitions.at(-1).at[0],16);
 s.interpretations.length=0;s.betray(17);assert.equal(s.run().get().status,'PENDING');
 const t=season(4);for(let i=0;i<3;i++)t.betray(i);assert.equal(t.run().get().stage,5);
 const h=season(10);for(let i=0;i<8;i++)h.speak(i);
 h.conduct(8,'H3','a','b',2);assert.equal(h.run().get().stage,3);
 h.interpretations.push({incidentId:'origin8',revision:'r8',battleId:'b8',respondent:'a',counterpart:'b',status:'CURRENT',
  answer:'SOFTENED',qualifiedLaterDevelopment:true,at:[8,1,0,2,0]});
 assert.equal(h.run().get().stage,2);assert.equal(h.run().get().peak,3);
});

test('a later seal raises only the total, without moving an earned crossing or rewriting a correction',()=>{
 const s=season(2);
 s.conduct(0,'H2','a','b',.5);s.conduct(1,'H2','a','b',.5);
 const before=s.run().get().transitions;
 assert.deepEqual(before,[{kind:'UP',stage:1,at:[1,0,0,1,0]}]);
 const seal=s.speak(1);seal.join='origin1';
 const joined=s.run();
 assert.deepEqual(joined.get().transitions,before);assert.equal(joined.get().upBank,.5);
 assert.deepEqual(joined.audit.filter(x=>x.reason==='TRIAL_ALLOCATION').map(x=>[x.origin,x.allocated,x.at]),[
  ['INDEPENDENT',.5,[0,0,0,1,0]],['INDEPENDENT',.5,[1,0,0,1,0]],['SPEECH',.5,[1,1,0,1,0]]]);
 seal.validity='INVALID';
 assert.deepEqual(s.run().get().transitions,before);assert.equal(s.run().get().upBank,0);
 seal.validity='CURRENT';s.chapters[1].state='WITHDRAWN';
 assert.deepEqual(s.run().get().transitions,[{kind:'UP',stage:1,at:seal.position}]);
 assert.equal(s.run().get().upBank,.5);
});

test('changing opponents, multi-Game Battle, silence, opposing views and qualified same-direction overlap',()=>{
 const s=season(20,8);
 for(let i=0;i<20;i++){
  if(i%2===0)continue;
  const target='bcdefgh'[i%7];
  s.speak(i,'Faithful Companion','a',target);s.speak(i,'Malice',target,'a');
 }
 assert.ok(s.run().projections.every(p=>p.stage<3&&p.reciprocityEvents===0));
 const x=season(10,4);
 x.chapters.push({...x.chapters[0],gameId:'second',order:{event:0,battle:0,game:1,key:'second'}});
 x.conduct(0,'B1');x.speak(0,'Faithful Companion').join='origin0';
 x.conduct(1,'R2','b','a');x.speak(1,'Worthy Adversary').join='origin1';
 const h=x.run();
 assert.equal(h.get('BOND').upBank,0);assert.equal(h.get('BOND').stage,1);
 assert.equal(h.get('RIVALRY').upBank,.5);assert.equal(h.get('RIVALRY').reciprocityEvents,0);
 assert.equal(h.get('RIVALRY','b').reciprocityEvents,1);
 assert.equal(h.projections.some(p=>p.subject.system==='REPUTATION'),false);
});
test('higher context requires specific independent support and correct attribution',()=>{
 const s=season(1),r=s.speak(0,'Broken Trust','a','b',true);
 for(const [name,extra] of [['Malice',{method:'H1',distinctiveAggression:true,independentCruelty:'C1',ordinaryWarfareExcluded:true}],
  ['Abandonment',{observedRefusal:true,excuseExcluded:true}]]){
  const statement={...r,name},proof={...r.proof,...extra};
  assert.ok(objectiveContext(statement,proof));
  for(const field of Object.keys(extra))assert.equal(objectiveContext(statement,{...proof,[field]:null}),false);
  for(const field of ['actor','target','eventId','battleId','currentRevision','incidentId'])
   assert.equal(objectiveContext(statement,{...proof,[field]:null}),false);
 }
});

test('an unresolved later join preserves every verified movement before the seal',()=>{
 const s=season(3);
 s.conduct(0);
 const earlier=s.run().get().transitions;
 s.conduct(1,'H2','a','b',.5);
 const next=s.conduct(1,'H2','a','b',.5);
 next.claimId='second';next.contributionKey='other';next.historicalPosition.operationOrdinal=1;
 const prior=s.run().get();
 assert.equal(prior.stage,1);assert.equal(prior.upBank,1);
 const r=s.speak(1);r.join=next.incidentId;
 for(const pending of [false,true]){
  r.joinPending=pending;
  const result=s.run(),h=result.get();
  assert.equal(h.status,'PENDING');assert.equal(h.lastVerifiedHistoricalStage,1);
  assert.deepEqual(h.transitions,earlier);assert.equal(h.upBank,prior.upBank);
  assert.ok(h.pendingReasons.includes(pending?'SPEECH_ORDER_OR_JOIN_PENDING':'AMBIGUOUS_SPEECH_JOIN'));
  assert.ok(!result.audit.some(row=>row.origin==='SPEECH'));
 }
});

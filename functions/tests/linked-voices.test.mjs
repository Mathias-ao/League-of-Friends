import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindingDigest as hash} from '../lib/engines/nativeRecordingIntegration.js';
import {evaluateHistory} from '../lib/engines/socialV1History/history.js';
import {SOCIAL_EVENT_CALIBRATION as calibration} from '../lib/integration/socialEventCalibration.js';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';
import {bound,bind,world} from './support/recording-history-fixture.mjs';

function fixture(){
 const linkedHistory={version:'LINKED_HISTORY_1',complete:true,battles:[],statements:[],findings:[],answers:[],escalations:[]};
 const data={calibration,linkedHistory,chapters:[],effects:[],actorWitnesses:[],treachery:[]};
 function episode(n,rule='B1',from='b',units=1){
  const to=from==='a'?'b':'a',eventId='e'+n,battleId='b'+n,seasonId='s'+Math.floor(n/5),end=n*1e9;
  const b={eventId,battleId,seasonId,end,humans:['a','b'],officialMain:true,result:'result',settled:true};
  if(!linkedHistory.battles.some(x=>x.eventId===eventId))linkedHistory.battles.push(b);
  const ch={battleId,matchId:battleId,gameId:'g',eventId,seasonId,state:'READY',revision:1,sourceAuthority:'v',
   order:{event:n,battle:1,game:1,key:'order'+n}};
  data.chapters.push(ch);
  const claimId=rule+n+from,incidentId='origin'+n+from,ref={id:claimId,kind:'SOURCE',revision:'r',digest:'d'};
  const r=calibration.rules[rule],subject={system:r.system,track:r.track,...r.system==='RELATIONSHIP'?
    {fromPlayerId:from,toPlayerId:to}:{playerId:from}};
  const claim={claimId,claimRevision:hash([hash(['original','AOF_LIVING_HISTORY_RECORDING_COMPETITION_1',rule,calibration.policy]),ch.order.key]),
   incidentId,contributionKey:incidentId,subject,ruleId:rule,significanceBandId:String(units),effect:r.effect,
   policy:calibration.policy,decision:'QUALIFIED',historicalPosition:{order:'ORDERED',leagueOrderKey:ch.order.key,
    recordingAtMs:from==='a'?1:2,operationOrdinal:0},reciprocity:{decision:'ELIGIBLE',independentActorRefs:[ref]}};
  data.effects.push({...ch,claim});
  data.actorWitnesses.push({claimId,incidentId,battleId,actorPlayerId:from,qualification:'QUALIFIED',ref});
  function seal(name){
   const slot=name==='Malice'?'grievance':'honour';
   const row={...b,slot,name,author:to,recipient:from,available:end,at:end+1,position:[n,2,1,1,0],
    id:hash(['speech-v2',eventId,to,slot]),revision:'seal',words:'Testimony',validity:'CURRENT',
    incident:{battleId,gameId:'g',authorityRevision:'v',claimId,claimRevision:'original',contributionKey:incidentId}};
   linkedHistory.statements.push(row);return row;
  }
  function finding(fields){
   const row={claimId,claimRevision:claim.claimRevision,status:'SOURCE_ADMITTED',revision:'review',eventNumber:n+1,...fields};
   linkedHistory.findings.push(row);return row;
  }
  return {claim,ch,seal,finding};
 }
 const run=()=>evaluateHistory(data);
 function answer(code,choice,respondent='a',position=[0,3,1,1,0]){
  const q=run().questions.find(q=>q.code===code&&q.respondent===respondent&&q.status==='PENDING');
  assert.ok(q,code+' '+respondent);
  linkedHistory.answers.push({id:q.id,respondent,choice,judgmentRef:'judgment',status:'CURRENT',position});
 }
 return {linkedHistory,data,episode,run,answer};
}
const total=(out,track,author)=>out.audit.filter(a=>a.track===track&&(a.subject.fromPlayerId??a.subject.playerId)===author)
 .reduce((n,a)=>n+a.allocated,0);
const stage=(out,track,from='a')=>out.projections.find(s=>s.subject.track===track&&s.subject.fromPlayerId===from);
const assistance={mercenary:false,unprovokedBaseAttack:true,sentFromOutsideAfterStart:true,sharedChoke:false,
 attackSeconds:60,attackers:20,fightingSeconds:30,helpers:10,defenders:30};
const raids={raids:8,directed:6,otherTargetsAvailable:true};

test('protection + gratitude + Q02 changes one deed, CH1 requires independent protection, no reverse credit',()=>{
 const f=fixture(),e=f.episode(0);e.seal('Faithful Companion');f.episode(0,'CH1');
 const finding=e.finding({...assistance,helpers:9});
 assert.deepEqual(f.run().questions,[]);
 finding.helpers=10;finding.mercenary=true;assert.deepEqual(f.run().questions,[]);
 finding.mercenary=false;
 const before=f.run();
 assert.equal(total(before,'BOND','b'),2);assert.equal(total(before,'BOND','a'),1);
 assert.equal(stage(before,'BOND').reciprocityEvents,0);
 assert.equal(total(before,'CHIVALRY','b'),1);
 f.answer('Q02','IMPORTANT');
 const after=f.run();
 assert.equal(total(after,'BOND','b'),3);assert.equal(total(after,'CHIVALRY','b'),2);
 assert.equal(total(after,'BOND','a'),1);assert.equal(after.publicationAllowed,false);
 f.linkedHistory.answers[0].choice='ORDINARY';
 assert.equal(total(f.run(),'BOND','b'),1);
 f.data.effects.reverse();f.linkedHistory.statements.push({...f.linkedHistory.statements[0]});
 assert.equal(total(f.run(),'BOND','b'),1);
 f.data.effects[1].claim.claimRevision='new';
 assert.equal(total(f.run(),'BOND','a'),0);assert.equal(f.run().questions.length,0);
 assert.equal(f.linkedHistory.statements[0].words,'Testimony');
});
test('Q03 requires evidence, rests two Events and never repeats a grievance or creates Cruelty',()=>{
 const f=fixture(),e=f.episode(0,'H1');
 const finding=e.finding({...raids,directed:5});assert.deepEqual(f.run().questions,[]);
 finding.directed=6;f.answer('Q03','PERSONAL');
 assert.equal(total(f.run(),'HOSTILITY','a'),.5);
 for(let i=1;i<=3;i++)f.episode(i,'H1').finding(raids);
 assert.equal(f.run().questions.length,2);
 e.seal('Malice');
 const out=f.run();assert.equal(total(out,'HOSTILITY','a'),1);
 assert.equal(out.questions.some(q=>q.status==='ANSWERED'),false);
 assert.equal(out.projections.some(p=>p.subject.track==='CRUELTY'),false);
});
test('gratitude career cap, Season drama cap, universal Chivalry and immutable corrected history',()=>{
 const f=fixture(),g=fixture();
 for(let i=0;i<35;i++){
  f.episode(i).seal('Faithful Companion');g.episode(i,'R2').seal('Honourable Conduct');
 }
 assert.equal(total(f.run(),'BOND','a'),4);assert.equal(total(g.run(),'CHIVALRY','b'),6);
 assert.equal(total(g.run(),'BOND','a'),0);
 const digest=f.run().inputDigest;f.linkedHistory.statements.reverse();assert.equal(f.run().inputDigest,digest);
 f.linkedHistory.battles.forEach(b=>b.result='corrected');
 assert.equal(total(f.run(),'BOND','a'),0);
});
test('eight units and four grievance Events need positive Q11 for one-sided Enmity',()=>{
 const f=fixture();
 for(let i=0;i<4;i++)f.episode(i,'H1').seal('Malice');
 for(let i=4;i<8;i++)f.episode(i,'H1','a');
 assert.equal(stage(f.run(),'HOSTILITY').stage,2);
 f.answer('Q11','YES','a',[7,3,1,1,0]);
 assert.equal(stage(f.run(),'HOSTILITY').stage,3);
 assert.equal(stage(f.run(),'HOSTILITY','b').stage,2);
 f.linkedHistory.battles[0].result='corrected';
 assert.equal(stage(f.run(),'HOSTILITY').stage,2);
});
test('cross-track recognition needs Q08 and preserves the earlier peak',()=>{
 const f=fixture();
 for(let i=0;i<8;i++)for(const p of ['a','b'])f.episode(i,'B1',p);
 f.answer('Q11','YES','a',[6,3,1,1,0]);
 for(let i=8;i<16;i++)for(const p of ['a','b'])f.episode(i,'H1',p);
 f.answer('Q11','YES','a',[15,3,1,1,0]);
 assert.equal(stage(f.run(),'HOSTILITY').stage,2);
 f.answer('Q08','SOFTENED','a',[15,4,1,1,0]);
 assert.equal(stage(f.run(),'HOSTILITY').stage,3);
 assert.equal(stage(f.run(),'BOND').stage,2);assert.equal(stage(f.run(),'BOND').peak,3);
});
test('stage IV waits for qualified escalation and two Q12 replies',()=>{
 const f=fixture();
 for(let i=0;i<18;i++)for(const p of ['a','b'])f.episode(i,'B1',p);
 for(const p of ['a','b'])f.answer('Q11','YES',p,[6,3,1,1,0]);
 assert.equal(stage(f.run(),'BOND').stage,3);
 const {ch,claim}=f.episode(18,'R2');
 f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
  kind:'BROTHERS_IN_ARMS',revision:'challenge',a:'a',b:'b'});
 f.answer('Q12','YES','a',[18,3,1,1,0]);assert.equal(stage(f.run(),'BOND').stage,3);
 f.answer('Q12','NO','b',[18,3,1,1,0]);assert.equal(stage(f.run(),'BOND').stage,4);
 assert.equal(stage(f.run(),'BOND','b').stage,3);
});
test('only strict independent proof and the bound victim judgment admit High Treason',()=>{
 const f=fixture(),{ch,claim,seal}=f.episode(0,'H1');seal('Malice');
 f.linkedHistory.battles[0].emperor='a';
 const row={...ch,historicalPosition:{...claim.historicalPosition,recordingAtMs:3},victimPlayerId:'a',responsiblePlayerId:'b',
  incidentId:'t',incidentRevision:'r',qualifierVersion:'v',qualifiedByStrictResolver:true,
  strictProofRef:{kind:'STRICT_PROOF'},bindingVictimJudgmentRef:{kind:'JUDGMENT',id:'judgment'},victimJudgment:'PENDING',
  strictGates:Object.fromEntries('effectiveMutualAlliance unilateralRupture orderedHostility kingLoss responsibility associatedIncident eligibleModeAndIdentity'.split(' ').map(k=>[k,true]))};
 f.data.treachery.push(row);assert.equal(f.run().consumption.length,0);
 f.answer('Q07','BETRAYED');row.victimJudgment='BETRAYED';
 assert.equal(f.run().consumption.length,1);assert.equal(stage(f.run(),'HOSTILITY').stage,3);
 row.strictGates.kingLoss=false;assert.deepEqual(f.run().questions,[]);assert.equal(f.run().consumption.length,0);
});

test('private schedule and recording binding route an exact seal into the common historical allocator',async()=>{
 const {incoming,opportunities}=await import('../lib/queries/myCouncil.js');
 const rows=[bound(1,{protective:true})],current=world(rows,{official:true}),qualified=id=>bind(rows,()=>true,id);
 const deeds=incoming('p2',{bound:rows,qualified});
 const {incident}=opportunities('e1','p2',[{id:'b1',players:['p1','p2']}],deeds,true).find(c=>c.name==='Faithful Companion');
 const b={battleId:'b1',seasonId:'s1',eventId:'e1',officialMain:true,settled:true,humans:['p1','p2'],result:'v',end:5000};
 const seal={...b,author:'p2',recipient:'p1',incident,slot:'honour',name:'Faithful Companion',words:'Thank you',
  available:5000,at:5001,id:hash(['speech-v2','e1','p2','honour']),revision:'r',position:[2000,1,1,1,1],validity:'CURRENT'};
 const linkedHistory={version:'LINKED_HISTORY_1',complete:true,battles:[b],statements:[seal]};
 const run=()=>projectSocialEventProgression('p2',current,[],true,qualified('p2'),{linkedHistory})[0].history;
 assert.equal(total(run(),'BOND','p2'),1);
 assert.equal(total(run(),'BOND','p1'),2);
 seal.incident={...incident,authorityRevision:'replaced'};
 assert.equal(total(run(),'BOND','p2'),0);
 assert.equal(total(run(),'BOND','p1'),1);
 assert.equal(projectSocialEventProgression('p2',current,[],true,qualified('p2'))[0].history.questions,undefined);
});
test('Olive Branch cools only the author and leaves the helper’s independent deed',()=>{
 const f=fixture();f.episode(0,'H1','a');f.episode(1).seal('Olive Branch');
 const out=f.run();
 assert.equal(stage(out,'HOSTILITY').stage,0);
 assert.equal(stage(out,'HOSTILITY').peak,1);
 assert.equal(total(out,'BOND','b'),2);assert.equal(total(out,'BOND','a'),0);
});

test('stage III independent credit cannot be reused for a drama-only run to IV',()=>{
 const f=fixture();
 for(let i=0;i<7;i++)for(const p of ['a','b'])f.episode(i,'R2',p);
 f.answer('Q11','YES','a',[6,3,1,1,0]);
 for(let i=7;i<22;i++)f.episode(i,'R2').seal('Worthy Adversary');
 const {ch,claim}=f.episode(22,'R2');
 f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
  kind:'NEMESIS',winner:'b',revision:'challenge',a:'a',b:'b'});
 const out=f.run();
 assert.ok(stage(out,'RIVALRY').upBank>=10);
 assert.equal(stage(out,'RIVALRY').stage,3);
 assert.equal(out.questions.some(q=>q.code==='Q12'),false);
});

test('untrusted callers cannot supply replay evidence or opt in to linked effects',async()=>{
 const {readMyCommonSocialHistory}=await import('../lib/queries/getMyCommonSocialHistory.js');
 const {councilRequest}=await import('../lib/queries/myCouncil.js');
 const env={GCLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1',AOF_COUNCIL:'speech-v2'};
 const {linkedHistory,data}=fixture();
 for(const request of [{privateReplay:{linkedHistory}},{linkedHistory},{answers:[]},{findings:[]}]){
  await assert.rejects(readMyCommonSocialHistory({env,request}),{code:'invalid-argument'});
  assert.throws(()=>councilRequest(env,{eventId:'e',...request}));
 }
 assert.throws(()=>evaluateHistory({...data,trustedApprovals:[calibration.policy]}));
 assert.throws(()=>evaluateHistory({...data,councilTrial:{}}));
});
test('a response dated before the qualifying incident cannot activate recognition',()=>{
 const f=fixture();
 for(let i=0;i<7;i++)for(const p of ['a','b'])f.episode(i,'R2',p);
 f.answer('Q11','YES','a',[0,0,0,0,0]);
 assert.equal(stage(f.run(),'RIVALRY').stage,2);
 assert.equal(f.run().questions.find(q=>q.respondent==='a').status,'PENDING');
});

test('an assist escalation loses Q12 when its Q02 judgment is withdrawn',()=>{
 const f=fixture();
 for(let i=0;i<18;i++)for(const p of ['a','b'])f.episode(i,'B1',p);
 for(const p of ['a','b'])f.answer('Q11','YES',p,[6,3,1,1,0]);
 const e=f.episode(18);e.finding(assistance);
 f.linkedHistory.escalations.push({...e.ch,historicalPosition:e.claim.historicalPosition,status:'QUALIFIED',
  kind:'IMPORTANT_ASSIST',revision:'assist',incidentId:e.claim.incidentId,a:'a',b:'b'});
 const count=()=>f.run().questions.filter(q=>q.code==='Q12').length;
 assert.equal(count(),0);
 f.answer('Q02','IMPORTANT','a',[18,3,1,1,0]);assert.equal(count(),2);
 const original=f.run().questions;
 Object.assign(f.linkedHistory.escalations[0],{a:'b',b:'a'});
 assert.deepEqual(f.run().questions,original);
 f.linkedHistory.answers.at(-1).status='INVALID';assert.equal(count(),0);
});

test('seeded mixed strengthening and cooling replay is stable after reordering, withdrawal and restoration',()=>{
 const seed0=586;
 let seed=seed0;
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 const shuffle=a=>{for(let i=a.length-1;i>=1;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}};
 let answers=0,replays=0;
 for(let trial=0;trial<12;trial++){
  const f=fixture();
  for(let n=0;n<40;n++){
   for(const p of ['a','b']){
    const rule=['H1','B1','R2','R4'][rand(97)%4],e=f.episode(n,rule,p,rule==='R4'?1:1+rand(3));
    if(rule!=='R4'&&rand(3))e.seal(rule==='H1'?'Malice':rule==='B1'?(rand(3)?'Faithful Companion':'Olive Branch'):'Worthy Adversary');
    if(rule==='B1'&&rand(3))e.finding(assistance);
    if(rule==='H1'&&rand(3))e.finding(raids);
   }
  }
  for(const q of f.run().questions)if(rand(5)){
   f.linkedHistory.answers.push({id:q.id,respondent:q.respondent,choice:({Q02:'IMPORTANT',Q03:'PERSONAL',Q11:'YES',Q08:'SOFTENED'})[q.code],position:[50+answers++,2,1,1,1],status:'CURRENT',judgmentRef:'v1'});
  }
  const normalized=out=>({...out,audit:out.audit.sort((a,b)=>hash(a).localeCompare(hash(b))),questions:out.questions.sort((a,b)=>a.id.localeCompare(b.id))});
  const before=normalized(f.run());
  for(const array of Object.values(f.data).concat(Object.values(f.linkedHistory)))if(Array.isArray(array))shuffle(array);
  assert.deepEqual(normalized(f.run()),before);replays++;
  const chapter=f.data.chapters[rand(f.data.chapters.length)];
  const affected=f.data.chapters.filter(c=>c.battleId===chapter.battleId);
  for(const ch of affected)ch.state='WITHDRAWN';
  const corrected=normalized(f.run());
  assert.notEqual(before.inputDigest,corrected.inputDigest);
  for(const array of [f.data.effects,f.data.chapters,f.linkedHistory.statements,f.linkedHistory.answers])shuffle(array);
  assert.deepEqual(normalized(f.run()),corrected);replays++;
  for(const ch of affected)ch.state='READY';
  assert.deepEqual(normalized(f.run()),before);replays++;
 }
 assert.equal(replays,36);assert.ok(answers>0);
});

test('Q01 adjusts only the opponent’s R2, surpass is directional, and two voices cannot double the feeling',()=>{
 const f=fixture(),{ch,claim,seal}=f.episode(0,'R2');
 const a={id:'q01',respondent:'a',counterpart:'b',choice:'MAY_SURPASS',judgmentRef:'explicit',lossRevision:'proof',
  battleId:ch.battleId,eventId:ch.eventId,gameId:ch.gameId,sourceAuthority:ch.sourceAuthority,
  position:[0,3,1,1,0],claimId:claim.claimId,claimRevision:claim.claimRevision};
 f.linkedHistory.skillReflections=[a];
 assert.equal(total(f.run(),'RIVALRY','b'),2);assert.equal(total(f.run(),'RIVALRY','a'),1);
 assert.equal(stage(f.run(),'RIVALRY').reciprocityEvents,0);
 const duplicate={...a,id:'conflicting',choice:'GREATER_COMMAND'};
 for(const pair of [[duplicate,a],[a,duplicate]]){
  f.linkedHistory.skillReflections=pair;
  assert.equal(total(f.run(),'RIVALRY','b'),1);
  assert.equal(total(f.run(),'RIVALRY','a'),0);
 }
 f.linkedHistory.skillReflections=[a];
 a.choice='GREATER_COMMAND';
 assert.equal(total(f.run(),'RIVALRY','b'),.5);assert.equal(total(f.run(),'RIVALRY','a'),0);
 for(const choice of ['EQUALS','UNCERTAIN']){
  a.choice=choice;assert.equal(total(f.run(),'RIVALRY','b'),1);
 }
 seal('Worthy Adversary');a.choice='MAY_SURPASS';
 assert.equal(total(f.run(),'RIVALRY','b'),3);assert.equal(total(f.run(),'RIVALRY','a'),1);
 a.claimRevision='obsolete';assert.equal(total(f.run(),'RIVALRY','b'),2);
});
test('only greater command releases Rivalry III regression, and it adds no weakening',()=>{
 const f=fixture();
 for(let n=0;n<7;n++)for(const p of ['a','b'])f.episode(n,'R2',p);
 f.answer('Q11','YES','a',[6,3,1,1,0]);
 const {ch,claim}=f.episode(7,'R2');
 const a={id:'q01',respondent:'a',counterpart:'b',choice:'GREATER_COMMAND',judgmentRef:'explicit',lossRevision:'proof',
  battleId:ch.battleId,eventId:ch.eventId,gameId:ch.gameId,sourceAuthority:ch.sourceAuthority,
  position:[7,3,1,1,0],claimId:claim.claimId,claimRevision:claim.claimRevision};
 f.linkedHistory.skillReflections=[a];
 assert.equal(stage(f.run(),'RIVALRY').stage,3);assert.equal(stage(f.run(),'RIVALRY').downBank,0);
 for(let n=8;n<13;n++)f.episode(n,'R4','a');
 assert.equal(stage(f.run(),'RIVALRY').stage,2);
 a.choice='MAY_SURPASS';assert.equal(stage(f.run(),'RIVALRY').stage,3);
});

import {db} from '../lib/config/firebase.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {interact,readQuestionRecords} from '../lib/integration/linkedQuestions.js';

test('private Recognition from a multi-Season replay survives later history, never crosses accounts and loses a corrected prefix',async()=>{
 const rows=memoryFirestore(),f=fixture(),actor={playerId:'a',authUid:'uid-a'};
 const policy={readers:['a','b'],questionCodes:['Q11'],revision:'private-version'};
 const anchors=[];
 // Position 0 is not a real Battle rank.
 for(let n=1;n<=7;n++){
  for(const p of ['a','b'])f.episode(n,'R2',p);
  anchors.push({battleId:'b'+n,eventId:'e'+n,eventNumber:n,games:['g'],sourceRevision:'source'+n});
 }
 const run=(mode,request={},reader=actor)=>db.runTransaction(async tx=>{
  const history={...f.linkedHistory,issued:[],answers:[]};
  const slots=await readQuestionRecords(db,tx,reader,policy,history,()=>[7,2,0,100,0]);
  const out=evaluateHistory({...f.data,linkedHistory:history});
  if(mode==='history')return out;
  return interact(db,tx,reader,{slots,anchors,policy,expiresMs:200},out.questions,mode,request,100);
 });
 assert.equal(stage(await run('history'),'RIVALRY').stage,2);
 const {invitation}=await run('offer');
 assert.equal(invitation.family,'Q11_RIVALRY');
 assert.doesNotMatch(JSON.stringify(invitation),/stage|bank|units|threshold|judgment|asked|sourceRevision/i);
 assert.equal(await run('offer'),null);
 const req={linkedSlotId:invitation.slotId,battleId:invitation.battleId,opportunityRevision:invitation.opportunityRevision,
  expectedRevision:1,requestId:'recognise',action:'SUBMIT',choiceId:'YES',confirmed:true};
 await assert.rejects(run('act',{...req,confirmed:false}));
 await assert.rejects(run('act',{...req,choiceId:'SUPERIOR'}));
 await assert.rejects(run('act',{...req,respondent:'b'}));
 await assert.rejects(run('act',req,{playerId:'b',authUid:'uid-b'}));
 const other={playerId:'b',authUid:'uid-b'},before=await run('history',{},other);
 assert.equal((await run('act',req)).idempotent,false);
 assert.equal((await run('act',req)).idempotent,true);
 assert.equal(stage(await run('history'),'RIVALRY').stage,3);
 assert.deepEqual(await run('history',{},other),before);
 assert.deepEqual(await run('list',{},other),[]);
 assert.deepEqual(await run('list',{},{...actor,authUid:'relinked'}),[]);
 assert.equal(stage(await run('history',{},{...actor,authUid:'relinked'}),'RIVALRY').stage,2);
 for(let n=8;n<=35;n++)f.episode(n,'R2','b');
 assert.equal(stage(await run('history'),'RIVALRY').stage,3);
 const saved=f.data.effects.splice(0,1)[0];
 assert.notEqual(stage(await run('history'),'RIVALRY').stage,3);
 f.data.effects.unshift(saved);
 assert.equal(stage(await run('history'),'RIVALRY').stage,3);
 assert.equal([...rows.keys()].filter(k=>k.endsWith('/judgments/v1')).length,1);
});

test('server attaches a Q02 finding only to unpaid help after three distinct proven opposing Battles',()=>{
 const rows=[1,2,3].map(n=>bound(n));
 rows.push(bound(4,{protective:true,season:'s2'}));
 const current=world(rows,{official:true});
 for(const b of current.battles)for(const g of b.sources){
  const players=g.source.roster.map((p,n)=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:n+1}));
  g.source.roster=g.source.roster.map((p,n)=>({...p,teamId:String(n+1)}));
  g.statistics={matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},players}};
 }
 const linkedHistory={version:'LINKED_HISTORY_1',complete:true,statements:[],answers:[],issued:[],battles:[
  {battleId:'b4',eventId:'e4',seasonId:'s2',humans:['p1','p2'],officialMain:true,settled:true,end:1,result:'result'}]};
 const replay={linkedHistory,anchors:current.battles.map(b=>({battleId:b.battleId})),policy:{questionCodes:['Q02']}};
 const read=()=>projectSocialEventProgression('p2',current,[],true,bind(rows,()=>true,'p2'),replay)[0].history;
 const q=read().questions.find(q=>q.code==='Q02');
 assert.equal(q?.respondent,'p2');assert.equal(q.counterpart,'p1');
 linkedHistory.answers.push({id:q.id,respondent:'p2',choice:'IMPORTANT',judgmentRef:'confirmed',status:'CURRENT',position:[5000,2,0,1,1]});
 assert.equal(total(read(),'BOND','p1'),2);assert.equal(total(read(),'BOND','p2'),0);
 current.occurrenceBattles[3].match.mercenary={mercenaryPlayerId:'p1'};
 assert.equal(read().questions.length,0);
 delete current.occurrenceBattles[3].match.mercenary;
 current.battles[0].sources[0].statistics.matchFacts.rules.lockTeams.value=false;
 assert.equal(read().questions.length,0);
});

import {profileStatistics} from '../lib/integration/profileStatistics.js';
import {standard} from './support/game-conditions.mjs';
test('Q03 requires qualified directed raids, a second recorded target and a current incident',()=>{
 const rows=[bound(1)];
 const current=world(rows,{official:true}),game=current.battles[0].sources[0];
 const roster=['p1','p2','p3','p4'].map((playerId,n)=>({playerId,replaySlot:n+1,teamId:n===0||n===3?'a':'b'}));
 game.source.roster=roster;
 const raids=Array.from({length:8},(_,n)=>({victimPlayerId:n===2||n===5?3:2,startedAtMs:n*1000,endedAtMs:n*1000+100}));
 const raw={gameConditions:standard(4),matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},
  players:roster.map(p=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:p.teamId==='a'?1:2}))},
  participants:roster.map(p=>({replaySlot:p.replaySlot,military:{engagements:{raidEvidence:{initiatedEpisodes:p.playerId==='p1'?raids:[]}}}}))};
 const linkedHistory={version:'LINKED_HISTORY_1',complete:true,statements:[],answers:[],issued:[],battles:[
   {battleId:'b1',eventId:'e1',seasonId:'s1',humans:roster.map(p=>p.playerId),officialMain:true,settled:true,end:1,result:'result'}]};
 const replay={linkedHistory,anchors:[{battleId:'b1'}],policy:{questionCodes:['Q03']}};
 const read=()=>{
  game.statistics=profileStatistics(raw,2,'LINKED_SOCIAL');
  return projectSocialEventProgression('p2',current,[],true,bind(rows,()=>true,'p2'),replay)[0].history;
 };
 const q=read().questions.find(q=>q.code==='Q03');
 assert.equal(q?.respondent,'p2');
 linkedHistory.answers.push({id:q.id,respondent:'p2',choice:'WORTHY',judgmentRef:'explicit',status:'CURRENT',position:[2000,2,0,1,1]});
 assert.equal(total(read(),'RIVALRY','p1'),2);assert.equal(total(read(),'RIVALRY','p2'),.5);
 raids[0].victimPlayerId=3;assert.equal(read().questions.length,0);
 for(const r of raids)r.victimPlayerId=2;
 assert.equal(read().questions.length,0);
 assert.equal(total(read(),'RIVALRY','p2'),0);
});

test('seeded Stage IV eligibility counts only unspent independent half units after strengthening and cooling',()=>{
 let seed=587,opened=0,insufficient=0;
 const draw=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
 const cost=calibration.stages.RELATIONSHIP.RIVALRY.up[3];
 for(let trial=0;trial<32;trial++){
  const f=fixture();
  for(let n=0;n<7;n++)for(const p of ['a','b'])f.episode(n,'R2',p);
  f.answer('Q11','YES','a',[6,3,1,1,0]);
  // One entry per unspent half unit. A payment removes the oldest entry.
  // Leave the fifth Event of each Season free of testimony.
  const unspent=[];
  let cooling=0;
  for(let n=7;n<27;n++){
   const k=draw(10);
   if(k<2){
    const count=1+draw(2);
    f.episode(n,'R4','a',count/2);
    for(let j=0;j<count;j++)if(unspent.length)unspent.shift();else cooling++;
   }else{
    const independent=k<(trial%2?7:4)||n%5===4;
    const count=independent?[1,2,4][draw(3)]:2;
    if(independent)f.episode(n,'R2','a',count/2);
    else f.episode(n,'R2','b').seal('Worthy Adversary');
    for(let j=0;j<count;j++)if(cooling)cooling--;else unspent.push(independent);
   }
  }
  const {ch,claim}=f.episode(27,'R2','b');
  f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
    kind:'NEMESIS',winner:'b',revision:'challenge',a:'a',b:'b'});
  const out=f.run(),enough=unspent.length>=cost*2,ready=enough&&unspent.filter(Boolean).length>=cost;
  assert.equal(stage(out,'RIVALRY').upBank,unspent.length/2,'bank trial '+trial);
  assert.equal(out.questions.filter(q=>q.code==='Q12').length,ready?2:0,'question trial '+trial);
  if(ready)opened++;else if(enough)insufficient++;
 }
 assert.ok(opened>0&&insufficient>0);
});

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
  assert.equal(stage(f.run(),'RIVALRY').upBank,unspent.length/2,'before acceptance '+trial);
  f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
    kind:'NEMESIS',winner:'b',revision:'challenge',a:'a',b:'b'});
  const out=f.run(),enough=unspent.length>=cost*2,ready=enough&&unspent.filter(Boolean).length>=cost;
  assert.equal(stage(out,'RIVALRY').upBank,unspent.length/2-(ready?cost:0),'after acceptance '+trial);
  assert.equal(stage(out,'RIVALRY').stage,ready?4:3,'challenger stage '+trial);
  assert.equal(out.questions.filter(q=>q.code==='Q12').length,ready?2:0,'question trial '+trial);
  if(ready)opened++;else if(enough)insufficient++;
 }
 assert.ok(opened>0&&insufficient>0);
});

import {joinDirections,pairGrants} from '../lib/integration/bilateralHistory.js';
import {seriousAttacks,significantHelp,closeGame,recordedEscalations,grievanceOpeners} from '../lib/integration/relationshipEvidence.js';
import {qualifyStrict} from '../lib/integration/strictBetrayal.js';
import {sharedRecording} from '../lib/integration/linkedHistoryPolicy.js';

function prepared(track){
 const f=fixture(),rule={BOND:'B1',RIVALRY:'R2',HOSTILITY:'H1'}[track];
 for(let i=1;i<=20;i++)for(const p of ['a','b'])f.episode(i,rule,p);
 for(const p of ['a','b'])f.answer('Q11','YES',p,[20,2,0,20,0]);
 const {ch,claim}=f.episode(21,'R2');
 f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
  kind:{BOND:'BROTHERS_IN_ARMS',RIVALRY:'NEMESIS',HOSTILITY:'GRUDGE_MATCH'}[track],revision:'challenge',a:'a',b:'b',winner:'a'});
 return f;
}
test('every Q12 pair resolves independently with historical peaks retained',()=>{
 for(const track of ['RIVALRY','HOSTILITY','BOND']){
  const choices=track==='RIVALRY'?['NEITHER','SUPERIOR','EASY','WORTH']:['YES','NO'];
  for(const a of choices)for(const b of choices){
   const f=prepared(track);
   f.answer('Q12',a,'a',[21,2,0,23,0]);f.answer('Q12',b,'b',[21,2,0,24,0]);
   const out=f.run(),friendly=a==='WORTH'&&b==='WORTH';
   for(const [p,choice] of [['a',a],['b',b]]){
    const value=track==='RIVALRY'?friendly||b==='SUPERIOR'||p==='a'&&choice==='EASY'?3:4:
     track==='BOND'?choice==='YES'?4:3:choice==='YES'?2:4;
    assert.equal(stage(out,track,p).stage,value,[track,p,a,b].join(' '));
    if(track==='RIVALRY'&&friendly)assert.equal(stage(out,'BOND',p).stage,3);
   }
  }
 }
});

function asymmetricRivalry(ready,drama=false){
 const f=fixture(),peer=ready==='a'?'b':'a';
 for(let n=1;n<=7;n++)for(const p of ['a','b'])f.episode(n,'R2',p);
 for(const p of ['a','b'])f.answer('Q11','YES',p,[7,2,0,20,0]);
 // The peer banks nine units, or ten with only four independent units.
 for(let n=8;n<=16;n++){
  const deed=f.episode(n,'R2',ready);
  if(drama&&n<=13)deed.seal('Worthy Adversary');
  if(!drama||n>=13)f.episode(n,'R2',peer);
 }
 const {ch,claim}=f.episode(17,'R2',ready);
 f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
  kind:'STREAK_ENDED_CLOSE',revision:'reversal',a:'a',b:'b',winner:'a'});
 return f;
}

for(const ready of ['a','b'])test('bilateral Rivalry Q12 with only '+ready+' ready for IV',()=>{
 const peer=ready==='a'?'b':'a';
 const sides=['a','b'].map(pairOwner=>{
  const {linkedHistory,run}=asymmetricRivalry(ready);
  linkedHistory.pairOwner=pairOwner;
  linkedHistory.answers=linkedHistory.answers.filter(a=>a.respondent===pairOwner);
  return {frame:{linkedHistory},run};
 });
 const join=()=>joinDirections(...sides,new Set(['e17']));
 join();
 const answers=sides.map(({frame:{linkedHistory:h},run})=>{
  const out=run(),q=out.questions.find(q=>q.code==='Q12');
  assert.equal(q.respondent,h.pairOwner);
  assert.equal(out.pairCandidates[0].ready,h.pairOwner===ready);
  const answer={id:q.id,respondent:h.pairOwner,position:[17,2,0,23,0],judgmentRef:'q12',status:'CURRENT'};
  h.answers.push(answer);
  return answer;
 });
 for(const [winner,loser,expected] of [
  ['NEITHER','NEITHER',4],['NEITHER','SUPERIOR',3],['EASY','NEITHER',ready==='a'?3:4],['WORTH','WORTH',3]
 ]){
  answers[0].choice=winner;answers[1].choice=loser;
  join();
  for(const {frame:{linkedHistory:h},run} of sides){
   const out=run(),p=h.pairOwner,r=stage(out,'RIVALRY',p);
   assert.equal(r.stage,p===ready?expected:3,[p,winner,loser].join(' '));
   if(p===peer)assert.deepEqual([r.peak,r.upBank],[3,9]);
   if(winner==='WORTH')assert.equal(stage(out,'BOND',p).stage,3);
  }
 }
});

test('Rivalry Q12 cannot spend a bank with less than half independent units',()=>{
 const f=asymmetricRivalry('b',true);
 for(const p of ['a','b'])f.answer('Q12','NEITHER',p,[17,2,0,23,0]);
 const out=f.run(),peer=stage(out,'RIVALRY','a');
 assert.equal(stage(out,'RIVALRY','b').stage,4);
 assert.deepEqual([peer.stage,peer.peak,peer.upBank],[3,3,10]);
});

// Replay the same decisions either together or with each account's own Q11/Q12 answers.
function rivalryReplay(make,joined){
 const sides=(joined?['a','b']:[undefined]).map(pairOwner=>{
  const {linkedHistory:h,run}=make();
  if(pairOwner){
   h.pairOwner=pairOwner;
   h.answers=h.answers.filter(a=>a.respondent===pairOwner);
  }
  return {frame:{linkedHistory:h},run};
 });
 const events=new Set(sides[0].frame.linkedHistory.escalations.map(e=>e.eventId));
 function replay(){
  if(joined){
   for(const side of sides)delete side.frame.linkedHistory.decisions;
   joinDirections(...sides,events);
  }
  const results=sides.map(s=>s.run());
  return p=>results[joined&&p==='b'?1:0];
 }
 function answer(event,choices){
  const before=replay();
  for(const [respondent,choice] of Object.entries(choices)){
   const q=before(respondent).questions.find(q=>q.code==='Q12'&&q.respondent===respondent&&q.after[0]===event);
   assert.ok(q,'Q12 for '+respondent+' at '+event);
   const h=sides[joined&&respondent==='b'?1:0].frame.linkedHistory;
   h.answers=h.answers.filter(a=>a.id!==q.id);
   h.answers.push({id:q.id,respondent,choice,position:[event,2,0,23,0],judgmentRef:'q12',status:'CURRENT'});
  }
  return replay();
 }
 return {replay,answer};
}

for(const joined of [false,true])for(const player of ['a','b']){
 const peer=player==='a'?'b':'a',mode=joined?'joined':'single';
 test(mode+' reversal with '+peer+' already at Nemesis IV can cool or keep its bank',()=>{
  const {answer}=rivalryReplay(()=>{
   const f=prepared('RIVALRY');
   Object.assign(f.linkedHistory.escalations[0],{kind:'STREAK_ENDED_CLOSE',winner:player});
   for(let n=22;n<=30;n++)f.episode(n,'R2',player);
   const {ch,claim}=f.episode(31,'R2',player);
   f.linkedHistory.escalations.push({...ch,historicalPosition:claim.historicalPosition,status:'QUALIFIED',
    kind:'STREAK_ENDED_CLOSE',revision:'second',a:'a',b:'b',winner:player});
   return f;
  },joined);
  const first=answer(21,{[player]:'EASY',[peer]:'NEITHER'});
  const standing=stage(first(peer),'RIVALRY',peer);
  assert.equal(standing.stage,4);
  assert.ok(standing.upBank>0);
  assert.equal(stage(first(player),'RIVALRY',player).stage,3);
  const held=answer(31,{[player]:'NEITHER',[peer]:'NEITHER'});
  assert.deepEqual(stage(held(peer),'RIVALRY',peer),standing);
  assert.equal(stage(held(player),'RIVALRY',player).stage,4);
  for(const [winner,loser] of [['WORTH','WORTH'],['NEITHER','SUPERIOR']]){
   const out=answer(31,{[player]:winner,[peer]:loser});
   for(const p of [player,peer]){
    const r=stage(out(p),'RIVALRY',p);
    assert.deepEqual([r.stage,r.upBank],[3,0]);
    if(p===peer)assert.equal(r.peak,4);
    if(winner==='WORTH')assert.equal(stage(out(p),'BOND',p).stage,3);
   }
  }
 });

 test(mode+' Nemesis Challenge requires challenger '+player+' to hold the units',()=>{
  const {replay}=rivalryReplay(()=>{
   const f=asymmetricRivalry(peer);
   Object.assign(f.linkedHistory.escalations[0],{kind:'NEMESIS',a:player,b:peer});
   return f;
  },joined);
  const out=replay();
  for(const p of [player,peer]){
   assert.equal(out(p).questions.some(q=>q.code==='Q12'),false);
   assert.equal(stage(out(p),'RIVALRY',p).stage,3);
  }
 });

 for(const winner of [player,peer])test(mode+' Nemesis Challenge by '+player+' won by '+winner,()=>{
  const loser=winner===player?peer:player;
  const {replay,answer}=rivalryReplay(()=>{
   const f=asymmetricRivalry(player);
   // Exercise an opponent at III with nine units and one still below III.
   if(winner===peer)f.linkedHistory.answers=f.linkedHistory.answers.filter(a=>a.respondent===player);
   Object.assign(f.linkedHistory.escalations[0],{kind:'NEMESIS',a:player,b:peer,winner});
   return f;
  },joined);
  const accepted=replay();
  for(const p of [player,peer])assert.equal(stage(accepted(p),'RIVALRY',p).stage,4);
  const pending=answer(17,{[loser]:'SUPERIOR'});
  for(const p of [player,peer])assert.equal(stage(pending(p),'RIVALRY',p).stage,4);
  for(const [win,lose,winnerStage,loserStage] of [
   ['NEITHER','NEITHER',4,4],['NEITHER','SUPERIOR',3,3],['EASY','NEITHER',3,4],['WORTH','WORTH',3,3]
  ]){
   const out=answer(17,{[winner]:win,[loser]:lose});
   for(const [p,expected] of [[winner,winnerStage],[loser,loserStage]]){
    const r=stage(out(p),'RIVALRY',p);
    assert.deepEqual([r.stage,r.peak],[expected,4]);
    if(win==='WORTH')assert.equal(stage(out(p),'BOND',p).stage,3);
   }
  }
 });
}

test('bilateral Q12 joins independently qualified prefixes and invalidates a stale peer answer',async()=>{
 memoryFirestore();
 const players=['a','b'].map(playerId=>({playerId,authUid:'uid-'+playerId}));
 const policy={revision:'approved',readers:['a','b'],questionCodes:['Q12'],decisionRef:'ref',
  bilateral:[{purpose:'PRIVATE_Q12',authorizeBothHistories:true,players,events:['e21'],decisionRef:'ref'}]};
 assert.equal(pairGrants(policy,players[0]).size,1);
 assert.equal(pairGrants(policy,{...players[0],authUid:'changed'}).size,0);
 assert.equal(pairGrants({...policy,bilateral:undefined},players[0]).size,0);
 const frames=players.map((p,i)=>{
  const f=prepared('BOND');
  f.linkedHistory.pairOwner=p.playerId;
  f.linkedHistory.answers=f.linkedHistory.answers.filter(a=>a.respondent===p.playerId);
  f.linkedHistory.issued=[];
  const anchors=f.linkedHistory.battles.map(b=>({...b,games:['g'],sourceRevision:'bound-'+i,eventNumber:1}));
  return {f,anchors};
 });
 const operate=(i,mode,request={})=>db.runTransaction(async tx=>{
  const sides=[];
  for(const [j,{f,anchors}] of frames.entries()){
   const h=structuredClone(f.linkedHistory);
   const slots=await readQuestionRecords(db,tx,players[j],policy,h,()=>[21,2,0,200,0]);
   const frame={slots,policy,anchors,linkedHistory:h,expiresMs:300};
   sides.push({frame,run:()=>evaluateHistory({...f.data,linkedHistory:h})});
  }
  joinDirections(sides[i],sides[1-i],new Set(['e21']));
  const out=sides[i].run();
  if(mode==='standing')return stage(out,'BOND',players[i].playerId).stage;
  return interact(db,tx,players[i],sides[i].frame,out.questions,mode,request,100);
 });
 const invite=async i=>(await operate(i,'offer')).invitation;
 const a=await invite(0),b=await invite(1);
 assert.notEqual(a.slotId,b.slotId);
 const submit=(i,x,choiceId)=>operate(i,'act',{linkedSlotId:x.slotId,battleId:x.battleId,expectedRevision:1,
  opportunityRevision:x.opportunityRevision,requestId:'save-'+i,action:'SUBMIT',confirmed:true,choiceId});
 await assert.rejects(submit(1,a,'YES'));
 const before=await operate(1,'list');
 await submit(0,a,'YES');
 assert.deepEqual(await operate(1,'list'),before);
 assert.equal(await operate(0,'standing'),3);
 await submit(1,b,'NO');
 assert.equal(await operate(0,'standing'),4);
 assert.equal(await operate(1,'standing'),3);
 assert.doesNotMatch(JSON.stringify(await operate(1,'list')),/threshold|peerChoice|judgment|asked|stage|units/i);
 frames[1].f.linkedHistory.answers=[];
 assert.equal(await operate(0,'standing'),3);
 assert.deepEqual(await operate(0,'list'),[]);
});

test('two independently proved Events cause dormancy, not regression, and contact is track-specific',()=>{
 const f=fixture();
 for(let n=1;n<=3;n++)for(const rule of ['H1','R2'])f.episode(n,rule,'a');
 const rows=f.linkedHistory.turningPoints=[];
 for(let n=4;n<=5;n++){
  const {ch,claim}=f.episode(n);
  for(const track of ['HOSTILITY','RIVALRY','BOND'])rows.push({...ch,a:'a',b:'b',track,historicalPosition:claim.historicalPosition,
   kind:'NON_CONTACT',proofRevision:'proof',status:'SOURCE_ADMITTED',result:'result',methodRevision:'method',
   meaningfulOpposition:true,completeOpportunity:true,independentNonContact:true});
 }
 const out=f.run();
 for(const track of ['HOSTILITY','RIVALRY'])assert.equal(stage(out,track).dormant,true);
 assert.ok(!stage(out,'BOND','b')?.dormant);
 rows.at(-3).completeOpportunity=false;
 assert.equal(stage(f.run(),'HOSTILITY').dormant,false);
 rows.at(-3).completeOpportunity=true;
 f.episode(6,'R2','a');
 assert.equal(stage(f.run(),'RIVALRY').dormant,false);
 assert.equal(stage(f.run(),'HOSTILITY').dormant,true);
 f.episode(7,'H1','a');assert.equal(stage(f.run(),'HOSTILITY').dormant,false);
});

test('Trial and Against the Odds require both IV, contract, settlement and the exact exceptional outcome',()=>{
 for(const track of ['RIVALRY','BOND']){
  const f=prepared(track),yes=track==='BOND'?'YES':'NEITHER';
  for(const p of ['a','b'])f.answer('Q12',yes,p,[21,2,0,23,0]);
  const {ch,claim}=f.episode(22,'R2');
  if(track==='BOND')f.linkedHistory.battles.at(-1).humans.push('c','d','e');
  const r={...ch,a:'a',b:'b',track,historicalPosition:{...claim.historicalPosition,recordingAtMs:5},
   kind:track==='BOND'?'AGAINST_THE_ODDS':'TRIAL',proofRevision:'proof',status:'SOURCE_ADMITTED',result:'result',
   contractRevision:'contract',eligibilityRevision:'eligible',settlementRevision:'paid',acceptedByBoth:true,
   verifiedTwoAgainstThree:true,bothFeesSettled:true,officialPairVictory:true,extraordinaryParity:true,reaffirmedA:'a1',reaffirmedB:'b1'};
  f.linkedHistory.turningPoints=[r];
  for(const p of ['a','b'])assert.equal(stage(f.run(),track,p).stage,5);
  r.bothFeesSettled=false;assert.equal(stage(f.run(),track).stage,4);
  if(track==='RIVALRY'){
   Object.assign(r,{bothFeesSettled:true,extraordinaryParity:false,decisiveSuperiority:true,winner:'a'});
   assert.equal(stage(f.run(),track).stage,2);assert.equal(stage(f.run(),track).peak,4);
   assert.equal(stage(f.run(),track,'b').stage,4);
   r.defeatedAcknowledgment='ack';r.defeatedSettlement='settle';
   assert.equal(stage(f.run(),track,'b').stage,2);
  }
 }
});

test('help after Hostility qualifies independently for the helper, recipient waits for Q08 or Olive Branch',()=>{
 for(const choice of ['SOFTENED','DID_NOT','UNCERTAIN','OLIVE']){
  const f=fixture();f.linkedHistory.reconciliation=true;
  for(const p of ['a','b'])f.episode(1,'H1',p);
  const e=f.episode(3);
  assert.equal(stage(f.run(),'HOSTILITY').stage,1);
  assert.equal(stage(f.run(),'HOSTILITY','b').stage,0);
  if(choice==='OLIVE')e.seal('Olive Branch');else f.answer('Q08',choice,'a',[3,2,0,9,0]);
  const out=f.run();
  assert.equal(stage(out,'HOSTILITY').stage,['SOFTENED','OLIVE'].includes(choice)?0:1);
  assert.equal(total(out,'BOND','b'),choice==='DID_NOT'?.5:choice==='UNCERTAIN'?1:2);
  if(choice==='OLIVE')assert.deepEqual(out.questions,[]);
 }
});

test('only a current serious threat opens the light grievance and significant assistance requires all four tests',()=>{
 const current=world([bound(1)],{official:true}),game=current.battles[0].sources[0];
 const roster=game.source.roster=['p1','p2','p3'].map((playerId,n)=>({playerId,replaySlot:n+1,teamId:n===2?'b':'a'}));
 const helper={playerId:1,allied:true,firstAtMs:2000,firstAttackOrderAtMs:5000,lastAttackOrderAtMs:35000,
  objects:10,objectsFromOutside:10,objectsStationed:0,objectsOfUnknownOrigin:0,ordersOnSharedGround:0,leftOutOrders:0,unclearOrders:0};
 const threat={attackId:'attack-1',attackerPlayerId:3,victimPlayerId:2,startedAtMs:1000,endedAtMs:61000,
  operationOrdinal:2,objects:20,attackOrders:1,leftOutOrders:0,unreadTargetOrders:0,ownerStruckHereBeforeAtMs:null,
  support:[helper],defence:{objects:20}};
 const raw={scope:{observedUntilMs:90000},matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},
  players:roster.map(p=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:p.teamId==='a'?1:2}))},
  deedEvidence:{version:'AOF_DEED_EVIDENCE_V1',coverage:{limits:[],relations:'LOCKED_TEAMS'},attacks:[threat]}};
 const measure=()=>{game.statistics=profileStatistics(raw,1,'LINKED_SOCIAL');return significantHelp(game,'p1','p2',6000);};
 assert.equal(measure().defenders,30);
 assert.equal(seriousAttacks(game).length,1);
 assert.equal(grievanceOpeners(current,[],{}).length,0);
 assert.equal(grievanceOpeners(current,[],{seriousAttacks:true})[0].actor,'p3');
 for(const [object,k,invalid] of [[helper,'ordersOnSharedGround',1],[helper,'firstAtMs',1000],
  [helper,'objectsStationed',1],[helper,'lastAttackOrderAtMs',34999],[threat.defence,'objects',21],
  [threat,'ownerStruckHereBeforeAtMs',0],[threat,'objects',19],[threat,'endedAtMs',60999],
  [raw.deedEvidence.coverage,'limits',['gap']],[raw.deedEvidence.coverage,'relations','UNLOCKED']]){
  const old=object[k];object[k]=invalid;assert.equal(measure(),undefined,k);object[k]=old;
 }
 assert.equal(game.statistics.strictMeasurements,null);
});
test('a lighter recorded grievance gives only its author Hostility and withdraws with its source',()=>{
 const f=fixture(),seal=f.episode(1,'H1').seal('Malice');f.data.effects=[];
 seal.incident={battleId:'b1',gameId:'g',kind:'SERIOUS_ATTACK',opener:'source'};
 f.linkedHistory.openers=[{kind:'SERIOUS_ATTACK',actor:'b',victim:'a',battleId:'b1',gameId:'g',eventId:'e1',revision:'source'}];
 assert.equal(total(f.run(),'HOSTILITY','a'),1);assert.equal(total(f.run(),'HOSTILITY','b'),0);
 assert.equal(stage(f.run(),'HOSTILITY').reciprocityEvents,0);
 f.linkedHistory.openers=[];assert.equal(total(f.run(),'HOSTILITY','a'),0);
});
test('a close official reversal needs three consecutive wins, Castle timing and both raid series',()=>{
 const current=world([1,2,3,4].map(n=>bound(n)),{official:true}),history={battles:[]},chapters=[];
 for(const [i,b] of current.battles.entries()){
  const game=b.sources[0],s=game.source,winner=i===3?'p2':'p1';
  s.outcome.winningPlayerIds=[winner];
  Object.assign(current.occurrenceBattles[i].match,{format:'ONE_V_ONE',seriesRule:{maxGames:1},canonicalResult:{winningPlayerIds:[winner]}});
  const roster=s.roster=['p1','p2'].map((playerId,n)=>({playerId,replaySlot:n+1,teamId:String(n+1)}));
  game.statistics=profileStatistics({scope:{observedUntilMs:1800000},gameConditions:standard(2),
   matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},players:roster.map(p=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:p.replaySlot}))},
   honourEvidence:{version:'AOF_HONOUR_EVIDENCE_V1',limits:[],players:roster.map(p=>({playerId:p.replaySlot,
    ages:[{age:'castle',reached:true,unclearCancellation:false,arrivalAtMs:800000+120000*p.replaySlot}]}))},
   participants:roster.map(p=>({replaySlot:p.replaySlot,military:{engagements:{raidEvidence:{initiatedEpisodes:
    [10,100].map(t=>({startedAtMs:t,endedAtMs:t+1,victimPlayerId:3-p.replaySlot}))}}}}))},1,'LINKED_SOCIAL');
  history.battles.push({battleId:b.battleId,eventId:s.eventId,humans:['p1','p2'],officialMain:true,settled:true,result:'r'+i});
  chapters.push({battleId:b.battleId,gameId:s.gameId,sourceAuthority:s.authorityRevision,order:{key:'k'+i}});
 }
 const game=current.battles.at(-1).sources[0],run=()=>recordedEscalations(current,history.battles.map(b=>b.battleId),history,chapters,[]);
 assert.equal(closeGame(game,'p1','p2'),true);assert.equal(run()[0].winner,'p2');
 history.battles[1].settled=false;assert.deepEqual(run(),[]);history.battles[1].settled=true;
 game.statistics.linkedMeasurements.castles[1].at++;assert.deepEqual(run(),[]);
 game.statistics.linkedMeasurements.castles[1].at--;
 game.statistics.participants[0].military.engagements.raidEvidence.initiatedEpisodes.pop();assert.deepEqual(run(),[]);
});
test('synthetic EX1 requires attributable loss distinct from the attack, current Reckoning and victim alone',()=>{
 const f=fixture(),{ch}=f.episode(1,'R2'),b=f.linkedHistory.battles[0];
 const game={source:{battleId:'b1',gameId:'g',eventId:'e1',authorityRevision:'v',outcome:{qualification:'OFFICIAL'},
  roster:[{playerId:'a',replaySlot:1},{playerId:'b',replaySlot:2}]},statistics:{scope:{observedUntilMs:900000}}};
 const proof={version:'EX1_KING_LOSS_1',status:'SOURCE_ADMITTED',recording:sharedRecording(game.source),result:b.result,
  incidentId:'loss',lossRevision:'king',associationRevision:'same',mode:'REGICIDE_DIPLOMACY',modeRevision:'rules',
  identityRevision:'players',kingLost:true,individualResponsibility:true,kingInstanceId:3,lossAtMs:800000,
  lossOrdinal:10,actor:'b',victim:'a',reckoningRevision:'accepted',breakEventId:'break',aftermathId:'attack'};
 const facts=[{battleId:'b1',eventId:'e1',actorPlayerId:'b',targetPlayerId:'a',kind:'RECKONING_ELIMINATION',sourceRevision:'accepted'}];
 const resolve=()=>qualifyStrict(game,ch,b,facts,proof);
 assert.equal(resolve(),null);
 const r={atMs:610000,operationOrdinal:5,sourceEventId:'break',byPlayerId:2,newStance:'ENEMY',otherStance:'ALLY',
  alliedAgainAtMs:null,breaker:{attacksAfter:['attack']}};
 game.statistics.strictMeasurements={alliances:[{playerIds:[1,2],fromMs:10000,break:r,actedOn:[{kind:'TRIBUTE',sourceEventId:'payment',atMs:30000,byPlayerId:2}]}],
  attacks:[{attackId:'attack',attackerPlayerId:2,victimPlayerId:1,operationOrdinal:6,startedAtMs:620000,attackOrders:1,leftOutOrders:0,unreadTargetOrders:0}],
  kings:[{kingInstanceId:3,playerId:2,ownerPlayerId:1,attacks:[{startedAtMs:630000,orders:2}]}]};
 for(const [o,key,bad] of [[proof,'kingLost',false],[proof,'lossAtMs',620000],[proof,'reckoningRevision','changed'],
  [proof,'victim','b'],[r,'otherStance','ENEMY'],[r,'atMs',609999],[r,'alliedAgainAtMs',620000]]){
  const was=o[key];o[key]=bad;assert.equal(resolve(),null,key);o[key]=was;
 }
 f.data.treachery=[resolve()];
 assert.equal(f.run().questions[0].respondent,'a');
 f.answer('Q04','FAIR_GAME','a',[1,2,0,9,0]);assert.equal(f.run().consumption.length,0);
 f.linkedHistory.answers[0].choice='BETRAYED';assert.equal(stage(f.run(),'HOSTILITY').stage,3);
 b.emperor='a';assert.equal(f.run().consumption.length,0);
 f.answer('Q07','BETRAYED','a',[1,2,0,10,0]);assert.equal(stage(f.run(),'HOSTILITY').stage,3);
 assert.equal(stage(f.run(),'HOSTILITY','b'),undefined);
});

test('a later honour settles only that side of a Grudge Match, adding Rivalry once',()=>{
 const f=prepared('HOSTILITY');
 const {seal}=f.episode(21,'R2','b');seal('Honourable Conduct');
 f.answer('Q12','NO','b',[21,2,0,29,0]);
 const out=f.run();
 assert.equal(stage(out,'HOSTILITY').stage,2);
 assert.equal(stage(out,'HOSTILITY','b').stage,4);
 assert.equal(total(out,'RIVALRY','a'),1);
 f.linkedHistory.battles.at(-1).result='replaced';
 assert.equal(total(f.run(),'RIVALRY','a'),0);
});

test('a grievance cannot weaken Bond until the exact independent rupture is admitted',()=>{
 const f=fixture();
 f.episode(1,'B1');
 const {claim,seal}=f.episode(4,'H1');seal('Malice');
 assert.equal(stage(f.run(),'BOND','b').downBank,0);
 const proof={proofRevision:'rev',status:'SOURCE_ADMITTED',battleId:'b4',gameId:'g',sourceAuthority:'v',
  claimRevision:claim.claimRevision,incidentId:claim.incidentId,victim:'a',actor:'b',effectiveAlliance:true,
  unilateralBreak:true,hostileAftermath:true};
 f.linkedHistory.ruptures=[proof];
 assert.equal(stage(f.run(),'BOND','b').downBank,1);
 proof.hostileAftermath=false;
 assert.equal(stage(f.run(),'BOND','b').downBank,0);
});

test('repeated distinct strict judgments can reach V and four units of later H3 cool it without losing the peak',()=>{
 const f=fixture();f.linkedHistory.reconciliation=true;
 for(let n=1;n<=3;n++){
  const {ch,claim}=f.episode(n,'R2');
  f.data.treachery.push({...ch,historicalPosition:{...claim.historicalPosition,recordingAtMs:5},
   incidentId:'t'+n,incidentRevision:'r'+n,qualifierVersion:'v',qualifiedByStrictResolver:true,
   victimPlayerId:'a',responsiblePlayerId:'b',strictProofRef:{kind:'STRICT_PROOF',id:'proof'+n},
   bindingVictimJudgmentRef:null,victimJudgment:'PENDING',
   strictGates:Object.fromEntries('effectiveMutualAlliance unilateralRupture orderedHostility kingLoss responsibility associatedIncident eligibleModeAndIdentity'.split(' ').map(k=>[k,true]))});
  f.answer('Q04','BETRAYED','a',[n,2,0,n,0]);
  assert.equal(stage(f.run(),'HOSTILITY').stage,n+2);
 }
 for(let n=4;n<=7;n++)f.episode(n,'B1','a');
 assert.equal(stage(f.run(),'HOSTILITY').stage,4);
 assert.equal(stage(f.run(),'HOSTILITY').peak,5);
});

import {settledDuel} from '../lib/integration/linkedHistory.js';
test('only a currently settled charged Duel can enter private contest history',()=>{
 const m={status:'COMPLETED',warRoomContractId:'duel',eventId:null,format:'ONE_V_ONE',
  participants:[{playerId:'a'},{playerId:'b'}],canonicalResult:{revision:2,winningPlayerIds:['b']}};
 const c={kind:'FORMAL_DUEL',version:'AOF_FORMAL_DUEL_V1',matchId:'m',revision:4,status:'RESOLVED',
  reservation:'SPENT',issuerPlayerId:'a',opponentPlayerId:'b',activatedQualification:{revision:1},
  outcome:{resultRevision:2,winningPlayerIds:['b']}};
 assert.equal(settledDuel('m',m,c).issuer,'a');
 for(const change of [{status:'ARRANGED'},{status:'INVALIDATED'},{feeReview:'SHORTFALL'},{matchId:'other'},
  {outcome:{resultRevision:1,winningPlayerIds:['b']}},{activatedQualification:null},{reservation:'HELD'}])
  assert.equal(settledDuel('m',m,{...c,...change}),null);
});
test('private contest weights count a choice separately from genuine play, with only one qualifying extra Event',()=>{
 const f=fixture();f.linkedHistory.contestVersion='PLAYED_CONTEST_1';
 const rows=f.data.eventContributions=[];
 const challenge=(n,a)=>{
  const {ch}=f.episode(n,'B1',a);
  rows.push({...ch,actorPlayerId:a,targetPlayerId:a==='a'?'b':'a',ruleId:'R1',significanceBandId:'0.5',
   contestRole:'ACCEPTOR',contributionKey:'played'+n+a,evidenceRevision:hash(['challenge',n,a])});
 };
 for(const a of ['a','b']){
  f.episode(1,'R2',a,3);f.episode(2,'R2',a,3);
  challenge(2,a);
 }
 const before=f.run();
 assert.equal(before.questions.some(q=>q.code==='Q11'),false);
 for(const a of ['a','b'])challenge(3,a);
 const withChoice=f.run();
 assert.equal(withChoice.questions.filter(q=>q.code==='Q11').length,2);
 assert.equal(stage(withChoice,'RIVALRY').reciprocityEvents,2);
 f.data.effects=f.data.effects.filter(e=>e.claim.ruleId!=='R2'||e.battleId==='b1');
 for(const n of [4,5,6,7])for(const a of ['a','b'])challenge(n,a);
 assert.equal(f.run().questions.some(q=>q.code==='Q11'&&q.track==='RIVALRY'),false);
});

test('both recorded competition and the verified Round Table choice survive with the pinned contest version only',()=>{
 const rows=[bound(1)],current=world(rows,{official:true}),recording=bind(rows);
 const event={battleId:'b1',eventId:'e1',sourceRevision:hash(['accepted']),repeatedChallenge:false};
 const deeds=[{...event,kind:'CHALLENGE_INITIATIVE',significance:1,actorPlayerId:'p1',targetPlayerId:'p2'},
  {...event,kind:'VOLUNTARY_ACCEPTANCE',significance:.5,actorPlayerId:'p2',targetPlayerId:'p1'}];
 const linkedHistory={version:'LINKED_HISTORY_1',complete:true,statements:[],battles:[]};
 const run=()=>projectSocialEventProgression('p1',current,deeds,true,recording,{linkedHistory,orders:[{battleId:'b1',gameId:'g1',order:{event:1,battle:1,game:1,key:'k'}}]})[0];
 assert.ok(run().withheldRecording.some(w=>w.reason==='EVENT_OVERLAP_UNRESOLVED'));
 linkedHistory.contestVersion='PLAYED_CONTEST_1';
 const out=run();
 assert.equal(total(out.history,'RIVALRY','p1'),3);
 assert.equal(total(out.history,'RIVALRY','p2'),1);
 assert.equal(stage(out.history,'RIVALRY','p1').reciprocityEvents,1);
});

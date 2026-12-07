/** Recording-derived competition (R2/G2) binding into the accepted #308 evaluator.
 * Post-binding fixtures are the disclosed synthetic INT-C2A/C2B envelopes: they
 * prove history semantics only. Source-method admission on genuine recordings
 * is proved by replay-tools AuthenticSourceAdmissionTests (opt-in, hash-pinned). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {bindSourceGrades} from '../lib/integration/privateProgression.js';
import {HOSTED_POLICY_SPEC,hostedBinderCalibration} from '../lib/integration/hostedSocialPolicy.js';
import {SOCIAL_EVENT_CALIBRATION} from '../lib/integration/socialEventCalibration.js';
import {bindRecordingCompetition,RECORDING_COMPETITION_VERSION} from '../lib/integration/recordingCompetition.js';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';

const binder=()=>hostedBinderCalibration(structuredClone(HOSTED_POLICY_SPEC.calibration));
function raw(){
  const f=JSON.parse(readFileSync(new URL('./fixtures/int-c2a-synthetic.json',import.meta.url)));
  return {f,output:{version:'AOF_SOCIAL_E2E_WORKER_1',inputModel:'AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL',
    compatibility:f.output,gradeWitnesses:f.output.sourceWitnesses,
    admission:JSON.parse(readFileSync(new URL('./fixtures/int-c2b-admission-synthetic.json',import.meta.url)))}};
}
/** One current READY Game: the worker's single admitted p1->p2 contest episode. */
function bound(index=1,{battle='b'+index,event='e'+index,season='s1',gallantry=false}={}){
  const {f,output}=raw();
  const r=bindSourceGrades(output,f.input.snapshot,f.input.statistics,output.compatibility.legacy.processorRevision,
    {order:{event:index,battle:index,game:1,key:'order-'+index}},1,binder());
  const change={battleId:battle,matchId:battle,gameId:'g'+index,gameGuid:'guid-'+index,eventId:event,seasonId:season,
    sourceHash:bindingDigest(['source',index]),authorityRevision:bindingDigest(['authority',index])};
  const ids=new Map(r.cards.map(c=>[c.claimId,'test-'+index+'-'+c.claimId]));
  Object.assign(r.source,change);
  for(const c of r.cards){Object.assign(c,{battleId:battle,gameId:change.gameId,sourceAuthority:change.authorityRevision,
    claimId:ids.get(c.claimId),claimRevision:bindingDigest([c.claimRevision,index])});
    c.identity.contributionKey='test-credit-'+index+'-'+c.identity.contributionKey;}
  for(const e of r.effects){Object.assign(e,{battleId:battle,gameId:change.gameId,eventId:event,sourceAuthority:change.authorityRevision});
    e.claim.claimId=ids.get(e.claim.claimId);e.claim.claimRevision=bindingDigest([e.claim.claimRevision,index]);
    e.claim.contributionKey='test-credit-'+index+'-'+e.claim.contributionKey;}
  for(const w of r.actorWitnesses){w.claimId=ids.get(w.claimId);w.battleId=battle;}
  if(gallantry){
    // Post-binding subject probe over the same bound conduct, NOT a genuine Gallantry positive.
    const owner='p1';
    r.cards=r.cards.filter(c=>c.track==='RIVALRY').map(c=>({...c,track:'GALLANTRY',
      methodVersion:HOSTED_POLICY_SPEC.admittedMethodByRule.E2E_DARING_OFFENSE}));
    r.effects=r.effects.filter(e=>e.claim.subject.track==='RIVALRY').map(e=>({...e,claim:{...e.claim,
      subject:{system:'REPUTATION',track:'GALLANTRY',playerId:owner},ruleId:'E2E_DARING_OFFENSE'}}));
    r.actorWitnesses=[];
  }
  return r;
}
const approved=()=>SOCIAL_EVENT_CALIBRATION;
const bind=(inputs,opportunity=()=>true,owner='p1')=>
  bindRecordingCompetition({owner,inputs,calibration:approved(),opportunity});
const ts=n=>({toMillis:()=>n});
/** Current authoritative world: per Event an approved plan with ordered Battle slots (legacy schedule order). */
function world(inputs,{official=false}={}){
  const byBattle=new Map(),events=new Map();
  for(const r of inputs){
    const s=r.source,list=byBattle.get(s.battleId)??[];list.push(s);byBattle.set(s.battleId,list);
    const battles=events.get(s.eventId)??[];if(!battles.includes(s.battleId))battles.push(s.battleId);events.set(s.eventId,battles);
  }
  const eventIds=[...events.keys()];
  const battles=[...byBattle].map(([battleId,items])=>({battleId,gameIds:items.map(s=>s.gameId),gameManifestComplete:true,
    sources:items.map((source,k)=>({source:{...source,outcome:{qualification:official?'OFFICIAL':'UNRESOLVED'}},
      game:{gameNumber:k+1,gameId:source.gameId}}))}));
  const occurrenceBattles=[...byBattle].map(([battleId,items])=>{
    const eventId=items[0].eventId,order=events.get(eventId);
    return {battleId,match:{eventId,seasonId:items[0].seasonId,sourceMatchPlanId:'plan-'+eventId,matchNumber:order.indexOf(battleId)+1},
      event:{seasonId:items[0].seasonId,startsAt:ts(1000*(eventIds.indexOf(eventId)+1)),approvedMatchPlanId:'plan-'+eventId,
        matchPlanStatus:'APPROVED',officialMatchIds:order,warmupMatchIds:[]},
      planId:'plan-'+eventId,plan:{status:'APPROVED',officialMatchIds:order,matches:order.map(()=>({}))},
      games:items.map((s,k)=>({gameId:s.gameId,game:{gameNumber:k+1}}))};
  });
  return {battles,occurrenceBattles};
}
const project=(inputs,{deeds=[],enabled=true,official=false,current=world(inputs,{official}),opportunity}={})=>
  projectSocialEventProgression('p1',current,deeds,enabled,bind(inputs,opportunity));
const directed=(result,from,to,track='RIVALRY')=>result.flatMap(g=>g.history.projections)
  .find(p=>p.subject.system==='RELATIONSHIP'&&p.subject.track===track&&p.subject.fromPlayerId===from&&p.subject.toPlayerId===to);
const career=(result,track='GALLANTRY')=>result.flatMap(g=>g.history.projections)
  .find(p=>p.subject.system==='REPUTATION'&&p.subject.track===track&&p.subject.playerId==='p1');
const initiative=(battle,event,significance=1)=>({kind:'CHALLENGE_INITIATIVE',battleId:battle,eventId:event,
  actorPlayerId:'p1',targetPlayerId:'p2',sourceRevision:'a'.repeat(64),significance,repeatedChallenge:false});

test('admitted recording contest becomes approved R2 under the accepted policy, directed and private',()=>{
  const row=bound(),x=bind([row]);
  assert.equal(x.version,RECORDING_COMPETITION_VERSION);
  assert.equal(x.effects.length,1);assert.deepEqual(x.withheld,[]);
  const {claim}=x.effects[0].effect;
  assert.equal(claim.ruleId,'R2');assert.equal(claim.significanceBandId,'1');assert.equal(claim.effect,'STRENGTHEN');
  assert.deepEqual(claim.policy,approved().policy);assert.equal(x.effects[0].counterpartPlayerId,'p2');
  assert.deepEqual(claim.subject,{system:'RELATIONSHIP',track:'RIVALRY',fromPlayerId:'p1',toPlayerId:'p2'});
  assert.equal(x.actorWitnesses.length,1);
  const result=project([row]);
  const outgoing=directed(result,'p1','p2');
  assert.equal(outgoing.currentStage,1);assert.equal(outgoing.upBank,0);
  assert.equal(directed(result,'p2','p1'),undefined,'no fabricated reverse progression');
  assert.equal(result[0].history.publicationAllowed,false);assert.deepEqual(result[0].history.receipts,[]);
  assert.deepEqual(project([row]),result,'repeated reads cannot accumulate credit');
});

test('only competition routes cross the boundary; Pending cards, other lanes and absent opportunity add nothing',()=>{
  const row=bound();
  assert.equal(bind([row],()=>false).effects.length,0);
  assert.deepEqual(bind([row],()=>false).withheld.map(w=>[w.track,w.reason]),[['RIVALRY','OPPORTUNITY_UNVERIFIED']]);
  const pending=structuredClone(row);
  for(const c of pending.cards)Object.assign(c,{decision:'PENDING',methodCoverage:'PENDING',gradeBandId:null});
  for(const e of pending.effects)e.claim.decision='PENDING';
  assert.equal(bind([pending]).effects.length,0);
  const other=bound(2);other.effects.forEach(e=>{e.claim.subject={...e.claim.subject,track:'BOND'};});
  assert.equal(bind([other]).effects.length,0,'Bond/defensive assistance remains outside this increment');
  assert.equal(bind([bound(3)],()=>true,'p9').effects.length,0,'a non-participant owner receives nothing');
  const foreign=bound(4);
  assert.equal(bind([foreign],()=>true,'p2').effects.length,1,'the counterpart sees the same directed claim, not a reversed one');
  assert.equal(bind([foreign],()=>true,'p2').effects[0].effect.claim.subject.fromPlayerId,'p1');
});

test('policy, opportunity and method fences fail closed',()=>{
  const row=bound();
  assert.throws(()=>bindRecordingCompetition({owner:'p1',inputs:[row],calibration:binder(),opportunity:()=>true}),/BINDING_MISMATCH/);
  assert.throws(()=>bindRecordingCompetition({owner:'p1',inputs:[row],calibration:approved()}),/BINDING_MISMATCH/);
  const wrongMethod=structuredClone(row);wrongMethod.cards[0].methodVersion='AOF_SV1E_THREAT_LINKED_DIRECTED_HELP_1';
  assert.throws(()=>bind([wrongMethod]));
  const wrongBand=structuredClone(row);wrongBand.effects[0].claim.significanceBandId='SUBSTANTIAL';
  assert.throws(()=>bind([wrongBand]),/BINDING_MISMATCH/);
  const staleEffect=structuredClone(row);staleEffect.effects[0].sourceAuthority='stale';
  assert.throws(()=>bind([staleEffect]),/BINDING_MISMATCH/);
});

test('duplicate perspectives and repeated inputs are one Game, never extra credit',()=>{
  const row=bound(),twice=bind([row,structuredClone(row)]);
  assert.equal(twice.effects.length,1);
  assert.deepEqual(twice,bind([row]));
  assert.throws(()=>bind([row,bound(1,{battle:'b9'})]),/CONFLICTING_CURRENT_GAME_SOURCE|DUPLICATE_GAME/);
});

test('same-episode Event initiative and recording contest credit once at the stronger grade',()=>{
  const row=bound(1,{battle:'b1',event:'e1'});
  const both=project([row],{official:true,deeds:[initiative('b1','e1',1)]});
  const only=project([row],{official:true});
  assert.equal(directed(only,'p1','p2').currentStage,1);
  assert.equal(directed(both,'p1','p2').currentStage,1);
  assert.equal(directed(both,'p1','p2').upBank,0,'Event 1 + recording 1 is one credit, not two');
  // A second, independent recorded episode in the same Battle remains eligible under the shared Event cap.
  const second=bound(2,{battle:'b1',event:'e1'});
  const independent=project([row,second],{official:true,deeds:[initiative('b1','e1',1)]});
  assert.equal(directed(independent,'p1','p2').currentStage,1);
  assert.equal(directed(independent,'p1','p2').upBank,1);
  // A weaker Event deed never lowers or doubles the recording credit.
  const weak=project([row],{official:true,deeds:[initiative('b1','e1',0.5)]});
  assert.equal(directed(weak,'p1','p2').currentStage,1);assert.equal(directed(weak,'p1','p2').upBank,0);
});

test('Event and Battle allowances are shared and capped across recording episodes',()=>{
  const four=[1,2,3,4].map(i=>bound(i,{battle:'b'+i,event:'e1'}));
  const result=project(four);
  // Rivalry Event cap is 3 per pair/direction: 3 credited units cross stage II, the fourth is capped.
  assert.equal(directed(result,'p1','p2').currentStage,2);assert.equal(directed(result,'p1','p2').upBank,0);
  // Reputation Battle cap is 3 across all Games of one Battle, however many qualify.
  const games=Array.from({length:8},(_,i)=>bound(i+1,{battle:'same',event:'e1',gallantry:true}));
  const g=career(project(games));
  assert.equal(g.careerUnits,3);
  assert.equal(g.status,'VERIFIED');
});

test('recording credit alone cannot invent reciprocity or reach the reciprocal stage gate',()=>{
  const rows=Array.from({length:9},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e'+(Math.floor(i/3)+1)}));
  const p=directed(project(rows),'p1','p2');
  assert.equal(p.currentStage,2,'stage III needs independently credited conduct in each direction');
  assert.equal(p.upBank,6);
  assert.equal(directed(project(rows),'p2','p1'),undefined);
});

test('correction, withdrawal and replacement rebuild the history without stale credit',()=>{
  const row=bound(),inputs=[row];
  const current=world(inputs);
  assert.equal(directed(project(inputs,{current}),'p1','p2').currentStage,1);
  const replaced=world(inputs);replaced.battles[0].sources[0].source.authorityRevision=bindingDigest('replacement');
  const afterReplace=project(inputs,{current:replaced});
  assert.equal(directed(afterReplace,'p1','p2'),undefined);
  assert.deepEqual(afterReplace[0].withheldRecording.map(w=>w.reason),['SOURCE_NOT_CURRENT']);
  const withdrawn=world(inputs);withdrawn.battles[0].sources=[];withdrawn.battles[0].gameIds=[];
  assert.deepEqual(project(inputs,{current:withdrawn})[0].withheldRecording.map(w=>w.reason),['SOURCE_NOT_CURRENT']);
  const incomplete=world(inputs);incomplete.battles[0].gameManifestComplete=false;
  assert.deepEqual(project(inputs,{current:incomplete})[0].withheldRecording.map(w=>w.reason),['SOURCE_NOT_CURRENT']);
  assert.equal(directed(project(inputs,{current}),'p1','p2').currentStage,1,'restoring the current source restores exactly one credit');
});

test('unknown historical order keeps only the affected subject Pending; Event-only behaviour is unchanged',()=>{
  const row=bound();
  const pending=directed(project([row],{enabled:false}),'p1','p2');
  assert.equal(pending.currentStage,null);assert.equal(pending.status,'PENDING');
  assert.ok(pending.pendingReasons.includes('ORDER_UNAVAILABLE'));
  const current=world([row],{official:true}),deeds=[initiative('b1','e1',1)];
  const base=projectSocialEventProgression('p1',current,deeds,true);
  const empty=projectSocialEventProgression('p1',current,deeds,true,
    {version:RECORDING_COMPETITION_VERSION,effects:[],actorWitnesses:[],withheld:[]});
  assert.deepEqual(empty.map(g=>g.history),base.map(g=>g.history));
  assert.deepEqual(empty.map(g=>g.missingBattles),base.map(g=>g.missingBattles));
});

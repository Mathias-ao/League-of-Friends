/** Recording-derived competition and protection (R2/G2/B1/CH1) binding into the accepted #308 evaluator.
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
function bound(index=1,{battle='b'+index,event='e'+index,season='s1',gallantry=false,protective=false}={}){
  const {f,output}=raw();
  if(protective){
    // Disclosed synthetic envelope: admit the Bond and Chivalry lanes of the same single
    // episode (helper p1 -> beneficiary p2). Genuine admission is the Python authentic suite.
    const doc=output.admission,episode=doc.episodes[0];
    const rival=episode.perTrackGrades.find(g=>g.track==='RIVALRY');
    for(const g of episode.perTrackGrades.filter(x=>x.track==='BOND'||x.track==='CHIVALRY'))
      Object.assign(g,{decision:'SOURCE_ADMITTED',gradeBandId:'ORDINARY',methodCoverage:'ADMITTED',
        materialMeaning:rival.materialMeaning,missingEvidence:[],
        corroboration:[{kind:'PREENTRY_RECIPIENT_THREAT',sourceDetectorId:'test-detector',sourceEventIds:[...rival.sourceEventIds]}]});
    episode.eligibleSourceMethods=episode.perTrackGrades.filter(g=>g.decision==='SOURCE_ADMITTED').map(g=>g.methodVersion);
    doc.sourceAdmittedCount=episode.eligibleSourceMethods.length;
    doc.projectionRevision=bindingDigest([doc.version,doc.policy,doc.producerProjectionRevision,doc.episodes]);
  }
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
  assert.throws(()=>bind([other]),/BINDING_MISMATCH/,'a Bond label cannot carry the Rivalry rule');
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

const elimination=(battle,event,significance=0.5)=>({kind:'RECKONING_ELIMINATION',battleId:battle,eventId:event,
  actorPlayerId:'p1',targetPlayerId:'p2',sourceRevision:'b'.repeat(64),significance,repeatedChallenge:false});
const gallantryDeed=(battle,event,band=1)=>({...initiative(battle,event,1),gallantry:band});
const projections=r=>r.flatMap(g=>g.history.projections);
const withheldReasons=r=>r.flatMap(g=>g.withheldRecording.map(w=>[w.battleId,w.reason]));

// Nothing in the source links an Event deed to one recorded episode (spec 10 s22 is
// unresolved), so overlap fails closed: the Event deed is credited exactly as #308 and
// the recorded claims of that Battle and directed pair are withheld, never aliased.
test('Event deed and recording in the same Battle: Event credit is exactly the Event-only result',()=>{
  const row=bound(1,{battle:'b1',event:'e1'});
  for(const deed of [initiative('b1','e1',1),initiative('b1','e1',0.5),elimination('b1','e1')]){
    const eventOnly=project([row],{official:true,deeds:[deed],current:world([row],{official:true}),opportunity:()=>false});
    const both=project([row],{official:true,deeds:[deed]});
    assert.deepEqual(projections(both),projections(eventOnly),deed.kind+' credit is unchanged by an overlapping recording');
    assert.deepEqual(withheldReasons(both),[['b1','EVENT_OVERLAP_UNRESOLVED']]);
  }
  // The reviewer's probe: elimination (R3, 0.5) keeps its full Event credit.
  const e=directed(project([row],{official:true,deeds:[elimination('b1','e1')]}),'p1','p2');
  assert.equal(e.currentStage,0);assert.equal(e.upBank,0.5);
});

test('one Event deed with N recordings never changes the Event-only result; other Battles still credit',()=>{
  const rows=[1,2,3].map(i=>bound(i,{battle:'b1',event:'e1'}));
  const deed=initiative('b1','e1',1);
  const eventOnly=project(rows,{official:true,deeds:[deed],opportunity:()=>false});
  const many=project(rows,{official:true,deeds:[deed]});
  assert.deepEqual(projections(many),projections(eventOnly));
  assert.equal(withheldReasons(many).length,3);
  // The Event deed matching a later (not earliest) episode behaves identically: no episode is picked.
  const reversed=project([...rows].reverse(),{official:true,deeds:[deed]});
  assert.deepEqual(projections(reversed),projections(eventOnly));
  // A recording in a different Battle has no Event deed and credits independently.
  const other=bound(4,{battle:'b2',event:'e1'});
  const mixed=project([...rows,other],{official:true,deeds:[deed]});
  const credited=directed(mixed,'p1','p2'),base=directed(eventOnly,'p1','p2');
  assert.ok(credited.currentStage*100+credited.upBank>base.currentStage*100+base.upBank,'independent Battle adds credit');
  assert.deepEqual(withheldReasons(mixed).map(w=>w[0]).sort(),['b1','b1','b1']);
});

test('Gallantry G1 Event deed and G2 recording overlap fail closed in both orders',()=>{
  const row=bound(1,{battle:'b1',event:'e1',gallantry:true});
  const deed=gallantryDeed('b1','e1');
  const eventOnly=project([row],{official:true,deeds:[deed],opportunity:()=>false});
  assert.ok(career(eventOnly),'the Event-only Gallantry history exists');
  const both=project([row],{official:true,deeds:[deed]});
  assert.deepEqual(projections(both),projections(eventOnly));
  assert.deepEqual(withheldReasons(both),[['b1','EVENT_OVERLAP_UNRESOLVED']]);
  // Order independence: the Event deed list and a second Battle placed before or after.
  const later=bound(2,{battle:'b2',event:'e1',gallantry:true});
  const earlier=bound(5,{battle:'b0',event:'e1',gallantry:true});
  const after=project([row,later],{official:true,deeds:[deed]}),before=project([earlier,row],{official:true,deeds:[deed]});
  for(const r of [after,before]){
    assert.deepEqual(withheldReasons(r).map(w=>w[0]),['b1']);
    assert.ok(career(r).careerUnits>=career(eventOnly).careerUnits);
  }
  assert.equal(career(after).careerUnits,career(before).careerUnits,'chronology does not move the Event or recording credit');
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

// ---- B1 Bond and CH1 Chivalry: helper -> beneficiary protection ---------------
const mercenary=(battle,event,actor='p1',target='p2')=>({kind:'MERCENARY_ASSISTANCE',battleId:battle,eventId:event,
  actorPlayerId:actor,targetPlayerId:target,sourceRevision:'c'.repeat(64),significance:1,repeatedChallenge:false});
const only=(rows,track)=>rows.flatMap(g=>g.history.projections).filter(p=>p.subject.track===track);

test('admitted protection becomes approved B1 and CH1, helper-attributed and never mirrored',()=>{
  const row=bound(1,{protective:true}),x=bind([row]);
  const byRule=Object.fromEntries(x.effects.map(e=>[e.effect.claim.ruleId,e]));
  assert.deepEqual(Object.keys(byRule).sort(),['B1','CH1','R2']);
  for(const id of ['B1','CH1']){
    const {claim}=byRule[id].effect;
    assert.equal(claim.significanceBandId,'1');assert.equal(claim.effect,'STRENGTHEN');
    assert.deepEqual(claim.policy,approved().policy);assert.equal(byRule[id].counterpartPlayerId,'p2');
  }
  assert.deepEqual(byRule.B1.effect.claim.subject,{system:'RELATIONSHIP',track:'BOND',fromPlayerId:'p1',toPlayerId:'p2'});
  assert.deepEqual(byRule.CH1.effect.claim.subject,{system:'REPUTATION',track:'CHIVALRY',playerId:'p1'});
  // Own independent conduct of the helper is witnessed for the Relationship claim only.
  const witnessed=new Set(x.actorWitnesses.map(w=>w.claimId));
  assert.ok(witnessed.has(byRule.B1.effect.claim.claimId));assert.ok(!witnessed.has(byRule.CH1.effect.claim.claimId));
  const result=project([row]);
  const bond=directed(result,'p1','p2','BOND'),chivalry=career(result,'CHIVALRY');
  assert.equal(bond.currentStage,1);assert.equal(bond.upBank,0);
  assert.equal(chivalry.careerUnits,1);
  assert.equal(directed(result,'p2','p1','BOND'),undefined,'no fabricated reverse Bond');
  // The beneficiary sees the directed helper->beneficiary Bond but never the helper's Chivalry.
  const theirs=bindRecordingCompetition({owner:'p2',inputs:[row],calibration:approved(),opportunity:()=>true});
  assert.deepEqual(theirs.effects.map(e=>e.effect.claim.ruleId).sort(),['B1','R2']);
  assert.equal(theirs.effects.find(e=>e.effect.claim.ruleId==='B1').effect.claim.subject.fromPlayerId,'p1');
  assert.deepEqual(project([row]),result,'repeated reads cannot accumulate credit');
});

test('Pending Bond and Chivalry lanes, wrong methods and absent opportunity add nothing',()=>{
  const row=bound(1,{protective:true});
  const w=bind([row],()=>false).withheld.filter(x=>x.track==='BOND'||x.track==='CHIVALRY');
  assert.deepEqual(w.map(x=>x.reason),['OPPORTUNITY_UNVERIFIED','OPPORTUNITY_UNVERIFIED']);
  const plain=bound(2);
  assert.deepEqual(bind([plain]).effects.map(e=>e.effect.claim.ruleId),['R2'],'Pending Bond/Chivalry lanes stay Pending');
  const wrongMethod=bound(4,{protective:true});
  wrongMethod.cards.find(c=>c.track==='BOND').methodVersion='AOF_SV1E_PAIR_RAID_ENGAGEMENT_CONTEST_1';
  assert.throws(()=>bind([wrongMethod]),/BINDING_MISMATCH|UNBOUND_CARD/);
  const wrongBand=bound(5,{protective:true});
  wrongBand.effects.find(e=>e.claim.subject.track==='CHIVALRY').claim.significanceBandId='SUBSTANTIAL';
  assert.throws(()=>bind([wrongBand]),/BINDING_MISMATCH/);
  assert.equal(bind([bound(6,{protective:true})],()=>true,'p9').effects.length,0,'a non-participant owner receives nothing');
});

test('shared caps, chronology and reciprocity apply to Bond and Chivalry through the one evaluator',()=>{
  const four=[1,2,3,4].map(i=>bound(i,{battle:'b'+i,event:'e1',protective:true}));
  const bond=directed(project(four),'p1','p2','BOND');
  assert.equal(bond.currentStage,2);assert.equal(bond.upBank,0,'Bond Event cap is 3 credited units');
  // Chivalry Battle cap is 3 across every Game of one Battle.
  const games=Array.from({length:6},(_,i)=>bound(i+1,{battle:'same',event:'e1',protective:true}));
  assert.equal(career(project(games),'CHIVALRY').careerUnits,3);
  // Nine Bond credits from the helper alone cannot reach the reciprocal stage III gate.
  const rows=Array.from({length:9},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e'+(Math.floor(i/3)+1),protective:true}));
  const p=directed(project(rows),'p1','p2','BOND');
  assert.equal(p.currentStage,2);assert.equal(p.upBank,6);
  assert.equal(directed(project(rows),'p2','p1','BOND'),undefined);
  // Unknown order withholds only the affected subjects.
  const pending=directed(project([bound(1,{protective:true})],{enabled:false}),'p1','p2','BOND');
  assert.equal(pending.status,'PENDING');assert.ok(pending.pendingReasons.includes('ORDER_UNAVAILABLE'));
});

test('correction, withdrawal and replacement rebuild Bond and Chivalry without stale credit',()=>{
  const row=bound(1,{protective:true}),inputs=[row],current=world(inputs);
  assert.equal(directed(project(inputs,{current}),'p1','p2','BOND').currentStage,1);
  const replaced=world(inputs);replaced.battles[0].sources[0].source.authorityRevision=bindingDigest('replacement');
  const after=project(inputs,{current:replaced});
  assert.equal(directed(after,'p1','p2','BOND'),undefined);assert.equal(career(after,'CHIVALRY'),undefined);
  assert.ok(after[0].withheldRecording.filter(w=>w.track==='BOND'||w.track==='CHIVALRY').every(w=>w.reason==='SOURCE_NOT_CURRENT'));
  assert.equal(career(project(inputs,{current}),'CHIVALRY').careerUnits,1,'restoring the source restores exactly one credit');
});

test('Mercenary Event service and recorded protection of the same Battle fail closed; Event credit is unchanged',()=>{
  const row=bound(1,{battle:'b1',event:'e1',protective:true});
  const deed=mercenary('b1','e1');
  const eventOnly=project([row],{official:true,deeds:[deed],opportunity:()=>false});
  assert.equal(directed(eventOnly,'p1','p2','BOND').currentStage,1,'the Mercenary Event deed credits Bond on its own');
  assert.equal(career(eventOnly,'CHIVALRY').careerUnits,1);
  const both=project([row],{official:true,deeds:[deed]});
  const strip=r=>only(r,'BOND').concat(only(r,'CHIVALRY'));
  assert.deepEqual(strip(both),strip(eventOnly));
  assert.deepEqual(both.flatMap(g=>g.withheldRecording).filter(w=>w.track==='BOND'||w.track==='CHIVALRY')
    .map(w=>w.reason),['EVENT_OVERLAP_UNRESOLVED','EVENT_OVERLAP_UNRESOLVED']);
  // Another Battle, or the reverse helper direction, has no Event deed and credits independently.
  const elsewhere=bound(2,{battle:'b2',event:'e1',protective:true});
  const mixed=project([row,elsewhere],{official:true,deeds:[deed]});
  assert.equal(only(mixed,'CHIVALRY')[0].careerUnits,2);
  const reverse=project([row],{official:true,deeds:[mercenary('b1','e1','p2','p1')]});
  assert.equal(directed(reverse,'p1','p2','BOND').currentStage,1,'a p2->p1 Event deed does not suppress p1->p2 protection');
  assert.equal(career(reverse,'CHIVALRY').careerUnits,1);
});

/** Recording-derived competition and protection (R2/G2/B1/CH1) binding into the accepted #308 evaluator.
 * Post-binding fixtures are the disclosed synthetic INT-C2A/C2B envelopes: they
 * prove history semantics only. Source-method admission on genuine recordings
 * is proved by replay-tools AuthenticSourceAdmissionTests (opt-in, hash-pinned). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindRecordingCompetition,RECORDING_COMPETITION_VERSION} from '../lib/integration/recordingCompetition.js';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';

import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {HOSTED_POLICY_SPEC} from '../lib/integration/hostedSocialPolicy.js';
import {binder,raw,bound,approved,bind,ts,world,project,directed,career,initiative} from './support/recording-history-fixture.mjs';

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

test('admitted substantive economic pressure becomes approved C1, the attacker\'s own career, never mirrored',()=>{
  const row=bound(1,{cruelty:true}),x=bind([row]);
  assert.deepEqual(x.effects.map(e=>e.effect.claim.ruleId).sort(),['C1','R2']);
  const c1=x.effects.find(e=>e.effect.claim.ruleId==='C1');
  assert.deepEqual(c1.effect.claim.subject,{system:'REPUTATION',track:'CRUELTY',playerId:'p1'});
  assert.equal(c1.effect.claim.significanceBandId,'1');assert.equal(c1.effect.claim.effect,'STRENGTHEN');
  assert.deepEqual(c1.effect.claim.policy,approved().policy);assert.equal(c1.counterpartPlayerId,'p2');
  const witnessed=new Set(x.actorWitnesses.map(w=>w.claimId));
  assert.ok(!witnessed.has(c1.effect.claim.claimId),'Reputation credit needs no reciprocity witness');
  const result=project([row]);
  assert.equal(career(result,'CRUELTY').careerUnits,1);assert.equal(career(result,'CRUELTY').currentStage,0);
  // The victim never receives the attacker's Cruelty, and an outsider receives nothing.
  assert.deepEqual(bindRecordingCompetition({owner:'p2',inputs:[row],calibration:approved(),opportunity:()=>true})
    .effects.map(e=>e.effect.claim.ruleId),['R2']);
  assert.equal(bind([row],()=>true,'p9').effects.length,0);
  assert.deepEqual(project([row]),result,'repeated reads cannot accumulate credit');
});

test('Pending Cruelty lanes, wrong methods and absent opportunity add nothing',()=>{
  const row=bound(1,{cruelty:true});
  assert.deepEqual(bind([row],()=>false).withheld.filter(w=>w.track==='CRUELTY').map(w=>w.reason),['OPPORTUNITY_UNVERIFIED']);
  assert.deepEqual(bind([bound(2)]).effects.map(e=>e.effect.claim.ruleId),['R2'],'a Pending Cruelty lane stays Pending');
  const wrongMethod=bound(4,{cruelty:true});
  wrongMethod.cards.find(c=>c.track==='CRUELTY').methodVersion='AOF_SV1E_CHALLENGED_RETURN_PRESSURE_1';
  assert.throws(()=>bind([wrongMethod]),/BINDING_MISMATCH|UNBOUND_CARD/);
  const wrongBand=bound(5,{cruelty:true});
  wrongBand.effects.find(e=>e.claim.subject.track==='CRUELTY').claim.significanceBandId='SUBSTANTIAL';
  assert.throws(()=>bind([wrongBand]),/BINDING_MISMATCH/);
});

test('Cruelty caps, chronology and correction go through the one evaluator; C1 never needs an Event deed',()=>{
  // Battle cap 3 across every Game of one Battle; Event cap 5 across Battles of one Event.
  const games=Array.from({length:6},(_,i)=>bound(i+1,{battle:'same',event:'e1',cruelty:true}));
  assert.equal(career(project(games),'CRUELTY').careerUnits,3);
  const across=Array.from({length:8},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e1',cruelty:true}));
  assert.equal(career(project(across),'CRUELTY').careerUnits,5);
  const separate=Array.from({length:8},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e'+(i+1),cruelty:true}));
  assert.equal(career(project(separate),'CRUELTY').careerUnits,8);
  assert.equal(career(project(separate),'CRUELTY').currentStage,1);
  // Cruelty is independent of Gallantry: the same raid never adds Gallantry or Chivalry.
  assert.equal(career(project([bound(1,{cruelty:true})]),'GALLANTRY'),undefined);
  assert.equal(career(project([bound(1,{cruelty:true})]),'CHIVALRY'),undefined);
  // Unknown order withholds only the affected subject.
  const pending=career(project([bound(1,{cruelty:true})],{enabled:false}),'CRUELTY');
  assert.equal(pending.status,'PENDING');assert.ok(pending.pendingReasons.includes('ORDER_UNAVAILABLE'));
  // Correction, replacement and withdrawal leave no stale credit; restoring restores exactly one.
  const row=bound(1,{cruelty:true}),inputs=[row],current=world(inputs);
  assert.equal(career(project(inputs,{current}),'CRUELTY').careerUnits,1);
  const replaced=world(inputs);replaced.battles[0].sources[0].source.authorityRevision=bindingDigest('replacement');
  const after=project(inputs,{current:replaced});
  assert.equal(career(after,'CRUELTY'),undefined);
  assert.ok(after[0].withheldRecording.filter(w=>w.track==='CRUELTY').every(w=>w.reason==='SOURCE_NOT_CURRENT'));
  assert.equal(career(project(inputs,{current}),'CRUELTY').careerUnits,1);
});

test('admitted H1 invasive persistence becomes approved directed Hostility, attacker -> victim, never mirrored',()=>{
  const row=bound(1,{cruelty:true,hostility:true}),x=bind([row]);
  assert.deepEqual(x.effects.map(e=>e.effect.claim.ruleId).sort(),['C1','H1','R2']);
  const h1=x.effects.find(e=>e.effect.claim.ruleId==='H1');
  assert.deepEqual(h1.effect.claim.subject,{system:'RELATIONSHIP',track:'HOSTILITY',fromPlayerId:'p1',toPlayerId:'p2'});
  assert.equal(h1.effect.claim.significanceBandId,'1');assert.equal(h1.effect.claim.effect,'STRENGTHEN');
  assert.deepEqual(h1.effect.claim.policy,approved().policy);
  assert.ok(x.actorWitnesses.some(w=>w.claimId===h1.effect.claim.claimId),'own original conduct witnesses reciprocity');
  const result=project([row]);
  assert.equal(directed(result,'p1','p2','HOSTILITY').currentStage,1);
  assert.equal(directed(result,'p2','p1','HOSTILITY'),undefined,'the victim gains no Hostility toward the attacker');
  // The victim sees the same directed claim, not a reversed one; an outsider sees nothing.
  const victim=bindRecordingCompetition({owner:'p2',inputs:[row],calibration:approved(),opportunity:()=>true});
  assert.equal(victim.effects.find(e=>e.effect.claim.ruleId==='H1').effect.claim.subject.fromPlayerId,'p1');
  assert.equal(bind([row],()=>true,'p9').effects.length,0);
  assert.deepEqual(project([row]),result,'repeated reads cannot accumulate credit');
});

test('Cruelty alone never implies Hostility; Pending, wrong method and absent opportunity add nothing',()=>{
  const cruelty=bind([bound(1,{cruelty:true})]);
  assert.deepEqual(cruelty.effects.map(e=>e.effect.claim.ruleId).sort(),['C1','R2']);
  assert.equal(directed(project([bound(1,{cruelty:true})]),'p1','p2','HOSTILITY'),undefined);
  const row=bound(2,{cruelty:true,hostility:true});
  assert.deepEqual(bind([row],()=>false).withheld.filter(w=>w.track==='HOSTILITY').map(w=>w.reason),['OPPORTUNITY_UNVERIFIED']);
  const wrongMethod=bound(3,{cruelty:true,hostility:true});
  wrongMethod.cards.find(c=>c.track==='HOSTILITY').methodVersion='AOF_SV1E_SELECTIVE_ANTAGONISM_PENDING_1';
  assert.throws(()=>bind([wrongMethod]),/BINDING_MISMATCH|UNBOUND_CARD/);
  const wrongBand=bound(4,{cruelty:true,hostility:true});
  wrongBand.effects.find(e=>e.claim.subject.track==='HOSTILITY').claim.significanceBandId='SUBSTANTIAL';
  assert.throws(()=>bind([wrongBand]),/BINDING_MISMATCH/);
});

test('Hostility caps, stages and correction go through the one evaluator',()=>{
  // Relationship Event cap 3 strengthening units for one directed pair; stages up [1,2,5,12].
  const oneEvent=Array.from({length:6},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e1',cruelty:true,hostility:true}));
  // Six Games in one Event: capped at 3 units -> Hostility II (1 + 2), nothing banked.
  const capped=directed(project(oneEvent),'p1','p2','HOSTILITY');
  assert.deepEqual([capped.currentStage,capped.upBank],[2,0]);
  const separate=Array.from({length:4},(_,i)=>bound(i+1,{battle:'b'+(i+1),event:'e'+(i+1),cruelty:true,hostility:true}));
  const grown=directed(project(separate),'p1','p2','HOSTILITY');
  assert.deepEqual([grown.currentStage,grown.upBank],[2,1],'four Events: 4 units, one banked toward Hostility III');
  const row=bound(1,{cruelty:true,hostility:true}),inputs=[row],current=world(inputs);
  assert.equal(directed(project(inputs,{current}),'p1','p2','HOSTILITY').currentStage,1);
  const replaced=world(inputs);replaced.battles[0].sources[0].source.authorityRevision=bindingDigest('replacement');
  const after=project(inputs,{current:replaced});
  assert.equal(directed(after,'p1','p2','HOSTILITY'),undefined);
  assert.ok(after[0].withheldRecording.filter(w=>w.track==='HOSTILITY').every(w=>w.reason==='SOURCE_NOT_CURRENT'));
});

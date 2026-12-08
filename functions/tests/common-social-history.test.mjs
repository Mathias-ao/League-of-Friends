/** Common owner-private Reputation/Relationships historical read: the accepted Event
 * deeds and recording-derived R2/G2/B1/CH1 through the one evaluator, behind a
 * disclosure firewall. Synthetic post-binding fixtures prove history, disclosure and
 * honesty semantics only; genuine admission is the opt-in Python authentic suite and
 * the genuine-source emulator phase. No hosted proof or runtime approval is implied. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';
import {projectLivingHistoryView,LIVING_HISTORY_VIEW_VERSION} from '../lib/integration/livingHistoryView.js';
import {readMyCommonSocialHistory} from '../lib/queries/getMyCommonSocialHistory.js';
import * as functionsIndex from '../lib/index.js';
import {bound,bind,world,initiative} from './support/recording-history-fixture.mjs';
import {ready} from './support/private-history-fixture.mjs';
import {readControlledEuHostedHistory} from './support/eu-test-hosted-consumer-fixture.mjs';

const mercenary=(battle,event)=>({kind:'MERCENARY_ASSISTANCE',battleId:battle,eventId:event,actorPlayerId:'p1',
  targetPlayerId:'p2',sourceRevision:'c'.repeat(64),significance:1,repeatedChallenge:false});
function view(owner,inputs,{deeds=[],pending=[],official=true,enabled=true,current=world(inputs,{official})}={}){
  const groups=projectSocialEventProgression(owner,current,deeds,enabled,bind(inputs,()=>true,owner));
  return projectLivingHistoryView({owner,groups,pendingSources:pending,coverage:{ownBattles:inputs.length,ownGames:inputs.length,currentSources:inputs.length}});
}
const row=(v,track,direction=null)=>v.rows.find(r=>r.track===track&&r.direction===direction);

test('owner view carries only the owner\'s own subjects, relative to the owner, with no mirrored progression',()=>{
  const inputs=[bound(1,{protective:true})];
  const helper=view('p1',inputs);
  assert.equal(helper.version,LIVING_HISTORY_VIEW_VERSION);assert.equal(helper.publicationAllowed,false);
  assert.deepEqual(helper.rows.map(r=>[r.track,r.direction,r.otherPlayerId,r.progression]),
    [['BOND','OUTGOING','p2','PRIVATE_PREVIEW'],['CHIVALRY',null,null,'PRIVATE_PREVIEW'],['RIVALRY','OUTGOING','p2','PRIVATE_PREVIEW']]);
  assert.equal(row(helper,'CHIVALRY').careerUnits,1);assert.equal(row(helper,'CHIVALRY').stage,0);
  assert.equal(row(helper,'BOND','OUTGOING').stage,1);assert.equal(row(helper,'BOND','OUTGOING').upBank,0);
  assert.equal(row(helper,'BOND','INCOMING'),undefined,'no fabricated reverse Bond');
  // The beneficiary sees the directed claims they are party to, never the helper's Chivalry.
  const beneficiary=view('p2',inputs);
  assert.deepEqual(beneficiary.rows.map(r=>[r.track,r.direction,r.otherPlayerId]),[['BOND','INCOMING','p1'],['RIVALRY','INCOMING','p1']]);
  assert.ok(beneficiary.rows.every(r=>r.careerUnits===null));
  const outsider=view('p9',inputs);assert.deepEqual(outsider.rows,[]);
  assert.deepEqual(helper.pendingTracks.map(t=>t.track),['CRUELTY','HOSTILITY']);
});

test('the view discloses no thresholds, reciprocity, eligibility, receipts or source identities',()=>{
  const v=view('p1',[bound(1,{protective:true}),bound(2,{protective:true,battle:'b2',event:'e1'})]);
  const text=JSON.stringify(v);
  for(const secret of ['reciprocity','threshold','downBank','peak','receipt','claimId','contributionKey','incidentId','sourceHash',
    'authority','eligib','witness','treachery','INDEPENDENT_ACTIVITY_REQUIRED','approvalRef'])
    assert.ok(!text.toLowerCase().includes(secret.toLowerCase()),secret+' must not leave the owner view');
  for(const r of v.rows)assert.deepEqual(Object.keys(r).sort(),
    ['careerUnits','direction','otherPlayerId','progression','reasonCodes','stage','track','upBank']);
});

test('affected or unknown-scope pending sources make only their subjects Unavailable, never a verified zero',()=>{
  const inputs=[bound(1,{protective:true})];
  const roster=inputs[0].source.roster.map(p=>p.playerId);
  const failed={seasonId:'s1',rosterPlayerIds:roster,reason:'WORKER_TRANSPORT_UNAVAILABLE'};
  const unavailable=view('p1',inputs,{pending:[failed]});
  assert.equal(unavailable.coverage.complete,false);
  for(const r of unavailable.rows){
    assert.equal(r.progression,'UNAVAILABLE');assert.deepEqual([r.stage,r.upBank,r.careerUnits],[null,null,null]);
    assert.deepEqual(r.reasonCodes,['WORKER_TRANSPORT_UNAVAILABLE']);
  }
  const unknown=view('p1',inputs,{pending:[{seasonId:null,rosterPlayerIds:null}]});
  assert.ok(unknown.rows.every(r=>r.progression==='PENDING'&&r.stage===null&&r.reasonCodes[0]==='SOURCE_EVIDENCE_INCOMPLETE'));
  const unrelated=view('p1',inputs,{pending:[{seasonId:'s1',rosterPlayerIds:['x','y']}]});
  assert.ok(unrelated.rows.every(r=>r.progression==='PRIVATE_PREVIEW'),'an unrelated pending pair does not veto the owner');
  assert.equal(unrelated.coverage.complete,false,'coverage still honestly reports incompleteness');
});

test('unknown order, incomplete Event Battle and overlap withholding are explicit and honest',()=>{
  const inputs=[bound(1,{battle:'b1',event:'e1',protective:true})];
  const unordered=view('p1',inputs,{enabled:false});
  assert.ok(unordered.rows.length>0&&unordered.rows.every(r=>r.progression==='PENDING'&&r.reasonCodes[0]==='HISTORICAL_ORDER_PENDING'&&r.stage===null));
  const incomplete=view('p1',inputs,{official:false,deeds:[mercenary('b1','e1')]});
  for(const track of ['BOND','CHIVALRY']){
    const r=row(incomplete,track,track==='BOND'?'OUTGOING':null);
    assert.ok(r.progression==='PENDING'&&r.reasonCodes[0]==='SOURCE_EVIDENCE_INCOMPLETE'&&r.stage===null&&r.careerUnits===null,
      'an Event deed whose Battle has no official result keeps its group Pending, never a number that could later flip');
  }
  assert.equal(row(incomplete,'RIVALRY','OUTGOING').progression,'PRIVATE_PREVIEW','an unrelated group is unaffected');
  const overlap=view('p1',inputs,{deeds:[mercenary('b1','e1')]});
  assert.equal(row(overlap,'BOND','OUTGOING').progression,'PRIVATE_PREVIEW');
  assert.deepEqual(row(overlap,'BOND','OUTGOING').reasonCodes,['EVENT_RECORDING_OVERLAP_WITHHELD']);
  assert.equal(row(overlap,'RIVALRY','OUTGOING').reasonCodes.length,0,'the safeguard is flagged only on tracks it affected');
  const eventOnly=view('p1',[bound(1,{battle:'b1',event:'e1',protective:true})],{deeds:[mercenary('b1','e1')],
    current:world(inputs,{official:true})});
  assert.equal(row(eventOnly,'CHIVALRY').careerUnits,1,'Event Mercenary credit is exactly the accepted Event result');
});

test('source replacement and withdrawal remove recorded credit; restoring restores exactly one',()=>{
  const inputs=[bound(1,{protective:true})];
  const current=world(inputs);
  assert.equal(view('p1',inputs,{current}).rows.length,3);
  const replaced=world(inputs);replaced.battles[0].sources[0].source.authorityRevision='replaced';
  assert.deepEqual(view('p1',inputs,{current:replaced}).rows,[]);
  const withdrawn=world(inputs);withdrawn.battles[0].sources=[];withdrawn.battles[0].gameIds=[];
  assert.deepEqual(view('p1',inputs,{current:withdrawn}).rows,[]);
  assert.deepEqual(view('p1',inputs,{current}).rows,view('p1',inputs,{current}).rows);
  assert.equal(view('p1',inputs,{current}).rows.length,3);
});

test('no callable exposes the common history: the veil stays until an authorized surface wraps it',()=>{
  for(const name of Object.keys(functionsIndex))
    assert.ok(!/CommonSocialHistory|LivingHistoryView/i.test(name),name+' must not be a deployed export');
  assert.equal(typeof readMyCommonSocialHistory,'function');
});

test('reader refuses arguments, non-EU runtime and unauthorized owners before any source derivation',async()=>{
  const f=await ready(),derive=async()=>assert.fail('must not derive');
  await assert.rejects(readMyCommonSocialHistory({...f.input,request:{playerId:'p2'},derive}),e=>e.code==='invalid-argument');
  await assert.rejects(readMyCommonSocialHistory({...f.input,request:null,derive}),e=>e.code==='invalid-argument');
  await assert.rejects(readMyCommonSocialHistory({...f.input,derive}),e=>e.code==='failed-precondition');
  await assert.rejects(readMyCommonSocialHistory({...f.input,env:{...f.input.env,GCLOUD_PROJECT:'production',AOF_HOSTED_SOCIAL_PRIVATE:'v1a'},derive}),
    e=>e.code==='failed-precondition');
});

test('under controlled EU authority, a source that cannot derive is Unavailable and the reader never invents history',async()=>{
  const f=await ready();
  const meta=f.rows.get(f.sourcePath).recordedEvents;meta.uncompressedBytes=meta.bytes;meta.uncompressedSha256=meta.sha256;
  const {response}=await readControlledEuHostedHistory(f.input,new Map(),readMyCommonSocialHistory);
  assert.equal(response.ownerPlayerId,'p1');assert.equal(response.publicationAllowed,false);
  assert.equal(response.coverage.complete,false);assert.equal(response.coverage.pendingSources,1);
  assert.ok(response.rows.every(r=>r.progression!=='PRIVATE_PREVIEW'&&r.stage===null));
  assert.deepEqual(response.pendingTracks.map(t=>t.track),['CRUELTY','HOSTILITY']);
  // Another Retainer never reads this owner's history through the same function: the actor is fixed.
  assert.ok(response.rows.every(r=>r.otherPlayerId!=='p1'));
  // A withdrawn source is incomplete coverage, not a quiet zero.
  f.rows.get(f.sourcePath).state='WITHDRAWN';
  const after=await readControlledEuHostedHistory(f.input,new Map(),readMyCommonSocialHistory);
  assert.equal(after.response.coverage.currentSources,0);assert.equal(after.response.coverage.complete,false);
  assert.deepEqual(after.response.rows,[]);
});

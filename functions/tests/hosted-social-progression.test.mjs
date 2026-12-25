import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {bindSourceGrades} from '../lib/integration/privateProgression.js';
import {HOSTED_POLICY_SPEC,HOSTED_POLICY_VERSION,HOSTED_POLICY_PATH,HOSTED_POLICY_SHA256,
  hostedBinderCalibration,loadHostedSocialPolicy} from '../lib/integration/hostedSocialPolicy.js';
import {projectHostedSocialProgression,fixedHostedOpportunity} from '../lib/integration/hostedSocialProgression.js';
import {readMyHostedSocialProgression,getMyHostedSocialProgression} from '../lib/queries/getMyHostedSocialProgression.js';
import {ready} from './support/private-history-fixture.mjs';
import {collectMyCurrentBattleHistory} from '../lib/queries/getMyPersonalityHistory.js';
import {controlledHostedApproval} from './support/hosted-social-approval-fixture.mjs';
import {BATTLE_OCCURRENCE_VERSION,occurrenceSourceBinding}
  from '../lib/integration/battleOccurrence.js';

// Approved-looking records below are isolated test authority, NEVER runtime approval.
const approval=controlledHostedApproval;
const env={GCLOUD_PROJECT:'age-of-friends-staging',AOF_HOSTED_SOCIAL_PRIVATE:'v1a'};
const cal=()=>structuredClone(HOSTED_POLICY_SPEC.calibration);
function raw(){
  const f=JSON.parse(readFileSync(new URL('./fixtures/int-c2a-synthetic.json',import.meta.url)));
  const output={version:'AOF_SOCIAL_E2E_WORKER_1',inputModel:'AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL',
    compatibility:f.output,gradeWitnesses:f.output.sourceWitnesses,
    admission:JSON.parse(readFileSync(new URL('./fixtures/int-c2b-admission-synthetic.json',import.meta.url)))};
  return {f,output};
}
function bound(index=1,{battle='b'+index,event='e'+index,season='s1',cruelty=false,hostility=false}={}){
  const {f,output}=raw(),order={event:index,battle:index,game:1,key:'order-'+index};
  if(cruelty){
    const doc=output.admission,episode=doc.episodes[0],rival=episode.perTrackGrades.find(g=>g.track==='RIVALRY');
    Object.assign(episode.perTrackGrades.find(g=>g.track==='CRUELTY'),{decision:'SOURCE_ADMITTED',gradeBandId:'ORDINARY',methodCoverage:'ADMITTED',
      materialMeaning:rival.materialMeaning,missingEvidence:[],sourceEventIds:[...rival.sourceEventIds],
      corroboration:[{kind:'RAID_V3_ECONOMIC_PRESSURE',sourceDetectorId:'test-raid',sourceEventIds:[...rival.sourceEventIds]}]});
    episode.eligibleSourceMethods=episode.perTrackGrades.filter(g=>g.decision==='SOURCE_ADMITTED').map(g=>g.methodVersion);
    doc.sourceAdmittedCount=episode.eligibleSourceMethods.length;
    doc.projectionRevision=bindingDigest([doc.version,doc.policy,doc.producerProjectionRevision,doc.episodes]);
  }
  if(hostility){
    const doc=output.admission,episode=doc.episodes[0],rival=episode.perTrackGrades.find(g=>g.track==='RIVALRY');
    Object.assign(episode.perTrackGrades.find(g=>g.track==='HOSTILITY'),{decision:'SOURCE_ADMITTED',gradeBandId:'ORDINARY',methodCoverage:'ADMITTED',
      materialMeaning:rival.materialMeaning,missingEvidence:[],sourceEventIds:[...rival.sourceEventIds],
      corroboration:[{kind:'RAID_V3_INVASIVE_RENEWAL',sourceDetectorId:'test-raid',sourceEventIds:[...rival.sourceEventIds]}]});
    episode.eligibleSourceMethods=episode.perTrackGrades.filter(g=>g.decision==='SOURCE_ADMITTED').map(g=>g.methodVersion);
    doc.sourceAdmittedCount=episode.eligibleSourceMethods.length;
    doc.projectionRevision=bindingDigest([doc.version,doc.policy,doc.producerProjectionRevision,doc.episodes]);
  }
  const r=bindSourceGrades(output,f.input.snapshot,f.input.statistics,output.compatibility.legacy.processorRevision,
    {order},1,hostedBinderCalibration(cal()));
  const change={battleId:battle,matchId:battle,gameId:'g'+index,gameGuid:'guid-'+index,eventId:event,seasonId:season,
    sourceHash:bindingDigest(['source',index]),authorityRevision:bindingDigest(['authority',index])};
  const ids=new Map(r.cards.map(c=>[c.claimId,'test-'+index+'-'+c.claimId]));
  Object.assign(r.source,change);
  for(const c of r.cards){Object.assign(c,{battleId:battle,gameId:change.gameId,sourceAuthority:change.authorityRevision,
    claimId:ids.get(c.claimId),claimRevision:bindingDigest([c.claimRevision,index]),
    historicalOrder:{order:'ORDERED',leagueOrderKey:order.key,gameNumber:1}});
    c.identity.contributionKey='test-credit-'+index+'-'+c.identity.contributionKey;}
  for(const e of r.effects){Object.assign(e,{battleId:battle,gameId:change.gameId,eventId:event,sourceAuthority:change.authorityRevision});
    e.claim.claimId=ids.get(e.claim.claimId);e.claim.claimRevision=bindingDigest([e.claim.claimRevision,index]);
    e.claim.historicalPosition.leagueOrderKey=order.key;e.claim.historicalPosition.gameNumber=1;
    e.claim.contributionKey='test-credit-'+index+'-'+e.claim.contributionKey;
  }
  for(const w of r.actorWitnesses){w.claimId=ids.get(w.claimId);w.battleId=battle;}
  return {r,chapter:{...r.source,revision:r.source.statisticsRevision,state:'READY',sourceAuthority:r.source.authorityRevision,order}};
}
const ownerOf=r=>{const s=r.effects.find(e=>e.claim.decision==='QUALIFIED').claim.subject;return s.system==='REPUTATION'?s.playerId:s.fromPlayerId;};
function project(rows,extra={}){
  return projectHostedSocialProgression({owner:rows[0].r.effects.some(e=>e.claim.decision==='QUALIFIED')?
    ownerOf(rows[0].r):rows[0].r.source.roster[0].playerId,inputs:rows.map(x=>x.r),chapters:rows.map(x=>x.chapter),
    calibration:cal(),pendingSources:[],coverage:{ownBattles:new Set(rows.map(x=>x.r.source.battleId)).size,ownGames:rows.length,
      currentSources:rows.length,pendingSources:0},inputRevision:'current',policyRevision:'test-only',opportunity:()=>true,...extra});
}

test('immutable four-rule spec stays internally PROPOSED; diagnostic rows cannot score C/H',()=>{
  assert.equal(HOSTED_POLICY_SPEC.status,'PROPOSED');assert.equal(HOSTED_POLICY_SPEC.calibration.policy.approvalRef,null);
  assert.equal(Object.keys(cal().rules).length,4);assert.ok(Object.isFrozen(HOSTED_POLICY_SPEC.calibration.rules));
  const binder=hostedBinderCalibration(cal());assert.equal(Object.keys(binder.rules).length,6);
  // Binder-only method admission for the common reader; the 4-rule numeric spec has no C1/H1 rule.
  assert.deepEqual(binder.rules.E2E_DISTINCT_RUPTURE_ANTAGONISM.bands,{ORDINARY:1});
  assert.ok(!('E2E_DISTINCT_RUPTURE_ANTAGONISM' in cal().rules)&&!('E2E_SUBSTANTIVE_ECONOMIC_PRESSURE' in cal().rules));
  assert.deepEqual(binder.rules.E2E_SUBSTANTIVE_ECONOMIC_PRESSURE.bands,{ORDINARY:1});
  assert.deepEqual(Object.values(cal().rules).map(r=>r.bands),Array(4).fill({ORDINARY:1}));
});

test('external approval is mandatory/default-off and hash/scope/version/revocation are fenced',async()=>{
  const f=await ready();const input={...f.input,env:{...f.input.env,...env}};
  await assert.rejects(loadHostedSocialPolicy(f.db,input.env),e=>e.code==='failed-precondition');
  f.rows.set(HOSTED_POLICY_PATH,approval());const loaded=await loadHostedSocialPolicy(f.db,input.env);
  assert.equal(loaded.calibration.policy.status,'PROPOSED');
  for(const changed of [{configurationSha256:'f'.repeat(64)},{authorizedScopes:['PUBLIC']},{status:'PROPOSED'},
    {approvalRef:''},{approvalRef:'PLACEHOLDER'},{approvalRef:'https://github.com/Mathias-ao/League-of-Friends/issues/246#issuecomment-7076540849'},
    {approvalRevision:0},{approvalRevision:1.5},{schemaVersion:'other'},{visibility:'PUBLIC'},
    {publicPublicationAllowed:true},{officialWritesAllowed:true},{entitlementGrantsAllowed:true},
    {project:'production'},{configurationResource:'other'},{policyVersion:'other'},{extra:true}]){
    f.rows.set(HOSTED_POLICY_PATH,{...approval(),...changed});
    await assert.rejects(loadHostedSocialPolicy(f.db,input.env),e=>e.code==='failed-precondition');
  }
  f.rows.set(HOSTED_POLICY_PATH,approval());
  for(const change of [{AOF_HOSTED_SOCIAL_PRIVATE:undefined},{GCLOUD_PROJECT:'production'},
    {GCLOUD_PROJECT:'demo-any',FUNCTIONS_EMULATOR:'true'},{GOOGLE_CLOUD_PROJECT:'production'}])
    await assert.rejects(loadHostedSocialPolicy(f.db,{...input.env,...change}),e=>e.code==='failed-precondition');
  f.rows.set(HOSTED_POLICY_PATH,{...approval(),status:'REVOKED'});
  await assert.rejects(f.db.runTransaction(tx=>loaded.revalidate(tx)),e=>e.code==='aborted');
});

test('source-bound ordinary movement uses #139, remains directed and emits only private DTO',()=>{
  const row=bound(),x=project([row]),other=x.relationships.find(p=>p.otherPlayerId!==x.ownerPlayerId);
  assert.equal(x.version,'AOF_SOC_V1A_HOSTED_OWNER_READ_1');assert.equal(x.coverage.complete,true);
  assert.equal(other.tracks.RIVALRY.outgoing.stage,0);assert.equal(other.tracks.RIVALRY.outgoing.upBank,1);
  assert.equal(other.tracks.RIVALRY.incoming.stage,null);assert.equal(other.tracks.HOSTILITY.outgoing.upBank,null);
  assert.equal(x.reputation.CRUELTY.career.stage,null);
  for(const forbidden of ['receipts','claims','cards','artifactRefs','sourceHash','sourceMethodRevision','originalWitness','publicationAllowed','approvalRef'])
    assert.ok(!JSON.stringify(x).includes('"'+forbidden+'"'),forbidden);
  assert.deepEqual(project([row]),x,'repeating a read cannot accumulate credits');
});

test('canonical Battle/Event caps survive multi-Game input and independent reciprocity is not manufactured',()=>{
  const rows=Array.from({length:8},(_,i)=>bound(i+1,{battle:'same-battle',event:'same-event'}));
  const x=project(rows),p=x.relationships[0].tracks.RIVALRY;
  assert.equal(p.outgoing.stage,1);assert.equal(p.outgoing.upBank,0);
  assert.equal(p.outgoing.sourceQualifiedBattles,1);assert.equal(p.outgoing.sourceQualifiedGames,8);
  assert.equal(p.outgoing.sourceQualifiedEvents,1);assert.equal(p.incoming.stage,null);
  const independent=Array.from({length:8},(_,i)=>bound(i+1));
  const d=project(independent).relationships[0].tracks.RIVALRY;
  assert.equal(d.outgoing.stage,2,'one-way progression must not invent reverse actor contributions');
  assert.equal(d.outgoing.upBank,3);assert.equal(d.incoming.stage,null);
});

test('unknown historical order, partial sources and withheld opportunity do not show stale numbers',()=>{
  const row=bound(),old=project([row]);assert.equal(old.relationships[0].tracks.RIVALRY.outgoing.upBank,1);
  const missing=project([row],{pendingSources:[{seasonId:null,rosterPlayerIds:null}]});assert.equal(missing.relationships[0].tracks.RIVALRY.outgoing.upBank,null);
  const opportunity=project([row],{opportunity:()=>false});assert.equal(opportunity.relationships[0].tracks.RIVALRY.outgoing.stage,null);
  row.chapter.order=null;row.r.effects.forEach(e=>{e.claim.historicalPosition.order='UNKNOWN';e.claim.historicalPosition.leagueOrderKey=null;});
  const unordered=project([row]);assert.equal(unordered.relationships[0].tracks.RIVALRY.outgoing.stage,null);
  assert.ok(unordered.relationships[0].tracks.RIVALRY.outgoing.reasonCodes.includes('HISTORICAL_ORDER_PENDING'));
});

test('Career and Season use the same allocator with separate filtered windows, never two grant paths',()=>{
  const rows=[bound(1,{season:'s1'}),bound(2,{season:'s2'})];
  // Synthetic post-binding subject conformance only, NOT a source-method
  // positive. Genuine 4v4 acceptance independently proves Gallantry admission.
  for(const {r} of rows){const owner=ownerOf(r);
    r.cards=r.cards.filter(c=>c.track==='RIVALRY').map(c=>({...c,track:'GALLANTRY',
      methodVersion:HOSTED_POLICY_SPEC.admittedMethodByRule.E2E_DARING_OFFENSE}));
    r.effects=r.effects.filter(e=>e.claim.subject.track==='RIVALRY').map(e=>({...e,claim:{...e.claim,
      subject:{system:'REPUTATION',track:'GALLANTRY',playerId:owner},ruleId:'E2E_DARING_OFFENSE'}}));
    r.actorWitnesses=[];
  }
  const p=project(rows).reputation.GALLANTRY;
  assert.equal(p.career.stage,1);assert.equal(p.career.upBank,0);assert.equal(p.career.sourceQualifiedBattles,2);
  for(const season of ['s1','s2']){assert.equal(p.bySeason[season].stage,0);assert.equal(p.bySeason[season].upBank,1);}
});

test('corrected zero-deed sources keep factual quiet pairs and independent Pending tracks',()=>{
  const row=bound();row.r.cards=[];row.r.effects=[];row.r.actorWitnesses=[];
  const x=project([row]);assert.equal(x.relationships.length,1);assert.equal(x.relationships[0].factualCurrentSourceBattles,1);
  for(const t of ['RIVALRY','HOSTILITY','BOND'])for(const d of ['outgoing','incoming']){
    assert.equal(x.relationships[0].tracks[t][d].stage,null);assert.equal(x.relationships[0].tracks[t][d].upBank,null);
  }
});

test('a withheld opportunity in one Season preserves an independent complete Season',()=>{
  const rows=[bound(1,{season:'s1'}),bound(2,{season:'s2'})];
  // Post-binding projection probe, not a genuine source-method positive.
  for(const {r} of rows){const owner=ownerOf(r);
    r.cards=r.cards.filter(c=>c.track==='RIVALRY').map(c=>({...c,track:'GALLANTRY',
      methodVersion:HOSTED_POLICY_SPEC.admittedMethodByRule.E2E_DARING_OFFENSE}));
    r.effects=r.effects.filter(e=>e.claim.subject.track==='RIVALRY').map(e=>({...e,claim:{...e.claim,
      subject:{system:'REPUTATION',track:'GALLANTRY',playerId:owner},ruleId:'E2E_DARING_OFFENSE'}}));
    r.actorWitnesses=[];
  }
  const p=project(rows,{opportunity:b=>b.source.seasonId==='s1'}).reputation.GALLANTRY;
  assert.equal(p.career.stage,null);assert.equal(p.bySeason.s2.stage,null);
  assert.equal(p.bySeason.s1.stage,0);assert.equal(p.bySeason.s1.upBank,1);
  const pending=project(rows,{pendingSources:[{seasonId:'s2',rosterPlayerIds:rows[0].r.source.roster.map(p=>p.playerId)}]}).reputation.GALLANTRY;
  assert.equal(pending.career.stage,null);assert.equal(pending.bySeason.s2.stage,null);
  assert.equal(pending.bySeason.s1.upBank,1);
});

test('unavailable owner-B derivation preserves owner-A, while affected or unknown pairs stay Pending',()=>{
  const a=bound(1),b=bound(2),owner=ownerOf(a.r),other=a.r.source.roster.find(p=>p.playerId!==owner).playerId;
  b.r.source.roster=b.r.source.roster.map(p=>({...p,playerId:p.playerId===owner?owner:'unrelated-B'}));
  b.r.cards=[];b.r.effects=[];b.r.actorWitnesses=[];
  const extra={pendingSources:[{seasonId:b.r.source.seasonId,rosterPlayerIds:b.r.source.roster.map(p=>p.playerId)}],
    coverage:{ownBattles:2,ownGames:2,currentSources:2,pendingSources:1}};
  const x=project([a,b],extra);assert.equal(x.coverage.complete,false);
  const pairA=x.relationships.find(p=>p.otherPlayerId===other),pairB=x.relationships.find(p=>p.otherPlayerId==='unrelated-B');
  assert.equal(pairA.tracks.RIVALRY.outgoing.upBank,1);assert.equal(pairA.tracks.RIVALRY.incoming.stage,null);
  assert.equal(pairB.factualCurrentSourceGames,1);assert.equal(pairB.tracks.RIVALRY.outgoing.stage,null);
  for(const rosterPlayerIds of [null,[owner,other]]){
    const affected=project([a,b],{...extra,pendingSources:[{seasonId:'s1',rosterPlayerIds}]});
    assert.equal(affected.relationships.find(p=>p.otherPlayerId===other).tracks.RIVALRY.outgoing.stage,null);
  }
});

test('forbidden qualified rules, policy, bands or effect cannot silently become private movement',()=>{
  for(const mutate of [c=>c.ruleId='E2E_DISTINCT_RUPTURE_ANTAGONISM',c=>c.effect='WEAKEN',
    c=>c.significanceBandId='SUBSTANTIAL',c=>c.policy={...c.policy,status:'APPROVED',approvalRef:'fake'}]){
    const row=bound();mutate(row.r.effects.find(e=>e.claim.decision==='QUALIFIED').claim);
    assert.throws(()=>project([row]),/HOSTED_SOCIAL_WITHHELD/);
  }
});

test('fixed hosted opportunity rejects unknown/unlocked/FFA or roster-relabeled teams',()=>{
  const row=bound(),c=row.r.effects.find(e=>e.claim.decision==='QUALIFIED').claim;
  row.r.source.roster.forEach((p,i)=>p.teamId=String(i+1));
  const facts={matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},players:row.r.source.roster.map((p,i)=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:i+1}))}};
  assert.equal(fixedHostedOpportunity(row.r,facts,c.subject,'ONE_V_ONE',c.claimId),true);
  assert.equal(fixedHostedOpportunity(row.r,facts,c.subject,'FFA',c.claimId),false);
  facts.matchFacts.rules.lockTeams.value=false;assert.equal(fixedHostedOpportunity(row.r,facts,c.subject,'ONE_V_ONE',c.claimId),false);
  facts.matchFacts.rules.lockTeams.value=true;row.r.source.roster.forEach(p=>p.teamId='same');
  assert.equal(fixedHostedOpportunity(row.r,facts,c.subject,'ONE_V_ONE',c.claimId),false);
});

test('hosted helper opportunity requires an independently authored fixed opposing threat, not allied contact',()=>{
  const row=bound(),card=row.r.cards.find(c=>c.decision==='SOURCE_ADMITTED');
  row.r.source.roster=[{playerId:'a',replaySlot:1,teamId:'1'},{playerId:'b',replaySlot:2,teamId:'1'},
    {playerId:'c',replaySlot:3,teamId:'2'},{playerId:'d',replaySlot:4,teamId:'2'}];
  card.actorPlayerId='a';card.counterpartPlayerId='b';
  card.corroboration=[{kind:'PREENTRY_RECIPIENT_THREAT',originalSourceEventIds:['c1','c2']}];
  const subject={system:'REPUTATION',track:'CHIVALRY',playerId:'a'};
  const stats={matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},
    players:row.r.source.roster.map(p=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:Number(p.teamId)}))}};
  const proof=[{sourceEventId:'c1',actorReplaySlot:3},{sourceEventId:'c2',actorReplaySlot:3}];
  const read=w=>fixedHostedOpportunity(row.r,stats,subject,'TWO_V_TWO',card.claimId,w);
  assert.equal(read(proof),true);assert.equal(read([]),false);
  assert.equal(read(proof.map(w=>({...w,actorReplaySlot:1}))),false);
  assert.equal(read(proof.map(w=>({...w,actorReplaySlot:2}))),false);
  row.r.source.roster[2].teamId='1';stats.matchFacts.players[2].lobbyTeamIdRaw=1;
  assert.equal(read(proof),false,'another fixed ally is not an opposing third-party threat');
});

async function hostedReady(){
  const f=await ready();
  // Existing publication fixture uses a tiny synthetic events buffer, not a
  // replay. Supply its test-only artifact-size metadata before the read begins.
  const meta=f.rows.get(f.sourcePath).recordedEvents;
  meta.uncompressedBytes=meta.bytes;meta.uncompressedSha256=meta.sha256;
  return f;
}
test('hosted query rejects archived/EU policy reuse, owner overrides and unauthenticated access before derivation',async()=>{
  const f=await hostedReady();f.rows.set(HOSTED_POLICY_PATH,approval());
  const input={...f.input,env:{...f.input.env,...env},derive:async()=>{throw Error('worker unavailable');}};
  await assert.rejects(readMyHostedSocialProgression(input),e=>e.code==='failed-precondition');
  await assert.rejects(readMyHostedSocialProgression({...input,env:{...input.env,FUNCTIONS_EMULATOR:undefined,
    FUNCTION_REGION:'europe-west1',GCLOUD_PROJECT:'age-of-friends-staging-eu'}}),e=>e.code==='failed-precondition');
  await assert.rejects(readMyHostedSocialProgression({...input,request:{playerId:'p2'}}),e=>e.code==='invalid-argument');
  f.rows.get('players/p1').membershipStatus='SUSPENDED';
  await assert.rejects(collectMyCurrentBattleHistory(f.input),e=>e.code==='permission-denied');
  await assert.rejects(getMyHostedSocialProgression.run({data:{}}),e=>e.code==='unauthenticated');
});

test('withdrawn collector source stays incomplete while the hosted policy path remains blocked',async()=>{
  const f=await hostedReady();f.rows.set(HOSTED_POLICY_PATH,approval());f.rows.get(f.sourcePath).state='WITHDRAWN';
  const x=await collectMyCurrentBattleHistory(f.input);
  assert.equal(x.coverage.currentSources,0);assert.equal(x.pending.length,1);
  await assert.rejects(readMyHostedSocialProgression({...f.input,env:{...f.input.env,...env},
    derive:async()=>assert.fail('must not run')}),e=>e.code==='failed-precondition');
});

test('draft and cancelled challenges do not suppress a verified player history',async()=>{
  const f=await hostedReady(),match=f.rows.get('matches/m'),game=f.rows.get('matches/m/games/g');
  for(const [index,status] of ['PROPOSED','CANCELLED','READY'].entries()){
    const root='matches/uncharged'+index;
    f.rows.set(root,{...match,status,canonicalResult:null});
    f.rows.set(root+'/games/g',{players:game.players,gameNumber:1,status:'READY'});
  }
  const current=await collectMyCurrentBattleHistory({...f.input,maxOwnGames:1});
  assert.equal(current.coverage.ownGames,1);
  assert.equal(current.coverage.currentSources,1);
  assert.deepEqual(current.pending,[]);
  f.rows.get('matches/uncharged2/games/g').activeReplayStatisticsId='a'.repeat(64);
  await assert.rejects(current.revalidate(),e=>e.code==='aborted');
});

test('a reviewed Special result without recording evidence does not block earlier private progression',async()=>{
  const f=await hostedReady(),match=f.rows.get('matches/m'),game=f.rows.get('matches/m/games/g');
  const result={revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:[game.players[0].playerId],sourceGameId:'g'};
  f.rows.set('matches/special',{...match,status:'COMPLETED',canonicalResult:result,warmupChallenge:{mode:'SPECIAL'}});
  f.rows.set('matches/special/games/g',{gameNumber:1,status:'COMPLETED',players:game.players,canonicalResult:result});
  const current=await collectMyCurrentBattleHistory({...f.input,maxOwnGames:1});
  assert.equal(current.coverage.ownGames,1);
  assert.equal(current.coverage.currentSources,1);
  assert.deepEqual(current.pending,[]);
  f.rows.get('matches/special/games/g').activeReplayStatisticsId='a'.repeat(64);
  await assert.rejects(current.revalidate(),e=>e.code==='aborted');
});

test('a refused custom scenario with a confirmed result counts for nothing and hides nothing',async()=>{
  const f=await hostedReady(),match=f.rows.get('matches/m'),game=f.rows.get('matches/m/games/g'),hash='a'.repeat(64);
  const result={revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:[game.players[0].playerId],sourceGameId:'g'};
  f.rows.set('matches/scenario',{...match,status:'COMPLETED',canonicalResult:result});
  f.rows.set('matches/scenario/games/g',{gameNumber:1,status:'COMPLETED',players:game.players,canonicalResult:result});
  f.rows.set('matches/scenario/recordingUpload/current',{gameId:'g',uploadId:'u'});
  const receipt={state:'PENDING_VERSION',status:'UNSUPPORTED_GAME_SETTINGS',gameId:'g',matchId:'scenario',sourceHash:hash,original:{sha256:hash}};
  const at='matches/scenario/games/g/recordingIngress/u';f.rows.set(at,receipt);
  const collect=()=>collectMyCurrentBattleHistory({...f.input,maxOwnGames:8}),current=await collect();
  assert.deepEqual(current.pending,[]);assert.deepEqual(current.battles.map(b=>b.battleId),['m']);assert.equal(current.coverage.currentSources,1);
  // It is read inside the fence: a later upload for that Game is noticed.
  f.rows.set('matches/scenario/recordingUpload/current',{gameId:'g',uploadId:'later'});
  await assert.rejects(current.revalidate(),e=>e.code==='aborted');
  f.rows.set('matches/scenario/recordingUpload/current',{gameId:'g',uploadId:'u'});
  // The nearest misses stay Pending: another reason to hold it, a result nobody confirmed, no recording at all.
  const pending=async()=>(await collect()).pending.map(p=>p.battleId);
  f.rows.set(at,{...receipt,status:'UNSUPPORTED_BUILD'});assert.deepEqual(await pending(),['scenario']);
  f.rows.set(at,{...receipt,state:'RECEIVED'});assert.deepEqual(await pending(),['scenario']);
  f.rows.set(at,receipt);assert.deepEqual(await pending(),[]);
  const played=f.rows.get('matches/scenario/games/g');
  f.rows.set('matches/scenario/games/g',{...played,activeResultDisputeId:'d'});assert.deepEqual(await pending(),['scenario']);
  f.rows.set('matches/scenario/games/g',played);f.rows.delete(at);assert.deepEqual(await pending(),['scenario']);
});

test('source or archived approval changed after collection aborts instead of returning cached private values',async()=>{
  for(const change of [f=>f.rows.set(HOSTED_POLICY_PATH,{...approval(),status:'REVOKED'}),
    f=>f.rows.get(f.sourcePath).state='WITHDRAWN',f=>f.rows.get('authLinks/owner').playerId='p2']){
    const f=await hostedReady();f.rows.set(HOSTED_POLICY_PATH,approval());
    const current=await collectMyCurrentBattleHistory(f.input);
    // Historical approval validation remains a pure controlled fixture. It is
    // not EU runtime authority; the actual hosted query above refuses reuse.
    const policy=await loadHostedSocialPolicy(f.db,env);change(f);
    await assert.rejects(current.revalidate(tx=>policy.revalidate(tx)),e=>['aborted','permission-denied'].includes(e.code));
  }
});

test('optional approval hook joins the existing source transaction, propagates failure, and preserves no-argument callers',async()=>{
  const f=await hostedReady();f.rows.set(HOSTED_POLICY_PATH,approval());
  const current=await collectMyCurrentBattleHistory(f.input);
  let transaction;
  const original=f.db.runTransaction;
  f.db.runTransaction=fn=>original(tx=>{transaction=tx;return fn(tx);});
  let calls=0;
  await current.revalidate(async tx=>{assert.equal(tx,transaction);assert.equal(typeof tx.set,'undefined');
    assert.equal((await tx.get(f.db.doc(HOSTED_POLICY_PATH))).data().approvalRevision,1);calls++;});
  assert.equal(calls,1);await current.revalidate();assert.equal(calls,1,'existing callers do not acquire a policy dependency');
  await assert.rejects(current.revalidate(async()=>{throw Object.assign(new Error('Changed'),{code:'aborted'});}),e=>e.code==='aborted');
});

/** CONTROLLED authority only: no source-method qualification is fabricated.
 * The existing original-derived bound() fixture still supplies the four-rule
 * source card and #139's direction; this supplies separate occurrence proofs. */
test('hosted evaluator orders warmup + MAIN from one subject scope, not unrelated Pending peers',()=>{
 const rows=[bound(1),bound(2),bound(3)];
 const makeOcc=(row,index,approved=true)=>{
  const {r,chapter}=row,players=r.source.roster.map((p,i)=>({playerId:p.playerId,team:i+1}));
  const b={battleId:chapter.battleId,match:{eventId:chapter.eventId,seasonId:chapter.seasonId,
    format:'ONE_V_ONE',status:'COMPLETED',opponentKind:'HUMAN',participants:players,
    matchNumber:index===1?0:1,sourceMatchPlanId:index===1?null:'plan',
    scoringSnapshot:{rules:{act:index===1?'WARMUP':'MAIN'}},
    seriesRule:{maxGames:1,gamesRequiredToWin:1},canonicalResult:null},
   event:{seasonId:chapter.seasonId,officialMatchIds:index===1?[]:[chapter.battleId],
    warmupMatchIds:index===1?[chapter.battleId]:[],approvedMatchPlanId:'plan',
    matchPlanStatus:'APPROVED'},planId:index===1?null:'plan',
   plan:index===1?null:{status:'APPROVED',officialMatchIds:[chapter.battleId],matches:[{}]},
   games:[{gameId:chapter.gameId,game:{gameNumber:1,status:'COMPLETED',
    players,activeReplayStatisticsId:r.source.sourceHash,
    canonicalResult:{revision:1,source:'PLAYER_CONFIRMED',type:'PLAYER_WIN',
      winningPlayerIds:[players[0].playerId],losingPlayerIds:[players[1].playerId]}},
     source:{sourceHash:r.source.sourceHash,gameGuid:r.source.gameGuid,
      mappingDigest:r.source.mappingDigest,
      provenanceDigest:bindingDigest(['source',chapter.battleId]),publicationAtMs:1000000}}],occurrence:null};
  const binding=occurrenceSourceBinding(b);assert.ok(binding);
  if(approved)b.occurrence={version:BATTLE_OCCURRENCE_VERSION,battleId:chapter.battleId,
    sourceBinding:binding,status:'APPROVED',revision:1,
    bounds:[{gameId:chapter.gameId,notBeforeMs:index*3000,notAfterMs:index*3000+1000}],
    precedes:[],proof:{kind:'MUTUAL_PARTICIPANTS'}};
  return b;
 };
 const occurrences=rows.map((row,i)=>makeOcc(row,i+1));
 // A third current Battle with no admitted deed is a factual quiet Battle,
 // not a reason to suppress the first two qualified directions.
 rows[2].r.cards=[];rows[2].r.effects=[];rows[2].r.actorWitnesses=[];
 occurrences[2].occurrence=null;
 const x=project(rows,{occurrenceBattles:occurrences,actualOccurrenceEnabled:true});
 assert.equal(x.relationships[0].tracks.RIVALRY.outgoing.stage,1);
 assert.equal(x.relationships[0].tracks.RIVALRY.outgoing.sourceQualifiedBattles,2);
 assert.equal(x.relationships[0].tracks.RIVALRY.incoming.stage,null);
 // Sol 6060246964 red repro: approved sidecars must not be consumed after
 // occurrence capture/consumption is OFF; the legacy warmup stays Pending.
 rows[0].chapter.order=null;
 const off=project(rows,{occurrenceBattles:occurrences,actualOccurrenceEnabled:false});
 assert.equal(off.relationships[0].tracks.RIVALRY.outgoing.stage,null,
   'default-OFF must ignore retained actual-order sidecars');
 occurrences[1].occurrence.bounds[0]={...occurrences[1].occurrence.bounds[0],
   notBeforeMs:3500,notAfterMs:4800}; // overlapping first interval
 const blocked=project(rows,{occurrenceBattles:occurrences,actualOccurrenceEnabled:true});
 assert.equal(blocked.relationships[0].tracks.RIVALRY.outgoing.stage,null);
 assert.ok(blocked.relationships[0].tracks.RIVALRY.outgoing.reasonCodes.includes('HISTORICAL_ORDER_PENDING'));
});

test('a source-qualified Cruelty C1 never reaches the pinned hosted numeric preview: it is withheld, not a throw',()=>{
  const row=bound(1,{cruelty:true});
  assert.ok(row.r.effects.some(e=>e.claim.subject.track==='CRUELTY'&&e.claim.decision==='QUALIFIED'),'the binder admits C1');
  const out=project([row],{owner:'p1'});
  const text=JSON.stringify(out);
  const cr=out.reputation.CRUELTY.career;
  assert.deepEqual([cr.readiness,cr.progression,cr.sourceQualifiedBattles,cr.stage],['PENDING_SOURCE_METHOD','PENDING',0,null],'hosted Cruelty row stays fully Pending (web DTO contract)');
  assert.ok(!/E2E_SUBSTANTIVE_ECONOMIC_PRESSURE/.test(text.replace(/"cards"[\s\S]*$/,'')),'no Cruelty numeric effect in the hosted preview');
  assert.ok(out.reputation?.CRUELTY?.status!=='PRIVATE_PREVIEW'||out.reputation.CRUELTY.stage===null);
});

test('a source-qualified Hostility H1 never reaches the pinned hosted numeric preview: it is withheld, not a throw',()=>{
  // A genuine Game with an admitted H1 deed must not make the #256 pilot reader unavailable.
  const row=bound(1,{hostility:true});
  assert.ok(row.r.effects.some(e=>e.claim.subject.track==='HOSTILITY'&&e.claim.decision==='QUALIFIED'),'the binder admits H1');
  const out=project([row],{owner:'p1'});
  for(const pair of out.relationships)for(const d of ['outgoing','incoming']){
    const h=pair.tracks.HOSTILITY[d];
    assert.deepEqual([h.progression,h.stage,h.upBank],['PENDING',null,null],'hosted Hostility stays Pending');
  }
  assert.ok(!/E2E_DISTINCT_RUPTURE_ANTAGONISM/.test(JSON.stringify(out).replace(/"cards"[\s\S]*$/,'')),'no Hostility numeric effect in the hosted preview');
});

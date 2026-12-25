import test from 'node:test';
import {packOriginal,damagedOriginals} from './support/native-ready-fixture.mjs';
import assert from 'node:assert/strict';
import {assertNativePublicationAllowed,NATIVE_READY_PUBLICATION_VERSION} from '../lib/services/nativeReadyPublication.js';
import {currentOfficialGameOutcome} from '../lib/engines/recordingMatchFacts.js';
import {fixture,env,actor} from './support/native-ready-fixture.mjs';

test('native READY publication requires separate operator/role/project/Game/processor and official reader gates',()=>{
 const t=fixture();
 assert.equal(assertNativePublicationAllowed(env,actor,t.request),env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION);
 for(const field of [
   {AOF_NATIVE_READY_PUBLICATION:''},{AOF_NATIVE_REPLAY_INTEGRATION:''},
   {AOF_ACTIVE_NATIVE_PLAYER_READS:''},{AOF_ACTIVE_NATIVE_SOCIAL_READS:''},
   {AOF_NATIVE_READY_GAME_ALLOWLIST:'m/wrong'},
   {AOF_NATIVE_REPLAY_GAME_ALLOWLIST:'m/wrong'},
   {AOF_NATIVE_REPLAY_PROJECT:'other'},
   {AOF_NATIVE_REPLAY_PROCESSOR_REVISION:'wrong'},
   {GCLOUD_PROJECT:'league-of-friends-cc274'},
 ]){
   assert.throws(()=>assertNativePublicationAllowed({...env,...field},actor,t.request));
 }
 assert.throws(()=>assertNativePublicationAllowed(env,{...actor,role:'PLAYER'},t.request));
 assert.throws(()=>assertNativePublicationAllowed(env,actor,{...t.request,reason:'too short'}));
});

test('verified native publication atomically switches qualified source and preserves official result/old evidence',async()=>{
 const t=fixture(),before=structuredClone([...t.rows]);
 assert.equal(currentOfficialGameOutcome(t.game,t.match).qualification,'OFFICIAL',
   JSON.stringify(currentOfficialGameOutcome(t.game,t.match)));
 const r=await t.run();
 assert.equal(r.state,'READY');assert.equal(r.activated,true);
 assert.equal(r.replayStatisticsRevision,1);
 assert.ok(t.downloads>=3);
 assert.equal(t.game.activeReplayStatisticsId,null,'mock snapshot not mutated by new publication');
 const game=t.rows.get('matches/m/games/g'),source=t.rows.get(t.sourcePath);
 assert.equal(game.activeReplayStatisticsId,t.sourceHash);
 assert.equal(game.replayStatisticsState,'READY');
 assert.equal(game.replayStatisticsRevision,1);
 assert.deepEqual(game.canonicalResult,before.find(([k])=>k==='matches/m/games/g')[1].canonicalResult,
   'published native statistics never rewrite the official winner');
 assert.equal(source.state,'READY');
 assert.equal(source.nativePublicationVersion,'AOF_ACTIVE_NATIVE_STATISTICS_V1');
 assert.equal(source.statistics.sha256,t.request.expectedArtifactSha256);
 assert.equal(source.originalRecording.permanent,true);
 assert.equal(source.originalRecording.sourceDeletionAuthorized,false);
 assert.equal(source.experience.version,'AOF_STATISTICS_EXPERIENCE_V3');
 assert.equal(source.experience.seasonShowcaseVersion,'AOF_SEASON_SHOWCASE_V3');
 assert.equal(source.experience.eligible,true);
 const journal=t.rows.get(t.publicationPath);
 assert.equal(journal.version,NATIVE_READY_PUBLICATION_VERSION);
 assert.equal(journal.state,'ACTIVE');assert.equal(journal.previousActiveSourceId,null);
 assert.equal(journal.officialResultRevision,1);
 assert.equal(t.rows.get(t.candidatePath).state,'PUBLISHED_READY');
 assert.equal(t.rows.get(t.candidatePath).leagueEffectsPermitted,false);
 assert.ok([...t.rows.keys()].some(key=>key.startsWith('recordingGameClaims/')));
 assert.ok([...t.rows.values()].some(row=>row?.action==='NATIVE_READY_SOURCE_PUBLISHED'));
 const second=await t.run();
 assert.equal(second.alreadyPublished,true);
 assert.equal(t.rows.get('matches/m/games/g').replayStatisticsRevision,1,
   'same candidate is idempotent instead of creating duplicate revisions');
});

test('rollback restores the prior Game source, increments the revision and retains native evidence',async()=>{
 const t=fixture();await t.run();
 const rollback={...t.request,operation:'ROLLBACK',
   expectedActiveSourceHash:t.sourceHash,expectedStatisticsRevision:1,
   reason:'Undo trial native source after independent detailed reader qualification.'};
 const r=await t.run({request:rollback});
 assert.equal(r.state,'ROLLED_BACK');assert.equal(r.activated,undefined);
 assert.equal(r.replayStatisticsRevision,2);
 const game=t.rows.get('matches/m/games/g');
 assert.equal(game.activeReplayStatisticsId,null);
 assert.equal(game.replayStatisticsRevision,2);
 assert.equal(game.replayStatisticsState,'UNAVAILABLE');
 assert.equal(t.rows.get(t.publicationPath).state,'ROLLED_BACK');
 assert.equal(t.rows.get(t.candidatePath).active,false);
 assert.equal(t.rows.get(t.candidatePath).state,'ROLLED_BACK');
 assert.equal(t.rows.get(t.sourcePath).state,'READY','rollback does not delete or rewrite source evidence');
 assert.equal(t.rows.get(t.sourcePath).originalRecording.permanent,true);
 assert.equal([...t.rows.keys()].filter(x=>x.startsWith('recordingGameClaims/')).length,0);
 assert.equal((await t.run({request:rollback})).alreadyRolledBack,true);
 await assert.rejects(t.run(),e=>e.code==='failed-precondition',
   'rolled-back candidate cannot republish without new validation and approval');
});

test('when swapping a legacy READY source, rollback restores exactly that immutable legacy pointer',async()=>{
 const t=fixture(),old='1'.repeat(64);
 t.rows.set('matches/m/games/g/replaySources/'+old,
   {state:'READY',matchId:'m',gameId:'g',sourceHash:old,
     playerMapping:[{playerId:'p1',replaySlot:1},{playerId:'p2',replaySlot:2}],
     statistics:{path:'old/immutable.json.gz',sha256:'2'.repeat(64)}});
 t.game.activeReplayStatisticsId=old;t.game.replayStatisticsState='READY';t.game.replayStatisticsRevision=7;
 t.request.expectedActiveSourceHash=old;t.request.expectedStatisticsRevision=7;
 await t.run();
 assert.equal(t.rows.get('matches/m/games/g').activeReplayStatisticsId,t.sourceHash);
 const r=await t.run({request:{...t.request,operation:'ROLLBACK',
   expectedActiveSourceHash:t.sourceHash,expectedStatisticsRevision:8,
   reason:'Restore prior verified legacy Game statistics after native trial.'}});
 assert.equal(r.replayStatisticsRevision,9);
 assert.equal(t.rows.get('matches/m/games/g').activeReplayStatisticsId,old);
 assert.equal(t.rows.get('matches/m/games/g/replaySources/'+old).state,'READY');
});

test('published native Game cannot roll back onto a predecessor whose immutable statistics identity changed',async()=>{
 const t=fixture(),old='1'.repeat(64);
 t.rows.set('matches/m/games/g/replaySources/'+old,
   {state:'READY',matchId:'m',gameId:'g',sourceHash:old,
     playerMapping:[{playerId:'p1',replaySlot:1},{playerId:'p2',replaySlot:2}],
     statistics:{path:'old/immutable.json.gz',sha256:'2'.repeat(64)}});
 t.game.activeReplayStatisticsId=old;t.game.replayStatisticsState='READY';t.game.replayStatisticsRevision=7;
 t.request.expectedActiveSourceHash=old;t.request.expectedStatisticsRevision=7;
 await t.run();
 t.rows.get('matches/m/games/g/replaySources/'+old).statistics.sha256='0'.repeat(64);
 const rollback={...t.request,operation:'ROLLBACK',expectedActiveSourceHash:t.sourceHash,
   expectedStatisticsRevision:8,reason:'Rollback needs the original immutable previous source verified.'};
 await assert.rejects(t.run({request:rollback}),e=>e.code==='failed-precondition');
 assert.equal(t.rows.get('matches/m/games/g').activeReplayStatisticsId,t.sourceHash);
});

test('all source-switch/replay mismatch, accepted binding, dispute and result corrections fail closed',async()=>{
 for(const mutate of [
   t=>t.game.recordingResultBinding={sourceHash:'7'.repeat(64)},
   t=>t.game.canonicalResult.source='RECORDING_VERIFIED',
   t=>t.game.activeResultDisputeId='dispute',
   t=>t.match.activeResultDisputeId='dispute',
   t=>t.game.canonicalResult.revision=2,
   t=>t.game.canonicalResult.winningPlayerIds=['other'],
   t=>t.game.replayStatisticsRevision=1,
   t=>t.game.activeReplayStatisticsId='0'.repeat(64),
   t=>t.match.status='DISPUTED',
   t=>t.candidate.processorRevision='wrong',
   t=>t.candidate.originalRecording.sourceDeletionAuthorized=true,
   t=>t.candidate.playerMapping[1].playerId='other',
 ]){
   const t=fixture();mutate(t);
   await assert.rejects(t.run());
   assert.equal(t.rows.has(t.sourcePath),false);
   assert.equal(t.rows.has(t.publicationPath),false);
 }
});

test('corrupt immutable source/event/statistics and cross-Game GUID claims never activate',async()=>{
 for(const path of ['originalRecording','recordedEvents','statistics']){
   const t=fixture(),p=t.candidate[path].path;
   t.objects.set(p,Buffer.from('corrupt'));
   await assert.rejects(t.run(),e=>e.code==='data-loss');
   assert.equal(t.rows.has(t.sourcePath),false);
 }
 const t=fixture(),guid=t.candidate.matchFacts.game.guid;
 const claimKey=Buffer.from(guid).toString('hex');
 t.rows.set('recordingGameClaims/'+claimKey,{matchId:'someone-else',gameId:'elsewhere'});
 await assert.rejects(t.run(),e=>e.code==='failed-precondition');
});

test('mutable authority and result changes during immutable Storage read abort publication',async()=>{
 for(const mutate of [
   t=>{t.game.canonicalResult.revision=3;},
   t=>{t.rows.get('players/admin').membershipStatus='SUSPENDED';},
   t=>{t.candidate.statistics.sha256='0'.repeat(64);},
   t=>{t.rows.get('matches/m/games/g').activeReplayStatisticsId='1'.repeat(64);},
   t=>{t.rows.get('players/p2').steamName='Changed since review';},
 ]){
   const t=fixture();let changed=false;
   t.onDownload(()=>{if(!changed){changed=true;mutate(t);}});
   await assert.rejects(t.run(),e=>e.code==='aborted');
   assert.equal(t.rows.has(t.sourcePath),false);
 }
});

test('rollback refuses result changes, inconsistent disputes, tampered source or stale cursor',async()=>{
 for(const [caseNo,mutate] of [
   t=>{t.rows.get('matches/m/games/g').canonicalResult.revision=3;},
   t=>{t.rows.get('matches/m/games/g').activeResultDisputeId='opened';},
   t=>{t.rows.get(t.sourcePath).nativeValidationCandidateId='wrong';},
   t=>{t.rows.get('matches/m/games/g').activeReplayStatisticsId='1'.repeat(64);},
   t=>{t.rows.get(t.publicationPath).state='REVOKED';},
 ].entries()){
   const t=fixture();await t.run();mutate(t);
   const rollback={...t.request,operation:'ROLLBACK',expectedActiveSourceHash:t.sourceHash,
     expectedStatisticsRevision:1,reason:'Rollback reviewed native Game after source/correction condition changed.'};
   await assert.rejects(t.run({request:rollback}),undefined,'rollback must reject modified authority case '+caseNo);
   assert.equal(t.rows.get(t.publicationPath).state==='ROLLED_BACK',false);
 }
});


test('emergency rollback remains usable when native reads and validation are deliberately disabled',async()=>{
 const t=fixture();await t.run();
 const rollback={...t.request,operation:'ROLLBACK',
   expectedActiveSourceHash:t.sourceHash,expectedStatisticsRevision:1,
   reason:'Emergency rollback during an incident with disabled native readers.'};
 const emergency={...env,AOF_ACTIVE_NATIVE_PLAYER_READS:'',AOF_ACTIVE_NATIVE_SOCIAL_READS:'',
   AOF_NATIVE_REPLAY_INTEGRATION:'',AOF_NATIVE_READY_PUBLICATION:''};
 await assert.rejects(t.run({request:rollback,env:{...emergency,AOF_NATIVE_READY_ROLLBACK:''}}),
   e=>e.code==='failed-precondition');
 const r=await t.run({request:rollback,env:emergency});
 assert.equal(r.state,'ROLLED_BACK');
 assert.equal(t.rows.get('matches/m/games/g').replayStatisticsRevision,2);
});

test('another active administrator can safely roll back a published candidate with an independent audit',async()=>{
 const t=fixture();await t.run();
 t.rows.set('players/recovery-admin',{role:'ADMIN',membershipStatus:'ACTIVE'});
 t.rows.set('authLinks/recovery-uid',{playerId:'recovery-admin'});
 const recovery={role:'ADMIN',playerId:'recovery-admin',authUid:'recovery-uid'};
 const rollback={...t.request,operation:'ROLLBACK',
   expectedActiveSourceHash:t.sourceHash,expectedStatisticsRevision:1,
   reason:'Independent administrator restores legacy source after reviewed issue.'};
 const r=await t.run({request:rollback,actor:recovery});
 assert.equal(r.state,'ROLLED_BACK');
 const audit=t.rows.get(t.candidateId+'-NATIVE_ROLLBACK'); // path verified separately
 assert.ok([...t.rows.values()].some(x=>x?.action==='NATIVE_READY_SOURCE_ROLLED_BACK'&&
   x.actorPlayerId==='recovery-admin'));
});

test('open result dispute remains open while an emergency rollback restores only the evidence pointer',async()=>{
 const t=fixture();await t.run();
 const game=t.rows.get('matches/m/games/g');
 game.status='DISPUTED';t.match.status='DISPUTED';
 game.activeResultDisputeId='dispute1';t.match.activeResultDisputeId='dispute1';
 const rollback={...t.request,operation:'ROLLBACK',expectedActiveSourceHash:t.sourceHash,
   expectedStatisticsRevision:1,
   reason:'Restore previous replay evidence while preserving the open official result dispute.'};
 const r=await t.run({request:rollback});
 assert.equal(r.state,'ROLLED_BACK');
 const restored=t.rows.get('matches/m/games/g');
 assert.equal(restored.status,'DISPUTED');
 assert.equal(restored.activeResultDisputeId,'dispute1');
 assert.equal(t.match.activeResultDisputeId,'dispute1');
 assert.equal(restored.activeReplayStatisticsId,null);
});


test('idempotent READY retries requalify the active source instead of trusting publication history alone',async()=>{
 const scenarios=[
  t=>{t.rows.get(t.sourcePath).state='REVOKED';},
  t=>{t.rows.get(t.sourcePath).nativePublicationVersion='UNKNOWN_VERSION';},
  t=>{t.rows.get(t.sourcePath).playerMapping[0].playerId='other';},
  t=>{t.rows.get(t.sourcePath).statistics.uncompressedSha256='0'.repeat(64);},
  t=>{delete t.rows.get(t.sourcePath).experience.seasonShowcaseVersion;},
  t=>{t.rows.get(t.publicationPath).claimGuidHex='invalid-claim-key';},
  t=>{t.rows.get('matches/m/games/g').activeResultDisputeId='open';},
  t=>{t.rows.get('matches/m/games/g').canonicalResult.winningPlayerIds=['p2'];},
 ];
 for(const mutate of scenarios){
  const t=fixture();await t.run();mutate(t);
  await assert.rejects(t.run(),e=>['failed-precondition','aborted'].includes(e.code));
  assert.equal(t.rows.get('matches/m/games/g').replayStatisticsRevision,1,
    'a failed retry never advances the Game revision');
 }
});

test('idempotent native publication checks current Game/permission atomically after the first snapshot',async()=>{
 const t=fixture();await t.run();
 t.onTransaction(()=>{t.rows.get('matches/m/games/g').activeResultDisputeId='opened-during-retry';});
 await assert.rejects(t.run(),e=>['failed-precondition','aborted'].includes(e.code));
 assert.equal(t.rows.get('matches/m/games/g').replayStatisticsRevision,1);
 const actorChanged=fixture();await actorChanged.run();
 actorChanged.onTransaction(()=>{actorChanged.rows.get('players/admin').membershipStatus='SUSPENDED';});
 await assert.rejects(actorChanged.run(),e=>['failed-precondition','aborted'].includes(e.code));
});

test('published GUID claims cannot be reattributed to another Battle before retry or rollback',async()=>{
 const t=fixture();await t.run();
 const journal=t.rows.get(t.publicationPath),key='recordingGameClaims/'+journal.claimGuidHex;
 assert.equal(journal.claimCreated,true);
 t.rows.get(key).matchId='different-battle';
 await assert.rejects(t.run(),e=>e.code==='failed-precondition');
 const rollback={...t.request,operation:'ROLLBACK',expectedActiveSourceHash:t.sourceHash,
   expectedStatisticsRevision:1,
   reason:'Refuse to remove a claim transferred to another Battle after publication.'};
 await assert.rejects(t.run({request:rollback}),e=>e.code==='failed-precondition');
 assert.equal(t.rows.get('matches/m/games/g').activeReplayStatisticsId,t.sourceHash);
 assert.equal(t.rows.get(key).matchId,'different-battle');
});

test('a pre-existing same-Battle GUID claim is immutable across native publish, retries and rollback',async()=>{
 const t=fixture(),claimKey='recordingGameClaims/'+
   Buffer.from(t.candidate.matchFacts.game.guid).toString('hex');
 const old={matchId:'m',gameId:'g',sourceHash:'1'.repeat(64),
   createdBy:'legacy-recording-outcome',evidenceToken:'before-native'};
 t.rows.set(claimKey,structuredClone(old));
 await t.run();
 const journal=t.rows.get(t.publicationPath);
 assert.equal(journal.claimCreated,false);
 assert.equal(typeof journal.previousClaimFingerprint,'string');
 assert.deepEqual(t.rows.get(claimKey),old,'publication leaves a same-Game prior claim intact');
 assert.equal((await t.run()).alreadyPublished,true);
 const bad=structuredClone(old);bad.evidenceToken='changed-after-approval';
 t.rows.set(claimKey,bad);
 await assert.rejects(t.run(),e=>e.code==='failed-precondition');
 const rollback={...t.request,operation:'ROLLBACK',expectedActiveSourceHash:t.sourceHash,
   expectedStatisticsRevision:1,
   reason:'Retain the audited previous GUID claim when reversing the native trial.'};
 await assert.rejects(t.run({request:rollback}),e=>e.code==='failed-precondition');
 t.rows.set(claimKey,structuredClone(old));
 assert.equal((await t.run({request:rollback})).state,'ROLLED_BACK');
 assert.deepEqual(t.rows.get(claimKey),old,'rollback must never remove an older same-Game claim');
});

import {checkPublication} from './support/assert-publication.mjs';
test('current native-ready-publication command binds the complete evidence revision',async()=>{
 const t=fixture({current:true});
 await t.run();
 const path=checkPublication(t,1);
 await t.run({request:{...t.request,operation:'ROLLBACK',expectedActiveSourceHash:t.sourceHash,
   expectedStatisticsRevision:1,reason:'Withdraw the independently reviewed synthetic trial recording.'}});
 assert.equal(t.rows.get(path).activeRevision,null);
 assert.equal(t.rows.get(path+'/revisions/R1').state,'READY');
});

test('reviewed publication reads a compressed original and refuses a damaged one',async()=>{
 const t=packOriginal(fixture());assert.equal((await t.run()).state,'READY');
 assert.deepEqual(t.rows.get(t.sourcePath).originalRecording,t.candidate.originalRecording);
 for(const [name,mutate] of Object.entries(damagedOriginals)){
  const bad=packOriginal(fixture());mutate(bad);await assert.rejects(bad.run(),undefined,name);assert.equal(bad.rows.has(bad.sourcePath),false,name);
 }
});

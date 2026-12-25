/** Controlled league identities over hash-pinned genuine originals. One shared
 * recorder is kept consistent across formats; the two original 1v1 opponents
 * share an explicitly disclosed test alias. This is not real League history. */
import {readOriginalRecording} from '../lib/services/originalRecording.js';
import {currentGame} from './support/recordings.mjs';
import {republishSource} from './support/replay-binding.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {getStorage} from 'firebase-admin/storage';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {uploadReplay} from '../lib/commands/statistics/uploadReplay.js';
import {getMySocialProgression,readMySocialProgression} from '../lib/queries/getMySocialProgression.js';
import {disputeCanonicalGameResult} from '../lib/commands/results/disputeCanonicalGameResult.js';
import {adminResolveCanonicalResultDispute} from '../lib/commands/results/adminResolveCanonicalResultDispute.js';
import {digest,bindingDigest} from '../lib/engines/nativeRecordingIntegration.js';
import {requireLeaguePlayer} from '../lib/auth/authorization.js';
import {callVerifiedWorker} from '../lib/services/nativeRecordingValidation.js';
import {readMyHostedSocialProgression,getMyHostedSocialProgression} from '../lib/queries/getMyHostedSocialProgression.js';
import {incoming,opportunities,councilState} from '../lib/queries/myCouncil.js';
import {readMyCommonSocialHistory,collectV1Sources} from '../lib/queries/getMyCommonSocialHistory.js';
import {HOSTED_POLICY_SHA256} from '../lib/integration/hostedSocialPolicy.js';
import {projectControlledHostedHistory} from './support/hosted-social-projection-fixture.mjs';
import {readControlledEuHostedHistory} from './support/eu-test-hosted-consumer-fixture.mjs';
import {assertStoredParity} from './support/stored-profile-parity.mjs';
import {statisticsBindingKey} from '../lib/engines/statisticsExperience.js';
import {validateSharedRecord} from '../lib/domain/socialV1Validation.js';
const project='demo-aof-native-player';
assert.equal(process.env.GCLOUD_PROJECT,project);assert.equal(process.env.FUNCTIONS_EMULATOR,'true');
for(const k of ['FIRESTORE_EMULATOR_HOST','FIREBASE_STORAGE_EMULATOR_HOST'])assert.match(process.env[k]??'',/^127\.0\.0\.1:\d+$/);
assert.equal(process.env.REPLAY_BUCKET,project+'.appspot.com');assert.equal(new URL(process.env.REPLAY_WORKER_URL).hostname,'127.0.0.1');
// Four distinct current sources for the same real participant. The
// third duel is an independent Battle, never counted as team evidence.
const owner='c2b-owner',other='c2b-opponent-alias',admin='c2b-admin',outsider='c2b-outsider';
const fixtures=[6,12,8,1,16].map((number,index)=>({...currentGame(number),index}));
const common=fixtures[0].meta.players.find(p=>p.number===1).name;
assert.ok(fixtures.slice(1,4).every(f=>f.meta.players.some(p=>p.name===common)),'Preserve original common recorder identity.');
const bucket=getStorage().bucket(process.env.REPLAY_BUCKET),eventId='c2b-event',seasonId='c2b-season';
// The source grouping is a controlled finite two-Game series, not a played BO3.
const battleIds=['c2b-z-series','c2b-b-duel','c2b-a-team','c2b-arena'];
for(const id of [owner,other,admin,outsider]){await db.doc('players/'+id).set({role:id===admin?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',steamName:id,goldBalance:0});await db.doc('authLinks/'+id).set({playerId:id});}
await db.doc('seasons/'+seasonId).set({status:'ACTIVE'});
await db.doc('events/'+eventId).set({status:'ACTIVE',seasonId,startsAt:Timestamp.fromMillis(1700000000000),officialMatchIds:battleIds,warmupMatchIds:[],approvedMatchPlanId:'approved',matchPlanStatus:'APPROVED'});
await db.doc('events/'+eventId+'/matchPlans/approved').set({status:'APPROVED',officialMatchIds:battleIds,matches:battleIds.map(()=>({}))});
const config={maps:{pool:['Arabia']},civilizations:{mode:'UNRESTRICTED'},victory:{conquest:true,wonder:false,relic:false},diplomacyEnabled:false,additionalSettings:{}};
for(const f of fixtures){
 const i=f.index,battleIndex=i<2?0:i-1,matchId=battleIds[battleIndex],gameId=i===1?'g2':'g1',format=['ONE_V_ONE','ONE_V_ONE','ONE_V_ONE','THREE_V_THREE','TWO_V_TWO'][i];
 const teams=[...new Set(f.meta.players.map(p=>p.team_id))].sort();
 const roster=f.meta.players.map(p=>({playerId:p.name===common?owner:i<2?other:matchId+'-p'+p.number,team:teams.indexOf(p.team_id)+1}));
 Object.assign(f,{matchId,gameId,roster});
 for(const p of roster){if([owner,other].includes(p.playerId))continue;await db.doc('players/'+p.playerId).set({role:'PLAYER',membershipStatus:'ACTIVE',steamName:p.playerId,goldBalance:0});await db.doc('authLinks/'+p.playerId).set({playerId:p.playerId});}
 const mr=db.doc('matches/'+matchId);
 if(i!==1)await mr.create({status:'ACTIVE',format,opponentKind:'HUMAN',participants:roster,seriesRule:{maxGames:i===0?2:1,gamesRequiredToWin:i===0?2:1},seasonId,eventId,
  sourceMatchPlanId:'approved',matchNumber:battleIndex+1,context:{affectsSeasonStats:false,affectsLifetimeStats:false,affectsLeaguePoints:false,affectsGold:false},gameConfigSnapshot:config});
 await mr.collection('games').doc(gameId).create({status:'READY',gameNumber:i===1?2:1,players:roster,replayStatisticsRevision:0,activeReplayStatisticsId:null,
  replayParticipantBindings:f.meta.players.map((p,j)=>({playerId:roster[j].playerId,sourceNameNormalized:p.name.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US')}))});
}
Object.assign(process.env,{AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_REPLAY_PROJECT:project,AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',
 AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST:fixtures.map(f=>f.matchId+'/'+f.gameId).join(','),AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',AOF_SOCIAL_E2E_PRIVATE_PROGRESS:'pilot-v1'});
assert.ok(!process.env.AOF_NATIVE_REPLAY_INTEGRATION&&!process.env.AOF_NATIVE_READY_PUBLICATION);
// Deliberately reverse arrival order, including Game 2 before Game 1.
for(const f of [...fixtures].reverse()){
 const uid=f.roster.find(p=>p.playerId===owner)?.playerId??f.roster[0].playerId;
 const receipt=await uploadReplay.run({auth:{uid},data:{matchId:f.matchId,gameId:f.gameId,fileName:f.name+'.aoe2record',replayBase64:f.bytes.toString('base64'),processingMode:'AUTO'}});assert.equal(receipt.state,'READY');
 const gr=db.doc('matches/'+f.matchId+'/games/'+f.gameId),g=(await gr.get()).data(),source=(await gr.collection('replaySources').doc(g.activeReplayStatisticsId).get()).data();
 assert.equal(source.originalRecording.permanent,true);assert.equal(source.originalRecording.sourceDeletionAuthorized,false);
 const directory=resolve('.replay-lab/native-player',f.name);await mkdir(directory,{recursive:true});
 for(const [field,file] of [['recordedEvents','events.jsonl.gz'],['statistics','statistics.direct.json.gz']]){
  const [bytes]=await bucket.file(source[field].path,{generation:source[field].generation}).download();assert.equal(digest(bytes),source[field].sha256);
  await writeFile(resolve(directory,file),bytes);
 }
 assert.equal(digest(await readOriginalRecording(bucket,source.originalRecording)),digest(f.bytes));
 await writeFile(resolve(directory,'manifest.json'),JSON.stringify({contract:'AOF_NATIVE_REPLAY_PACKAGE_V1_EXPERIMENTAL',source:{sha256:digest(f.bytes),bytes:f.bytes.length},
  recordedEvents:{...source.recordedEvents,path:'events.jsonl.gz'},statistics:{...source.statistics,path:'statistics.direct.json.gz'},retention:{sourceDeletionAuthorized:false,canonicalReplayProduced:false}}));
 console.log(JSON.stringify({phase:'genuine-upload-ready',fixture:f.name}));
}
// Genuine method checks and proposed-policy projection only; no approval is provisioned.
const methodCases=spawnSync('python',['replay-tools/tests/hosted_social_source_cases.py',
 ...['6','8','1'].map(name=>resolve('.replay-lab/native-player',name))],
 {encoding:'utf8',timeout:240_000,maxBuffer:64*1024});
assert.equal(methodCases.status,0,'Retained original method positive/controlled-ablation checks failed; private output withheld');
const genuineMethodCases=JSON.parse(methodCases.stdout);assert.equal(genuineMethodCases.genuineRetainedCases,3);
const hostedEnv=()=>({GCLOUD_PROJECT:'age-of-friends-staging-eu',GOOGLE_CLOUD_PROJECT:'age-of-friends-staging-eu',FUNCTION_REGION:'europe-west1',AOF_HOSTED_SOCIAL_PRIVATE:'v1a'});
const projectedByOwner=new Map(),commonByOwner=new Map(),derivedByOwner=new Map();
let councilChecked=false;
const read=async(id=owner)=>{
 const actor=await requireLeaguePlayer({auth:{uid:id}}),derived=new Map();
 derived.worker=payload=>callVerifiedWorker(process.env.REPLAY_WORKER_URL,'/social-e2e-progression-v1',payload);
 const result=await readMySocialProgression({db,bucket,actor,request:{},env:process.env,derive:async payload=>{
  const raw=await callVerifiedWorker(process.env.REPLAY_WORKER_URL,'/social-e2e-progression-v1',payload);
  derived.set(payload.snapshot.authorityRevision,raw);return raw;
 }});
 // Hosted EU numbers remain unapproved. No old-project masquerading and no
 // approval provisioning: prove denial, then exercise only the pure proposed
 // evaluator over the actual demo collector and exact genuine worker response.
 await assert.rejects(readMyHostedSocialProgression({db,bucket,actor,request:{},env:hostedEnv(),
   derive:async()=>assert.fail('Unapproved EU must not invoke a producer')}),e=>e.code==='failed-precondition');
 const collectedInput={db,bucket,actor,request:{},env:process.env};
 const projected=await projectControlledHostedHistory(collectedInput,derived);
 // Actual EU query + genuine source binder/evaluator, with disclosed in-memory
 // approval/transport simulation. Never writes an EU or emulator policy record.
 const {response:euControlled,attestationsCurrent}=await readControlledEuHostedHistory(collectedInput,derived);
 // Missing derivation is now explicitly Unavailable, rather than an evidence
 // Pending label. All numbers, source counts and unsupported-track states agree.
 const comparable=value=>JSON.parse(JSON.stringify(value,(key,v)=>['reasonCodes','progression'].includes(key)?undefined:v));
 if(attestationsCurrent){
  assert.deepEqual(comparable(euControlled.reputation),comparable(projected.reputation));
  assert.deepEqual(comparable(euControlled.relationships),comparable(projected.relationships));
  assert.deepEqual(euControlled.coverage,projected.coverage);
 }else{
  // Source corrections do not silently regenerate approvals, even in this
  // controlled facade. The actual EU consumer must withhold affected values.
  const tracks=[...Object.values(euControlled.reputation).map(r=>r.career),
   ...euControlled.relationships.flatMap(p=>Object.values(p.tracks).flatMap(t=>[t.outgoing,t.incoming]))];
  assert.ok(tracks.some(t=>t.progression==='UNAVAILABLE'&&t.stage===null&&t.upBank===null));
 }
 // Common owner-private historical read (Event + recording-derived R2/G2/B1/CH1 through the one
 // approved evaluator) over the same genuine sources, controlled EU authority and worker transport.
 const {response:common,attestationsCurrent:commonCurrent}=await readControlledEuHostedHistory(collectedInput,derived,readMyCommonSocialHistory,
  {AOF_BATTLE_OCCURRENCE_V1:'source-v1'});
 // Controlled V1 authorities, pre-existing genuine worker envelopes, private demo only.
 // Exercise the same bounded collection and transaction fence. No official result is invented.
 if(id===owner&&!councilChecked){
  await readControlledEuHostedHistory(collectedInput,derived,async controlled=>{
   const sources=await collectV1Sources(controlled,new AbortController(),Date.now(),()=>{},battleIds);
   assert.equal(sources.current.coverage.currentSources,4);
   assert.ok(sources.bound.some(b=>b.cards.some(c=>c.track==='CRUELTY'&&c.decision==='SOURCE_ADMITTED')));
   const names=new Set();
   for(const b of sources.bound){
    const players=b.source.roster.map(p=>p.playerId);
    for(const recipient of players){
     const deeds=incoming(recipient,{bound:[b],qualified:sources.qualified});
     const opts=opportunities(eventId,recipient,[{id:b.source.battleId,players}],deeds);
     for(const c of councilState(opts).choices)names.add(c.name);
    }
   }
   assert.ok(names.has('Worthy Adversary'));
   assert.ok(!names.has('Malice'));
   await sources.current.revalidate(async tx=>sources.policy.revalidate(tx));
   councilChecked=true;
  });
 }
 assert.equal(common.ownerPlayerId,id);assert.equal(common.publicationAllowed,false);
 assert.ok(common.rows.every(r=>r.otherPlayerId!==id&&(['GALLANTRY','CHIVALRY','CRUELTY'].includes(r.track)?r.direction===null:r.direction!==null)),
  'rows are relative to the owner and never mirror another Retainer');
 assert.ok(!JSON.stringify(common).match(/reciprocity|threshold|downBank|receipt|claimId|sourceHash|authority/i),'private mechanics stay out of the view');
 if(commonCurrent&&attestationsCurrent){
  // Same genuine evidence and fixed-opportunity predicate as the hosted pilot: the same subjects carry movement.
  // The pinned hosted numeric preview deliberately withholds Cruelty C1 and Hostility H1; the common reader may carry them.
  const live=new Set(common.rows.filter(r=>r.progression==='PRIVATE_PREVIEW'&&r.track!=='CRUELTY'&&r.track!=='HOSTILITY').map(r=>[r.track,r.direction,r.otherPlayerId].join('|')));
  const hosted=new Set([
   ...['GALLANTRY','CHIVALRY'].filter(t=>euControlled.reputation[t].career.progression==='PRIVATE_PREVIEW').map(t=>[t,null,null].join('|')),
   ...euControlled.relationships.flatMap(pair=>['RIVALRY','BOND'].flatMap(t=>[['outgoing','OUTGOING',pair.otherPlayerId],['incoming','INCOMING',pair.otherPlayerId]]
    .filter(([d])=>pair.tracks[t][d].progression==='PRIVATE_PREVIEW').map(([,D,o])=>[t,D,o].join('|'))))]);
  assert.deepEqual([...live].sort(),[...hosted].sort(),'common and hosted readers agree on which genuine subjects have qualified movement');
 }
 commonByOwner.set(id,common);derivedByOwner.set(id,derived);
 projectedByOwner.set(id,projected);return result;
};
const first=await read();console.log(JSON.stringify({phase:'private-owner-history',cards:first.cards.length,projections:first.history.projections.length}));assert.equal(first.coverage.currentSources,4);assert.equal(first.coverage.ownBattles,3);
const firstProjected=projectedByOwner.get(owner),firstCommon=commonByOwner.get(owner);
assert.equal(firstCommon.coverage.currentSources,4);assert.equal(firstCommon.coverage.complete,true);
// The stored copy of the same genuine history equals it, and is served without a recording or the worker.
const {response:storedCommon}=await readControlledEuHostedHistory({db,bucket,actor:{playerId:owner,authUid:owner},request:{},env:process.env},
 derivedByOwner.get(owner),async controlled=>(await assertStoredParity(controlled,{kinds:['social']})).social.served.value,{AOF_BATTLE_OCCURRENCE_V1:'source-v1'});
assert.deepEqual(storedCommon,firstCommon);
assert.ok(firstCommon.rows.some(r=>r.track==='RIVALRY'&&r.direction==='OUTGOING'&&r.progression==='PRIVATE_PREVIEW'&&r.stage!==null),
 'Genuine recorded Rivalry reaches the approved evaluator through the common reader');
assert.deepEqual(firstCommon.pendingTracks,[]);
assert.ok(firstProjected.relationships.some(p=>p.tracks.RIVALRY.outgoing.upBank!==null));
assert.ok(firstProjected.relationships.every(p=>p.tracks.HOSTILITY.outgoing.stage===null&&p.tracks.HOSTILITY.incoming.stage===null));
assert.equal(firstProjected.reputation.CRUELTY.career.stage,null);
const projectionRender=spawnSync(process.execPath,['--import','./tests/register-assets.mjs','--import','tsx','tests/render-hosted-social.mjs'],
 {cwd:resolve('web'),input:JSON.stringify(firstProjected),encoding:'utf8',timeout:30_000,maxBuffer:64*1024});
assert.equal(projectionRender.status,0,'Genuine proposed projection DTO to mounted owner UI failed; private output withheld');
assert.equal(JSON.parse(projectionRender.stdout).logoutClears,true);
// Current collector -> real DTO parser -> mounted UI, with all own originals
// temporarily withdrawn inside this isolated demo emulator only.
const unavailableRefs=first.sources.map(s=>db.doc('matches/'+s.battleId+'/games/'+s.gameId+'/replaySources/'+s.sourceHash));
const unavailableOriginals=await Promise.all(unavailableRefs.map(ref=>ref.get()));
try{
 await Promise.all(unavailableRefs.map(ref=>ref.update({state:'WITHDRAWN'})));
 await read();const unavailable=projectedByOwner.get(owner);
 assert.equal(unavailable.coverage.complete,false);assert.equal(unavailable.coverage.currentSources,0);
 const commonGone=commonByOwner.get(owner);
 assert.equal(commonGone.coverage.currentSources,0);assert.deepEqual(commonGone.rows,[],'withdrawn originals leave no stale recorded credit');
 assert.deepEqual(unavailable.relationships,[]);
 const rendered=spawnSync(process.execPath,['--import','./tests/register-assets.mjs','--import','tsx',
  'tests/render-hosted-social.mjs','--incomplete'],{cwd:resolve('web'),input:JSON.stringify(unavailable),
   encoding:'utf8',timeout:30_000,maxBuffer:64*1024});
 assert.equal(rendered.status,0,rendered.stderr);assert.equal(JSON.parse(rendered.stdout).incompleteSharedHistory,true);
}finally{await Promise.all(unavailableRefs.map((ref,i)=>ref.set(unavailableOriginals[i].data())));}
// Actual hosted callable denies demo/old/EU-unapproved paths; the projected
// DTO checks above are explicitly not a hosted-route acceptance claim.
await assert.rejects(getMyHostedSocialProgression.run({data:{}}),e=>e.code==='unauthenticated');
await assert.rejects(getMyHostedSocialProgression.run({auth:{uid:owner},data:{}}),e=>e.code==='failed-precondition');
await assert.rejects(getMyHostedSocialProgression.run({auth:{uid:owner},data:{playerId:other}}),e=>e.code==='invalid-argument');
assert.ok(first.scheduleOrders.every(o=>o.status==='ORDERED'));assert.equal(first.scheduleOrders.find(o=>o.battleId===battleIds[0]).order.battle,1);
assert.equal(new Set(first.sources.map(s=>s.gameGuid)).size,4);
assert.ok(first.cards.some(c=>c.decision==='SOURCE_ADMITTED'),'Real original source admission required');
assert.ok(first.cards.some(c=>c.decision==='PENDING'),'Closest unchanged unsupported episodes must remain Pending');
assert.ok(first.history.projections.some(p=>p.upBank>0||p.currentStage>0),'Genuine private historical movement required');
for(const c of first.claims)validateSharedRecord('Claim',c);
assert.ok(first.claims.some(c=>c.decision==='QUALIFIED'&&c.significanceBandId==='ORDINARY'));
assert.ok(first.claims.every(c=>c.policy.status==='PROPOSED'&&c.policy.approvalRef===null));
assert.deepEqual(first.history.receipts,[]);assert.equal(first.history.publicationAllowed,false);assert.equal(first.history.officialWrites,false);
const rendered=spawnSync(process.execPath,['--import','tsx','tests/render-int-c2b-progression.mjs'],{cwd:resolve('web'),input:JSON.stringify(first),encoding:'utf8',timeout:30_000,maxBuffer:64*1024});
assert.equal(rendered.status,0,'Private source-to-UI rendering failed; private output withheld');
assert.equal(JSON.parse(rendered.stdout).authChangeClearsHistory,true);
assert.deepEqual(await read(),first,'Reprocessing never adds banks/stages');
const reverse=await read(other);assert.ok(reverse.cards.every(c=>c.actorPlayerId===other));assert.ok(reverse.claims.every(c=>c.subject.system==='REPUTATION'?c.subject.playerId===other:c.subject.fromPlayerId===other));
assert.equal((await read(outsider)).cards.length,0);await assert.rejects(getMySocialProgression.run({data:{}}),e=>e.code==='unauthenticated');
await assert.rejects(getMySocialProgression.run({auth:{uid:owner},data:{playerId:other}}),e=>e.code==='invalid-argument');
const allTrackCounts={};
// Read each genuine source actor independently: no copying another player's positive into the owner's history.
const hostilityCards=[];
for(const id of fixtures[3].roster.map(p=>p.playerId)){
 const r=id===owner?first:await read(id);console.log(JSON.stringify({phase:'independent-private-actor',actorIndex:fixtures[3].roster.findIndex(p=>p.playerId===id)}));for(const c of r.cards.filter(c=>c.decision==='SOURCE_ADMITTED')){allTrackCounts[c.track]=(allTrackCounts[c.track]??0)+1;if(c.track==='HOSTILITY')hostilityCards.push(c);}
 assert.ok(r.claims.every(c=>c.subject.system==='REPUTATION'?c.subject.playerId===id:c.subject.fromPlayerId===id));assert.deepEqual(r.history.receipts,[]);
}
for(const track of ['GALLANTRY','CHIVALRY'])assert.ok([...projectedByOwner.values()].some(h=>h.reputation[track].career.progression==='PRIVATE_PREVIEW'),
 'Genuine fixed-team '+track+' must pass the pure proposed-policy evaluator');
assert.ok([...projectedByOwner.values()].some(h=>h.relationships.some(p=>p.tracks.BOND.outgoing.progression==='PRIVATE_PREVIEW')),
 'Genuine recipient-specific Bond must pass the pure proposed-policy evaluator');
for(const track of ['RIVALRY','BOND','CHIVALRY','GALLANTRY'])assert.ok(allTrackCounts[track]>0,'Authentic source-backed '+track+' required');
// None of these current-build recordings renews substantive pressure after an earlier admitted C1 deed, so
// genuine Hostility H1 is unproven end to end. The worker suite admits it from a retained older original;
// its server binding is covered by controlled cases.
// When a current recording with H1 arrives, add it above and require a positive count again.
// Cruelty C1 and Hostility H1 stay withheld from the pinned hosted numeric preview.
assert.ok(allTrackCounts.CRUELTY>0,'Authentic source-backed Cruelty C1 required');
assert.equal(allTrackCounts.HOSTILITY??0,0,'A genuine H1 now exists: restore the required positive');
for(const c of hostilityCards){
 const kinds=Object.fromEntries(c.corroboration.map(p=>[p.kind,p.sourceDetectorId]));
 assert.equal(c.methodVersion,'AOF_SV1E_INVASIVE_PERSISTENCE_1');assert.equal(c.gradeBandId,'ORDINARY');
 assert.ok(kinds.RAID_V3_INVASIVE_RENEWAL&&kinds.RAID_V3_EARLIER_ADMITTED_C1&&kinds.RAID_V3_INVASIVE_RENEWAL!==kinds.RAID_V3_EARLIER_ADMITTED_C1,
  'H1 cites a renewal and a different, earlier admitted C1 deed');
}
assert.ok([...projectedByOwner.values()].every(h=>h.relationships.every(p=>p.tracks.HOSTILITY.outgoing.stage===null&&p.tracks.HOSTILITY.incoming.stage===null)),
 'the pinned hosted pilot preview carries no Hostility numbers');
// The separate Arena recording has no deeds involving slot 1.
const quietPlayer=fixtures[4].roster[fixtures[4].meta.players.findIndex(p=>p.number===1)].playerId;
const quietRead=await read(quietPlayer);
assert.ok(quietRead.cards.every(c=>c.decision==='PENDING'));
assert.equal(quietRead.history.projections.length,0);
const quiet=projectedByOwner.get(quietPlayer);
if(quiet.coverage.currentSources){assert.ok(quiet.relationships.length,'A quiet current source retains factual pairs');
 assert.ok(quiet.relationships.every(p=>Object.values(p.tracks).every(t=>t.outgoing.stage===null&&t.incoming.stage===null)));}
const f=fixtures[0],gr=db.doc('matches/'+f.matchId+'/games/'+f.gameId),game=(await gr.get()).data(),sr=gr.collection('replaySources').doc(game.activeReplayStatisticsId),source=(await sr.get()).data();
await sr.update({state:'WITHDRAWN'});const withdrawn=await read();assert.equal(withdrawn.coverage.currentSources,3);assert.ok(withdrawn.history.projections.every(p=>p.currentStage===null));
assert.equal(projectedByOwner.get(owner).coverage.complete,false);
for(const pair of projectedByOwner.get(owner).relationships){
 if(pair.otherPlayerId===other)assert.ok(Object.values(pair.tracks).every(t=>t.outgoing.stage===null&&t.incoming.stage===null));
 else assert.deepEqual(pair,firstProjected.relationships.find(p=>p.otherPlayerId===pair.otherPlayerId),
  'A withdrawn 1v1 cannot suppress independent team pairs');
}
assert.ok(withdrawn.cards.every(c=>c.gameId!=='g1'||c.battleId!==f.matchId));await sr.set(source);
await disputeCanonicalGameResult.run({auth:{uid:owner},data:{requestId:'c2b-dispute',matchId:f.matchId,gameId:f.gameId,category:'WRONG_RESULT',reason:'Isolated emulator correction test.'}});
const disputed=await read();assert.ok(disputed.history.projections.every(p=>p.currentStage===null));
const winner=game.canonicalResult.winningPlayerIds.includes(owner)?other:owner;
await adminResolveCanonicalResultDispute.run({auth:{uid:admin},data:{requestId:'c2b-resolve',matchId:f.matchId,gameId:f.gameId,disputeId:'c2b-dispute',resolution:'CORRECT',reason:'Isolated authoritative result correction.',expectedSourceHash:game.activeReplayStatisticsId,winnerTeam:f.roster.find(p=>p.playerId===winner).team}});
const corrected=await read();assert.notEqual(corrected.inputDigest,first.inputDigest);assert.equal(corrected.cards.length,first.cards.length);
assert.notEqual(projectedByOwner.get(owner).revision,firstProjected.revision);
assert.deepEqual(projectedByOwner.get(owner).relationships,firstProjected.relationships,'Result correction must rebind, not add conduct credit');
assert.deepEqual(corrected.history.projections,first.history.projections,'Result-only correction preserves conduct, recomputes source bindings');
assert.ok(corrected.cards.every(c=>corrected.sources.some(s=>s.authorityRevision===c.sourceAuthority)));
const correctedSource=(await sr.get()).data(),mapping=correctedSource.playerMapping.map((p,i,a)=>({...p,playerId:a[(i+1)%a.length].playerId})),current=(await gr.get()).data();
const key=statisticsBindingKey({sourceHash:source.sourceHash,roster:current.players,mapping,opponents:[]});
await republishSource(db,sr,{...correctedSource,playerMapping:mapping,experience:{...correctedSource.experience,bindingKey:key}});const remapped=await read();assert.notEqual(remapped.inputDigest,corrected.inputDigest);
assert.ok(remapped.cards.every(c=>c.actorPlayerId===owner));await republishSource(db,sr,correctedSource);
const eventRef=db.doc('events/'+eventId),event=(await eventRef.get()).data();await eventRef.update({matchPlanStatus:'PROPOSED'});
const unordered=await read();assert.ok(unordered.history.projections.every(p=>p.currentStage===null));assert.ok(unordered.scheduleOrders.every(o=>o.order===null));await eventRef.set(event);
let once=false;const raced={file:(...args)=>({download:async()=>{const bytes=await bucket.file(...args).download();if(!once){once=true;await eventRef.update({startsAt:Timestamp.fromMillis(1700000001000)});}return bytes;}})};
await assert.rejects(readMySocialProgression({db,bucket:raced,actor:{playerId:owner,authUid:owner},env:process.env,request:{}}),e=>e.code==='aborted');await eventRef.set(event);
for(const forbidden of ['sourceName','replayBase64','native-replay-evidence','authUid'])assert.ok(!JSON.stringify(first).includes(forbidden));
const testedCommit=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});
assert.equal(testedCommit.status,0);assert.match(testedCommit.stdout.trim(),/^[a-f0-9]{40}$/);
const report={version:first.version,testedCommit:testedCommit.stdout.trim(),genuineRecordings:5,formats:3,authenticatedUsers:fixtures[3].roster.length+3,
 hostedOwnerRead:false,newFixedWorkerRoute:false,hostedDtoMountedProfile:false,
 euHostedPolicy:'BLOCKED_PENDING_PROJECT_SCOPED_APPROVAL',emulatorProposedProjectionMountedProfile:true,compiledPrivatePolicySha256:HOSTED_POLICY_SHA256,
 controlledEuAuthorityActualConsumerGenuineSources:true,actualEuHostedAuthority:false,
 genuineMethodCases,
 twoGameBattle:true,reverseUploadOrder:true,genuineSourceAdmittedByTrack:allTrackCounts,genuineHostilityProven:false,ownerStages:first.history.projections.map(p=>({subject:p.subject,stage:p.currentStage,upBank:p.upBank,downBank:p.downBank})),
 retryIdempotent:true,withdrawal:true,resultCorrection:true,playerRemapping:true,scheduleCorrection:true,concurrentScheduleFence:true,privateOnly:true,officialReceipts:0,privateSourceToUI:true,authChangeClearsHistory:true,
 pending:['CRUELTY','HOSTILITY','INDEPENDENT_WEAKENING','STRICT_TREACHERY'],controlledLeagueFixtureNotActualHistoricalLeagueSeries:true};
await mkdir('.replay-lab/social-e2e',{recursive:true});await writeFile('.replay-lab/social-e2e/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));

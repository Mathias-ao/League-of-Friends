/** Sol #278 reproductions against actual hosted callable/collector/transaction code.
 * Controlled immutable native-source bytes, official decision envelopes and
 * source-bound rarity reviews are fixtures, not natural hosted gameplay.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {getStorage} from 'firebase-admin/storage';
import {db} from '../lib/config/firebase.js';
import {fixture} from './support/native-ready-fixture.mjs';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {attest,authorityRecords,euEnv,EU_TEST_R_V1} from './support/eu-test-authority-fixture.mjs';
import {probeRevelationCoverage} from '../lib/services/openingCoverage.js';
import {collectMyCurrentBattleHistory} from '../lib/queries/getMyPersonalityHistory.js';
import {bindingDigest,digest} from '../lib/engines/nativeRecordingIntegration.js';
import {statisticsBindingKey} from '../lib/engines/statisticsExperience.js';
import {occurrenceSourceBinding,qualifyThreeBattleLosses,BATTLE_OCCURRENCE_VERSION,
  sourceBoundReadyReceiptMillis} from '../lib/integration/battleOccurrence.js';
import {HOSTED_SKILL_METHOD,HOSTED_SKILL_POLICY_VERSION} from '../lib/engines/chronicleHostedSkill.js';
import {offerChronicleInvitation,actOnChronicleInvitation,
 getMyChronicleInvitations,adminReviewChronicleCorrection} from '../lib/queries/chronicleInteractionService.js';

const policy={version:HOSTED_SKILL_POLICY_VERSION,projectId:'age-of-friends-staging-eu',
  region:'europe-west1',status:'APPROVED',ownerApproved:true,approvalRef:'approved-skill-v1',
  method:HOSTED_SKILL_METHOD,families:['SKILL_ACKNOWLEDGMENT'],
  rarity:'REVIEWED_TURNING_POINT',publicTestimony:false,relationshipEffects:false,
  officialWrites:false,automaticOffers:false};
const inputEnv={GCLOUD_PROJECT:'age-of-friends-staging-eu',GOOGLE_CLOUD_PROJECT:'age-of-friends-staging-eu',
  FUNCTION_REGION:'europe-west1',AOF_CHRONICLE_PRIVATE_INTERACTIONS:'source-v1',
  AOF_BATTLE_OCCURRENCE_V1:'source-v1',AOF_CHRONICLE_PRIVATE_POLICY_SHA256:bindingDigest(policy),
  AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',
  AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1'};
const plainClone=v=>Array.isArray(v)?v.map(plainClone):v&&typeof v==='object'?
  (typeof v.toMillis==='function'||v instanceof Date)?v:
    Object.fromEntries(Object.entries(v).map(([k,x])=>[k,plainClone(x)])):v;
const auth=(uid,data)=>({auth:{uid},data});

async function setup({earlySecond=false,oneEvent=false,duelThird=false}={}){
 const initial=fixture();await initial.run();
 const base=initial.rows.get(initial.sourcePath);
 assert.equal(base.state,'READY');
 const baseGame=initial.rows.get('matches/m/games/g');
 const originalStatistics=JSON.parse(gunzipSync(initial.objects.get(base.statistics.path)));
 const originalEvents=initial.objects.get(base.recordedEvents.path);
 const records=new Map(),objects=new Map();
 for(const playerId of ['p1','p2','p3','admin'])
   records.set('players/'+playerId,{membershipStatus:'ACTIVE',role:playerId==='admin'?'ADMIN':'PLAYER'});
 records.set('authLinks/owner',{playerId:'p2'});
 records.set('authLinks/other',{playerId:'p1'});
 records.set('authLinks/admin-uid',{playerId:'admin'});
 records.set('leagueState/singleton',{activeSeasonId:'s'});
 records.set('seasons/s',{status:'ACTIVE'});
 records.set('seasons/new-season',{status:'ACTIVE'});
 records.set('runtimePolicies/chroniclePrivateSkillV1',plainClone(policy));
 const ids=Array.from({length:7},(_,i)=>'b'+(i+1));
 const event={status:'ACTIVE',seasonId:'s',officialMatchIds:[],warmupMatchIds:ids};
 records.set('events/e',event);
 records.set('events/f',{...event});
 const battles=[];
 for(let i=1;i<=7;i++){
  const battleId='b'+i,opponent=i<=3?'p1':i===4&&!earlySecond?'p1':'p3';
  const roster=[{playerId:opponent,team:1},{playerId:'p2',team:2}];
  const win=i===4&&!earlySecond?'p2':opponent;
  const match={status:'COMPLETED',format:'ONE_V_ONE',opponentKind:'HUMAN',
    participants:roster,seasonId:'s',eventId:oneEvent||i<=3?'e':'f',matchNumber:0,
    scoringSnapshot:{rules:{act:'WARMUP'}},seriesRule:{maxGames:1,gamesRequiredToWin:1}};
  // The third loss can instead be a War Room Battle: no Event, named by its contract.
  const duel=duelThird&&i===3;
  if(duel){Object.assign(match,{eventId:null,warRoomContractId:'DUEL_3',scoringSnapshot:{rules:{}}});
    records.set('warRoomContracts/DUEL_3',{matchId:battleId,issuerPlayerId:'p2',opponentPlayerId:opponent});}
  const original=Buffer.from('controlled immutable native original '+battleId);
  const sourceHash=digest(original),guid='controlled-hosted-original-guid-'+battleId;
  const raw=plainClone(originalStatistics);
  raw.source.replaySha256=sourceHash;
  raw.matchFacts.source.replaySha256=sourceHash;
  raw.matchFacts.game.guid=guid;
  raw.pairSocialEvidence.gameScope.replaySha256=sourceHash;
  const statsPlain=Buffer.from(JSON.stringify(raw)),statsBytes=gzipSync(statsPlain);
  const prefix='native-replay-evidence/'+battleId+'/g/'+sourceHash+'/';
  const source=plainClone(base);
  delete source.layer2Revision; // independently seeded pre-cutover Battle, no publication journal
  Object.assign(source,{matchId:battleId,gameId:'g',sourceHash,matchFacts:raw.matchFacts});
  source.playerMapping=base.playerMapping.map(p=>({...p,playerId:p.playerId==='p1'?opponent:p.playerId}));
  source.originalRecording={...source.originalRecording,path:prefix+'source.aoe2record',
    sha256:sourceHash,bytes:original.length};
  source.recordedEvents={...source.recordedEvents,path:prefix+source.artifactRevision+'/events.jsonl.gz'};
  source.statistics={...source.statistics,path:prefix+source.artifactRevision+'/statistics.direct.json.gz',
    sha256:digest(statsBytes),bytes:statsBytes.length,
    uncompressedSha256:digest(statsPlain),uncompressedBytes:statsPlain.length};
  if(source.provenance)source.provenance={...source.provenance,
    sourceIdentity:sourceHash,projectionRevision:source.statistics.sha256};
  source.experience={...source.experience,bindingKey:statisticsBindingKey({
    sourceHash,roster,mapping:source.playerMapping,opponents:[]})};
  objects.set(source.originalRecording.path,original);
  objects.set(source.recordedEvents.path,originalEvents);
  objects.set(source.statistics.path,statsBytes);
  const game={...plainClone(baseGame),gameNumber:1,status:'COMPLETED',players:roster,
    activeReplayStatisticsId:sourceHash,
    canonicalResult:{revision:1,type:'PLAYER_WIN',source:'PLAYER_CONFIRMED',
      winningPlayerIds:[win],losingPlayerIds:[win==='p2'?opponent:'p2']}};
  records.set('matches/'+battleId,match);
  records.set('matches/'+battleId+'/games/g',game);
  records.set('matches/'+battleId+'/games/g/replaySources/'+sourceHash,source);
  records.set('recordingGameClaims/'+Buffer.from(guid).toString('hex'),
    {matchId:battleId,gameId:'g',sourceHash});
  const sourceForOccurrence={sourceHash,gameGuid:guid,
    mappingDigest:bindingDigest(source.playerMapping),
    provenanceDigest:bindingDigest([sourceHash,game.replayStatisticsRevision,[
      {kind:'STATISTICS',digest:source.statistics.sha256,generation:String(source.statistics.generation)},
      {kind:'RECORDED_EVENTS',digest:source.recordedEvents.sha256,generation:String(source.recordedEvents.generation)},
      {kind:'ORIGINAL',digest:source.originalRecording.sha256,generation:String(source.originalRecording.generation)}],
      source.processorRevision]),
    publicationAtMs:sourceBoundReadyReceiptMillis(source,battleId,'g',sourceHash)};
  const occurrenceBattle={battleId,match,event:duel?null:event,planId:null,plan:null,
    ...(duel?{contract:records.get('warRoomContracts/DUEL_3')}:{}),
    games:[{gameId:'g',game,source:sourceForOccurrence}],occurrence:null};
  const sourceBinding=occurrenceSourceBinding(occurrenceBattle);
  assert.ok(sourceBinding,'test source must satisfy actual canonical official Battle contract '+battleId);
  const start=i*1000,end=start+500;
  occurrenceBattle.occurrence={version:BATTLE_OCCURRENCE_VERSION,battleId,status:'APPROVED',
    sourceBinding,revision:1,bounds:[{gameId:'g',notBeforeMs:start,notAfterMs:end}],
    precedes:[],proof:{kind:'ADMIN_REVIEWED',reviewedBy:'admin',reason:'Controlled independent occurrence evidence'}};
  records.set('matches/'+battleId+'/occurrence/current',occurrenceBattle.occurrence);
  battles.push(occurrenceBattle);
 }
 const proofs=qualifyThreeBattleLosses(battles,'p2');
 assert.deepEqual(proofs.map(p=>p.anchorBattleId),['b3',earlySecond?'b6':'b7']);
 for(const proof of proofs){
  const b=battles.find(x=>x.battleId===proof.anchorBattleId),incidentId='review-'+b.battleId;
  records.set('matches/'+b.battleId+'/chronicleRareReviewedMoments/'+incidentId,{
    incidentId,battleId:b.battleId,respondentPlayerId:'p2',
    counterpartPlayerId:proof.opponentPlayerId,family:'SKILL_ACKNOWLEDGMENT',
    qualifierMethod:HOSTED_SKILL_METHOD,qualification:'ADMITTED',
    significance:'REVIEWED_TURNING_POINT',methodReview:'OWNER_REVIEWED_RARITY',
    reviewedSource:'THIRD_OFFICIAL_BATTLE_LOSS',approvalRef:policy.approvalRef,
    lossRevision:proof.revision,anchorSourceBinding:occurrenceSourceBinding(b),
    witnessBattleIds:[...proof.witnessBattleIds],reviewedBy:'admin',
    rarityReason:'Independent controlled three-Battle turning point reviewed for rarity'});
 }
 const rows=memoryFirestore([...records]);
 const baseCollection=db.collection.bind(db);
 let race=null,injections=0;
 const counts=new Map();
 const wrap=(path,ref)=>{
  const normal=ref.get;
  ref.get=async()=>{
   // This injected Battle read must occur AFTER cohort chose the Season,
   // not during the earlier complete native-original source collection.
   const afterSeason=path!=='matches/b1'||(counts.get('leagueState/singleton')??0)>0;
   if(afterSeason&&(path==='runtimePolicies/chroniclePrivateSkillV1'||
      path==='leagueState/singleton'||race?.path===path)){
    const count=(counts.get(path)??0)+1;counts.set(path,count);
    if(race?.path===path&&race.count===count){
     race.fire(rows);race=null;injections++;
    }
   }
   return normal();
  };
  return ref;
 };
 // Actual service reads the Season through db.collection(...).doc(...),
 // whereas policy is reached through db.doc(...). Trap both surfaces.
 const collection=path=>{
  const parent=baseCollection(path),originalDoc=parent.doc;
  parent.doc=id=>wrap(path+'/'+id,originalDoc(id));
  return parent;
 };
 Object.defineProperty(db,'collection',{configurable:true,value:collection});
 const doc=path=>{
  const pieces=path.split('/');
  return collection(pieces.slice(0,-1).join('/')).doc(pieces.at(-1));
 };
 Object.defineProperty(db,'doc',{configurable:true,value:doc});
 const storage=getStorage();
 const bucket={file:(path,options)=>({download:async()=>{
   assert.equal(String(options?.generation),'7');
   const bytes=objects.get(path);assert.ok(bytes,'Missing immutable fixture artifact '+path);
   return [bytes];
 }})};
 storage.bucket=()=>bucket;
 const prior=Object.fromEntries(Object.keys(inputEnv).map(k=>[k,process.env[k]]));
 for(const [key,value] of Object.entries(inputEnv))process.env[key]=value;
 delete process.env.FUNCTIONS_EMULATOR;
 delete process.env.FIRESTORE_EMULATOR_HOST;
 delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
 delete process.env.FIREBASE_STORAGE_EMULATOR_HOST;
 delete process.env.STORAGE_EMULATOR_HOST;
 const trigger=(path,count,fire)=>{counts.clear();race={path,count,fire}};
 const offer=()=>offerChronicleInvitation.run(auth('owner',{}));
 const submit=inv=>actOnChronicleInvitation.run(auth('owner',{
   battleId:inv.battleId,requestId:'confirm-'+inv.battleId,
   expectedRevision:inv.revision,opportunityRevision:inv.opportunityRevision,
   action:'SUBMIT',choiceId:'ACKNOWLEDGED_SKILL',confirmed:true}));
 return {rows,ids,proofs,offer,submit,trigger,prior,
  injected:()=>injections,
  slot:id=>'matches/'+id+'/socialV1InvitationSlots/'+id+'_p2',
  restore:()=>{for(const [k,v] of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;}};
}

test('SERVICE: b7 belongs to a later Event and is offerable',async()=>{
 const f=await setup();
 try{
  const first=await f.offer();assert.equal(first.offered,true);
  assert.equal(first.invitation.battleId,'b3');
  const second=await f.offer();
  assert.equal(second.offered,true,'a new Event is a new occasion');
  assert.equal(second.invitation.battleId,'b7');
 }finally{f.restore();}
});
test('SERVICE: between two Seasons the last one still offers its questions',async()=>{
 const f=await setup();
 try{
  f.rows.set('leagueState/singleton',{activeSeasonId:null,lastClosedSeasonId:'s'});f.rows.set('seasons/s',{status:'COMPLETED'});
  const offered=await f.offer();assert.equal(offered.offered,true);assert.equal(offered.invitation.battleId,'b3');
 }finally{f.restore();}
});
test('SERVICE: policy revoked after approval before guard capture aborts offer and marker',async()=>{
 const f=await setup();
 try{
  f.trigger('runtimePolicies/chroniclePrivateSkillV1',2,rows=>{
    rows.set('runtimePolicies/chroniclePrivateSkillV1',{...policy,status:'REVOKED'});
  });
  await assert.rejects(f.offer());
  assert.equal([...f.rows.keys()].some(k=>k.includes('socialV1InvitationSlots')),false);
  assert.equal(f.rows.has('players/p2/chronicleRareControls/v1'),false);
 }finally{f.restore();}
});
test('SERVICE: policy revoked between response qualification and capture aborts confirmation',async()=>{
 const f=await setup();
 try{
  const offer=await f.offer();assert.equal(offer.offered,true);
  f.trigger('runtimePolicies/chroniclePrivateSkillV1',2,rows=>{
    rows.set('runtimePolicies/chroniclePrivateSkillV1',{...policy,status:'REVOKED'});
  });
  await assert.rejects(f.submit(offer.invitation));
  const slot=[...f.rows.entries()].find(([key])=>
    key.startsWith('matches/b3/socialV1InvitationSlots/')&&key.split('/').length===4);
  assert.ok(slot);assert.equal(slot[1].state,'OFFERED','rejected response never consumes a private statement');
 }finally{f.restore();}
});
test('SERVICE: active Season changes between guard reads and aborts old-Season offer',async()=>{
 const f=await setup();
 try{
  f.trigger('leagueState/singleton',3,rows=>{
    rows.set('leagueState/singleton',{activeSeasonId:'new-season'});
  });
  await assert.rejects(f.offer());
  assert.equal(f.injected(),1,'the Season pointer must actually switch mid-service call');
  assert.equal(f.rows.has('players/p2/chronicleRareControls/v1'),false);
 }finally{f.restore();}
});
test('SERVICE: active Season changes between response guard reads and aborts confirmation',async()=>{
 const f=await setup();
 try{
  const offer=await f.offer();assert.equal(offer.offered,true);
  f.trigger('leagueState/singleton',3,rows=>{
    rows.set('leagueState/singleton',{activeSeasonId:'new-season'});
  });
  await assert.rejects(f.submit(offer.invitation));
  assert.equal(f.injected(),1,'the active Season must actually switch during confirmation');
  const slot=[...f.rows.entries()].find(([key])=>
    key.startsWith('matches/b3/socialV1InvitationSlots/')&&key.split('/').length===4);
  assert.ok(slot);assert.equal(slot[1].state,'OFFERED');
 }finally{f.restore();}
});

test('SERVICE: no cooldown: a turning point in the next Event is offered however soon it follows',async()=>{
 const f=await setup({earlySecond:true});
 try{
  assert.equal((await f.offer()).invitation.battleId,'b3');
  const second=await f.offer();
  assert.equal(second.invitation.battleId,'b6','only the third Battle after b3');
  assert.deepEqual(f.rows.get('players/p2/chronicleRareControls/v1').occasions,{e:['b3'],f:['b6']});
 }finally{f.restore();}
});
test('SERVICE: one Event yields one discretionary question, and a declined or unledgered slot still counts',async()=>{
 const f=await setup({oneEvent:true});
 try{
  const first=await f.offer();assert.equal(first.invitation.battleId,'b3');
  await actOnChronicleInvitation.run(auth('owner',{battleId:'b3',requestId:'decline',expectedRevision:1,
    opportunityRevision:first.invitation.opportunityRevision,action:'DECLINE'}));
  assert.equal((await f.offer()).offered,false);
  f.rows.delete('players/p2/chronicleRareControls/v1');
  assert.equal((await f.offer()).offered,false,'the slot itself still counts');
  assert.equal([...f.rows.keys()].some(k=>k.startsWith('matches/b7/socialV1InvitationSlots')),false);
 }finally{f.restore();}
});
test('SERVICE: the durable ledger holds the occasion even when the earlier slot is no longer in current history',async()=>{
 const f=await setup({oneEvent:true});
 try{
  f.rows.set('players/p2/chronicleRareControls/v1',{occasions:{e:['withdrawn-battle']}});
  assert.equal((await f.offer()).offered,false);
  assert.equal([...f.rows.keys()].some(k=>k.includes('socialV1InvitationSlots')),false);
 }finally{f.restore();}
});
test('SERVICE: incomplete historical occurrence does not create new slots',async()=>{
 const f=await setup();
 try{
  f.rows.delete('matches/b4/occurrence/current');
  const uncertain=await f.offer();
  assert.equal(uncertain.offered,false);
  assert.equal(f.rows.has('players/p2/chronicleRareControls/v1'),false);
 }finally{f.restore();}
});
test('SERVICE: replaced still-APPROVED policy cannot supplant the original policy pin',async()=>{
 const f=await setup();
 try{
  f.trigger('runtimePolicies/chroniclePrivateSkillV1',2,rows=>{
   rows.set('runtimePolicies/chroniclePrivateSkillV1',{...policy,approvalRef:'new-approval'});
  });
  await assert.rejects(f.offer());
  assert.equal(f.rows.has('players/p2/chronicleRareControls/v1'),false);
 }finally{f.restore();}
});
test('SERVICE: unchanged policy and Season allow explicit owner submission, private reading and impartial correction',async()=>{
 const f=await setup();
 try{
  const offer=await f.offer();assert.equal(offer.offered,true);
  await assert.rejects(actOnChronicleInvitation.run(auth('owner',{
    battleId:'b3',requestId:'no-confirm',expectedRevision:1,
    opportunityRevision:offer.invitation.opportunityRevision,
    action:'SUBMIT',choiceId:'ACKNOWLEDGED_SKILL'})));
  const saved=await f.submit(offer.invitation);
  assert.equal(saved.state,'SUBMITTED');assert.equal(saved.revision,2);
  const owner=await getMyChronicleInvitations.run(auth('owner',{}));
  assert.equal(owner.invitations.length,1);assert.equal(owner.invitations[0].speaker.authorPlayerId,'p2');
  assert.equal((await getMyChronicleInvitations.run(auth('other',{}))).invitations.length,0);
  assert.deepEqual(owner.officialEffects,[]);
  const requested=await actOnChronicleInvitation.run(auth('owner',{
    battleId:'b3',requestId:'request-correction',expectedRevision:2,
    opportunityRevision:offer.invitation.opportunityRevision,action:'CORRECTION_REQUEST',
    reason:'I want to correct my earlier private answer.'}));
  assert.equal(requested.revision,3);
  const review=await adminReviewChronicleCorrection.run(auth('admin-uid',{
    battleId:'b3',respondentPlayerId:'p2',requestId:'admin-correction',
    expectedRevision:3,decision:'APPROVE',reason:'Author private correction approved.'}));
  assert.equal(review.revision,4);
  const rebound=await actOnChronicleInvitation.run(auth('owner',{
    battleId:'b3',requestId:'confirmed-correction',expectedRevision:4,
    opportunityRevision:offer.invitation.opportunityRevision,
    action:'CORRECT',choiceId:'DO_NOT_ACKNOWLEDGE',confirmed:true}));
  assert.equal(rebound.state,'SUBMITTED');assert.equal(rebound.revision,5);
  const subsequent=await f.offer();
  assert.equal(subsequent.offered,true,'a distinct b7 rarity may offer after three eligible Battles');
  assert.equal(subsequent.invitation.battleId,'b7');
  const sameAgain=await f.offer();
  assert.equal(sameAgain.offered,false,'consumed b3 and b7 slots never reopen');
  const originalSlot=[...f.rows.entries()].find(([key])=>
    key.startsWith('matches/b3/socialV1InvitationSlots/')&&key.split('/').length===4);
  assert.equal(originalSlot?.[1].state,'SUBMITTED');
 }finally{f.restore();}
});

test('SERVICE: policy revoked during cohort Battle iteration cannot become a replacement baseline',async()=>{
 const f=await setup();
 try{
  f.trigger('matches/b1',1,rows=>{
   rows.set('runtimePolicies/chroniclePrivateSkillV1',{...policy,status:'REVOKED'});
  });
  await assert.rejects(f.offer());
  assert.equal(f.injected(),1,'mutation must happen after policy approval, before guard capture');
  assert.equal(f.rows.has('players/p2/chronicleRareControls/v1'),false);
 }finally{f.restore();}
});
test('SERVICE: active Season changes during cohort Battle iteration cannot replace original pointer',async()=>{
 const f=await setup();
 try{
  f.trigger('matches/b1',1,rows=>{
   rows.set('leagueState/singleton',{activeSeasonId:'new-season'});
  });
  await assert.rejects(f.offer());
  assert.equal(f.injected(),1,'mutation must happen after Season selection, before guard capture');
  assert.equal(f.rows.has('players/p2/chronicleRareControls/v1'),false);
 }finally{f.restore();}
});

test('SERVICE: an unproven standalone Formal Duel does not unorder unrelated history',async()=>{
 const f=await setup();
 try{
  const roster=[{playerId:'p1',team:1},{playerId:'p2',team:2}];
  const result={revision:1,type:'PLAYER_WIN',source:'PLAYER_CONFIRMED',winningPlayerIds:['p1'],losingPlayerIds:['p2']};
  f.rows.set('matches/duel',{status:'COMPLETED',format:'ONE_V_ONE',participants:roster,seasonId:'s',eventId:null,
    warRoomContractId:'DUEL_1',scoringSnapshot:{rules:{}},canonicalResult:result});
  f.rows.set('matches/duel/games/G1',{gameNumber:1,status:'COMPLETED',players:roster,canonicalResult:result});
  // It is an unknown defeat against p1, so that pair waits; the history against p3 is untouched.
  assert.equal((await f.offer()).invitation.battleId,'b7');
  assert.equal((await f.offer()).offered,false);
 }finally{f.restore();}
});

test('SERVICE: a proven War Room Battle can be the third loss and is its own single occasion',async()=>{
 const f=await setup({duelThird:true,oneEvent:true});
 try{
  const first=await f.offer();
  assert.equal(first.invitation.battleId,'b3');
  // The Event's one question is still available: the Duel did not consume it.
  assert.equal((await f.offer()).invitation.battleId,'b7');
  // Later contract correspondence is not part of the Battle's source.
  f.rows.set('warRoomContracts/DUEL_3',{...f.rows.get('warRoomContracts/DUEL_3'),status:'RESOLVED',revision:4});
  assert.equal((await f.submit(first.invitation)).success,true);
 }finally{f.restore();}
});

test('SERVICE: the opening probe reads every active Retainer through the real collector and says why it could not',async()=>{
 const f=await setup();
 try{
  const env=euEnv({...inputEnv,AOF_NATIVE_REPLAY_PROCESSOR_REVISION:process.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION});
  const input={db,bucket:getStorage().bucket(),env};
  const {policy:approval,runtime}=authorityRecords(EU_TEST_R_V1,env);
  f.rows.set(EU_TEST_R_V1.policyPath,approval);f.rows.set(EU_TEST_R_V1.runtimePath,runtime);
  // p3 has no account link and the administrator has no Battles.
  const unlinked=await probeRevelationCoverage(input);
  assert.deepEqual([unlinked.qualifiedGames,unlinked.pendingGames,unlinked.unreadableRetainers,unlinked.diagnostics.retainers],
    [0,7,1,4]);
  assert.deepEqual(unlinked.diagnostics.failures,{AMBIGUOUS_IDENTITY:1});
  f.rows.set('authLinks/third',{playerId:'p3'});
  const current=await collectMyCurrentBattleHistory({...input,actor:{authUid:'owner',playerId:'p2'},request:{},
    maxOwnGames:64,includeScheduleOrder:true,includeLegacyEnrichment:true});
  for(const item of current.loaded)runtime.sourceReviews[item.source.sourceHash]=
    attest(item.source,env,{},item.sourceAttestationRevision);
  f.rows.set(EU_TEST_R_V1.runtimePath,runtime);
  const attested=await probeRevelationCoverage(input);
  assert.deepEqual([attested.qualifiedGames,attested.pendingGames,attested.unreadableRetainers],[7,0,0]);
  assert.equal(Object.values(attested.qualifiedByEvent).reduce((sum,n)=>sum+n,0),7,'coverage is attributed to Events');
  const late=await probeRevelationCoverage({...input,budgetMs:0});
  assert.deepEqual([late.unreadableRetainers,late.diagnostics.failures],[4,{TIME_BUDGET_EXHAUSTED:4}]);
 }finally{f.restore();}
});

import {collectLinkedReplay} from '../lib/integration/linkedHistory.js';
import {linkedPath,skillChoices} from '../lib/integration/linkedHistoryPolicy.js';

test('hosted Q01 uses the reviewed third loss, an immutable explicit answer and the complete server history',async()=>{
 const f=await setup();
 const linked={version:'LINKED_HISTORY_1',status:'APPROVED',ownerApproved:true,decisionRef:'controlled-test',
  projectId:inputEnv.GCLOUD_PROJECT,region:inputEnv.FUNCTION_REGION,startsMs:1,expiresMs:Date.now()+600000,
  publicDisclosure:false,privatePreview:true,officialWrites:false,skillPolicyRevision:bindingDigest(policy),
  readers:['p2','p1'],q01Version:'Q01_V1',disclosures:[
   {reader:'p1',author:'p2',eventId:'e',decisionRef:'controlled-test',incomingQ01:true}],socialPolicyRevision:'social-v1'};
 const env={...inputEnv,AOF_LINKED_HISTORY:'private-v1',AOF_LINKED_HISTORY_SHA256:bindingDigest(linked)};
 f.rows.set(linkedPath,linked);
 const prior=[process.env.AOF_LINKED_HISTORY,process.env.AOF_LINKED_HISTORY_SHA256];
 process.env.AOF_LINKED_HISTORY=env.AOF_LINKED_HISTORY;
 process.env.AOF_LINKED_HISTORY_SHA256=env.AOF_LINKED_HISTORY_SHA256;
 const read=async(expectedUnits=0)=>{
  const input={db,bucket:getStorage().bucket(),env,actor:{playerId:'p2',authUid:'owner'},request:{}};
  const current=await collectMyCurrentBattleHistory({...input,includeScheduleOrder:true});
  let result;
  await current.revalidate(async tx=>{result=await collectLinkedReplay(input,tx,current,'social-v1');});
  // Synthetic R2 from the admitted recording fixture, adapted to the exact
  // source authority under test. This does not qualify a genuine recording.
  const {bound,bind}=await import('./support/recording-history-fixture.mjs');
  const {projectSocialEventProgression}=await import('../lib/integration/socialEventProgression.js');
  const {projectLivingHistoryView}=await import('../lib/integration/livingHistoryView.js');
  const recording=bind([bound(3,{battle:'b3',event:'e',season:'s'})],()=>true,'p2');
  const actual=current.battles.find(x=>x.battleId==='b3').sources[0].source;
  for(const {effect} of recording.effects)Object.assign(effect,{gameId:'g',sourceAuthority:actual.authorityRevision});
  const groups=projectSocialEventProgression('p2',current,[],true,recording,result);
  const own=groups[0].history.audit.filter(a=>a.origin==='CHRONICLE'&&a.subject.fromPlayerId==='p2');
  assert.equal(own.reduce((n,a)=>n+a.allocated,0),expectedUnits);
  const view=projectLivingHistoryView({owner:'p2',groups,pendingSources:[],coverage:current.coverage});
  assert.equal(view.rows.some(r=>r.direction==='OUTGOING'&&r.track==='RIVALRY'&&r.stage===1),expectedUnits===1);
  assert.doesNotMatch(JSON.stringify(view),/privateNote|MAY_SURPASS|judgmentRef|review-b3/);
  return result.linkedHistory;
 };
 try{
  assert.equal((await f.offer()).offered,false,'no reflection during Warmups');
  const settled={...f.rows.get('events/e'),status:'COMPLETED'};
  f.rows.set('events/e',settled);
  const {invitation}=await f.offer();
  assert.equal(invitation.battleId,'b3');
  assert.deepEqual(invitation.choices,skillChoices);
  assert.deepEqual((await read()).skillReflections,[]);
  await assert.rejects(f.submit(invitation));
  const command={battleId:'b3',requestId:'q01-submit',expectedRevision:1,opportunityRevision:invitation.opportunityRevision,
    action:'SUBMIT',choiceId:'MAY_SURPASS',confirmed:true,privateNote:'must stay out of replay'};
  await actOnChronicleInvitation.run(auth('owner',command));
  await actOnChronicleInvitation.run(auth('owner',command));
  const result=await read(1);
  assert.equal(result.skillReflections.length,1);
  assert.equal(result.skillReflections[0].choice,'MAY_SURPASS');
  assert.equal(result.skillReflections[0].position[0],7);
  assert.equal(result.issued.length,1);
  f.rows.set('events/e',{...settled,status:'ACTIVE'});
  assert.deepEqual((await read()).skillReflections,[]);
  f.rows.set('events/e',settled);
  assert.deepEqual((await read(1)).skillReflections,result.skillReflections);
  // The recorder and opponent have distinct auth-link fences. Resolve
  // independently under both without returning the other player's words.
  const second={db,bucket:getStorage().bucket(),env,actor:{playerId:'p1',authUid:'other'},request:{}};
  const other=await collectMyCurrentBattleHistory({...second,includeScheduleOrder:true});
  await other.revalidate(async tx=>{
    const noConsent={...linked,disclosures:[]};
    f.rows.set(linkedPath,noConsent);
    const denied=await collectLinkedReplay({...second,env:{...env,AOF_LINKED_HISTORY_SHA256:bindingDigest(noConsent)}},tx,other,'social-v1');
    assert.deepEqual(denied.linkedHistory.issued,[]);
    assert.deepEqual(denied.linkedHistory.skillReflections,[]);
    f.rows.set(linkedPath,linked);
    const privateView=await collectLinkedReplay(second,tx,other,'social-v1');
    assert.deepEqual(privateView.linkedHistory.skillReflections,[]);
    assert.deepEqual(privateView.linkedHistory.issued,[]);
    const allowed=await collectLinkedReplay(second,tx,other,'social-v1',[],false);
    assert.equal(allowed.linkedHistory.skillReflections.length,1);
    const counterpart=allowed.linkedHistory.skillReflections[0];
    assert.notEqual(counterpart.sourceAuthority,result.skillReflections[0].sourceAuthority);
    assert.equal(counterpart.judgmentRef,result.skillReflections[0].judgmentRef);
    assert.doesNotMatch(JSON.stringify(allowed),/must stay out/);
  });
  assert.doesNotMatch(JSON.stringify(result),/must stay out/);
  const review=f.rows.get('matches/b3/chronicleRareReviewedMoments/review-b3');
  f.rows.set('matches/b3/chronicleRareReviewedMoments/review-b3',{...review,lossRevision:'replaced'});
  assert.deepEqual((await read()).skillReflections,[]);
  f.rows.set('matches/b3/chronicleRareReviewedMoments/review-b3',review);
  assert.deepEqual((await read(1)).skillReflections,result.skillReflections);
  await actOnChronicleInvitation.run(auth('owner',{battleId:'b3',requestId:'q01-correction',expectedRevision:2,
    opportunityRevision:invitation.opportunityRevision,action:'CORRECTION_REQUEST',reason:'I wish to correct this answer.'}));
  assert.deepEqual((await read()).skillReflections,[]);
  f.rows.set(linkedPath,{...linked,status:'REVOKED'});
  await assert.rejects(read);
 }finally{
  for(const [i,key] of ['AOF_LINKED_HISTORY','AOF_LINKED_HISTORY_SHA256'].entries())
    if(prior[i]===undefined)delete process.env[key];else process.env[key]=prior[i];
  f.restore();
 }
});

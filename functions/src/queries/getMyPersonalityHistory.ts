import {declarations,gameClaimPath,occurrenceRef,readEvidence,readHeldEvidence} from '../services/evidenceReader.js';
import {completeSet,finishedProfile,type ProfileFence} from '../services/finishedProfile.js';
import {profileStatistics,type ProfileProjection} from '../integration/profileStatistics.js';
import {EvidenceIndex} from '../engines/evidenceIdentity.js';
import {standaloneBattle} from '../integration/battleOccurrence.js';
import {loadPracticalPersonalityRuntime} from '../engines/personalityV1/practicalPolicy.js';
import {PRACTICAL_POLICY,PRACTICAL_POLICY_SHA256} from '../engines/personalityV1/practicalPolicyResource.js';
import {deriveSocialScheduleOrders,scheduleTimestampMillis,type ScheduleBattle} from '../integration/socialScheduleOrder.js';
import {sourceBoundReadyReceiptMillis,type OccurrenceBattle} from '../integration/battleOccurrence.js';
import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {SOCIAL_V1_CONTRACT} from '../domain/socialV1.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {battleGameManifest} from '../engines/battleGameManifest.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {projectPrivatePersonalityHistory,type PersonalityHistoryBattle} from '../integration/personalityHistory.js';
import {qualifyPersonalityGameUnlock,gatePersonalityProfileByGames}
  from '../engines/personalityV1/gameUnlock.js';
import {admitPersonalityContext} from '../engines/personalityV1/contextAdmission.js';
import {projectLivePersonalityEvidence} from '../engines/personalityV1/liveEvidence.js';
import {privatePersonalityE2EEnabled,privatePersonalityPolicy,
  type PrivateTaxonomy} from '../engines/personalityV1/privateE2EPolicy.js';
import {loadMyCurrentSocialSource,currentSourceUnavailable,assertIntV1PrivateReadEnabled} from './getMySocialExperience.js';
import {legacyProgressionControl,legacyProgressionScope} from '../services/legacyProgressionEnrichment.js';
import {discoverOwnMatches,discoveryMode} from '../services/ownMatchDiscovery.js';
import {progressionExcludedSources} from '../integration/progressionSourceExclusion.js';

type Bag=Record<string,any>;
export const INT_B_LIMITS=Object.freeze({pageSize:64,maxMatches:256,maxOwnGames:64,maxResponseBytes:512*1024,budgetMs:100_000});
const validId=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
const changed=()=>new HttpsError('aborted','Private history changed during the read. Refresh your history.');
export function assertIntBEnabled(env:NodeJS.ProcessEnv){
  assertIntV1PrivateReadEnabled(env);
  if(env.AOF_INT_V1_PRIVATE_HISTORY!=='battle-v1')throw new HttpsError('failed-precondition','Private history is disabled.');
}
/** Complete-or-error current input collection. This is not an evaluator or a
 * persisted ledger. All source admission/artifact verification reuses INT-A. */
export async function collectMyCurrentBattleHistory(input:{db:any;bucket:any;actor:{playerId:string;authUid:string};
  request:Record<string,never>;env:NodeJS.ProcessEnv;maxOwnGames?:number;includeScheduleOrder?:boolean;
  includeLegacyEnrichment?:boolean;officialBattleIds?:readonly string[];
  /** Keep only what this projection reads from each Game's statistics. */
  projection?:ProfileProjection;profile?:ProfileFence}){
  const {db,bucket,actor,env,profile}=input;
  assertIntBEnabled(env);
  if(!input.request||Array.isArray(input.request)||typeof input.request!=='object'||Object.keys(input.request).length)
    throw new HttpsError('invalid-argument','Private history accepts no player, source, policy or cursor arguments.');
  const excludedSources=progressionExcludedSources(env);
  const maxOwnGames=input.maxOwnGames??INT_B_LIMITS.maxOwnGames;
  if(!Number.isSafeInteger(maxOwnGames)||maxOwnGames<1||maxOwnGames>INT_B_LIMITS.maxOwnGames)throw new Error('Invalid internal history budget');
  const started=Date.now();
  const budget=()=>{if(Date.now()-started>INT_B_LIMITS.budgetMs)throw new HttpsError('resource-exhausted','Complete private-history read exceeded its budget.');};
  const read=async(ref:any,tx?:any)=>{budget();return tx?tx.get(ref):ref.get();};
  const access=async(tx?:any)=>{
    const [p,l]=await Promise.all([read(db.doc('players/'+actor.playerId),tx),read(db.doc('authLinks/'+actor.authUid),tx)]);
    if(p.data()?.membershipStatus!=='ACTIVE'||l.data()?.playerId!==actor.playerId)
      throw new HttpsError('permission-denied','Active linked membership is required.');
    return bindingDigest([p.data(),l.data()]);
  };
  const accessToken=await access();
  const mode=discoveryMode(env);
  async function matches(tx?:any){
    if(input.officialBattleIds){
      const ids=[...new Set(input.officialBattleIds)].sort();
      if(!ids.length||ids.length>INT_B_LIMITS.maxMatches||!ids.every(validId))throw changed();
      const scoped=await Promise.all(ids.map(id=>read(db.doc('matches/'+id),tx)));
      if(scoped.some(d=>!d.exists))throw changed();
      return scoped;
    }
    // Owner-scoped discovery (default off): only the player's own Matches are returned, so the change token below
    // binds their data alone and unrelated League growth neither aborts the read nor counts against it.
    if(mode){
      const found=await discoverOwnMatches(db,actor.playerId,target=>read(target,tx));
      // The existing Battle limit still applies, now to the player's own Battles.
      if(found.length>INT_B_LIMITS.maxMatches)throw new HttpsError('resource-exhausted','Private history exceeds the complete-read Battle limit.');
      return found;
    }
    const docs:any[]=[];let last:any=null;
    do{
      let q=db.collection('matches').orderBy('__name__').limit(INT_B_LIMITS.pageSize);
      if(last)q=q.startAfter(last);
      const page=await read(q,tx);
      for(const doc of page.docs){
        if(!validId(doc.id)||last&&doc.id<=last.id||docs.some(d=>d.id===doc.id))throw changed();
        docs.push(doc);
        if(docs.length>INT_B_LIMITS.maxMatches)throw new HttpsError('resource-exhausted','Private history exceeds the complete-read Battle limit.');
      }
      if(page.docs.length<INT_B_LIMITS.pageSize)return docs;
      last=page.docs.at(-1);
    }while(true);
  }
  const initialMatches=await matches();
  const own=(docs:any[])=>docs.filter(d=>d.data()?.participants?.some((p:Bag)=>p.playerId===actor.playerId));
  const matchToken=(docs:any[])=>bindingDigest(docs.map(d=>[d.id,
    d.data()?.participants?.some((p:Bag)=>p.playerId===actor.playerId)?d.data():null]));
  const initialToken=matchToken(initialMatches),checkpoints=new Map<string,{ref:any;token:string;tokenOf:(data:any)=>string}>();
  const checkpoint=async(ref:any,tokenOf:(data:any)=>string=bindingDigest)=>{const snap=await read(ref);checkpoints.set(ref.path,{ref,tokenOf,token:tokenOf(snap.data()??null)});return snap;};
  const gameSets:Array<{ref:any;token:string}>=[],loaded:Array<Awaited<ReturnType<typeof loadMyCurrentSocialSource>>>=[];
  const schedules:ScheduleBattle[]=[];
  const occurrences:OccurrenceBattle[]=[];
  const battles:PersonalityHistoryBattle[]=[],pending:Array<{battleId:string;gameId:string|null;reason:string}>=[];
  const unavailable:Array<Parameters<typeof currentSourceUnavailable>[0]>=[];
  // Battles with an excluded recording keep their results and Event deeds (read
  // elsewhere) but contribute no recording measurement to any progression consumer.
  const progressionExcludedBattles:PersonalityHistoryBattle[]=[],excludedLoaded:typeof loaded=[];
  let excludedGames=0;
  const admitted=new EvidenceIndex();let count=0;
  const gamesToken=(docs:any[])=>bindingDigest(docs.map(d=>[d.id,d.data()]));
  for(const matchDoc of own(initialMatches)){
    const m=matchDoc.data();
    // Future challenges and cancelled Battles cannot contain currently
    // qualifying play. Keep them in the authority token so a transition or
    // correction is fenced, without letting them veto earlier evidence.
    if(['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(m.status))continue;
    const query=completeSet(matchDoc.ref.collection('games'),maxOwnGames+1);
    const games=await read(query);
    gameSets.push({ref:query,token:gamesToken(games.docs)});
    if(games.docs.length>maxOwnGames)throw new HttpsError('resource-exhausted','A Battle exceeds the complete-read Game limit.');
    // An Emperor-reviewed Special result can count for the Event without
    // claiming replay measurements or turning earned private history pending.
    if(m.warmupChallenge?.mode==='SPECIAL'&&m.status==='COMPLETED'&&games.docs.length===1){
      const game=games.docs[0].data();
      const outcome=currentOfficialGameOutcome(game,m);
      if(!game.activeReplayStatisticsId&&!game.recordingResultBinding&&outcome.qualification==='OFFICIAL'&&
        ['ADMIN_RESOLVED','ADMIN_CORRECTED'].includes(outcome.source))continue;
    }
    const hasEvidence=games.docs.some((doc:any)=>{
      const game=doc.data();
      return !!game.activeReplayStatisticsId||!!game.canonicalResult||!!game.activeResultDisputeId||
        !!game.completedAt||game.status==='COMPLETED'||game.status==='DISPUTED';
    });
    if(m.status==='READY'&&!m.canonicalResult&&!m.activeResultDisputeId&&!hasEvidence)continue;
    count+=games.docs.length;
    if(count>maxOwnGames)throw new HttpsError('resource-exhausted','Private history exceeds the complete-read Game limit.');
    if(games.docs.some((d:any)=>!validId(d.id)))throw new HttpsError('failed-precondition','Private history has invalid Game identity.');
    if(!input.includeScheduleOrder&&(games.docs.some((d:any)=>!Number.isSafeInteger(d.data()?.gameNumber)||d.data().gameNumber<1)||
      new Set(games.docs.map((d:any)=>d.data().gameNumber)).size!==games.docs.length))
      throw new HttpsError('failed-precondition','Private history has ambiguous Game sequence.');
    const manifest=battleGameManifest(m,games.docs.map((d:any)=>({...d.data(),gameId:d.id})));
    // Nothing is measured from a custom scenario, a mod or cheats (02, Supported game settings). Such a Game with a
    // confirmed result counts for nothing and leaves nothing Pending. A Battle of only such Games is skipped.
    const unmeasured=new Set<string>();
    for(const doc of games.docs){
      const g=doc.data();
      if(manifest.knownGameIds.includes(doc.id)&&!g.activeReplayStatisticsId&&!g.recordingResultBinding&&
        currentOfficialGameOutcome(g,m).qualification==='OFFICIAL'&&
        await readHeldEvidence(matchDoc.ref,doc.ref,{get:checkpoint} as any)==='UNSUPPORTED_GAME_SETTINGS')unmeasured.add(doc.id);
    }
    const requiredGames=games.docs.filter((d:any)=>manifest.knownGameIds.includes(d.id)&&!unmeasured.has(d.id));
    if(unmeasured.size&&!requiredGames.length)continue;
    if(!manifest.gameManifestComplete)pending.push({battleId:matchDoc.id,gameId:null,reason:'REQUIRED_GAME_MANIFEST_INCOMPLETE'});
    let event:Bag|null=null;
    for(const [collection,id] of [['events',m.eventId],['seasons',m.seasonId]])
      if(validId(id)){const snap=await checkpoint(db.doc(collection+'/'+id),input.includeScheduleOrder&&collection==='events'?
        data=>bindingDigest([data,scheduleTimestampMillis(data?.startsAt)]):bindingDigest);if(collection==='events')event=snap.data()??null;}
    const contract=standaloneBattle(m)?(await checkpoint(db.doc(declarations.duel.path(m.warRoomContractId)),
      // Only identity bears on history; later contract correspondence must not abort a read.
      data=>bindingDigest([data?.matchId??null,data?.issuerPlayerId??null,data?.opponentPlayerId??null]))).data()??null:undefined;
    if(input.includeScheduleOrder){
      const planId=validId(event?.approvedMatchPlanId)?event!.approvedMatchPlanId:null;
      const plan=planId&&validId(m.eventId)?(await checkpoint(db.doc('events/'+m.eventId+'/matchPlans/'+planId))).data()??null:null;
      const occurrence=(await declarations.occurrence.verified(await checkpoint(occurrenceRef(matchDoc.ref)),checkpoint)).payload??null;
      schedules.push({battleId:matchDoc.id,match:m,event,planId,plan,games:requiredGames.map((d:any)=>({gameId:d.id,game:d.data()}))});
      occurrences.push({battleId:matchDoc.id,match:m,event,planId,plan,occurrence,...(contract===undefined?{}:{contract}),
        games:requiredGames.map((d:any)=>({gameId:d.id,game:d.data(),source:null}))});
    }
    const sourcePublications=new Map<string,number|null>();
    const battle:PersonalityHistoryBattle={battleId:matchDoc.id,gameIds:manifest.knownGameIds.filter(id=>!unmeasured.has(id)),
      unusedGameIds:manifest.unusedGameIds,gameManifestComplete:manifest.gameManifestComplete,sources:[]};
    for(const gameDoc of requiredGames){
      const g=gameDoc.data();
      const includeLegacyEnrichment=input.includeLegacyEnrichment===true&&
        legacyProgressionScope(env,matchDoc.id,gameDoc.id,g.activeReplayStatisticsId);
      if(includeLegacyEnrichment)await checkpoint(legacyProgressionControl(gameDoc.ref));
      if(/^[a-f0-9]{64}$/.test(g.activeReplayStatisticsId??'')){
        const {snapshot:s}=await readEvidence(gameDoc.ref,g.activeReplayStatisticsId,checkpoint);
        sourcePublications.set(gameDoc.id,sourceBoundReadyReceiptMillis(s.data(),matchDoc.id,gameDoc.id,g.activeReplayStatisticsId));
        const guid=s.data()?.matchFacts?.game?.guid;
        if(typeof guid==='string'&&guid&&guid.length<=200)await checkpoint(db.doc(gameClaimPath(guid)));
      }
      if(!g.players?.some((p:Bag)=>p.playerId===actor.playerId)){
        pending.push({battleId:matchDoc.id,gameId:gameDoc.id,reason:'NOT_A_GAME_PARTICIPANT'});continue;
      }
      try{
        const source=await loadMyCurrentSocialSource({db,bucket,actor,env,includeLegacyEnrichment,
          request:{matchId:matchDoc.id,gameId:gameDoc.id}});
        if(admitted.has(source.source.sourceHash,source.source.gameGuid))
          throw new HttpsError('data-loss','Duplicate recording/GUID across private history.');
        admitted.add(source.source.sourceHash,source.source.gameGuid);
        if(input.projection)source.statistics=profileStatistics(source.statistics,
          source.source.roster.find(p=>p.playerId===actor.playerId)?.replaySlot,input.projection);
        loaded.push(source);battle.sources.push(source);
      }catch(e){
        if((e as any)?.code!=='failed-precondition')throw e;
        unavailable.push({db,bucket,actor,env,includeLegacyEnrichment,request:{matchId:matchDoc.id,gameId:gameDoc.id}});
        pending.push({battleId:matchDoc.id,gameId:gameDoc.id,reason:'CURRENT_NATIVE_SOURCE_PENDING'});
      }
    }
    battle.sources.sort((a,b)=>a.game.gameNumber-b.game.gameNumber||a.source.gameId.localeCompare(b.source.gameId));
    if(input.includeScheduleOrder){
      const occurrence=occurrences.at(-1)!;
      for(const row of occurrence.games){
        const item=loaded.find(s=>s.source.battleId===matchDoc.id&&s.source.gameId===row.gameId&&!s.enriched);
        const source=item?.source;
        if(source)row.source={sourceHash:source.sourceHash,gameGuid:source.gameGuid!,
          mappingDigest:source.mappingDigest,
          provenanceDigest:bindingDigest([source.sourceHash,source.statisticsRevision,
            source.artifactRefs,item.producerRevision]),
          publicationAtMs:sourcePublications.get(row.gameId)??null};
      }
    }
    if(battle.sources.some(item=>excludedSources.has(item.source.sourceHash))){
      const items=loaded.filter(item=>battle.sources.includes(item));
      for(const item of items)loaded.splice(loaded.indexOf(item),1);
      for(let i=pending.length-1;i>=0;i--)if(pending[i].battleId===matchDoc.id)pending.splice(i,1);
      excludedLoaded.push(...items);progressionExcludedBattles.push(battle);
      excludedGames+=games.docs.length;continue;
    }
    battles.push(battle);
  }
  const inputDigest=bindingDigest([actor.playerId,accessToken,initialToken,gameSets.map(q=>q.token),
    [...checkpoints].map(([path,p])=>[path,p.token]),loaded.map(s=>s.source),excludedLoaded.map(s=>s.source)]);
  // One read-only transaction fences the entire enumerated current set, including
  // insertions/deletions, all pending-source authorities, access and loaded sources.
  const verifyIn=async(transaction:any)=>{
    const tx=profile?.capture(transaction)??transaction;
    if(await access(tx)!==accessToken)throw changed();
    const league=await matches(transaction);
    if(matchToken(league)!==initialToken)throw changed();
    profile?.league(league,input);
    for(const q of gameSets)if(gamesToken((await read(q.ref,tx)).docs)!==q.token)throw changed();
    for(const p of checkpoints.values())if(p.tokenOf((await read(p.ref,tx)).data()??null)!==p.token)throw changed();
    for(const s of [...loaded,...excludedLoaded])await s.revalidate(tx);
    // A Game stays Pending in a stored profile only while the same current records still withhold it.
    if(profile)for(const source of unavailable)if(!await currentSourceUnavailable(source,tx))profile.incomplete();
    budget();
    return tx;
  };
  const revalidate=async(additionalCheck?:(tx:any)=>Promise<void>)=>{await db.runTransaction(async(transaction:any)=>{
    const tx=await verifyIn(transaction);
    await additionalCheck?.(tx);
    budget();
  });};
  await revalidate();
  return {battles,loaded,pending,inputDigest,progressionExcludedBattles,occurrenceBattles:input.includeScheduleOrder?occurrences:[],
    scheduleOrders:input.includeScheduleOrder?deriveSocialScheduleOrders(schedules):[],coverage:{completeEnumeration:true as const,scannedLeagueBattles:initialMatches.length,ownBattles:battles.length,ownGames:count-excludedGames,currentSources:loaded.length,measuredIndependentBattles:0 as const},revalidate,verifyIn};
}
/** Existing INT-B wire contract; C1 reuses collection/fencing, not profile values. */
type HistoryInput=Parameters<typeof collectMyCurrentBattleHistory>[0] & {
  /** Isolated emulator-only test injection. Never present in callable data. */
  personalityTaxonomy?:PrivateTaxonomy;
};
export async function readMyPersonalityHistory(input:HistoryInput){
  assertIntBEnabled(input.env);
  if(input.personalityTaxonomy||input.officialBattleIds||input.maxOwnGames!==undefined)return buildPersonalityHistory(input);
  return finishedProfile(input,'history',profile=>buildPersonalityHistory({...input,profile}));
}
async function buildPersonalityHistory(input:HistoryInput){
  if(input.personalityTaxonomy && !privatePersonalityE2EEnabled(input.env))
    throw new HttpsError('failed-precondition','Private Personality test policy disabled.');
  // Reuse the authenticated, transaction-fenced approved schedule/plan seam.
  // Missing firstCompletedAt must not be substituted by upload/document order.
  const current=await collectMyCurrentBattleHistory({...input,projection:'PERSONALITY',includeScheduleOrder:true,includeLegacyEnrichment:true});
  // Only the authenticated complete current-source reader may supply history
  // and the actor. Entire-set revision fencing remains INT-B's responsibility.
  const runtime=await loadPracticalPersonalityRuntime(input.db,input.env);
  const approved=runtime?.createPolicy(input.actor.playerId,current.loaded)??null;
  const pilot=input.personalityTaxonomy && privatePersonalityE2EEnabled(input.env)?
    privatePersonalityPolicy(input.actor.playerId,current.loaded,
      input.personalityTaxonomy):null;
  // The source-current V1 adapter can report real per-axis raw coverage
  // without silently converting decoded map IDs, civs or starting ages into
  // reviewed source opportunity classes. Hosted calibration remains absent.
  const admittedContext=approved?.context??pilot?.context ??
    ((item:typeof current.battles[number]['sources'][number])=>
      admitPersonalityContext(item,input.actor.playerId,null).behaviorContext);
  const candidate=projectPrivatePersonalityHistory(input.actor.playerId,current.battles,
    current.inputDigest,admittedContext,approved?.calibration??pilot?.calibration??null,current.scheduleOrders,runtime?.automatic);
  // Count the complete set of *current accepted source Games* for the linked
  // actor. Never count Games from a withdrawn source or a duplicate POV, and
  // never make three Games equal three independent Battle samples.
  const unlock=qualifyPersonalityGameUnlock(input.actor.playerId,
    current.loaded.map(s=>s.source));
  // Owner-facing LIVE evidence counts come from complete authenticated
  // current Battles; the engine still counts distinct Games separately for
  // the earlier 3-Game milestone. No hosted calibration is installed.
  const livePersonality=projectLivePersonalityEvidence(input.actor.playerId,
    current.battles,unlock,candidate.battleFeatures,candidate.personalityProfile,!!approved);
  const gameGated=gatePersonalityProfileByGames(candidate.personalityProfile,unlock);
  // The legacy private candidate remains provisional. Under the approved path,
  // BOTH presentation gates apply to every returned numerical profile field.
  const sliders=approved?gameGated.sliders.map(slider=>{
    const axis=livePersonality.axes.find(axis=>axis.axis===slider.axis)!;
    return {...slider,value:axis.value,status:axis.status==='READY'?'READY' as const:'DEVELOPING' as const,
      coverage:{...slider.coverage,missing:axis.reasons}};
  }):gameGated.sliders;
  const personality={...candidate,unlock,personalityProfile:approved?
    {...gameGated,sliders,projectionRevision:bindingDigest([gameGated.projectionRevision,livePersonality,runtime!.revision])}:gameGated};
  const response={version:'AOF_INT_B_PRIVATE_HISTORY_1' as const,contract:SOCIAL_V1_CONTRACT,
    visibility:'OWNER_ONLY' as const,ownerPlayerId:input.actor.playerId,inputDigest:current.inputDigest,
    status:current.pending.length?'PENDING_INPUTS' as const:'CURRENT_INPUTS' as const,
    coverage:{...current.coverage,
      measuredIndependentBattles:new Set(personality.battleFeatures.filter(f=>f.numerator!==null)
        .map(f=>f.battleId)).size},
    sources:current.loaded.map(s=>s.source),pending:current.pending,personality,livePersonality,
    numericalPolicy:{policyVersion:runtime?.policy.policyVersion??PRACTICAL_POLICY.policyVersion,
      configurationVersion:PRACTICAL_POLICY.configurationVersion,
      sha256:runtime?.resource.sha256??PRACTICAL_POLICY_SHA256,approvalRef:runtime?.policy.approvalRef??PRACTICAL_POLICY.approvalRef,
      runtime:runtime?'AUTHORIZED' as const:'DISABLED' as const,runtimeRevision:runtime?.revision??null},
    social:{status:'PENDING' as const,reason:'SOURCE_QUALIFIER_AND_APPROVED_RULES_PENDING'},
    effects:{officialWrites:false as const,receiptPublication:false as const,entitlementGrants:false as const}};
  if(Buffer.byteLength(JSON.stringify(response))>INT_B_LIMITS.maxResponseBytes)
    throw new HttpsError('resource-exhausted','Private history exceeds its complete-response budget.');
  await current.revalidate(runtime?.revalidate);
  return response;
}
export const getMyPersonalityHistory=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB'},async request=>{
  if(process.env.AOF_LIVING_HISTORY_PERSONALITY==='v1')
    throw new HttpsError('failed-precondition','The previous Personality preview is unavailable.');
  const actor=await requireLeaguePlayer(request),project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return readMyPersonalityHistory({db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),actor,
    request:request.data,env:process.env});
});

import {selectSupplement} from './evidenceWriter.js';
import {gameKey} from './evidenceReconciliation.js';
import {readOriginalRecording} from './originalRecording.js';
import {isOriginalAt} from '../engines/originalRecording.js';
import {evidenceStore,gameClaimPath,readImmutable,readEvidence} from './evidenceReader.js';
import {HttpsError} from 'firebase-functions/v2/https';
import {loadApprovedProcessors} from '../integration/approvedProcessors.js';
import {automaticProgressionEnabled} from '../integration/automaticProgressionAuthority.js';
import {bindingDigest,NATIVE_VALIDATION,verifyEvents} from '../engines/nativeRecordingIntegration.js';
import {decodeNativeDetailArtifact,type NativeDetailArtifact} from '../engines/nativeStatisticsDetail.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {decodeReplayStatistics} from './replayStatisticsStorage.js';
import {normalizeReplayName} from './steamProfile.js';

type Bag=Record<string,any>;
const VERSION='AOF_LEGACY_PRIVATE_PROGRESSION_ENRICHMENT_1';
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
const missing=()=>new HttpsError('failed-precondition','Current legacy progression enrichment is unavailable.');
const stale=()=>new HttpsError('aborted','Legacy evidence selection or authority changed. Refresh and retry.');
const same=(a:unknown,b:unknown)=>bindingDigest(a)===bindingDigest(b);

export function legacyProgressionScope(env:NodeJS.ProcessEnv,matchId:string,gameId:string,sourceHash:string):boolean {
  return id(matchId)&&id(gameId)&&sha(sourceHash)&&
    env.AOF_EU_LEGACY_PROGRESSION_SCOPE===`${matchId}/${gameId}/${sourceHash}`&&automaticProgressionEnabled(env);
}

export const legacyProgressionControl=(gameRef:any)=>evidenceStore(gameRef,'selection').doc('current');

/** Older human 1v1 Match documents may omit opponentKind. Require current
 * distinct linked Steam identities and the recorded participant name bindings. */
export function verifiedLegacyHumanRoster(match:Bag,game:Bag,mapping:Bag[],players:Bag[]):boolean {
  if(match?.opponentKind!=null||match?.format!=='ONE_V_ONE'||game.aiOpponent||
    !Array.isArray(mapping)||mapping.length!==2||players.length!==2||
    !Array.isArray(game.replayParticipantBindings)||game.replayParticipantBindings.length!==2)return false;
  const steamIds=players.map(p=>p?.steamId64);
  return steamIds.every(v=>typeof v==='string'&&/^[1-9][0-9]{16}$/.test(v))&&new Set(steamIds).size===2&&
    mapping.every(row=>typeof row.sourceName==='string'&&game.replayParticipantBindings.some((r:Bag)=>
      r.playerId===row.playerId&&r.sourceNameNormalized===normalizeReplayName(row.sourceName)));
}

function legacyBinding(m:Bag,g:Bag,event:Bag,season:Bag,source:Bag,sourceHash:string){
  if(m?.status!=='COMPLETED'||m.opponentKind!=null&&m.opponentKind!=='HUMAN'||g.aiOpponent||m.replacementMatchId!=null||
    !['PUBLISHED','ACTIVE','COMPLETED','POSTPONED'].includes(event?.status)||
    !['UPCOMING','ACTIVE','COMPLETED','ARCHIVED'].includes(season?.status)||event.seasonId!==m.seasonId||
    !Array.isArray(event.officialMatchIds)||event.officialMatchIds.filter((v:unknown)=>v===source?.matchId).length!==1||
    event.warmupMatchIds?.includes(source?.matchId)||g.activeReplayStatisticsId!==sourceHash||g.replayStatisticsState!=='READY'||
    !Number.isSafeInteger(g.replayStatisticsRevision)||g.replayStatisticsRevision<1||source?.state!=='READY'||
    source.sourceHash!==sourceHash||source.nativePublicationVersion!==undefined||!sha(source.statistics?.sha256)||
    !Array.isArray(source.playerMapping)||currentOfficialGameOutcome(g,m).qualification!=='OFFICIAL')throw missing();
  return bindingDigest([m,g,event,season,sourceHash,source.statistics,source.playerMapping]);
}

function candidateEvidence(candidate:Bag,matchId:string,gameId:string,sourceHash:string,legacy:Bag,approves:(processor:unknown)=>boolean){
  const c=candidate;
  if(!c||c.contract!==NATIVE_VALIDATION||c.state!=='VALIDATED_NOT_READY'||c.active!==false||
    c.leagueEffectsPermitted!==false||c.ordinaryUploadVersion!==undefined||c.sourceHash!==sourceHash||
    c.matchId!==matchId||c.gameId!==gameId||!approves(c.processorRevision)||
    !same(c.playerMapping,legacy.playerMapping)||!sha(c.artifactRevision)||c.completeness?.framing!=='complete'||
    c.matchFacts?.game?.bodyParseComplete!==true||typeof c.matchFacts.game.guid!=='string'||
    !c.matchFacts.game.guid||c.matchFacts.game.guid.length>200||
    c.originalRecording?.sha256!==sourceHash||c.originalRecording.permanent!==true||
    c.originalRecording.sourceDeletionAuthorized!==false||typeof c.extraction?.revision!=='string')throw missing();
  const prefix=`native-replay-evidence/${matchId}/${gameId}/${sourceHash}/`;
  if(!isOriginalAt(c.originalRecording,prefix+'source.aoe2record')||!/^[1-9][0-9]*$/.test(String(c.originalRecording.generation)))throw missing();
  for(const [artifact,path] of [[c.recordedEvents,c.artifactRevision+'/events.jsonl.gz'],[c.statistics,c.artifactRevision+'/statistics.direct.json.gz']] as const)
    if(artifact?.path!==prefix+path||!sha(artifact.sha256)||!/^[1-9][0-9]*$/.test(String(artifact.generation)))throw missing();
  return {gameGuid:c.matchFacts.game.guid as string,processorRevision:c.processorRevision,
    originalRecording:c.originalRecording,recordedEvents:c.recordedEvents,statistics:c.statistics,
    extractionRevision:c.extraction.revision as string,playerMapping:c.playerMapping,matchFacts:c.matchFacts};
}

function checkClaim(claim:Bag|undefined,matchId:string,gameId:string,sourceHash:string){
  if(claim&&(claim.matchId!==matchId||claim.gameId!==gameId||claim.sourceHash!==sourceHash))throw missing();
}

/** Read selection, including absence, under the authenticated caller's existing fence. */
export async function readSelectedLegacyProgression(input:{db:any;tx:any;gameRef:any;matchId:string;gameId:string;
    env:NodeJS.ProcessEnv;match:Bag;game:Bag;event:Bag;season:Bag;legacy:Bag;players:Bag[]}){
  const {db,tx,gameRef,matchId,gameId,env,match,game,event,season,legacy,players}=input;
  const sourceHash=game.activeReplayStatisticsId;
  if(legacy?.matchId!==matchId||legacy?.gameId!==gameId||!legacyProgressionScope(env,matchId,gameId,sourceHash))return null;
  if(match.opponentKind!=='HUMAN'&&!verifiedLegacyHumanRoster(match,game,legacy.playerMapping,players))throw missing();
  const control=(await tx.get(legacyProgressionControl(gameRef))).data();
  if(!control||control.selectedPackageId===null)return null;
  if(!sha(control.selectedPackageId)||!Number.isSafeInteger(control.revision)||control.revision<1)throw missing();
  const document=(await tx.get(evidenceStore(gameRef,'supplements').doc(control.selectedPackageId))).data();
  if(!document||document.version!==VERSION||
    bindingDigest(document)!==control.selectedPackageId||
    document.legacyBinding!==legacyBinding(match,game,event,season,legacy,sourceHash)||!sha(document.candidateId))throw missing();
  const c=(await tx.get(evidenceStore(gameRef,'validation').doc(document.candidateId))).data();
  const {approves}=await loadApprovedProcessors(db,env,ref=>tx.get(ref));
  const evidence=candidateEvidence(c,matchId,gameId,sourceHash,legacy,approves);
  if(document.candidateDigest!==bindingDigest(evidence))throw missing();
  const revision=db.collection('gameEvidence').doc(gameKey(matchId,gameId))
    .collection('evidenceEnrichmentSelections').doc(sourceHash).collection('selections').doc('R'+control.revision);
  const selected=(await tx.get(revision)).data();
  if(control.layer2 || selected){
    if(!selected || selected.selectedPackageId!==control.selectedPackageId ||
      selected.revision!==control.revision || selected.sourceHash!==sourceHash ||
      selected.matchId!==matchId || selected.gameId!==gameId || selected.record?.state!=='READY' ||
      selected.record.fingerprint!==sourceHash+':'+evidence.processorRevision)throw missing();
  }
  const claim=(await tx.get(db.doc(gameClaimPath(evidence.gameGuid)))).data();
  checkClaim(claim,matchId,gameId,sourceHash);
  return {evidence,revision:bindingDigest([control,document,evidence,claim??null])};
}

export async function selectLegacyProgression(input:{db:any;bucket:any;actor:{playerId:string;authUid:string};env:NodeJS.ProcessEnv;
    candidateId:string|null;expectedRevision:number}){
  const {db,bucket,actor,env,candidateId,expectedRevision}=input;
  const parts=env.AOF_EU_LEGACY_PROGRESSION_SCOPE?.split('/')??[];
  const [matchId,gameId,sourceHash]=parts;
  if(parts.length!==3||!legacyProgressionScope(env,matchId,gameId,sourceHash))throw missing();
  if(candidateId!==null&&!sha(candidateId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)
    throw new HttpsError('invalid-argument','An exact candidate and expected selection revision are required.');
  const matchRef=db.doc('matches/'+matchId),gameRef=matchRef.collection('games').doc(gameId),controlRef=legacyProgressionControl(gameRef);
  const snapshot=async(tx:any)=>{
    const [admin,link,control]=await Promise.all([db.doc('players/'+actor.playerId),db.doc('authLinks/'+actor.authUid),controlRef]
      .map(ref=>tx.get(ref)));
    if(admin.data()?.role!=='ADMIN'||admin.data()?.membershipStatus!=='ACTIVE'||link.data()?.playerId!==actor.playerId)
      throw new HttpsError('permission-denied','Active linked administrator required.');
    const current=control.data()??{revision:0,selectedPackageId:null};
    if(candidateId===null)return {current,selection:null,legacy:null,evidence:null,token:bindingDigest([admin.data(),link.data(),current])};
    const [ms,gs,cs]=await Promise.all([matchRef,gameRef,
      evidenceStore(gameRef,'validation').doc(candidateId)].map(ref=>tx.get(ref)));
    const {snapshot:ls}=await readEvidence(gameRef,sourceHash,tx);
    const [match,game,legacy,candidate]=[ms,gs,ls,cs].map(s=>s.data());
    if(!id(match?.eventId)||!id(match?.seasonId)||legacy?.matchId!==matchId||legacy.gameId!==gameId||!game)throw missing();
    const [es,ss]=await Promise.all([db.doc('events/'+match.eventId),db.doc('seasons/'+match.seasonId)].map(ref=>tx.get(ref)));
    const roster=game.players;
    if(!Array.isArray(roster)||roster.length!==2||roster.some(p=>!id(p?.playerId))||
      new Set(roster.map(p=>p.playerId)).size!==2)throw missing();
    const playerDocs=await Promise.all(roster.map(p=>tx.get(db.doc('players/'+p.playerId))));
    const players=playerDocs.map(d=>d.data());
    if(match.opponentKind!=='HUMAN'&&!verifiedLegacyHumanRoster(match,game,legacy.playerMapping,players))throw missing();
    const base=legacyBinding(match,game,es.data(),ss.data(),legacy,sourceHash);
    const evidence=candidateEvidence(candidate,matchId,gameId,sourceHash,legacy,
      processor=>sha(processor)&&processor===env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION);
    const revision=db.collection('gameEvidence').doc(gameKey(matchId,gameId))
    .collection('evidenceEnrichmentSelections').doc(sourceHash).collection('selections').doc('R'+control.revision);
  const selected=(await tx.get(revision)).data();
  if(control.layer2 || selected){
    if(!selected || selected.selectedPackageId!==control.selectedPackageId ||
      selected.revision!==control.revision || selected.sourceHash!==sourceHash ||
      selected.matchId!==matchId || selected.gameId!==gameId || selected.record?.state!=='READY' ||
      selected.record.fingerprint!==sourceHash+':'+evidence.processorRevision)throw missing();
  }
  const claim=(await tx.get(db.doc(gameClaimPath(evidence.gameGuid)))).data();
    checkClaim(claim,matchId,gameId,sourceHash);
    const selection={version:VERSION,legacyBinding:base,candidateId,
      candidateDigest:bindingDigest(evidence)};
    return {current,selection,legacy,evidence,token:bindingDigest([admin.data(),link.data(),current,selection,claim??null,players])};
  };
  const start=await db.runTransaction(snapshot);
  const packageId=start.selection?bindingDigest(start.selection):null;
  if(start.current.selectedPackageId===packageId)return {changed:false,revision:start.current.revision};
  if(start.current.revision!==expectedRevision)throw stale();
  let coverage:unknown;
  if(start.evidence){
    const e=start.evidence;
    const old=start.legacy.statistics;
    const legacyGeneration=old.generation??(await bucket.file(old.path).getMetadata())[0].generation;
    if(!/^[1-9][0-9]*$/.test(String(legacyGeneration)))throw missing();
    const [original,previous,events,stats]=await Promise.all([readOriginalRecording(bucket,e.originalRecording),
      ...[{...old,generation:legacyGeneration},e.recordedEvents,e.statistics].map((artifact:Bag)=>readImmutable(bucket,artifact,48*1024*1024))]);
    const prior=decodeReplayStatistics(previous,start.legacy.statistics) as Bag;
    if(prior.source?.replaySha256!==sourceHash||original.length!==e.originalRecording.bytes)throw missing();
    const verified=await verifyEvents(events,e.recordedEvents,sourceHash,original.length);
    if(verified.footer.framing!=='complete'||verified.header.extraction.revision!==e.extractionRevision)throw missing();
    const decoded=decodeNativeDetailArtifact(stats,e.statistics as NativeDetailArtifact,{sourceHash,
      eventsSha256:e.recordedEvents.sha256,extractionRunId:e.extractionRevision});
    if(!same(decoded.matchFacts,e.matchFacts))throw missing();
    coverage=decoded.coverage;
  }
  return db.runTransaction(async(tx:any)=>{
    const fresh=await snapshot(tx);
    if(fresh.token!==start.token)throw stale();
    if(packageId){
      const ref=evidenceStore(gameRef,'supplements').doc(packageId),stored=await tx.get(ref);
      if(stored.exists&&!same(stored.data(),start.selection))throw stale();
      if(!stored.exists)tx.create(ref,start.selection);
    }
    const revision=expectedRevision+1;
    tx.set(controlRef,{revision,selectedPackageId:packageId,layer2:true});
    selectSupplement(tx,db,{matchId,gameId,sourceHash,revision,selectedPackageId:packageId,
      actor:actor.playerId},start.evidence,coverage,env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION);
    tx.create(gameRef.collection('evidenceEnrichmentAudit').doc(String(revision)),
      {revision,selectedPackageId:packageId,previousPackageId:start.current.selectedPackageId,actorPlayerId:actor.playerId});
    return {changed:true,revision};
  });
}

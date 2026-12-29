import {deriveAcceptedRecording} from '../../integration/hostedSourceDerivation.js';
import {publishEvidence} from '../../services/evidenceWriter.js';
import {readOriginalRecording,saveOriginalRecording} from '../../services/originalRecording.js';
import {readEvidence,replayRef} from '../../services/evidenceReader.js';
import {checkRecordingVersion,UnsupportedRecordingVersion} from '../../services/recordingVersion.js';
import {assertRecordingBattleOpen,attachRecordingOriginal,beginRecordingSubmission,claimRecordingSubmission,currentRecordingSubmission,ownRecordingSubmission,confirmedStarter,
  DEFERRED_RECORDING_INGRESS,holdRecordingVersion,failRecordingSubmission,readOwnedRecordingIngress,type RecordingActor,type RecordingFailureCode,type RecordedName,namesContradict,
  type RecordingIngressLease} from '../../services/recordingIngress.js';
import {publishNativePlayerRecording,readNativePlayerAuthority} from '../../services/nativePlayerRecording.js';
import {assertNativeValidationAllowed} from '../../engines/nativeRecordingIntegration.js';
import {assertNativePlayerUploadAllowed,exactNativeGame,NATIVE_PLAYER_UPLOAD,requiresNativeRecording} from '../../engines/nativePlayerUpload.js';
import {resolveRecordingResult} from "../../services/recordingResult.js";
import {fetchSteamProfile,refreshSteamProfile,knownReplayNames,normalizeReplayName} from "../../services/steamProfile.js";
import {assertMatchPlayOpened,matchPlayWindow} from "../../services/eventTiming.js";
import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { GoogleAuth } from "google-auth-library";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import {decodeRecordingReceiptEvent} from '../../services/recordingReceiptEvent.js';
import * as logger from "firebase-functions/logger";
import { getAuth } from "firebase-admin/auth";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { onRequest } from "firebase-functions/v2/https";
import { requireLeaguePlayer, leaguePlayerForVerifiedUid } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { collections } from "../../domain/collections.js";
import {callableOptions} from "../../config/runtime.js";
import type { GamePlayer } from "../../domain/types.js";
import {augmentSeasonShowcase} from "../../engines/seasonShowcaseProjection.js";
import {projectStatistics} from "../../engines/statisticsExperience.js";
import {statisticsMetadata} from "../../services/statisticsExperienceProjection.js";
import {encodeReplayStatistics, verifiedReplayArtifactSave} from "../../services/replayStatisticsStorage.js";
import {validateRecordingMatchFacts, currentOfficialGameOutcome} from "../../engines/recordingMatchFacts.js";
import {callNativeWorker,validateNativeRecording,nativeUploadDiagnosticTraceId,nativeUploadDiagnosticTimings} from "../../services/nativeRecordingValidation.js";
import {legacyProgressionScope} from '../../services/legacyProgressionEnrichment.js';
import {publicMapping} from '../../queries/querySupport.js';
import {performance} from 'node:perf_hooks';

const MAX_REPLAY_BYTES = 32 * 1024 * 1024;
const replayWorkerAuthToken = defineSecret("REPLAY_WORKER_AUTH_TOKEN");

interface UploadReplayInput {
  matchId: string;
  gameId: string;
  fileName: string;
  replayBase64: string;
  processingMode?: "AUTO" | "LEGACY" | "NATIVE_UPLOAD_V1" | "NATIVE_VALIDATION_V1";
  deferProcessing?: boolean;
}

interface ReplayBinding {
  sourceName?: string;
  sourceNameNormalized: string;
  playerId: string;
}

interface GameForReplayUpload {
  status?: string;
  canonicalResult?:unknown;activeResultDisputeId?:string;
  players?: GamePlayer[];
  replayParticipantBindings?: ReplayBinding[];
  replayStatisticsRevision?: number;
  activeReplayStatisticsId?: string | null;
  replay?: Record<string, unknown> | null;
  aiOpponent?:{opponentId:string;difficulty:string};
}

interface WorkerPlayer {
  replaySlot: number;
  sourceName: string;
}

interface WorkerResult {
  processorRevision?: string;
  sourceHash: string;
  sourceFileName: string;
  parserName: string;
  parserVersion: string;
  adapterSchemaVersion: string;
  canonicalSchemaVersion: string;
  extractionRunId: string;
  sourcePlayers: WorkerPlayer[];
  replayMeta?: Record<string, unknown>;
  warnings?: string[];
  statistics: Record<string, unknown> & {
    statisticsProjectionVersion?: string;
    statisticsSchemaVersion?: string;
    source?: { replaySha256?: string; canonicalManifestSha256?: string; extractionRunId?: string };
    matchFacts?: unknown;
  };
  canonicalBundleBase64: string;
  canonicalBundleSha256: string;
  canonicalBundleBytes: number;
}

function sha256(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new HttpsError("invalid-argument", field + " must be a string.");
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) {
    throw new HttpsError("invalid-argument", field + " must contain 1–" + maxLength + " characters.");
  }
  return trimmed;
}

function identifier(value:unknown,field:string):string {
  const id=requiredText(value,field,200);
  if(!/^[A-Za-z0-9_-]+$/.test(id))throw new HttpsError('invalid-argument','Invalid '+field+'.');
  return id;
}

function replayBytes(value: unknown): Buffer {
  if (typeof value !== "string" || !value || value.length > Math.ceil(MAX_REPLAY_BYTES * 4 / 3) + 16) {
    throw new HttpsError("invalid-argument", "Replay payload is missing or too large.");
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new HttpsError("invalid-argument", "Replay payload is not valid base64.");
  }
  const bytes = Buffer.from(value, "base64");
  if (!bytes.length || bytes.length > MAX_REPLAY_BYTES) {
    throw new HttpsError("invalid-argument", "Replay must contain 1 byte to 32 MiB.");
  }
  return bytes;
}

function workerUrl(): string {
  const value = process.env.REPLAY_WORKER_URL?.replace(/\/+$/, "");
  if (!value) throw new HttpsError("failed-precondition", "Replay worker is not configured.");
  const parsed = new URL(value);
  const loopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (!loopback && parsed.protocol !== "https:") {
    throw new HttpsError("failed-precondition", "Remote replay worker must use HTTPS.");
   }
  if (!process.env.FUNCTIONS_EMULATOR && loopback) {
    throw new HttpsError("failed-precondition", "Loopback replay worker is only allowed in the Functions emulator.");
  }
  if (!loopback && !process.env.REPLAY_WORKER_AUTH_TOKEN) {
    throw new HttpsError("failed-precondition", "Remote replay worker authentication is not configured.");
  }
  return value;
}

async function callWorker(fileName: string, replayBase64: string): Promise<WorkerResult> {
  const target = workerUrl();
  const headers: Record<string, string> = {"content-type": "application/json"};
  if (process.env.REPLAY_WORKER_AUTH_TOKEN) {
    headers.authorization = "Bearer " + process.env.REPLAY_WORKER_AUTH_TOKEN;
  }
  if (!process.env.FUNCTIONS_EMULATOR) {
    const client = await new GoogleAuth().getIdTokenClient(target);
    const token = await client.idTokenProvider.fetchIdToken(target);
    headers["X-Serverless-Authorization"] = `Bearer ${token}`;
  }
  const response = await fetch(target + "/process", {
    method: "POST",redirect:"error",
    headers,
    body: JSON.stringify({ fileName, replayBase64 }),
    signal:AbortSignal.timeout(240_000),
  });
  const text = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new HttpsError("internal", "Replay worker returned an invalid response.");
  }
  checkRecordingVersion(response.status,payload);
  if (!response.ok) {
    const message = (payload as {message?: unknown})?.message;
    throw new HttpsError(
      response.status >= 500 ? "internal" : "invalid-argument",
      typeof message === "string" ? message : "Replay worker rejected the recording.",
    );
  }
  return payload as WorkerResult;
}

function bucketName(): string {
  const configured = process.env.REPLAY_BUCKET?.trim();
  if (configured) return configured;
  const project = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (!project) throw new HttpsError("failed-precondition", "Replay evidence bucket is not configured.");
  return project + ".appspot.com";
}

async function verifiedSave(path: string, bytes: Buffer, expectedHash: string, contentType: string) {
  const file = getStorage().bucket(bucketName()).file(path);
  try {
    await verifiedReplayArtifactSave(file, bytes, expectedHash, contentType);
    return file.metadata?.generation ?? null;
  } catch (error) {
    if (error instanceof Error && error.message === "Replay evidence persistence verification failed.") {
      throw new HttpsError("internal", error.message);
    }
    throw error;
  }
}

// Native validation hashes complete authority documents. Finish profile writes
// before it captures that snapshot; mapping inside validation must be read-only.
async function refreshNativePlayerProfiles(game: GameForReplayUpload): Promise<void> {
  const bound = new Set((game.replayParticipantBindings ?? []).map(binding => binding.playerId));
  await Promise.all((game.players ?? []).filter(player => !bound.has(player.playerId)).map(async participant => {
    const snapshot = await db.collection(collections.players).doc(participant.playerId).get();
    const player = snapshot.data();
    if (!player?.steamId64) return;
    const profile = await fetchSteamProfile(player.steamId64);
    // Unchanged identities must retain their token so validation retries reuse
    // their existing candidate. Persist changes through the linked-ID checks.
    if (profile && (profile.steamPersonaName !== player.steamPersonaName || profile.avatarUrl !== player.avatarUrl)) {
      await refreshSteamProfile(player.steamId64);
    }
  }));
}

/** Travels with the error, so that nobody has to read its text. */
const failure=(recordingFailure:RecordingFailureCode)=>({recordingFailure});
/** The names of a recording that recognised nobody, for the Emperor's review. Beside the error and never in it, because an
 * error reaches the uploader. */
const unrecognised=new WeakMap<object,RecordedName[]>();
function unresolvedNames(players:WorkerPlayer[],message:string):HttpsError {
  const error=new HttpsError("failed-precondition",message,failure("NAMES_UNRESOLVED"));
  unrecognised.set(error,players.map(({replaySlot,sourceName})=>({replaySlot,sourceName})));
  return error;
}
function failureCode(error:unknown):RecordingFailureCode {
  const known=error instanceof HttpsError?(error.details as {recordingFailure?:RecordingFailureCode}|undefined)?.recordingFailure:undefined;
  return known??(error instanceof HttpsError&&error.code==='invalid-argument'?'INVALID_FILE':'PROCESSING_FAILED');
}

async function resolvePlayerMapping(
  game: GameForReplayUpload,
  workerPlayers: WorkerPlayer[],
  refreshProfiles = true,
): Promise<Array<{ replaySlot: number; sourceName: string; playerId: string }>> {
  const gamePlayerIds = (game.players ?? []).map((player) => player.playerId);
  if (gamePlayerIds.length < (game.aiOpponent ? 1 : 2)) {
    throw new HttpsError("failed-precondition", "Replay participant count does not match this Game.");
  }

  let playerDocs = await Promise.all(
    gamePlayerIds.map(async (playerId) => ({
      playerId,
      snapshot: await db.collection(collections.players).doc(playerId).get(),
    })),
  );
  const observed=new Set(workerPlayers.map(p=>normalizeReplayName(p.sourceName)));
  const needsRefresh=playerDocs.filter(({snapshot})=>snapshot.data()?.steamId64&&
    !knownReplayNames(snapshot.data()).some(name=>observed.has(name)));
  if(refreshProfiles && needsRefresh.length) {
    await Promise.all(needsRefresh.map(p=>refreshSteamProfile(p.snapshot.data()!.steamId64)));
    playerDocs=await Promise.all(gamePlayerIds.map(async playerId=>({playerId,snapshot:await db.collection(collections.players).doc(playerId).get()})));
  }
  const bySteamName = new Map<string, string[]>();
  for (const { playerId, snapshot } of playerDocs) {
    for(const normalized of knownReplayNames(snapshot.data())) {
      const list=bySteamName.get(normalized)??[];list.push(playerId);bySteamName.set(normalized,list);
    }
  }

  const used = new Set<string>();
  const expectedCount=game.aiOpponent?gamePlayerIds.length+1:gamePlayerIds.length;
  if(workerPlayers.length!==expectedCount)throw new HttpsError("failed-precondition","Recording roster does not match the approved Game.",failure("ROSTER_DIFFERS"));
  const candidatesForHuman=game.aiOpponent?workerPlayers.filter(source=>confirmedStarter(game.replayParticipantBindings,source.sourceName)||bySteamName.has(normalizeReplayName(source.sourceName))):workerPlayers;
  const mapping = candidatesForHuman
    .map((source) => {
      const normalized = normalizeReplayName(source.sourceName);
      const explicitPlayer = confirmedStarter(game.replayParticipantBindings,source.sourceName);
      const candidates = explicitPlayer ? [explicitPlayer] : (bySteamName.get(normalized) ?? []);
      if (candidates.length !== 1 || !gamePlayerIds.includes(candidates[0]) || used.has(candidates[0])) {
        // The name in the recording is not repeated: the uploader reads this.
        throw unresolvedNames(workerPlayers,"Replay identity cannot be bound uniquely to this Game.");
      }
      used.add(candidates[0]);
      return {
        replaySlot: source.replaySlot,
        sourceName: source.sourceName,
        playerId: candidates[0],
      };
    })
    .sort((left, right) => left.replaySlot - right.replaySlot);

  if (used.size !== gamePlayerIds.length) {
    throw unresolvedNames(workerPlayers,"Replay identity mapping does not cover every Game participant.");
  }
  return mapping;
}

const recordingRuntime={region:'europe-west1',timeoutSeconds:300,memory:'1GiB' as const,secrets:[replayWorkerAuthToken]};

async function readRecordingAuthority(matchId:string,gameId:string,actor:RecordingActor,localSourceHash:string){
  const matchRef=db.collection(collections.matches).doc(matchId);
  const gameRef=matchRef.collection('games').doc(gameId);
  const sourceRef=replayRef(gameRef,localSourceHash);
  const [matchSnapshot,gameSnapshot,existingSource]=await Promise.all([matchRef.get(),gameRef.get(),sourceRef.get()]);
  if(!matchSnapshot.exists||!gameSnapshot.exists)throw new HttpsError('not-found','The Battle or Game was not found.');
  const game=gameSnapshot.data() as GameForReplayUpload,match=matchSnapshot.data()!;
  if(!(game.players??[]).some(player=>player.playerId===actor.playerId)&&actor.role!=='ADMIN')
    throw new HttpsError('permission-denied','Only a Game participant or administrator may upload its replay.');
  if(game.canonicalResult&&game.activeReplayStatisticsId!==localSourceHash&&!(actor.role==='ADMIN'&&game.activeResultDisputeId))
    throw new HttpsError('failed-precondition','Open a correction dispute before the Emperor replaces an accepted recording.');
  assertRecordingBattleOpen(match,game);
  const event=match.scoringSnapshot?.rules?.act==='WARMUP'&&!(match.playOpensAt instanceof Timestamp)&&match.eventId
    ?(await db.collection(collections.events).doc(match.eventId).get()).data():undefined;
  const window=matchPlayWindow(match,event);
  assertMatchPlayOpened({playOpensAt:window.opensAt});
  if(existingSource.exists && game.activeReplayStatisticsId===localSourceHash){
    const checked=await readEvidence(gameRef,localSourceHash);
    if(!checked.source)throw new HttpsError('failed-precondition','Recording evidence is pending verification.');
    return {match,game,window,existingSource:checked.snapshot,matchSnapshot,gameRef,sourceRef};
  }
  return {match,game,window,existingSource,matchSnapshot,gameRef,sourceRef};
}

const decompress=promisify(gunzip);

async function decodeReplayGzip(body:Buffer):Promise<Buffer>{
  if(body?.length && body.length<=MAX_REPLAY_BYTES){
    try {
      const bytes=await decompress(body,{maxOutputLength:MAX_REPLAY_BYTES});
      if(bytes.length)return bytes;
    } catch { /* Invalid stream, checksum or output limit. */ }
  }
  throw new HttpsError('invalid-argument','Expected a gzip recording containing 1 byte to 32 MiB.');
}

// Only the deferred player route. No processing switches or identity in client metadata.
// application/gzip keeps the HTTP framework from inflating Content-Encoding before our bound.
export const uploadReplayGzip=onRequest({...recordingRuntime,cors:true,concurrency:4},async (req,res)=>{
  const handlerStarted=performance.now(),receivedAt=Date.now();
  try {
    if(req.method!=='POST'||req.get('content-type')!=='application/gzip'||req.get('content-encoding'))
      throw new HttpsError('invalid-argument','Expected a gzip POST.');
    const token=/^Bearer ([^ ]+)$/i.exec(req.get('authorization')??'')?.[1];
    const verified=token && await getAuth().verifyIdToken(token).catch(()=>null);
    if(!verified)throw new HttpsError('unauthenticated','Authentication is required.');
    const actor=await leaguePlayerForVerifiedUid(verified.uid);
    if(process.env.AOF_NATIVE_PLAYER_UPLOAD!=='recorded-events-v1')
      throw new HttpsError('failed-precondition','Recording processing is unavailable for this Battle. Keep the recording and ask the Emperor to check recording service readiness.');
    let fileName:string;
    try { fileName=decodeURIComponent(req.get('x-replay-name')??''); }
    catch { throw new HttpsError('invalid-argument','Invalid recording name.'); }
    const result=await receiveReplay(actor,{
      matchId:req.get('x-match-id')??'',gameId:req.get('x-game-id')??'',fileName,
      processingMode:'AUTO',deferProcessing:true
    },()=>decodeReplayGzip(req.rawBody),handlerStarted,receivedAt);
    res.json({result});
  } catch(error) {
    if(!(error instanceof HttpsError)){
      // SDK errors can carry HTTP request options. Keep only the class, code and stack frames.
      const code=(error as {code?:unknown}|null)?.code;
      logger.error('Unhandled uploadReplayGzip error',{
        name:error instanceof Error?error.name:typeof error,
        code:typeof code==='number'||typeof code==='string'&&/^[a-z0-9_-]{1,48}$/i.test(code)?code:null,
        frames:error instanceof Error?error.stack?.split('\n').filter(line=>line.startsWith('    at ')).slice(0,10):[],
      });
    }
    const failure=error instanceof HttpsError?error:new HttpsError('internal','The recording could not be received. Check the Battle, then send the same file again.');
    res.status(failure.httpErrorCode.status).json({error:failure.toJSON()});
  }
});

export const uploadReplay=onCall<UploadReplayInput>(recordingRuntime,async request=>{
  const handlerStarted=performance.now(),receivedAt=Date.now();
  return receiveReplay(await requireLeaguePlayer(request),request.data,
    ()=>replayBytes(request.data.replayBase64),handlerStarted,receivedAt);
});

async function receiveReplay(actor:RecordingActor,data:Omit<UploadReplayInput,'replayBase64'>,
  decode:()=>Buffer|Promise<Buffer>,handlerStarted:number,receivedAt:number){
  const authenticatedAt=performance.now();
  const {processingMode,deferProcessing}=data;
  if(processingMode!==undefined&&!['AUTO','LEGACY','NATIVE_UPLOAD_V1','NATIVE_VALIDATION_V1'].includes(processingMode))
    throw new HttpsError('invalid-argument','Unknown recording processing mode.');
  if(deferProcessing!==undefined&&typeof deferProcessing!=='boolean')
    throw new HttpsError('invalid-argument','Invalid recording receipt request.');
  const matchId=identifier(data.matchId,'matchId'),gameId=identifier(data.gameId,'gameId');
  const fileName=requiredText(data.fileName,'fileName',255);
  if(!/\.(aoe2record|mgz)$/i.test(fileName))throw new HttpsError('invalid-argument','Choose an .aoe2record recording.');
  const bytes=await decode(),decodedAt=performance.now(),sourceHash=sha256(bytes);
  const preflight=await readRecordingAuthority(matchId,gameId,actor,sourceHash);
  const {match,game,existingSource}=preflight;
  if(processingMode==='NATIVE_VALIDATION_V1'){
    assertNativeValidationAllowed(process.env,actor.role,matchId,gameId);
    const retained=existingSource.data();
    const enriching=retained?.state==='READY'&&retained.nativePublicationVersion===undefined&&
      game.activeReplayStatisticsId===sourceHash&&legacyProgressionScope(process.env,matchId,gameId,sourceHash);
    if(!enriching)await refreshNativePlayerProfiles(game);
    return validateNativeRecording({db,bucket:getStorage().bucket(bucketName()),matchId,gameId,fileName,bytes,actor,receivedAt,
      worker:()=>callNativeWorker(workerUrl(),fileName,bytes.toString('base64')),
      resolveMapping:(game,players)=>enriching?Promise.resolve(retained.playerMapping):resolvePlayerMapping(game,players,false)});
  }
  const requiredNative=requiresNativeRecording(match,game);
  const exact=exactNativeGame(process.env,matchId,gameId);
  const isRetainedLegacy=existingSource.data()?.state==='READY'&&existingSource.data()?.ordinaryUploadVersion!==NATIVE_PLAYER_UPLOAD;
  const ordinaryNative=!isRetainedLegacy&&(requiredNative||processingMode==='NATIVE_UPLOAD_V1'||
    processingMode==='AUTO'&&process.env.AOF_NATIVE_PLAYER_UPLOAD==='recorded-events-v1'&&exact&&
    /\.aoe2record$/i.test(fileName)&&!game.aiOpponent&&match.opponentKind!=='AI');
  if(ordinaryNative){
    if(!/\.aoe2record$/i.test(fileName))throw new HttpsError('invalid-argument','This Battle requires an AoE2 DE .aoe2record file.');
    assertNativePlayerUploadAllowed(process.env,matchId,gameId,requiredNative);
  }
  if(existingSource.data()?.state!=='READY')workerUrl();
  const mode=ordinaryNative?'NATIVE_UPLOAD_V1':'LEGACY';
  const defer=deferProcessing===true||requiredNative&&!exact&&!isRetainedLegacy;
  const job=await beginRecordingSubmission(db,{matchId,gameId,actor,fileName,sourceHash,receivedAt,mode,deferred:defer,preflight});
  if(!job.lease)return job.receipt;
  const retainOriginal=()=>saveOriginalRecording(getStorage().bucket(bucketName()),
        ordinaryNative?'native-replay-evidence/'+matchId+'/'+gameId+'/'+sourceHash+'/source.aoe2record':
          'replay-evidence/'+matchId+'/'+gameId+'/'+sourceHash+'/original-recording',bytes);
  try {
    if(defer)return await attachRecordingOriginal(db,job.lease,actor,await retainOriginal());
    const result=await processRecording({matchId,gameId,actor,fileName,bytes,sourceHash,receivedAt,mode,lease:job.lease,
      timings:{handlerStarted,authenticatedAt,decodedAt}});
    return {...result,playerMapping:publicMapping(result.playerMapping)};
  } catch(error) {
    if(error instanceof UnsupportedRecordingVersion){
      try{
        const held=await holdRecordingVersion(db,job.lease,await retainOriginal(),error.settings);
        if(held)return held;
      }catch(storageError){error=storageError;}
    }
    await failRecordingSubmission(db,job.lease,recordingErrorMessage(error),false,failureCode(error),unrecognised.get(error as object));
    throw error;
  }
}

function recordingErrorMessage(error:unknown):string {
  if(error instanceof HttpsError){
    if(failureCode(error)==='NAMES_UNRESOLVED')
      return 'The players in the recording need the Emperor’s help. Ask the Emperor to verify the recording names, then the recording is read again.';
    if(error.code==='failed-precondition'||error.code==='permission-denied'||error.code==='invalid-argument')
      return error.message;
  }
  return 'The recording could not be processed. Keep the original file and try again.';
}

/** The newest upload of a Battle; or, with the Game and the SHA-256 of a file, one's own upload of exactly that file. */
export const getRecordingUpload=onCall<{matchId:string;gameId?:string;sourceHash?:string}>(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request),{gameId,sourceHash}=request.data,matchId=identifier(request.data.matchId,'matchId');
  if(gameId===undefined&&sourceHash===undefined)return currentRecordingSubmission(db,matchId,actor);
  if(typeof sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(sourceHash))throw new HttpsError('invalid-argument','Name the Game and the SHA-256 of the file.');
  return ownRecordingSubmission(db,matchId,identifier(gameId,'gameId'),sourceHash,actor);
});
export const cancelRecordingUpload=onCall<{matchId:string;uploadId:string}>(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  return currentRecordingSubmission(db,identifier(request.data.matchId,'matchId'),actor,identifier(request.data.uploadId,'uploadId'));
});

const recordingUploadTrigger=onDocumentUpdated({...recordingRuntime,retry:true,
  document:'matches/{matchId}/games/{gameId}/recordingIngress/{uploadId}'},async event=>{
  const after=event.data?.after;
  const receipt=after?.data();
  // Only process a persisted receipt with an attached original. The transaction
  // checks the current pointer and lease, including on duplicate delivery.
  if(!after||receipt?.modelVersion!==DEFERRED_RECORDING_INGRESS||receipt.state!=='RECEIVED')return;
  const result=await processReceivedRecording(after.ref);
  // The receipt is READY and the result resolved. This only saves the first profile read the work.
  if(result?.success)await deriveAcceptedRecording({db,bucket:getStorage().bucket(bucketName()),env:process.env,
    actor:receipt.actor,matchId:receipt.matchId,gameId:receipt.gameId});
  return result;
});

// Keep the SDK discovery and emulator metadata while normalizing the managed
// CloudEvent before the SDK constructs Firestore snapshots.
export const processRecordingUpload=Object.assign(
  (event:Parameters<typeof recordingUploadTrigger>[0])=>recordingUploadTrigger(decodeRecordingReceiptEvent(event)),
  recordingUploadTrigger,
);

export async function processReceivedRecording(ref:FirebaseFirestore.DocumentReference){
  const claim=await claimRecordingSubmission(db,ref);
  if(!claim)return;
  const {record,lease}=claim;
  const {matchId,gameId,actor,fileName,sourceHash,mode}=record;
  try {
    const bytes=await readOriginalRecording(getStorage().bucket(bucketName()),record.original!);
    if(sha256(bytes)!==sourceHash)throw new HttpsError('data-loss','The stored original does not match the recording receipt.');
    return await processRecording({matchId,gameId,actor,fileName,bytes,sourceHash,mode,lease,receivedAt:record.receivedAt.toMillis()});
  } catch(error) {
    if(error instanceof UnsupportedRecordingVersion){
      await holdRecordingVersion(db,lease,undefined,error.settings);
      return;
    }
    const retry=record.attempts<3&&(!(error instanceof HttpsError)||
      ['aborted','deadline-exceeded','internal','unavailable','resource-exhausted'].includes(error.code));
    const owned=await failRecordingSubmission(db,lease,recordingErrorMessage(error),retry,failureCode(error),unrecognised.get(error as object));
    if(retry&&owned)throw error;
  }
}

async function processRecording(parameters:{
  matchId:string;gameId:string;actor:RecordingActor;fileName:string;bytes:Buffer;sourceHash:string;receivedAt:number;
  mode:'NATIVE_UPLOAD_V1'|'LEGACY';lease:RecordingIngressLease;
  timings?:{handlerStarted:number;authenticatedAt:number;decodedAt:number};
}){
    const {matchId,gameId,actor,fileName,bytes,sourceHash:localSourceHash,receivedAt,mode,lease:ingress}=parameters;
    const handlerStarted=parameters.timings?.handlerStarted??performance.now();
    const authenticatedAt=parameters.timings?.authenticatedAt??handlerStarted;
    const decodedAt=parameters.timings?.decodedAt??authenticatedAt;
    const replayBase64=bytes.toString('base64');
    const tracing=process.env.AOF_REPLAY_UPLOAD_PERF_TRACE==='1',traceStart=Date.now();
    const trace:Record<string,number>={};
    await db.runTransaction(tx=>readOwnedRecordingIngress(db,tx,matchId,gameId,actor,ingress));
    const {match,game,window,existingSource,matchSnapshot,gameRef,sourceRef}=await readRecordingAuthority(matchId,gameId,actor,localSourceHash);
    const ordinaryNative=mode==='NATIVE_UPLOAD_V1';
    if(!ordinaryNative&&requiresNativeRecording(match,game)&&existingSource.data()?.state!=='READY')
      throw new HttpsError('failed-precondition','This Battle requires native recording processing.');
    if(ordinaryNative&&!(existingSource.data()?.state==="READY"&&existingSource.data()?.ordinaryUploadVersion!==NATIVE_PLAYER_UPLOAD)){
      const processorRevision=assertNativePlayerUploadAllowed(process.env,matchId,gameId,requiresNativeRecording(match,game));
      const diagnosticTraceId=nativeUploadDiagnosticTraceId(process.env);
      const nativeTimings:Record<string,number>|undefined=diagnosticTraceId?{
        nativeHandlerAuthenticationMs:authenticatedAt-handlerStarted,
        nativeHandlerInputValidationAndDecodeMs:decodedAt-authenticatedAt,
        nativeInitialAuthorityAndSelectionMs:performance.now()-decodedAt,
      }:undefined;
      const input={db,bucket:getStorage().bucket(bucketName()),matchId,gameId,sourceHash:localSourceHash,actor,env:process.env,performanceTimings:nativeTimings,ingress,receivedAt};
      let candidateId:string|undefined;
      let workerInvoked=false,status='FAILED',failureCode:string|undefined,validationTimings:unknown;
      try{
      // The same file is read again when it does not count now, or when the Emperor has since assigned its names to other
      // starters. An accepted result is never read again here.
      const earlier=existingSource.data();
      const readAgain=earlier?.ordinaryUploadVersion===NATIVE_PLAYER_UPLOAD&&!game.canonicalResult&&
        (game.activeReplayStatisticsId!==localSourceHash||namesContradict(game.replayParticipantBindings,earlier.playerMapping));
      if(!existingSource.exists||readAgain){
        const authority=await readNativePlayerAuthority({db,matchId,gameId,actor,sourceHash:localSourceHash});
        await refreshNativePlayerProfiles(authority.game);
        const started=performance.now();
        const candidate=await validateNativeRecording({db,bucket:input.bucket,matchId,gameId,fileName,bytes,actor,receivedAt,
          ordinary:true,ingressLeaseExpiresAt:ingress.expiresAt,
          worker:()=>{workerInvoked=true;return callNativeWorker(workerUrl(),fileName,replayBase64,
            diagnosticTraceId?{diagnosticTraceId}:{});},
          resolveMapping:(game,players)=>resolvePlayerMapping(game,players,false)});
        if(nativeTimings){
          nativeTimings.nativeValidationTotalMs=performance.now()-started;
          if(typeof candidate.timings?.validationPublicationMs==='number')
            nativeTimings.nativeValidationPublicationMs=candidate.timings.validationPublicationMs;
        }
        validationTimings=candidate.timings;
        candidateId=candidate.candidateId;
      }
      const result=await publishNativePlayerRecording({...input,candidateId});
      status='READY';
      return diagnosticTraceId?{...result,diagnosticTraceId}:result;
      }catch(error){
        failureCode=error instanceof HttpsError?error.code:'internal';
        const details=error instanceof HttpsError?error.details as Record<string,unknown>|undefined:undefined;
        if(diagnosticTraceId&&error instanceof HttpsError&&(details===undefined||details.recordingFailure))
{
          const traced=new HttpsError(error.code,error.message,{...details,diagnosticTraceId}),names=unrecognised.get(error);
          if(names)unrecognised.set(traced,names);
          throw traced;
        }
        throw error;
      }finally{
        if(diagnosticTraceId&&nativeTimings){
          nativeTimings.nativeHandlerTotalMs=performance.now()-handlerStarted;
          // Diagnostic logging must never change publication or error behavior.
          try{console.info(JSON.stringify({event:'AOF_REPLAY_UPLOAD_NATIVE_PERFORMANCE_V1',diagnosticTraceId,status,
            ...(failureCode?{failureCode}:{}),workerInvoked,route:'/process-native-v1',configuredProcessorRevision:processorRevision,
            timings:nativeUploadDiagnosticTimings(nativeTimings),validationTimings:nativeUploadDiagnosticTimings(validationTimings)}));}catch{}
        }
      }
    }
    if (existingSource.exists && existingSource.data()?.state === "READY") {
      await db.runTransaction(async tx=>{
        await readOwnedRecordingIngress(db,tx,matchId,gameId,actor,ingress);
        const {snapshot:latest}=await readEvidence(gameRef,localSourceHash,tx);
        if(latest.data()?.state!=='READY')throw new HttpsError('aborted','The earlier recording changed.');
        tx.update(ingress.ref,{state:'READY',finishedAt:Timestamp.now()});
      });
      const resolution=game.activeReplayStatisticsId===localSourceHash?await resolveRecordingResult(matchId,gameId):null;
      return {
        success: true,
        alreadyProcessed: true,
        outcomeResolution:resolution,
        matchId,
        gameId,
        statisticsId: localSourceHash,
        sourceHash: localSourceHash,
        playerMapping: existingSource.data()?.playerMapping ?? [],
        resultQualification: existingSource.data()?.resultQualification ?? "UNRESOLVED",
      };
    }

    const workerStarted = Date.now();
    const worker = await callWorker(fileName,replayBase64);
    if (tracing) trace.workerHttpRoundTripMs = Date.now() - workerStarted;
    if (!/^[0-9a-f]{64}$/.test(worker.sourceHash) || worker.sourceHash !== localSourceHash) {
      throw new HttpsError("internal", "Replay worker source hash did not match the uploaded recording.");
    }
    if (worker.statistics?.source?.replaySha256 !== localSourceHash) {
      throw new HttpsError("internal", "Statistics provenance does not match the uploaded recording.");
    }

    const artifactStarted = Date.now();
    const bundleBytes = Buffer.from(worker.canonicalBundleBase64, "base64");
    if (bundleBytes.length !== worker.canonicalBundleBytes || sha256(bundleBytes) !== worker.canonicalBundleSha256) {
      throw new HttpsError("internal", "Canonical evidence bundle failed integrity verification.");
    }

    let recordingMatchFacts: Record<string, unknown>;
    try {
      recordingMatchFacts = validateRecordingMatchFacts(worker.statistics.matchFacts, {
        replaySha256: localSourceHash,
        canonicalManifestSha256: worker.statistics.source?.canonicalManifestSha256,
        extractionRunId: worker.extractionRunId,
      }, worker.sourcePlayers.map(player => player.replaySlot));
    } catch (error) {
      throw new HttpsError("internal", error instanceof Error ? error.message : "Recording match facts failed validation.");
    }
    const playerMapping = await resolvePlayerMapping(game, worker.sourcePlayers);
    const opponentMapping=game.aiOpponent?worker.sourcePlayers.filter(p=>!playerMapping.some(m=>m.replaySlot===p.replaySlot)).map(p=>({replaySlot:p.replaySlot,sourceName:p.sourceName,opponentId:game.aiOpponent!.opponentId,qualification:"ADMIN_REVIEW_REQUIRED"})):[];
    if(game.aiOpponent&&opponentMapping.length!==1)throw new HttpsError("failed-precondition","AI opponent mapping is ambiguous.");
    const statisticsArtifact = encodeReplayStatistics(worker.statistics);
    const prefix = "replay-evidence/" + matchId + "/" + gameId + "/" + localSourceHash;
    const canonicalPath = prefix + "/canonical-bundle.zip";
    const statisticsPath = prefix + "/statistics.json.gz";

    if (tracing) trace.mappingAndArtifactPreparationMs = Date.now() - artifactStarted;
    const canonicalSaveStarted = Date.now();
    await verifiedSave(canonicalPath, bundleBytes, worker.canonicalBundleSha256, "application/zip");
    if (tracing) trace.canonicalSaveAndVerifyMs = Date.now() - canonicalSaveStarted;
    const statisticsSaveStarted = Date.now();
    const generation = await verifiedSave(statisticsPath, statisticsArtifact.bytes, statisticsArtifact.metadata.sha256, "application/gzip");
    if (tracing) trace.statisticsSaveAndVerifyMs = Date.now() - statisticsSaveStarted;

    const publicationStarted = Date.now();
    const transactionResult = await db.runTransaction(async (transaction) => {
      const {original} = await readOwnedRecordingIngress(db,transaction,matchId,gameId,actor,ingress);
      const [freshGameSnapshot, freshSourceSnapshot] = await Promise.all([
        transaction.get(gameRef),
        transaction.get(sourceRef),
      ]);
      if (!freshGameSnapshot.exists) throw new HttpsError("not-found", "Game no longer exists.");
      const freshGame = freshGameSnapshot.data() as GameForReplayUpload;
      const stillParticipant = (freshGame.players ?? []).some((player) => player.playerId === actor.playerId);
      if (!stillParticipant && actor.role !== "ADMIN") {
        throw new HttpsError("permission-denied", "You are no longer a participant in this Game.");
      }
      if (freshSourceSnapshot.exists && freshSourceSnapshot.data()?.state === "READY") {
        transaction.update(ingress.ref,{state:"READY",finishedAt:Timestamp.now()});
        return {
          alreadyProcessed: true,
          revision: Number(freshGame.replayStatisticsRevision ?? 1),
        };
      }

      if(freshGame.canonicalResult&&freshGame.activeReplayStatisticsId!==localSourceHash&&!(actor.role==='ADMIN'&&freshGame.activeResultDisputeId))throw new HttpsError("failed-precondition","The result was accepted during analysis. Open a correction dispute before replacing it.");
      const revision = Number(freshGame.replayStatisticsRevision ?? 0) + 1;
      const now = Timestamp.now();
      const metadata=statisticsMetadata(matchId,gameId,matchSnapshot.data(),{...freshGame,replayStatisticsRevision:revision},{sourceHash:localSourceHash,playerMapping,opponentMapping});
      const experience=augmentSeasonShowcase(worker.statistics,projectStatistics(worker.statistics,metadata),metadata);
      const source = {
        experience,
        state: "READY",
        matchId,
        gameId,
        sourceHash: localSourceHash,
        sourceFileName: fileName,
        sourceBytes: bytes.length,
        replayMeta: worker.replayMeta ?? {},
        matchFacts: recordingMatchFacts,
        officialOutcomeAtIngestion: {
          ...currentOfficialGameOutcome(freshGame, matchSnapshot.data()),
          historicalSnapshotOnly: true,
        },
        playerMapping,opponentMapping,
        timingQualification:match.timingPolicy&&window.closesAt&&receivedAt>=window.closesAt.toMillis()?"ADMIN_REVIEW_REQUIRED":"WITHIN_UPLOAD_WINDOW",
        parser: {
          name: worker.parserName,
          version: worker.parserVersion,
          adapterSchemaVersion: worker.adapterSchemaVersion,
        },
        canonical: {
          schemaVersion: worker.canonicalSchemaVersion,
          extractionRunId: worker.extractionRunId,
          bundlePath: canonicalPath,
          bundleSha256: worker.canonicalBundleSha256,
          bundleBytes: worker.canonicalBundleBytes,
        },
        statistics: {
          path: statisticsPath,
          ...statisticsArtifact.metadata,
          schemaVersion: worker.statistics.statisticsSchemaVersion ?? null,
          projectionVersion: worker.statistics.statisticsProjectionVersion ?? null,
        },
        warnings: worker.warnings ?? [],
        resultQualification: "UNRESOLVED",
        uploadedBy: actor.playerId,
        uploadedAt: now,
        replayStatisticsRevision: revision,
      };
      const payload={...source,layer2Revision:revision,originalRecording:original,
        processorRevision:worker.processorRevision??null,statistics:{...source.statistics,generation}};
      transaction.create(sourceRef,payload);
      publishEvidence(transaction,db,payload,worker.statistics.coverage,process.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION);

      transaction.update(ingress.ref,{state:"READY",finishedAt:now});
      transaction.update(gameRef, {
        activeReplayStatisticsId: localSourceHash,
        replayStatisticsState: "READY",
        replayStatisticsRevision: revision,
        replayStatisticsUpdatedAt: now,
        replay: {
          ...(freshGame.replay ?? {}),
          status: "PARSED",
          sourceHash: localSourceHash,
          statisticsId: localSourceHash,
          statisticsState: "READY",
        },
        updatedAt: now,
      });
      return { alreadyProcessed: false, revision };
    });

    if (tracing) trace.readyPublicationTransactionMs = Date.now() - publicationStarted;
    // If resolution fails, evidence remains saved and the retryable resolver trigger
    // can recover. The caller sees the problem instead of an invented result.
    const resolutionStarted = Date.now();
    const resolution=await resolveRecordingResult(matchId,gameId);
    if (tracing) {
      trace.resultResolutionMs = Date.now() - resolutionStarted;
      trace.serverReceivedToResolutionMs = Date.now() - traceStart;
      // Intentionally no user IDs, game IDs, replay names, source hashes or stats.
      console.info(JSON.stringify({
        event: "AOF_UPLOAD_SERVER_PERFORMANCE_V1",
        phase: "complete",
        timings: trace,
        sourceBytes: bytes.length,
      }));
    }
    return {
      success: true,
      alreadyProcessed: transactionResult.alreadyProcessed,
      matchId,
      gameId,
      statisticsId: localSourceHash,
      sourceHash: localSourceHash,
      replayStatisticsRevision: transactionResult.revision,
      outcomeResolution:resolution,
      playerMapping,
      resultQualification: "UNRESOLVED",
    };
}

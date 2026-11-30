import {assertRecordingBattleOpen,reserveLegacyRecordingIngress,readOwnedRecordingIngress} from '../../services/recordingIngress.js';
import {publishNativePlayerRecording,readNativePlayerAuthority} from '../../services/nativePlayerRecording.js';
import {assertNativeValidationAllowed} from '../../engines/nativeRecordingIntegration.js';
import {assertNativePlayerUploadAllowed,NATIVE_PLAYER_UPLOAD} from '../../engines/nativePlayerUpload.js';
import {resolveRecordingResult} from "../../services/recordingResult.js";
import {fetchSteamProfile,refreshSteamProfile} from "../../services/steamProfile.js";
import {assertMatchPlayOpened,matchPlayWindow} from "../../services/eventTiming.js";
import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { GoogleAuth } from "google-auth-library";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { collections } from "../../domain/collections.js";
import type { GamePlayer } from "../../domain/types.js";
import {augmentSeasonShowcase} from "../../engines/seasonShowcaseProjection.js";
import {projectStatistics} from "../../engines/statisticsExperience.js";
import {statisticsMetadata} from "../../services/statisticsExperienceProjection.js";
import {encodeReplayStatistics, verifiedReplayArtifactSave} from "../../services/replayStatisticsStorage.js";
import {validateRecordingMatchFacts, currentOfficialGameOutcome} from "../../engines/recordingMatchFacts.js";
import {callNativeWorker,validateNativeRecording,nativeUploadDiagnosticTraceId,nativeUploadDiagnosticTimings} from "../../services/nativeRecordingValidation.js";
import {performance} from 'node:perf_hooks';

const MAX_REPLAY_BYTES = 32 * 1024 * 1024;
const replayWorkerAuthToken = defineSecret("REPLAY_WORKER_AUTH_TOKEN");

interface UploadReplayInput {
  matchId: string;
  gameId: string;
  fileName: string;
  replayBase64: string;
  processingMode?: "AUTO" | "LEGACY" | "NATIVE_UPLOAD_V1" | "NATIVE_VALIDATION_V1";
}

interface ReplayBinding {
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

function normalizeName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

function requiredText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new HttpsError("invalid-argument", field + " must be a string.");
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) {
    throw new HttpsError("invalid-argument", field + " must contain 1–" + maxLength + " characters.");
  }
  return trimmed;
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
    method: "POST",
    headers,
    body: JSON.stringify({ fileName, replayBase64 }),
  });
  const text = await response.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new HttpsError("internal", "Replay worker returned an invalid response.");
  }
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

async function verifiedSave(path: string, bytes: Buffer, expectedHash: string, contentType: string): Promise<void> {
  const file = getStorage().bucket(bucketName()).file(path);
  try {
    await verifiedReplayArtifactSave(file, bytes, expectedHash, contentType);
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

async function resolvePlayerMapping(
  game: GameForReplayUpload,
  workerPlayers: WorkerPlayer[],
  refreshProfiles = true,
): Promise<Array<{ replaySlot: number; sourceName: string; playerId: string }>> {
  const gamePlayerIds = (game.players ?? []).map((player) => player.playerId);
  if (gamePlayerIds.length < (game.aiOpponent ? 1 : 2)) {
    throw new HttpsError("failed-precondition", "Replay participant count does not match this Game.");
  }

  const explicit = new Map(
    (game.replayParticipantBindings ?? []).map((binding) => [binding.sourceNameNormalized, binding.playerId]),
  );
  let playerDocs = await Promise.all(
    gamePlayerIds.map(async (playerId) => ({
      playerId,
      snapshot: await db.collection(collections.players).doc(playerId).get(),
    })),
  );
  const observed=new Set(workerPlayers.map(p=>normalizeName(p.sourceName)));
  const needsRefresh=playerDocs.filter(({snapshot})=>snapshot.data()?.steamId64&&
    ![snapshot.data()?.steamPersonaName,...(snapshot.data()?.steamNameHistory??[])].some(name=>typeof name==='string'&&observed.has(normalizeName(name))));
  if(refreshProfiles && needsRefresh.length) {
    await Promise.all(needsRefresh.map(p=>refreshSteamProfile(p.snapshot.data()!.steamId64)));
    playerDocs=await Promise.all(gamePlayerIds.map(async playerId=>({playerId,snapshot:await db.collection(collections.players).doc(playerId).get()})));
  }
  const bySteamName = new Map<string, string[]>();
  for (const { playerId, snapshot } of playerDocs) {
    const player=snapshot.data();
    const names=player?.steamPersonaName ? [player.steamPersonaName,...(player.steamNameHistory??[])] : player?.steamIdentityVersion ? [] : [player?.steamName];
    for(const normalized of new Set(names.filter((name:any)=>typeof name==='string'&&name.trim()).map((name:string)=>normalizeName(name)))) {
      const list=bySteamName.get(normalized)??[];list.push(playerId);bySteamName.set(normalized,list);
    }
  }

  const used = new Set<string>();
  const expectedCount=game.aiOpponent?gamePlayerIds.length+1:gamePlayerIds.length;
  if(workerPlayers.length!==expectedCount)throw new HttpsError("failed-precondition","Recording roster does not match the approved Game.");
  const candidatesForHuman=game.aiOpponent?workerPlayers.filter(source=>explicit.has(normalizeName(source.sourceName))||bySteamName.has(normalizeName(source.sourceName))):workerPlayers;
  const mapping = candidatesForHuman
    .map((source) => {
      const normalized = normalizeName(source.sourceName);
      const explicitPlayer = explicit.get(normalized);
      const candidates = explicitPlayer ? [explicitPlayer] : (bySteamName.get(normalized) ?? []);
      if (candidates.length !== 1 || !gamePlayerIds.includes(candidates[0]) || used.has(candidates[0])) {
        throw new HttpsError(
          "failed-precondition",
          "Replay identity '" + source.sourceName + "' cannot be bound uniquely to this Game.",
        );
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
    throw new HttpsError("failed-precondition", "Replay identity mapping does not cover every Game participant.");
  }
  return mapping;
}

export const uploadReplay = onCall<UploadReplayInput>(
  {
    region: "europe-west1",
    timeoutSeconds: 300,
    memory: "1GiB",
    secrets: [replayWorkerAuthToken],
  },
  async (request) => {
    const handlerStarted=performance.now();
    const receivedAt=Date.now();
    const actor = await requireLeaguePlayer(request);
    const authenticatedAt=performance.now();
    if(request.data.processingMode!==undefined&&!['AUTO','LEGACY','NATIVE_UPLOAD_V1','NATIVE_VALIDATION_V1'].includes(request.data.processingMode))
      throw new HttpsError('invalid-argument','Unknown recording processing mode.');
    const matchId = requiredText(request.data.matchId, "matchId", 200);
    const gameId = requiredText(request.data.gameId, "gameId", 200);
    const fileName = requiredText(request.data.fileName, "fileName", 255);
    if (!/\.(aoe2record|mgz)$/i.test(fileName)) {
      throw new HttpsError("invalid-argument", "Choose an .aoe2record recording.");
    }
    const bytes = replayBytes(request.data.replayBase64);
    const decodedAt=performance.now();
    // The upload payload has already reached Functions at this point. A worker
    // trace can be correlated by request timing without logging replay/user data.
    const tracing = process.env.AOF_REPLAY_UPLOAD_PERF_TRACE === "1";
    const traceStart = Date.now();
    const trace: Record<string, number> = {};
    const localSourceHash = sha256(bytes);

    const matchRef = db.collection(collections.matches).doc(matchId);
    const gameRef = matchRef.collection("games").doc(gameId);
    const sourceRef = gameRef.collection("replaySources").doc(localSourceHash);
    const authorityReadStarted = Date.now();
    const [matchSnapshot, gameSnapshot, existingSource] = await Promise.all([
      matchRef.get(),
      gameRef.get(),
      sourceRef.get(),
    ]);
    if (tracing) trace.authorityReadMs = Date.now() - authorityReadStarted;
    if (!matchSnapshot.exists) throw new HttpsError("not-found", "Match not found.");
    if (!gameSnapshot.exists) throw new HttpsError("not-found", "Game not found.");

    const game = gameSnapshot.data() as GameForReplayUpload;
    const participant = (game.players ?? []).some((player) => player.playerId === actor.playerId);
    if (!participant && actor.role !== "ADMIN") {
      throw new HttpsError("permission-denied", "Only a Game participant or administrator may upload its replay.");
    }

    if(game.canonicalResult&&game.activeReplayStatisticsId!==localSourceHash&&!(actor.role==='ADMIN'&&game.activeResultDisputeId))throw new HttpsError("failed-precondition","Open a correction dispute before the Emperor replaces an accepted recording.");
    const match=matchSnapshot.data()!;
    assertRecordingBattleOpen(match,game);
    const event=match.scoringSnapshot?.rules?.act==="WARMUP"&&!(match.playOpensAt instanceof Timestamp)&&match.eventId
      ?(await db.collection(collections.events).doc(match.eventId).get()).data():undefined;
    const window=matchPlayWindow(match,event);
    assertMatchPlayOpened({playOpensAt:window.opensAt});
    if(request.data.processingMode==='NATIVE_VALIDATION_V1'){
      assertNativeValidationAllowed(process.env,actor.role,matchId,gameId);
      await refreshNativePlayerProfiles(game);
      return validateNativeRecording({db,bucket:getStorage().bucket(bucketName()),matchId,gameId,fileName,bytes,actor,receivedAt,
        worker:()=>callNativeWorker(workerUrl(),fileName,request.data.replayBase64),
        resolveMapping:(game,players)=>resolvePlayerMapping(game,players,false)});
    }
    const ordinaryNative=request.data.processingMode==='NATIVE_UPLOAD_V1'||
      request.data.processingMode==='AUTO'&&process.env.AOF_NATIVE_PLAYER_UPLOAD==='recorded-events-v1'&&/\.aoe2record$/i.test(fileName)&&
      !game.aiOpponent&&match.opponentKind!=='AI'&&
      (process.env.AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST??'').split(',').map(s=>s.trim()).includes(matchId+'/'+gameId);
    // Already published legacy/operator sources remain valid idempotent uploads;
    // AUTO never converts them or repeats extraction.
    if(ordinaryNative&&!(existingSource.data()?.state==="READY"&&existingSource.data()?.ordinaryUploadVersion!==NATIVE_PLAYER_UPLOAD)){
      const processorRevision=assertNativePlayerUploadAllowed(process.env,matchId,gameId);
      const diagnosticTraceId=nativeUploadDiagnosticTraceId(process.env);
      const nativeTimings:Record<string,number>|undefined=diagnosticTraceId?{
        nativeHandlerAuthenticationMs:authenticatedAt-handlerStarted,
        nativeHandlerInputValidationAndDecodeMs:decodedAt-authenticatedAt,
        nativeInitialAuthorityAndSelectionMs:performance.now()-decodedAt,
      }:undefined;
      const input={db,bucket:getStorage().bucket(bucketName()),matchId,gameId,sourceHash:localSourceHash,actor,env:process.env,performanceTimings:nativeTimings};
      let candidateId:string|undefined;
      let workerInvoked=false,status='FAILED',failureCode:string|undefined,validationTimings:unknown;
      try{
      if(!existingSource.exists){
        const authority=await readNativePlayerAuthority({db,matchId,gameId,actor,sourceHash:localSourceHash});
        await refreshNativePlayerProfiles(authority.game);
        const started=performance.now();
        const candidate=await validateNativeRecording({db,bucket:input.bucket,matchId,gameId,fileName,bytes,actor,receivedAt,ordinary:true,
          worker:()=>{workerInvoked=true;return callNativeWorker(workerUrl(),fileName,request.data.replayBase64,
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
        if(diagnosticTraceId&&error instanceof HttpsError&&error.details===undefined)
          throw new HttpsError(error.code,error.message,{diagnosticTraceId});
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

    const ingress=await reserveLegacyRecordingIngress(db,matchId,gameId,actor,localSourceHash,{match,game,window});
    const workerStarted = Date.now();
    const worker = await callWorker(fileName, request.data.replayBase64);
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
    await verifiedSave(statisticsPath, statisticsArtifact.bytes, statisticsArtifact.metadata.sha256, "application/gzip");
    if (tracing) trace.statisticsSaveAndVerifyMs = Date.now() - statisticsSaveStarted;

    const publicationStarted = Date.now();
    const transactionResult = await db.runTransaction(async (transaction) => {
      await readOwnedRecordingIngress(db,transaction,matchId,gameId,actor,ingress);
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
      transaction.create(sourceRef, {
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
        timingQualification:match.timingPolicy&&window.closesAt&&Date.now()>=window.closesAt.toMillis()?"ADMIN_REVIEW_REQUIRED":"WITHIN_UPLOAD_WINDOW",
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
      });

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
  },
);

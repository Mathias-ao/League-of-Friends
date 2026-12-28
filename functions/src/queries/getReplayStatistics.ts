import {isNativeEvidence,readEvidence,readLegacyArtifact} from '../services/evidenceReader.js';
import {projectSocialIncidents} from '../engines/socialIncidentCore.js';
import {projectRecordingDiplomacyReview} from '../engines/recordingDiplomacyReview.js';
import { getStorage } from "firebase-admin/storage";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { collections } from "../domain/collections.js";
import { publicMapping } from "./querySupport.js";
import { callableOptions } from "../config/runtime.js";
import {currentOfficialGameOutcome} from "../engines/recordingMatchFacts.js";
import {bindingDigest} from "../engines/nativeRecordingIntegration.js";

interface Input {
  matchId: string;
  gameId: string;
}

function bucketName(): string {
  const configured = process.env.REPLAY_BUCKET?.trim();
  if (configured) return configured;
  const project = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (!project) throw new HttpsError("failed-precondition", "Replay evidence bucket is not configured.");
  return project + ".appspot.com";
}

export const getReplayStatistics = onCall<Input>(callableOptions, async (request) => {
  await requireLeaguePlayer(request);
  const matchId = request.data.matchId?.trim();
  const gameId = request.data.gameId?.trim();
  if (!matchId || !gameId) throw new HttpsError("invalid-argument", "matchId and gameId are required.");

  const gameRef = db.collection(collections.matches).doc(matchId).collection("games").doc(gameId);
  const [gameSnapshot, matchSnapshot] = await Promise.all([
    gameRef.get(), db.collection(collections.matches).doc(matchId).get(),
  ]);
  if (!gameSnapshot.exists) throw new HttpsError("not-found", "Game not found.");
  const statisticsId = gameSnapshot.data()?.activeReplayStatisticsId as string | undefined;
  if (!statisticsId) throw new HttpsError("failed-precondition", "Battle Statistics are not available yet.");

  const {snapshot:sourceSnapshot,ref:sourceRef,row:stored}=await readEvidence(gameRef,statisticsId);
  if (!sourceSnapshot.exists || stored?.state !== "READY") {
    throw new HttpsError("failed-precondition", "The active replay statistics revision is unavailable.");
  }
  if(isNativeEvidence(stored))
    throw new HttpsError('failed-precondition','Native Battle evidence requires its versioned bounded reader, not a full legacy JSON response.');
  const coherenceToken=bindingDigest({match:matchSnapshot.data(),game:gameSnapshot.data(),source:stored});
  const source = stored as {
    playerMapping?: unknown[];
    resultQualification?: string;
    statistics?: { path?: string; sha256?: string; format?: string; compression?: string;
      bytes?: number; uncompressedSha256?: string; uncompressedBytes?: number };
  };
  const path = source.statistics?.path;
  const expectedHash = source.statistics?.sha256;
  if (!path || !expectedHash) throw new HttpsError("internal", "Statistics artifact metadata is incomplete.");

  const artifact: Record<string, any>=await readLegacyArtifact(getStorage().bucket(bucketName()),source.statistics!,false,
    ()=>new HttpsError("data-loss", "Stored Battle Statistics failed integrity verification or JSON decoding.")) as Record<string, any>;

  const officialOutcome = currentOfficialGameOutcome(gameSnapshot.data(), matchSnapshot.data());
  // The civilizations played become known with the official result.
  const matchFacts = officialOutcome.qualification === "OFFICIAL" || !artifact.matchFacts?.players ? artifact.matchFacts
    : { ...artifact.matchFacts, players: artifact.matchFacts.players.map(({ civilization: _, ...row }: Record<string, unknown>) => row) };
  // The recording's own names stay on the server.
  const statistics = { ...artifact, matchFacts, participants: (artifact.participants ?? []).map(({ displayName: _, ...row }: Record<string, unknown>) => row) };

  const socialIncidents = matchSnapshot.data()?.opponentKind==='AI'?{status:'UNAVAILABLE',reason:'AI warm-ups do not produce player Relationships or Reputation.'}:projectSocialIncidents({ statistics, playerMapping: source.playerMapping ?? [], officialOutcome,
    context: { gameId, battleId: matchId } });

  // Preserve original source/result coherence if a dispute or correction starts
  // during the large Storage transfer or subsequent social interpretation.
  const [freshMatch,freshGame,freshSource]=await Promise.all([
    db.collection(collections.matches).doc(matchId).get(),gameRef.get(),
    readEvidence(gameRef,statisticsId).then(r=>r.snapshot),
  ]);
  if(!freshMatch.exists||!freshGame.exists||!freshSource.exists||
    freshGame.data()?.activeReplayStatisticsId!==statisticsId||
    bindingDigest({match:freshMatch.data(),game:freshGame.data(),source:freshSource.data()})!==coherenceToken)
    throw new HttpsError('aborted','Battle statistics or official result changed during the read. Retry.');

  return {
    success: true,
    matchId,
    gameId,
    statisticsId,
    playerMapping: publicMapping(source.playerMapping),
    resultQualification: source.resultQualification ?? "UNRESOLVED",
    statistics,
    diplomacyReview: projectRecordingDiplomacyReview((statistics as any)?.matchFacts),
    officialOutcome,
    socialIncidents,
  };
});

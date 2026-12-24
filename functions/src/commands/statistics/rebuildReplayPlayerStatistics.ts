import { seasonClosed } from "../../services/seasonLock.js";
import {evidenceStore} from '../../services/evidenceReader.js';
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import { REPLAY_ANALYSIS_VERSION, type ReplayGameAnalysis } from "../../engines/replayAnalysis.js";
import {
  REPLAY_PLAYER_AGGREGATES_VERSION,
  rebuildReplayPlayerAggregates,
  type ReplayAggregateGameInput,
  type ReplayPlayerAggregate,
} from "../../engines/replayPlayerAggregates.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import { replaceProjection } from "../../services/projectionReplacement.js";

interface RebuildReplayPlayerStatisticsInput {
  requestId: string;
}

interface MatchForReplayAggregates {
  status?: string;
  seasonId?: string | null;
  context?: {
    affectsLifetimeStats?: boolean;
    affectsSeasonStats?: boolean;
  } | null;
}

interface GameForReplayAggregates {
  activeReplayAnalysisId?: string | null;
  replayAnalysisState?: string | null;
}

function projectionDocument(stats: ReplayPlayerAggregate, rebuiltAt: Timestamp) {
  return {
    ...stats,
    rebuiltAt,
  };
}

export const adminRebuildReplayPlayerStatistics = onCall<RebuildReplayPlayerStatisticsInput>(
  callableOptions,
  async (request) => {
    const actor = await requireAdmin(request);
    if (!request.data.requestId) {
      throw new HttpsError("invalid-argument", "requestId is required.");
    }

    return db.runTransaction(async (transaction) => {
      const matchesSnapshot = await transaction.get(db.collection(collections.matches).where("status", "==", "COMPLETED"));
      const aggregateGames: ReplayAggregateGameInput[] = [];

      for (const matchSnapshot of matchesSnapshot.docs) {
        const match = matchSnapshot.data() as MatchForReplayAggregates;
        const affectsLifetimeStats = match.context?.affectsLifetimeStats === true;
        const affectsSeasonStats = match.context?.affectsSeasonStats === true;
        if (!affectsLifetimeStats && !affectsSeasonStats) continue;

        const gamesSnapshot = await transaction.get(matchSnapshot.ref.collection("games"));
        for (const gameSnapshot of gamesSnapshot.docs) {
          const game = gameSnapshot.data() as GameForReplayAggregates;
          if (game.replayAnalysisState !== "COMPLETE" || !game.activeReplayAnalysisId) continue;

          const analysisSnapshot = await transaction.get(evidenceStore(gameSnapshot.ref,'analysis').doc(game.activeReplayAnalysisId));
          if (!analysisSnapshot.exists) {
            throw new HttpsError(
              "failed-precondition",
              `Game ${matchSnapshot.id}/${gameSnapshot.id} points to missing replay analysis ${game.activeReplayAnalysisId}.`,
            );
          }

          const analysis = analysisSnapshot.data() as ReplayGameAnalysis;
          if (analysis.schemaVersion !== REPLAY_ANALYSIS_VERSION) {
            throw new HttpsError(
              "failed-precondition",
              `Game ${matchSnapshot.id}/${gameSnapshot.id} uses unsupported replay analysis ${String(analysis.schemaVersion)}.`,
            );
          }

          aggregateGames.push({
            matchId: matchSnapshot.id,
            gameId: gameSnapshot.id,
            seasonId: match.seasonId ?? null,
            affectsLifetimeStats,
            affectsSeasonStats,
            durationSeconds: Number(analysis.durationSeconds ?? 0),
            players: Array.isArray(analysis.players) ? analysis.players : [],
          });
        }
      }

      const rebuilt = rebuildReplayPlayerAggregates(aggregateGames);
      const [playersSnapshot, seasonsSnapshot] = await Promise.all([
        transaction.get(db.collection(collections.players)),
        transaction.get(db.collection(collections.seasons)),
      ]);

      const openSeasons = seasonsSnapshot.docs.filter((season) => !seasonClosed(season.data()));
      const [lifetimeSnapshots, seasonSnapshots] = await Promise.all([
        Promise.all(playersSnapshot.docs.map((player) => transaction.get(player.ref.collection("statistics").doc("replayLifetime")))),
        Promise.all(openSeasons.map((season) => transaction.get(season.ref.collection("replayStatistics")))),
      ]);
      const rebuiltAt = Timestamp.now();
      const replacement = replaceProjection([...lifetimeSnapshots, ...seasonSnapshots.flatMap((rows) => rows.docs)], [
        ...rebuilt.lifetime.map((stats) => ({
          ref: db.collection(collections.players).doc(stats.playerId).collection("statistics").doc("replayLifetime"),
          data: projectionDocument(stats, rebuiltAt),
        })),
        ...rebuilt.seasonal.filter((row) => !seasonsSnapshot.docs.some((season) => season.id === row.seasonId && seasonClosed(season.data()))).map(({ seasonId, stats }) => ({
          ref: db.collection(collections.seasons).doc(seasonId).collection("replayStatistics").doc(stats.playerId),
          data: projectionDocument(stats, rebuiltAt),
        })),
      ]);

      await reserveIdempotencyKey(
        transaction,
        request.data.requestId,
        "adminRebuildReplayPlayerStatistics",
        actor.authUid,
      );
      replacement.apply(transaction);
      writeAdminAudit(transaction, {
        actorUid: actor.authUid,
        actorPlayerId: actor.playerId,
        action: "REPLAY_PLAYER_STATISTICS_REBUILT",
        targetType: "STATISTICS",
        targetId: REPLAY_PLAYER_AGGREGATES_VERSION,
        after: {
          schemaVersion: REPLAY_PLAYER_AGGREGATES_VERSION,
          gamesAnalyzed: aggregateGames.length,
          lifetimePlayers: rebuilt.lifetime.length,
          seasonalPlayers: rebuilt.seasonal.length,
        },
      });
      return {
        success: true,
        schemaVersion: REPLAY_PLAYER_AGGREGATES_VERSION,
        gamesAnalyzed: aggregateGames.length,
        lifetimePlayers: rebuilt.lifetime.length,
        seasonalPlayers: rebuilt.seasonal.length,
      };
    });
  },
);

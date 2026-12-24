import { seasonClosed } from "./seasonLock.js";
import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { db } from "../config/firebase.js";
import { collections } from "../domain/collections.js";
import { replaceProjection } from "./projectionReplacement.js";
import {
  REPLAY_PLAYER_AGGREGATES_VERSION,
  type ReplayPlayerAggregate,
} from "../engines/replayPlayerAggregates.js";
import {
  rebuildReplayRecords,
  type ReplayRecordProjection,
} from "../engines/replayRecords.js";

export interface ReplayRecordsProjectionResult {
  rebuiltAt: Timestamp;
  lifetimePlayers: number;
  seasonalPlayers: number;
  lifetimeRecords: ReplayRecordProjection[];
  seasonalRecords: Array<{ seasonId: string; records: ReplayRecordProjection[] }>;
}

function recordDocument(
  record: ReplayRecordProjection,
  rebuiltAt: Timestamp,
  scope: "LIFETIME" | "SEASON",
  seasonId: string | null,
) {
  return {
    ...record,
    scope,
    seasonId,
    rebuiltAt,
  };
}

/** Reads and rebuilds inside the caller's transaction. Call `apply` once every other read is done. */
export async function rebuildReplayRecordsProjection(transaction: Transaction): Promise<ReplayRecordsProjectionResult & { apply(): void }> {
  // Players only name where rows are stored. Locking them would hold up every wallet write.
  const [playersSnapshot, seasonsSnapshot, lifetimeRecordsSnapshot] = await Promise.all([
    db.collection(collections.players).get(),
    transaction.get(db.collection(collections.seasons)),
    transaction.get(db.collection(collections.leagueRecords)),
  ]);

  const lifetimeStatsSnapshots = await Promise.all(
    playersSnapshot.docs.map((player) => transaction.get(player.ref.collection("statistics").doc("replayLifetime"))),
  );

  const lifetime: ReplayPlayerAggregate[] = [];
  for (let index = 0; index < lifetimeStatsSnapshots.length; index += 1) {
    const snapshot = lifetimeStatsSnapshots[index];
    if (!snapshot.exists) continue;
    const stats = snapshot.data() as ReplayPlayerAggregate;
    if (stats.schemaVersion !== REPLAY_PLAYER_AGGREGATES_VERSION) {
      throw new HttpsError(
        "failed-precondition",
        `Player ${playersSnapshot.docs[index].id} uses unsupported replay aggregate schema ${String(stats.schemaVersion)}.`,
      );
    }
    lifetime.push(stats);
  }

  const seasonInputs = await Promise.all(seasonsSnapshot.docs.filter((season) => !seasonClosed(season.data())).map(async (season) => {
    const [statsSnapshot, recordsSnapshot] = await Promise.all([
      transaction.get(season.ref.collection("replayStatistics")),
      transaction.get(season.ref.collection("replayRecords")),
    ]);
    return { season, statsSnapshot, recordsSnapshot };
  }));

  const seasonal: Array<{ seasonId: string; stats: ReplayPlayerAggregate }> = [];
  for (const input of seasonInputs) {
    for (const document of input.statsSnapshot.docs) {
      const stats = document.data() as ReplayPlayerAggregate;
      if (stats.schemaVersion !== REPLAY_PLAYER_AGGREGATES_VERSION) {
        throw new HttpsError(
          "failed-precondition",
          `Season ${input.season.id} player ${document.id} uses unsupported replay aggregate schema ${String(stats.schemaVersion)}.`,
        );
      }
      seasonal.push({ seasonId: input.season.id, stats });
    }
  }

  const rebuilt = rebuildReplayRecords({ lifetime, seasonal });
  const rebuiltAt = Timestamp.now();

  const replacement = replaceProjection(
    [...lifetimeRecordsSnapshot.docs, ...seasonInputs.flatMap((input) => input.recordsSnapshot.docs)],
    [
      ...rebuilt.lifetime.map((record) => ({
        ref: db.collection(collections.leagueRecords).doc(record.code),
        data: recordDocument(record, rebuiltAt, "LIFETIME", null),
      })),
      ...rebuilt.seasonal.flatMap((season) => season.records.map((record) => ({
        ref: db.collection(collections.seasons).doc(season.seasonId).collection("replayRecords").doc(record.code),
        data: recordDocument(record, rebuiltAt, "SEASON", season.seasonId),
      }))),
    ],
  );

  return {
    apply: () => replacement.apply(transaction),
    rebuiltAt,
    lifetimePlayers: lifetime.length,
    seasonalPlayers: seasonal.length,
    lifetimeRecords: rebuilt.lifetime,
    seasonalRecords: rebuilt.seasonal,
  };
}

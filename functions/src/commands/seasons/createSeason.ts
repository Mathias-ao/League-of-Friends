import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";

import {seasonScoringSnapshot} from "../../engines/seasonPoints.js";
import {CURRENT_SEASON_POINTS_VERSION} from "../../engines/seasonPointsBalance.js";

interface CreateSeasonInput {
  requestId: string;
  name: string;
  startsAt: string;
  endsAt: string;
}

function parseDate(value: string, fieldName: string): Date {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) {
    throw new HttpsError("invalid-argument", `${fieldName} must be a valid ISO date/time.`);
  }
  return date;
}

export const adminCreateSeason = onCall<CreateSeasonInput>(callableOptions, async (request) => {
  const actor = await requireAdmin(request);
  const input = request.data;

  const name = input.name?.trim();
  if (!name || name.length > 100) {
    throw new HttpsError("invalid-argument", "Season name must contain 1–100 characters.");
  }

  const startsAt = parseDate(input.startsAt, "startsAt");
  const endsAt = parseDate(input.endsAt, "endsAt");
  if (startsAt >= endsAt) {
    throw new HttpsError("invalid-argument", "Season end must be after its start.");
  }

  const seasonRef = db.collection(collections.seasons).doc();

  await db.runTransaction(async (transaction) => {
    const seasonsSnapshot = await transaction.get(db.collection(collections.seasons));

    const overlapping = seasonsSnapshot.docs.some((document) => {
      const season = document.data() as {
        startsAt?: Timestamp;
        endsAt?: Timestamp;
      };

      if (!(season.startsAt instanceof Timestamp) || !(season.endsAt instanceof Timestamp)) {
        return false;
      }

      return season.startsAt.toDate() < endsAt && season.endsAt.toDate() > startsAt;
    });

    if (overlapping) {
      throw new HttpsError("failed-precondition", "Season dates overlap an existing season.");
    }

    await reserveIdempotencyKey(
      transaction,
      input.requestId,
      "adminCreateSeason",
      actor.authUid,
    );

    const now = Timestamp.now();
    const season = {
      name,
      status: "DRAFT" as const,
      startsAt: Timestamp.fromDate(startsAt),
      endsAt: Timestamp.fromDate(endsAt),
      scoringDefaults: seasonScoringSnapshot({act:"MAIN",diplomacyEnabled:null,placementPolicy:"NONE",emperorPlayerId:null,modelVersion:CURRENT_SEASON_POINTS_VERSION}),
      championshipConfig: {
        version: 1,
        mode: "UNCONFIGURED",
      },
      warRoom: {
        status: "CLOSED" as const,
        openedAt: null,
        openedByRivalryId: null,
        engineVersion: null,
      },
      finalSnapshot: null,
      createdBy: actor.playerId,
      createdAt: now,
      updatedAt: now,
    };

    transaction.create(seasonRef, season);
    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "SEASON_CREATED",
      targetType: "SEASON",
      targetId: seasonRef.id,
      after: season,
    });
  });

  return {
    success: true,
    seasonId: seasonRef.id,
    status: "DRAFT",
  };
});

import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";

import {DEFAULT_MAIN_EVENTS,MAX_MAIN_EVENTS,isSeasonLength} from "../../domain/seasonLength.js";
import {seasonScoringSnapshot} from "../../engines/seasonPoints.js";
import {CURRENT_SEASON_POINTS_VERSION} from "../../engines/seasonPointsBalance.js";

interface CreateSeasonInput {
  requestId: string;
  name: string;
  startsAt: string;
  endsAt: string;
  /** Planned length in official Main Events. */
  mainEvents?: number;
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

  const mainEvents = input.mainEvents ?? DEFAULT_MAIN_EVENTS;
  if (!isSeasonLength(mainEvents)) {
    throw new HttpsError("invalid-argument", `A Season is planned with 1 to ${MAX_MAIN_EVENTS} Main Events.`);
  }

  const seasonRef = db.collection(collections.seasons).doc();

  await db.runTransaction(async (transaction) => {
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
      // Information only. The Emperor closes the Season.
      endsAt: Timestamp.fromDate(endsAt),
      plannedMainEvents: mainEvents,
      scoringDefaults: seasonScoringSnapshot({act:"MAIN",diplomacyEnabled:null,placementPolicy:"NONE",emperorPlayerId:null,modelVersion:CURRENT_SEASON_POINTS_VERSION}),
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

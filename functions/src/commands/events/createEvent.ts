// Refuses unapproved timing numbers as soon as this command loads, not when an Event is created.
import '../../services/eventTiming.js';
import {eventGoldPolicy} from "../../services/eventGoldApproval.js";
import {validateEventGameSettings,validateEventPlanning} from '../../engines/eventGameSettings.js';
import {RewardConfigurationError,validateGoldRewardConfiguration} from '../../engines/rewardEngine.js';
import {maximumCivilizationRoster} from '../../domain/civilizationCatalogue.js';
import {resolveEventTimetable} from '../../engines/eventTimetable.js';
import {resolvePlayerWarmupPolicy,type PlayerWarmupPolicyInput} from '../../engines/eventWarmupChallenge.js';
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections, leagueStateDocumentId } from "../../domain/collections.js";
import type {
  CompetitionStyle,
  GameConfiguration,
  GoldRewardConfig,
  MatchPlanningConfig,
  ScoringSnapshot,
} from "../../domain/types.js";
import {
  CivilizationDraftValidationError,
  validateEventCivilizationPool,
} from "../../engines/civilizationDraftEngine.js";
import {eventMotto,isEventArtwork,isTeaser,isTileIcon} from "../../domain/eventTile.js";
import {seasonScoringSnapshot,type PlacementPolicy} from "../../engines/seasonPoints.js";
import {CURRENT_SEASON_POINTS_VERSION} from "../../engines/seasonPointsBalance.js";
import { writeAdminAudit } from "../../services/audit.js";
import { createdBefore, reserveIdempotencyKey } from "../../services/idempotency.js";

interface ReplayParticipantBindingInput {
  sourceName: string;
  playerId: string;
}

interface CreateEventInput {
  requestId: string;
  title: string;
  description?: string;
  artworkUrl?: string | null;
  bannerUrl?: string | null;
  tileIcon?: string | null;
  teaser?: string;
  motto?: string | null;
  startsAt: string;
  endsAt?: string | null;
  signupDeadlineAt?: string;
  signupOpensAt?:string|null;
  includeWarmup?:boolean;
  warmupClosesAt?:string|null;
  checkInOpensAt?: string | null;
  checkInClosesAt?: string | null;
  warmupOpensAt?: string | null;
  timezone?:string;
  warmupPolicy?:PlayerWarmupPolicyInput&{guestAcceptanceDeadlineAt?:string};
  minParticipants?: number | null;
  maxParticipants?: number | null;
  waitingListEnabled?: boolean;
  signupRosterVisibility?: "VISIBLE" | "HIDDEN";
  competitionStyle: CompetitionStyle;
  planningConfig: MatchPlanningConfig;
  gameConfig: GameConfiguration;
  scoringSnapshot?: ScoringSnapshot;
  placementPolicy?:PlacementPolicy;
  goldRewardSnapshot: GoldRewardConfig;
  replayParticipantBindings?: ReplayParticipantBindingInput[];
}

const competitionStyles: CompetitionStyle[] = ["ONE_V_ONE", "TWO_V_TWO", "BIG_TEAM", "FFA"];

function parseDate(value: string | null | undefined, fieldName: string, optional = false): Date | null {
  if (!value) {
    if (optional) return null;
    throw new HttpsError("invalid-argument", `${fieldName} is required.`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new HttpsError("invalid-argument", `${fieldName} must be a valid ISO date/time.`);
  }
  return date;
}

function normalizeReplayName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

function validateReplayParticipantBindings(input: ReplayParticipantBindingInput[] | undefined) {
  if (!input) return [];
  if (!Array.isArray(input) || input.length > 8) {
    throw new HttpsError("invalid-argument", "replayParticipantBindings must contain at most eight entries.");
  }
  const names = new Set<string>();
  const players = new Set<string>();
  return input.map((binding, index) => {
    const sourceName = binding?.sourceName?.trim();
    const playerId = binding?.playerId?.trim();
    if (!sourceName || sourceName.length > 200 || !playerId || playerId.length > 200) {
      throw new HttpsError("invalid-argument", `Invalid replayParticipantBindings[${index}].`);
    }
    const sourceNameNormalized = normalizeReplayName(sourceName);
    if (names.has(sourceNameNormalized) || players.has(playerId)) {
      throw new HttpsError("invalid-argument", "Replay participant bindings must be one-to-one.");
    }
    names.add(sourceNameNormalized);
    players.add(playerId);
    return { sourceName, sourceNameNormalized, playerId };
  });
}

function assertIntegerOrNull(value: number | null | undefined, fieldName: string): void {
  if (value == null) return;
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new HttpsError("invalid-argument", `${fieldName} must be an integer between 1 and 100.`);
  }
}

export const adminCreateEvent = onCall<CreateEventInput>(callableOptions, async (request) => {
  const actor = await requireAdmin(request);
  const input = request.data;

  const title = input.title?.trim();
  const description = input.description?.trim() || "";
  const artworkUrl = input.artworkUrl || null, bannerUrl = input.bannerUrl || null;
  const replayParticipantBindings = validateReplayParticipantBindings(input.replayParticipantBindings);

  if (!title || title.length > 120) {
    throw new HttpsError("invalid-argument", "Event title must contain 1–120 characters.");
  }
  if ([artworkUrl, bannerUrl].some(picture => picture !== null && !isEventArtwork(picture))) throw new HttpsError("invalid-argument", "Choose a picture of the site or upload one.");
  const tileIcon = input.tileIcon ?? null, teaser = input.teaser ?? "HIDDEN";
  if (tileIcon !== null && !isTileIcon(tileIcon) || !isTeaser(teaser)) throw new HttpsError("invalid-argument", "Review the timeline tile.");
  const motto = eventMotto(input.motto);
  if (motto === undefined) throw new HttpsError("invalid-argument", "The motto is one line of at most 120 characters.");
  if (description.length > 5000) {
    throw new HttpsError("invalid-argument", "Event description is too long.");
  }
  if (!competitionStyles.includes(input.competitionStyle)) {
    throw new HttpsError("invalid-argument", "Unsupported competition style.");
  }

  assertIntegerOrNull(input.minParticipants, "minParticipants");
  assertIntegerOrNull(input.maxParticipants, "maxParticipants");

  const minParticipants = input.minParticipants ?? null;
  const maxParticipants = input.maxParticipants ?? null;
  if (minParticipants != null && maxParticipants != null && minParticipants > maxParticipants) {
    throw new HttpsError("invalid-argument", "minParticipants cannot exceed maxParticipants.");
  }

  const timingReferenceAt=Timestamp.now();
  let timetable:ReturnType<typeof resolveEventTimetable>;
  try{timetable=resolveEventTimetable({...input,warmupMode:input.warmupPolicy?.mode,guestAcceptanceDeadlineAt:input.warmupPolicy?.guestAcceptanceDeadlineAt},timingReferenceAt.toMillis());}
  catch(error){throw new HttpsError('invalid-argument',(error as Error).message);}
  const {timezone}=timetable,startsAt=new Date(timetable.startsAt),endsAt=parseDate(input.endsAt,'endsAt',true);
  if(startsAt.getTime()<=timingReferenceAt.toMillis())throw new HttpsError('invalid-argument','Choose a future kickoff.');
  if(endsAt&&endsAt<=startsAt)throw new HttpsError('invalid-argument','Event end must be after its start.');

  if (!input.planningConfig || !input.gameConfig || !input.goldRewardSnapshot) {
    throw new HttpsError("invalid-argument", "Event planning, game, scoring, and Gold configurations are required.");
  }
  let goldRewardSnapshot: GoldRewardConfig;
  try { goldRewardSnapshot = validateGoldRewardConfiguration(input.goldRewardSnapshot); }
  catch(error) {
    if (error instanceof RewardConfigurationError) throw new HttpsError("invalid-argument", error.message);
    throw error;
  }

  try {
    validateEventCivilizationPool(input.gameConfig,maximumCivilizationRoster(input.competitionStyle));
  } catch (error) {
    if (error instanceof CivilizationDraftValidationError) {
      throw new HttpsError("invalid-argument", `Invalid civilization draft configuration: ${error.message}`);
    }
    throw error;
  }

  if(typeof input.includeWarmup==='boolean')try{validateEventGameSettings(input.gameConfig,input.competitionStyle);validateEventPlanning(input.planningConfig,input.competitionStyle);if(input.warmupPolicy&&!Object.hasOwn(input.warmupPolicy,'mode'))validateEventGameSettings(input.warmupPolicy.gameConfig!,'ONE_V_ONE',true);}catch(error){throw new HttpsError('invalid-argument',(error as Error).message);}
  const warmupPolicy=input.warmupPolicy;
  if(!timetable.includeWarmup&&warmupPolicy)throw new HttpsError('invalid-argument','An Event without warmup cannot have a warmup configuration.');
  let playerWarmup=null;
  try {
    if(warmupPolicy&&Object.hasOwn(warmupPolicy,'mode'))playerWarmup=resolvePlayerWarmupPolicy(warmupPolicy);
    else if(warmupPolicy){
      if(warmupPolicy.pairingPolicy!==undefined)throw Error('Choose a player Warmup mode for this pairing policy.');
      validateEventGameSettings(warmupPolicy.gameConfig!,'ONE_V_ONE',true);
    }
  }catch(error){throw new HttpsError('invalid-argument',(error as Error).message);}
  const eventRef = db.collection(collections.events).doc();
  const leagueStateRef = db.collection(collections.leagueState).doc(leagueStateDocumentId);

  // An answer that got lost: the same request leads to the draft it saved, whatever became of it since.
  const saved = await db.runTransaction(async (transaction) => {
    const earlier = await createdBefore(transaction, input.requestId, "adminCreateEvent", actor.authUid);
    if (earlier) {
      const status = (await transaction.get(db.collection(collections.events).doc(earlier))).data()?.status;
      if (status) return { eventId: earlier, status: String(status) };
    }
    const leagueStateSnapshot = await transaction.get(leagueStateRef);
    if (!leagueStateSnapshot.exists) {
      throw new HttpsError("failed-precondition", "League state has not been initialized.");
    }

    const leagueState = leagueStateSnapshot.data() as { activeSeasonId?: string | null };
    if (!leagueState.activeSeasonId) {
      throw new HttpsError("failed-precondition", "An active season is required to create a season event.");
    }

    const seasonRef = db.collection(collections.seasons).doc(leagueState.activeSeasonId);
    const seasonSnapshot = await transaction.get(seasonRef);
    if (!seasonSnapshot.exists || seasonSnapshot.data()?.status !== "ACTIVE") {
      throw new HttpsError("failed-precondition", "The active season reference is invalid.");
    }

    const season = seasonSnapshot.data() as { startsAt?: Timestamp };
    if (season.startsAt instanceof Timestamp && startsAt < season.startsAt.toDate()) {
      throw new HttpsError("failed-precondition", "Event cannot start before the active season.");
    }

    await reserveIdempotencyKey(
      transaction,
      input.requestId,
      "adminCreateEvent",
      actor.authUid,
      eventRef.id,
    );

    let scoringSnapshot;
    try {
      if(input.competitionStyle==="FFA"&&input.gameConfig.diplomacyEnabled===false&&
         (input.gameConfig.victory.wonder||input.gameConfig.victory.relic||input.gameConfig.victory.customRuleCode)&&
         input.placementPolicy==null)throw new Error("Objective FFA requires an explicit placement policy before play.");
      scoringSnapshot=seasonScoringSnapshot({act:"MAIN",diplomacyEnabled:input.gameConfig.diplomacyEnabled,
        placementPolicy:input.placementPolicy??(input.gameConfig.diplomacyEnabled===false ? "ELIMINATION_ORDER":"NONE"),
        emperorPlayerId:null,modelVersion:CURRENT_SEASON_POINTS_VERSION});
    }catch(error){throw new HttpsError("invalid-argument",(error as Error).message);}
    const economyBalance=eventGoldPolicy(leagueState.activeSeasonId,seasonSnapshot.data());
    if ((input.gameConfig.diplomacyEnabled === true || playerWarmup?.formats.some(option=>option.gameConfig.diplomacyEnabled)) &&
        !economyBalance?.finalEventRewards) {
      throw new HttpsError('failed-precondition','FFA Diplomacy requires the authorized Final Event policy.');
    }
    const now = Timestamp.now();
    const event = {
      seasonId: leagueState.activeSeasonId,
      title,
      description,
      artworkUrl,
      bannerUrl,
      tileIcon,
      teaser,
      motto,
      status: "DRAFT" as const,
      featured: false,
      startsAt: Timestamp.fromDate(startsAt),
      endsAt: endsAt ? Timestamp.fromDate(endsAt) : null,
      signupOpensAt:Timestamp.fromMillis(timetable.signupOpensAt),
      signupDeadlineAt:Timestamp.fromMillis(timetable.signupDeadlineAt),
      checkInOpensAt:Timestamp.fromMillis(timetable.checkInOpensAt),
      checkInClosesAt:Timestamp.fromMillis(timetable.checkInClosesAt),
      warmupEnabled:timetable.includeWarmup,
      warmupOpensAt:timetable.warmupOpensAt===null?null:Timestamp.fromMillis(timetable.warmupOpensAt),
      warmupClosesAt:timetable.warmupClosesAt===null?null:Timestamp.fromMillis(timetable.warmupClosesAt),
      timezone,timingVersion:timetable.version,timingReferenceAt,timingOverrides:timetable.timingOverrides,revision:1,
      ...(playerWarmup||input.includeWarmup===false?{manualFinalisation:true}:{}),
      ...(playerWarmup&&warmupPolicy?.pairingPolicy?{warmupPairingPolicy:warmupPolicy.pairingPolicy}:{}),
      warmupPolicy:playerWarmup??(warmupPolicy?{modelVersion:'AOF_WARMUP_LIFECYCLE_V1',gameConfig:{...warmupPolicy.gameConfig,diplomacyEnabled:false},scoringPolicy:'AOF_BEST_WARMUP_V1',guestAcceptanceDeadlineAt:Timestamp.fromMillis(timetable.guestAcceptanceDeadlineAt!)}:null),
      minParticipants,
      maxParticipants,
      waitingListEnabled: input.waitingListEnabled ?? true,
      signupRosterVisibility: input.signupRosterVisibility ?? "VISIBLE",
      competitionStyle: input.competitionStyle,
      planningConfig: input.planningConfig,
      gameConfig: input.gameConfig,
      scoringSnapshot,
      goldRewardSnapshot,
      ...(economyBalance?{eventEconomyBalance:economyBalance}:{}),
      specialMechanics: [],
      replayParticipantBindings,
      createdBy: actor.playerId,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };

    transaction.create(eventRef, event);
    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "EVENT_CREATED",
      targetType: "EVENT",
      targetId: eventRef.id,
      after: event,
    });
    return null;
  });

  return saved ? { success: true, ...saved, alreadyCreated: true } : { success: true, eventId: eventRef.id, status: "DRAFT" };
});

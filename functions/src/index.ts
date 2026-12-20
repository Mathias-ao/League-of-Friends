import { onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "./auth/authorization.js";
import { callableOptions } from "./config/runtime.js";

export {adminRetryResultProcessing} from "./commands/processing/retryResultProcessing.js";
export {finalizeRecordingSeries} from "./triggers/recordingSeries.js";
export {adminBindReplayParticipants} from "./commands/admin/bindReplayParticipants.js";
export { bootstrapEmulatorAdmin } from "./dev/bootstrapEmulatorAdmin.js";
export { beginSteamSignIn, steamAuthCallback } from "./auth/steamOpenId.js";
export { seedReplayWarmupOpponent } from "./dev/seedReplayWarmupOpponent.js";
export { requestLeagueMembership } from "./commands/players/requestMembership.js";
export { adminGenerateEmperorsFavors } from "./commands/admin/generateEmperorsFavors.js";
export { adminSetMembershipStatus } from "./commands/players/setMembershipStatus.js";
export { adminLinkSteamIdentity } from "./commands/players/linkSteamIdentity.js";
export { adminSetPowerRatingConfig } from "./commands/admin/setPowerRatingConfig.js";
export { adminSetReplayAnalysisConfig } from "./commands/admin/setReplayAnalysisConfig.js";
export { adminUpsertAchievementDefinition } from "./commands/admin/upsertAchievementDefinition.js";
export { adminCreateSeason } from "./commands/seasons/createSeason.js";
export {adminGetSeasonSetup} from './queries/adminGetSeasonSetup.js';
export { adminActivateSeason } from "./commands/seasons/activateSeason.js";
export {adminCreateEventWarmups} from "./commands/events/createEventWarmups.js";
export { adminCreateEvent } from "./commands/events/createEvent.js";
export { adminPublishEvent } from "./commands/events/publishEvent.js";
export { setEventRsvp } from "./commands/events/setRsvp.js";
export { checkInToEvent } from "./commands/events/checkIn.js";
export {adminMarkEventAttendance} from "./commands/events/markAttendance.js";
export { adminGenerateMatchPlan } from "./commands/events/generateMatchPlan.js";
export { adminApproveMatchPlan } from "./commands/events/approveMatchPlan.js";
export { ensureCivilizationDraft } from "./commands/drafts/ensureCivilizationDraft.js";
export { makeCivilizationDraftPick } from "./commands/drafts/makeCivilizationDraftPick.js";
export { adminResetCivilizationDraft } from "./commands/drafts/adminResetCivilizationDraft.js";
export { createWarRoomChallenge } from "./commands/challenges/createWarRoomChallenge.js";
export { respondToWarRoomChallenge } from "./commands/challenges/respondToWarRoomChallenge.js";
export { submitGameResult } from "./commands/results/submitGameResult.js";
export { respondToGameResult } from "./commands/results/respondToGameResult.js";
export { adminResolveGameResult } from "./commands/results/adminResolveGameResult.js";
export { disputeCanonicalGameResult } from "./commands/results/disputeCanonicalGameResult.js";
export { adminResolveCanonicalResultDispute } from "./commands/results/adminResolveCanonicalResultDispute.js";
export { adminIngestReplayStats } from "./commands/statistics/ingestReplayStats.js";
export { uploadReplay, uploadReplayGzip, processRecordingUpload, getRecordingUpload, cancelRecordingUpload } from "./commands/statistics/uploadReplay.js";
export {adminPublishNativeReady} from "./commands/statistics/publishNativeReady.js";
export {adminGetNativeReadyReview} from "./queries/adminGetNativeReadyReview.js";
export {adminGetStagingE2eReadiness} from "./queries/adminGetStagingE2eReadiness.js";
export { adminProcessReplayDerivedStats } from "./commands/statistics/processReplayDerivedStats.js";
export { adminProcessReplayAnalysis } from "./commands/statistics/processReplayAnalysis.js";
export { adminRebuildReplayPlayerStatistics } from "./commands/statistics/rebuildReplayPlayerStatistics.js";
export { adminRebuildReplayRecords } from "./commands/statistics/rebuildReplayRecords.js";
export { adminProcessMatchRewards } from "./commands/processing/processMatchRewards.js";
export { adminProcessPowerRatings } from "./commands/processing/processPowerRatings.js";
export { adminProcessStatistics } from "./commands/processing/processStatistics.js";
export { adminProcessAchievements } from "./commands/processing/processAchievements.js";
export { adminProcessRivalries } from "./commands/processing/processRivalries.js";
export { adminProcessRecords } from "./commands/processing/processRecords.js";
export { adminProcessActivity } from "./commands/processing/processActivity.js";
export {adminReviewRecordingResult} from "./commands/results/reviewRecordingResult.js";
export {resolveResultsOnRecordingSource,resolveResultsOnActiveRecording} from "./triggers/recordingResults.js";
export { processResultJob } from "./triggers/processResultJob.js";
export { getLeagueBootstrap } from "./queries/getLeagueBootstrap.js";
export { getEventDetail } from "./queries/getEventDetail.js";
export { getPlayerProfile } from "./queries/getPlayerProfile.js";
export { getWarRoom } from "./queries/getWarRoom.js";
export { getMatchDetail } from "./queries/getMatchDetail.js";
export { getSocialHistory } from "./queries/getSocialHistory.js";
export { getPlayerChronicle } from "./queries/getPlayerChronicle.js";
export { getReplayStatistics } from "./queries/getReplayStatistics.js";
export {getActiveNativeBattleDetail} from "./queries/getActiveNativeBattleDetail.js";
export {getActiveNativeBattleRecord} from './queries/getActiveNativeBattleRecord.js';
export {getNativeBattleDetailPreview} from "./queries/getNativeBattleDetailPreview.js";

export const backendHealth = onCall(callableOptions, async (request) => {
  const actor = await requireLeaguePlayer(request);

  return {
    ok: true,
    service: "league-of-friends-backend",
    playerId: actor.playerId,
    role: actor.role,
  };
});

export {getMyMembership} from "./queries/getMyMembership.js";
export {getStatisticsExperience} from "./queries/getStatisticsExperience.js";
export {rebuildStatisticsOnGameChange,rebuildStatisticsOnMatchChange,rebuildStatisticsOnSourceChange} from "./triggers/statisticsExperience.js";
export {getPlayerSiteDirectory} from "./queries/getPlayerSiteDirectory.js";
export {enterSeason} from "./commands/seasons/enterSeason.js";

export {reconcileBestWarmupsOnMatch,reconcileSeasonPointsOnGameSource,reconcileSeasonPointsOnPlacementSource,reconcileOperationalGoldOnLegacyAward,
  reconcileStreakGoldOnOccurrence,reconcileStreakGoldOnPlan,reconcileStreakGoldOnGame,reconcileStreakGoldOnGameClaim,
  reconcileStreakGoldOnSeason,reconcileStreakGoldOnEvent} from "./triggers/seasonPoints.js";

export {adminConfirmMatchStarters} from "./commands/events/confirmMatchStarters.js";
export {adminFinalizeMatchSeries} from "./commands/results/finalizeMatchSeries.js";

export {adminConfigureEventWarmups,challengeWarmupGuest,respondToWarmupGuest} from './commands/events/warmupChallenges.js';
export {createEventWarmupChallenge,respondToEventWarmupChallenge,cancelEventWarmupBattle} from './commands/events/playerWarmupChallenges.js';
export {adminAdjustMainEventBattle} from './commands/events/adjustMainEventBattle.js';
export {scheduleEventWarmups} from './triggers/warmupSchedule.js';
export {adminRejectUnresolvedEventMatch,adminFinaliseEvent,adminResolveUnplayedEventMatch} from './commands/events/finaliseEvent.js';
export {adminVerifyAIWarmup,disputeAIWarmup} from './commands/events/verifyAIWarmup.js';
export {qualifyFFAPlacementsOnGame,qualifyFFAPlacementsOnSource,qualifyFFAPlacementsOnMatch} from './triggers/ffaPlacements.js';
export {adminAssignUnpairedWarmup,adminReplaceWarmupOpponent,adminResolveUnpairedWarmup} from './commands/events/warmupChallenges.js';
export {adminRejectAIWarmup} from './commands/events/verifyAIWarmup.js';

export {getSocialEvidenceV1a} from "./queries/getSocialEvidenceV1a.js";
export {getMySocialExperience} from './queries/getMySocialExperience.js';
export {getMyPersonalityHistory} from './queries/getMyPersonalityHistory.js';
export {getMyLivingHistory,selectMyEarnedIdentity} from './queries/getMyLivingHistory.js';
export {getMyRetainerStanding} from './queries/getMyRetainerStanding.js';
export {getMyHonoursPreview} from './queries/getMyHonoursPreview.js';
export {getMyPrivateChronicle} from './queries/getMyPrivateChronicle.js';
export {setMyShowcasedRecords} from './queries/showcasedRecordsService.js';
export {getMyFirstInscription,saveMyFirstInscriptionAnswer,completeMyFirstInscription} from './queries/firstInscriptionCallables.js';
export {getMyGameplayPreview,getMyGameplayCandidates} from './queries/getMyGameplayPreview.js';
export {myCouncil} from './queries/myCouncil.js';
export {getMySocialProgression} from './queries/getMySocialProgression.js';
// Default-off owner-private pilot; requires separately authorized runtime policy.
export {getMyHostedSocialProgression} from './queries/getMyHostedSocialProgression.js';

// Source-only #277: exact-EU, separately default-OFF Battle chronology
// reader/confirmation. No Function is selected for D by this export.
export {getMyBattleOccurrence,confirmBattleOccurrence,adminReviewBattleOccurrence,adminGetBattleOccurrenceReview}
  from './commands/results/battleOccurrence.js';

// #169: emulator-only authenticated optional Chronicle interactions; production disabled.
export {offerChronicleInvitation,actOnChronicleInvitation,getMyChronicleInvitations,
  getMyChronicleSubmission,adminReviewChronicleCorrection} from './queries/chronicleInteractionService.js';

export {adminManageEvent} from './commands/events/manageEvent.js';
export {adminManageEventRoster} from './commands/events/manageEventRoster.js';
export {adminAdjustWarmupPairings} from './commands/events/adjustWarmupPairings.js';
export {getBattleReckoning,submitBattleReckoning,requestBattleReckoningReview,resolveBattleReckoningReview,
  getBattleReckoningReviews} from './commands/events/battleReckoning.js';
export {reconcileEventGoldOnReckoning,reconcileEventGoldOnBye} from './triggers/seasonPoints.js';
export {getWarmupByeReviews,reviewWarmupBye} from './commands/events/reviewWarmupBye.js';
export {manageMercenaryWarmup} from './commands/events/mercenaryWarmups.js';
export {adminGetGrandOpeningReadiness,adminOpenWarRoom} from './commands/admin/openWarRoom.js';
export {adminAuditMatchParticipantIndex} from './commands/admin/auditMatchParticipantIndex.js';
export {adminBackfillMatchParticipantIndex,adminRecordMatchIndexCoverage,flagMatchIndexDrift} from './commands/admin/backfillMatchParticipantIndex.js';
export {getRetainerSummary} from './queries/getRetainerSummary.js';
export {warRoomIssueDuel,warRoomAnswerDuel,getMyWarRoomDuels,adminInvalidateWarRoomDuel,adminReviewHeldWarRoomDuel,
  settleWarRoomDuelOnMatch,settleWarRoomDuelOnGame} from './commands/challenges/formalDuel.js';
export {getMyHighDistinctions} from './queries/getMyHighDistinctions.js';
export {getMyUnbroken} from './queries/getMyUnbroken.js';

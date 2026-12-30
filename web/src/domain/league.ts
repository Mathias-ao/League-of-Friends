import {awaitsPlay} from './recordingState';
import type {PastSeason,SeasonHonours,SeasonPlan} from './pastSeasons';
import type {GameConfiguration} from '../../../functions/src/domain/types';
import type {EventWarmupChallengeInput,EventWarmupMode,EventWarmupOption} from './eventAdministration';
export type Page = 'season' | 'events' | 'battles' | 'players' | 'war-room' | 'statistics';
export type Membership = 'SIGNED_OUT' | 'UNLINKED' | 'PENDING' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export interface PlayerRecord { leagueAlias?:string|null;steamPersonaName?:string|null;nicknames?:string[];playerId:string; steamName:string; avatarUrl?:string|null; role?:'PLAYER'|'ADMIN'; currentPowerRating?:number|null; provisionalRating?:boolean; leaguePoints?:number;mainEventWins?:number;warmupWins?:number;mainEventsPlayed?:number;warmupsPlayed?:number; rank?:number;/** The rank before the last settled Event of the Season, only as the server states it. */ rankBefore?:number|null; wins?:number|null; losses?:number|null;
  /** The honours shown beside the name: one title, the trophies held right now and at most two High Distinctions, only what everyone may see. `rank` is the grade of a High Distinction that has grades. */
  worn?:{title?:string|null;medals?:{name:string;rank?:number|null}[];trophies?:string[]}|null; }
export class Player {
  constructor(readonly record:PlayerRecord) {}
  get id(){return this.record.playerId;}
  get name(){return this.record.leagueAlias||this.record.steamName;}
  get initials(){return this.name.replace(/[^\p{L}\p{N} ]/gu,'').split(' ').filter(Boolean).slice(0,2).map(s=>s[0]).join('').toUpperCase();}
}
/** Optional legacy publication metadata; not an Event-finalisation gate. */
export interface EventResultsRelease {state:'COLLECTING'|'PREPARING'|'BLOCKED'|'READY'|'RELEASED';revision?:number;publishedAt?:string|null;}
export interface CountedWarmupNote {playerId:string;matchId:string;points:number;win:boolean;resultRevision:number;sourceHash:string;otherWarmupCount:number;}
export interface EventTreasury {
  total:number;
  entries:import('../../../functions/src/engines/eventTreasury').TreasuryEntry[];
  /** Battles with a paid finishing place that is not verified, so its Gold is neither zero nor earned. */
  placementPending?:string[];
}
export interface EventHonour {kind:'HIGH_DISTINCTION'|'TROPHY'|'RARE'|'DISTINCTION';playerId:string;name:string;description:string;rank:number|null;matchIds:string[]}
/** Official positions either side of this Event only. An absent field is not a baseline. */
export type ViewerStanding={state:'RANKED';before:number;after:number}|{state:'BASELINE'|'UNRANKED'|'UNAVAILABLE'};
export interface EventRoundoff {viewerStanding?:ViewerStanding;/** The recordings of its open Battles, by Battle. */ recordings?:Record<string,import('./recordingState').RecordingState[]|null>;viewerTreasury?:EventTreasury;viewerWarmupSelection?:CountedWarmupNote|null;revision:number;/** Read before the Event started: without points, Commendations and honours. */sealed?:true;points:Array<{playerId:string;warmup:number;main:number;placement:number;emperor:number}>;showcase?:import('./eventRoundoffShowcase').EventShowcaseItem[];
  reckoning?:import('../../../functions/src/engines/reckoningStatistics').ReckoningBattleStatistics[];
  officialBattles?:{matchId:string;act:string|null;winningPlayerIds:string[];pointsState:'PENDING'|'PLACEMENTS_PENDING'|'COMPLETE'}[];
  mainSettled?:boolean;/** Concluded, and its main Battle did not take place. */ mainNotPlayed?:true;
  standingsSettled?:boolean;
  /** Won in this Event's Battles, the weightiest first. */
  honours?:EventHonour[];
}
export interface WarmupByeReview {playerId:string;challengeId:string;revision:number;confirmed:boolean;}
export interface EventRecord {
  /** Concluded, and its main Battle did not take place. */ mainNotPlayed?:true;
  finalEventEconomy?:boolean;
  warmupMode?:EventWarmupMode|null;warmupEnabled?:boolean;signupOpensAt?:string|null;warmupClosesAt?:string|null;gameConfig?:GameConfiguration|null;warmupGameConfig?:GameConfiguration|null;materialChange?:{revision:number;fields:string[];changedAt:string|null}|null;
  officialMatchIds?:string[];
  pendingWarmupChallenge?:{challengeId:string;challengerName:string;deadlineAt:string|null}|null;
  timezone?:string;scoringRules?:{modelVersion?:unknown;diplomacyEnabled?:boolean}|null;
  resultsRelease?:EventResultsRelease;artworkUrl?:string|null;bannerUrl?:string|null;tileIcon?:string|null;/** One sentence below the title. */ motto?:string|null;warmupOpensAt?:string|null;
  eventId:string; title:string; description?:string; seasonId?:string|null; status:string; startsAt:string|null; endsAt?:string|null;
  signupDeadlineAt?:string|null; checkInOpensAt?:string|null; checkInClosesAt?:string|null; maxParticipants?:number|null;
  confirmedCount?:number; waitingListCount?:number; waitingListEnabled?:boolean; competitionStyle?:string|null;
  viewer?:{rsvp:string;signupState:string;attendanceStatus:string}; roster?:PlayerRecord[]|null;
}
export class LeagueEvent {
  constructor(readonly record:EventRecord) {}
  get id(){return this.record.eventId;}
  countdown(now=Date.now()){
    if(!this.record.startsAt)return 'DATE TO BE ANNOUNCED';
    const remaining=Date.parse(this.record.startsAt)-now;
    if(!Number.isFinite(remaining))return 'DATE TO BE ANNOUNCED';
    if(remaining<=0)return this.record.status==='COMPLETED'?'COMPLETE':'EVENT DAY';
    const minutes=Math.ceil(remaining/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24);
    const count=(n:number,unit:string)=>String(n)+' '+unit+(n===1?'':'S');
    if(remaining>72*3600000)return count(days,'DAY');
    if(remaining>=24*3600000)return count(days,'DAY')+' · '+count(hours%24,'HOUR');
    return count(hours,'HOUR')+' · '+count(minutes%60,'MINUTE');
  }
  canRsvp(now=Date.now()){
    return ['PUBLISHED','ACTIVE'].includes(this.record.status)&&(!this.record.signupOpensAt||Date.parse(this.record.signupOpensAt)<=now)&&(!this.record.signupDeadlineAt||Date.parse(this.record.signupDeadlineAt)>=now);
  }
  canCheckIn(now=Date.now()){
    const e=this.record;
    return !e.officialMatchIds?.length&&['PUBLISHED','ACTIVE'].includes(e.status)&&e.viewer?.rsvp==='YES'&&e.viewer.signupState==='CONFIRMED'&&e.viewer.attendanceStatus!=='CHECKED_IN'&&!!e.checkInOpensAt&&Date.parse(e.checkInOpensAt)<=now&&(!e.checkInClosesAt||Date.parse(e.checkInClosesAt)>now);
  }
}
/** `challengeArchetype` comes from the server, only for a Battle without an Event and only to whom it may be told. */
export interface MatchRecord {/** The recordings of its open Games. Missing: nothing to tell. Null: they could not be read. */ recordings?:import('./recordingState').RecordingState[]|null;challengeArchetype?:string;warmupMode?:EventWarmupMode|null;mercenary?:boolean;finalReckoning?:boolean;officialWinningPlayerIds?:string[]|null;replacementMatchId?:string|null;warmupScoringPolicy?:string|null;warmupCountedPlayerIds?:string[];processingState?:string|null;
  opponentKind?:string;aiOpponent?:{difficulty:string};aiParticipation?:{state:string};playOpensAt?:string|null;playClosesAt?:string|null;scoringAct?:string|null;scoringRules?:Record<string,unknown>|null;scoringState?:string|null;scoringBreakdown?:Array<{playerId:string;matchCompletion:number;matchWin:number;placement:number;emperor:number;placementState:string}>;matchId:string;eventId?:string|null;seasonId?:string|null;format:string|null;status:string;draftRequired?:boolean;completedAt?:string|null;seriesRule?:{maxGames:number;gamesRequiredToWin:number};participants:(PlayerRecord&{team?:number|null;slot?:number})[];result?:{winningPlayerIds?:string[];revision?:number;winners?:PlayerRecord[]}|null;}
export interface CivilizationDraftTurnRecord {index:number;playerId:string;team:number|null;slot:number;status:'PENDING'|'COMPLETED';civilization:string|null;}
export interface CivilizationDraftSelectionRecord {turnIndex:number;playerId:string;team:number|null;civilization:string;}
export interface CivilizationDraftRecord {
  draftId:string;ruleVersion:'AOF_CIV_DRAFT_V1';status:'ACTIVE'|'COMPLETED'|'VOID';revision:number;stateVersion:number;gameNumber:number;
  turnOrder:'RANDOM'|'SLOT'|'TEAM_INTERLEAVED'|'TEAM_SNAKE';reusePolicy:'RESET_EACH_GAME'|'PLAYER_UNIQUE_IN_MATCH'|'TEAM_UNIQUE_IN_MATCH'|'MATCH_UNIQUE';
  uniqueWithinGame:boolean;pool:string[];available:string[];viewerAvailable:string[];currentTurnIndex:number|null;
  turns:CivilizationDraftTurnRecord[];selections:CivilizationDraftSelectionRecord[];viewerCanPick:boolean;
}
export interface ReplayPlayerMapping {replaySlot:number;sourceName:string;playerId:string;}
export interface ReplayUploadResult {success:boolean;alreadyProcessed:boolean;matchId:string;gameId:string;statisticsId:string;sourceHash:string;playerMapping:ReplayPlayerMapping[];resultQualification:string;replayStatisticsRevision?:number;}
export interface RecordingUploadReceipt {
  success:boolean;uploadId:string;matchId:string;gameId:string;receivedAt:number;fileName?:string;
  state:'RECEIVING'|'RECEIVED'|'PROCESSING'|'READY'|'PENDING_VERSION'|'FAILED'|'CANCELLED';canCancel:boolean;message:string|null;
}
export interface ReplayStatisticsResult {success:boolean;matchId:string;gameId:string;statisticsId:string;playerMapping:ReplayPlayerMapping[];resultQualification:string;statistics:any;diplomacyReview?:any;officialOutcome?:any;socialIncidents?:any;}

/** A deliberately opt-in nonproduction browser E2E administrative surface. */
export interface NativeValidationCandidateResult {
  success:true;state:'VALIDATED_NOT_READY';activated:false;candidateId:string;sourceHash:string;
  matchId:string;gameId:string;readyBlockers:string[];alreadyProcessed:boolean;
}
export interface NativeE2eEnvironmentStatus {
  contract:'AOF_STAGING_E2E_PREFLIGHT_V1';project:string;matchId:string;gameId:string;
  expectedCommit:string;flags:Record<string,boolean>;blockers:string[];
  configReady:boolean;validationReady:boolean;validationBlockers:string[];
  rollbackReady:boolean;caveat:string;
}
export interface NativeE2eReview {
  contract:'AOF_NATIVE_E2E_REVIEW_V1';matchId:string;gameId:string;candidateId:string;
  candidateState:'VALIDATED_NOT_READY'|'PUBLISHED_READY'|'ROLLED_BACK';
  sourceHash:string;statisticsSha256:string;originalSha256:string|null;originalBytes:number;
  recordedEventsSha256:string|null;
  sourcePlayers:{playerId:string;replaySlot:number;sourceName:string}[];
  matchFormat:string|null;matchStatus:string|null;gameStatus:string|null;
  expectedActiveSourceHash:string|null;expectedStatisticsRevision:number;
  expectedResultRevision:number|null;officialQualification:string;officialReason:string|null;
  officialSource:string|null;officialOutcomeType:string|null;
  officialWinnerPlayerIds:string[]|null;candidatePublishEligible:boolean;nativeSourceIsActive:boolean;
}
export interface NativeE2ePublishRequest {
  operation:'PUBLISH'|'ROLLBACK';matchId:string;gameId:string;candidateId:string;
  sourceHash:string;expectedArtifactSha256:string;expectedActiveSourceHash:string|null;
  expectedStatisticsRevision:number;expectedResultRevision:number;reason:string;
}
export interface NativeE2ePublicationResult {success:true;state:'READY'|'ROLLED_BACK';sourceHash:string;replayStatisticsRevision:number;alreadyPublished?:boolean;alreadyRolledBack?:boolean;}

/** Native source detail is a separate, byte-bounded player-facing read contract. */
export interface ActiveNativeDetailRequest {
  matchId:string;gameId:string;mode:'list'|'fragment';replaySlot:number;group:string;
  offset?:number;pageSize?:number;reference?:string;field?:string;expectedArtifactSha256?:string;
}
export interface ActiveNativeBattleRecordQuery {
  matchId:string;gameId:string;mode:'overview'|'page'|'fragment';
  section?:string;offset?:number;index?:number;expectedArtifactSha256?:string;expectedReviewRevision?:string;
}
export interface ActiveNativeBattleRecordResult {
  success:true;state:'READY';delivery:'NATIVE_BOUNDED_V1';version:string;
  matchId:string;gameId:string;statisticsId:string;artifactSha256:string;reviewRevision:string;
  mode:'overview'|'page'|'fragment';section?:string;
  source?:Record<string,unknown>;
  matchFacts?:{modelVersion?:string;observedDurationMs?:number|null;mapName?:string|null;mapId?:number|null;rules?:Record<string,unknown>};
  officialOutcome?:{qualification?:string;winnerPlayerIds?:string[]|null;loserPlayerIds?:string[]|null;resultRevision?:number|null};
  social?:{status:string;reason?:string;neutralObservations?:number;neutralIncidents?:number;socialIncidents?:number;decisions?:number;deeds?:number;productionScoringEnabled?:boolean};
  diplomacy?:{status:string;reason?:string;commandCount?:number;knownPairSegmentCount?:number;unknownPairSegmentCount?:number};
  total?:number;offset?:number;
  entries?:Array<{index:number;id:string|null;category:string|null;atMs:number|null;pairPlayerIds:number[]|null;status?:string|null;role?:string|null}>;
  nextOffset?:number|null;index?:number|null;
  chunkBase64?:string;totalBytes?:number;contentSha256?:string;complete?:boolean;
}
export interface ActiveNativeDetailResult {
  success:true;delivery:'NATIVE_BOUNDED_V1';state:'READY';artifactSha256:string;
  mode:'list'|'fragment';matchId:string;gameId:string;statisticsId:string;
  replaySlot:number;group:string;total?:number;
  entries?:Array<{reference:string;id:string|null;startedAtMs:number|null;endedAtMs:number|null}>;
  nextOffset:number|null;reference?:string;field?:string;
  chunkBase64?:string;contentSha256?:string;totalBytes?:number;complete?:boolean;
}
export interface PendingGameResultClaim {
  submissionId:string;submittedBy:PlayerRecord;
  status:string;outcome:{type?:string;winnerTeam?:number|null;winnerPlayerId?:string|null;winnerPlayerIds?:string[]}|null;
}
export interface RetainedSpecialReview {uploadId:string;sha256:string;submissionRevision:string;}
export interface GameRecord {/** Null: nothing to tell. Missing from a live answer: it could not be read. */ recording?:import('./recordingState').RecordingState|null;gameConfig?:GameConfiguration|null;/** Administrator only, while a recording can be judged. */ recordingReview?:import('./recordingNames').MapReview;/** The official result was accepted on another map than the announced. */ mapException?:{announcedMaps:string[];recordedMap:string|null};officialWinningPlayerIds?:string[]|null;activeResultDisputeId?:string|null;outcomeQualification?:{state:string;reason?:string|null};timingReviewRequests?:{requiresTimingReview?:boolean;reviewRevision?:string;submissionId:string;submittedBy:PlayerRecord;outcome:Record<string,unknown>|null}[];retainedReview?:{uploadId:string;fileName:string}|null;gameId:string;gameNumber:number;status:string;viewerSubmission?:PendingGameResultClaim|null;confirmationRequests?:PendingGameResultClaim[];players:(PlayerRecord&{team?:number|null;slot?:number;civilization?:string|null;/** What the recording proves was played, once the result is official. */ playedCivilization?:string|null})[];draftRequired?:boolean;draft?:CivilizationDraftRecord|null;result:{revision:number;winningPlayerIds:string[]}|null;resultDisputeOpen:boolean;replay?:{placementReason?:string|null;statisticsId?:string|null;statisticsState?:string|null;statisticsRevision?:number|null;statisticsDelivery?:'LEGACY'|'NATIVE_BOUNDED_V1';nativeSocialRecordAvailable?:boolean;nativePlayerMapping?:Array<{playerId:string;replaySlot:number}>|null};}
/** Who won, by the official result: the one reading for every page. The lists, the Event and the Battle itself name the
 * winners in different fields. Null: no official winner, whatever a recording says. */
export function officialWinners(match:Pick<MatchRecord,'status'|'replacementMatchId'|'officialWinningPlayerIds'|'result'>):string[]|null{
  if(match.status!=='COMPLETED'||match.replacementMatchId)return null;
  const ids=match.officialWinningPlayerIds!==undefined?match.officialWinningPlayerIds:
    match.result?.winningPlayerIds??match.result?.winners?.map(player=>player.playerId);
  return ids?.length?ids:null;
}
/** The Season points one player took from a Battle. Null until they are known: never a zero in their place. */
export function battlePoints(match:MatchRecord,playerId:string):number|null{
  if(!officialWinners(match)||match.scoringState==='PENDING'||match.scoringState==='DISPUTED')return null;
  const row=match.scoringBreakdown?.find(entry=>entry.playerId===playerId);
  if(!row||row.placementState==='PENDING')return null;
  return row.matchCompletion+row.matchWin+row.placement+row.emperor;
}
export interface MatchDetail {match:MatchRecord;games:GameRecord[];viewer:{battleGold?:EventTreasury["entries"]|null;playerId:string;isParticipant:boolean};}
export interface EventWarmupInvitation {
  mercenary?:boolean;
  challengeId:string;status:string;challengerName?:string;guestName?:string;challengerPlayerId:string;guestPlayerId:string;deadlineAt:string|null;
  participantIds?:string[];acceptedPlayerIds?:string[];cancellationPlayerIds?:string[];matchId?:string|null;formatIndex?:number;option?:EventWarmupOption|null;
}
export interface EventWarmupDetail {
  mercenaryOpponents?:PlayerRecord[];
  configured:boolean;mode?:EventWarmupMode|null;formats?:EventWarmupOption[];challengeOpen?:boolean;eligibleOpponents?:PlayerRecord[];
  schedule:{status:string;unpairedPlayerId:string|null}|null;map:string|null;guestAcceptanceDeadlineAt:string|null;
  eligibleGuests:PlayerRecord[];replacementGuests?:PlayerRecord[];challenges:EventWarmupInvitation[];isGuest:boolean;
}
export interface EventDetail {
  formationRecovery?:{planId:string|null;reviewer:boolean;problem:string|null};
  pairingPlan?:{planId:string;reviewRevision:string;stale?:boolean;sittingOut?:PlayerRecord[];status:string;pairingMode:string;sittingOutPlayerIds:string[];matches:{format:string;participants:(PlayerRecord&{team:number|null})[]}[]}|null;warmup?:EventWarmupDetail;finalisation?:{notices?:{matchId:string;message:string}[];canFinalise:boolean;blockers:{kind:string;matchId?:string;message:string}[];revision:number;finalisedAt:string|null;
  /** The separate way for an Event in which nobody can play a main Battle any more. After closing: the administrator's reason. */
  withoutMain?:{closed:true;reason:string|null}|{closed:false;allowed:boolean;blockers:{kind:string;matchId?:string;message:string}[];present:number}|null}|null;roundoff?:EventRoundoff;event:EventRecord;viewer:{playerId:string;role?:'PLAYER'|'ADMIN';rsvp:string;signupState:string;attendanceStatus:string};signup:{confirmedCount:number;waitingListCount:number;rosterVisible:boolean;confirmed:(PlayerRecord&{attendanceStatus?:string})[]|null};matches:MatchRecord[];}
export interface Competition {matchesPlayed:number;matchesWon:number;matchesLost:number;}
/** One award in a player's book. `rank` runs from 1, Initiate, to 4, Elite. */
export interface AchievementSummary {awardId:string;achievementId?:string|null;name:string;description:string;rank?:number|null;scope?:string|null;firstAwardedAt?:string|null;
  /** Set on what everyone sees; the owner's own collection has none. */
  kind?:'HIGH_DISTINCTION'|'TROPHY'|'RARE'|'EPITHET'|'DISTINCTION';
  /** The Battles a High Distinction was earned in, each named by its Event. */
  battles?:{matchId:string;title:string}[];}
export interface LeagueRecordSummary {code:string;name?:string;direction?:string;unit?:string;value?:number|null;holders?:Array<{playerId?:string;value?:number;matchId?:string;gameId?:string}>;}
export interface RelationshipTrackSummary {status:string;state:string;stageId:string|null;historicalPeakStageId:string|null;}
export interface RelationshipChronicleEntry {entryId:string;matchId:string|null;eventId:string|null;seasonId:string|null;playedAt:string|null;kind:string;title:string;text:string;relation:string|null;tracksTouched:string[];}
export interface PlayerRelationshipSummary {pairId:string;otherPlayer:PlayerRecord;relationshipEngineVersion:string|null;relationshipRulesConfigured:boolean;tracks:{rivalry:RelationshipTrackSummary;hostility:RelationshipTrackSummary;bond:RelationshipTrackSummary};chronicle:RelationshipChronicleEntry[];}
/** What a player decided to wear beside their name. Trophies held are always worn (14 §17). */
export interface WornChoice {title:'NEWEST'|'NONE'|{awardId:string};medals:'NEWEST'|'NONE'|{awardId:string}[]}
export interface PlayerProfile {
  /** Only on the player's own profile. */
  wornChoice?:WornChoice;
  player:PlayerRecord&{membershipStatus?:string;goldBalance?:number};
  lifetime:{competition:Competition|null;recordsHeld?:LeagueRecordSummary[]};
  activeSeason:{competition:Competition|null;leaguePoints:number;recordsHeld?:LeagueRecordSummary[]}|null;
  achievements:AchievementSummary[];
  achievementCollection?:AchievementSummary[];
  chronicleShowcase?:{selectedRecords:LeagueRecordSummary[]};
  opponents:{player:PlayerRecord;matchesTogether:number;wins:number;losses:number}[];
  teammates:{player:PlayerRecord;matchesTogether:number;wins:number;losses:number}[];
  relationships?:PlayerRelationshipSummary[];
}
export interface ChronicleContributionMark {track:'RIVALRY'|'HOSTILITY'|'BOND'|'GALLANTRY'|'CRUELTY'|'CHIVALRY'|string;actorPlayerId:string;family:string;units:number;exception:string|null;}
export interface PlayerChronicleEntry {
  entryId:string;battleId:string;eventId:string|null;seasonId:string|null;playedAtMs:number|null;
  rubric:string;title:string;paragraphs:string[];sourceBeatIds:string[];sourceEventIds:string[];evidenceKinds:string[];
  relationshipMarks:ChronicleContributionMark[];reputationMarks:ChronicleContributionMark[];exposureContext:string|null;
  significance?:PlayerChronicleBookEntry['significance'];alignment?:PlayerChronicleBookEntry['alignment'];
}
export interface PlayerChronicleRelationshipPage {
  pairId:string;counterpartPlayerId:string;
  relationship:{sourceModelVersion:string;shadow:true;tracks:Record<string,{currentStage:number;historicalPeak:number;battleIds:string[];directedActors:string[];exceptionalDirectedLevels?:Record<string,number>}>};
  exposure:{gameIds?:string[];battleIds?:string[];contexts?:string[];lastOrder?:number|null}|null;
  entries:PlayerChronicleEntry[];
}
export interface PlayerChronicleProjection {
  modelVersion:'AOF_PLAYER_CHRONICLE_V1'|string;ownerPlayerId:string;status:'AVAILABLE'|'UNAVAILABLE';pages:PlayerChronicleRelationshipPage[];
  reputation:{sourceModelVersion:string;shadow:true;tracks:Record<string,unknown>}|null;reason?:string;
  policy?:{relationshipAndReputationStagesAreShadow?:boolean;proseUsesQualifiedSocialEvidence?:boolean;coPresenceCreatesOnlyFirstRecord?:boolean};
}
export interface PlayerChronicleBookEntry {
  sceneId?:string;sceneRevision?:string;resultStatus?:'OFFICIAL'|'UNRESOLVED';chronologyStatus?:'QUALIFIED'|'UNRESOLVED';
  result?:import('../../../functions/src/domain/socialV1').Outcome;
  entryId:string;battleId:string;eventId:string|null;seasonId:string|null;playedAtMs:number|null;
  rubric:string;title:string;paragraphs:string[];
  significance?:'ORDINARY'|'NOTEWORTHY'|'DEVELOPMENT'|'TURNING';alignment?:'OPPOSED'|'TOGETHER'|null;
}
export interface PlayerChronicleBookPage {pairId:string;counterpartPlayerId:string;entries:PlayerChronicleBookEntry[];}
export interface PlayerChronicleBookProjection {
  modelVersion:'AOF_PLAYER_CHRONICLE_V1'|string;ownerPlayerId:string;status:'AVAILABLE'|'UNAVAILABLE';reason?:string;
  pages:PlayerChronicleBookPage[];
  policy?:{proseUsesQualifiedSocialEvidence?:boolean;coPresenceCreatesOnlyFirstRecord?:boolean};
}
export interface PlayerChronicleResponse {
  success:true;status:'AVAILABLE'|'PARTIAL';chronicle:PlayerChronicleBookProjection;names:Record<string,string>;
  coverage:{completedBattles:number;readableAcceptedGames:number;excludedGames:number;opportunityCompleteness:boolean};
  /** The Unbroken's remembrance, present only while the feature is on: one entry per Season with its final valid streak.*/
  unbroken?:{version:string;state:'AVAILABLE'|'PENDING';remembrances:Array<{id:string;seasonId:string;streak:number|null;status:string;active:boolean}>};
}
export interface SocialHistoryResponse {
  success:true;status:'AVAILABLE'|'PARTIAL';chronicle:PlayerChronicleProjection;names:Record<string,string>;
  excluded:Array<{gameIdentity:string;reason:string}>;
  coverage:{completedBattles:number;readableAcceptedGames:number;excludedGames:number;stageMeaning:string;opportunityCompleteness:boolean};
  history?:unknown;
}
export interface EmperorsFavorPrintable {code:string;emperor:string;serialNumber:number;total:number;printLabel:string;}
export interface EmperorsFavorBatch {batchId:string;batchName:string;count:number;favors:EmperorsFavorPrintable[];}
/** Until the Grand Opening, once a trophy has a holder. `unclaimed` trophies stay unnamed. */
export interface TrophyCaseData {held:{name:string;holder:string;record:string}[];unclaimed:number}
/** A planned Event the administrator lets players glimpse. */
export interface EventTease {icon:string|null;title:string|null}
export interface LeagueSnapshot {announcements?:import('./announcements').Announcement[];teasers?:EventTease[];trophies?:TrophyCaseData;seasonPlan?:SeasonPlan|null;pastSeasons?:PastSeason[];revelation?:{open:boolean;openedAt:string|null};membership:Membership;viewer:PlayerRecord|null;season:{seasonId:string;name:string;status:string;currentEmperorPlayerId?:string|null}|null;emperor:PlayerRecord|null;enteredSeason:boolean;hasLeagueHistory:boolean;standings:PlayerRecord[];players:PlayerRecord[];events:EventRecord[];matches:MatchRecord[];}
export const emptySnapshot=():LeagueSnapshot=>({membership:'SIGNED_OUT',viewer:null,season:null,emperor:null,enteredSeason:false,hasLeagueHistory:false,standings:[],players:[],events:[],matches:[]});
export const OPEN_BATTLE_STATUSES=['READY','ACTIVE','AWAITING_CONFIRMATION'] as const;
export function isBattleOpen(status:string|null|undefined){
  return OPEN_BATTLE_STATUSES.includes((status??'') as typeof OPEN_BATTLE_STATUSES[number]);
}
const closedMatch=(match:MatchRecord)=>!!match.replacementMatchId||['CANCELLED','VOID','SUPERSEDED','PROPOSED'].includes(match.status);
/** What an Event still holds for the viewer: 0 the check-in is open now, 1 their Main Battle can be played now, 2 something lies ahead, 3 nothing of theirs, but the Event itself goes on; null when it is over.
 * A Warmup never decides alone: neither a finished one nor one under review says anything about the Main Battle. */
function eventClaim(event:EventRecord,matches:MatchRecord[],viewerId:string|undefined,now:number):0|1|2|3|null{
  if(!['PUBLISHED','ACTIVE'].includes(event.status))return null;
  const at=(value:string|null|undefined)=>Date.parse(value??''),ahead=!(at(event.startsAt)<=now),place=event.viewer;
  const battles=matches.filter(match=>match.eventId===event.eventId&&!closedMatch(match)),mains=battles.filter(isMainEventMatch);
  const own=(match:MatchRecord)=>!!viewerId&&match.participants.some(player=>player.playerId===viewerId);
  const unsettled=(match:MatchRecord)=>isBattleOpen(match.status)||match.status==='SCHEDULED',lapsed=(match:MatchRecord)=>at(match.playClosesAt)<=now;
  const main=mains.filter(match=>own(match)&&unsettled(match)&&!lapsed(match));
  if(viewerId&&new LeagueEvent(event).canCheckIn(now))return 0;
  if(main.some(match=>awaitsPlay(match)&&['READY','ACTIVE'].includes(match.status)&&!(at(match.playOpensAt)>now)))return 1;
  if(main.length)return 2;
  if(viewerId&&place&&place.attendanceStatus!=='NO_SHOW'){
    const settled=mains.some(own)||!!event.officialMatchIds?.length&&!ahead;
    // A confirmed place waits for its check-in, then for its pairing.
    if(place.rsvp==='YES'&&!settled&&(ahead||['CHECKED_IN','LATE_ADDED'].includes(place.attendanceStatus)))return 2;
    if(place.rsvp==='UNANSWERED'&&ahead&&!(at(event.signupDeadlineAt)<now))return 2;
    if(event.warmupEnabled!==false&&battles.some(match=>isWarmupMatch(match)&&own(match)&&awaitsPlay(match)&&['READY','ACTIVE'].includes(match.status)&&!((Number.isFinite(at(match.playClosesAt))?at(match.playClosesAt):at(event.warmupClosesAt))<=now)))return 2;
  }
  return ahead||event.status==='ACTIVE'||mains.some(unsettled)?3:null;
}
/** The one next Event of the viewer, the same on every page. */
export function currentLeagueEvent(snapshot:Pick<LeagueSnapshot,'viewer'|'events'|'matches'>,now=Date.now()){
  const start=(event:EventRecord)=>event.startsAt&&Number.isFinite(Date.parse(event.startsAt))?Date.parse(event.startsAt):Infinity;
  return snapshot.events.map(event=>({event,claim:eventClaim(event,snapshot.matches,snapshot.viewer?.playerId,now)}))
    .filter((row):row is {event:EventRecord;claim:0|1|2|3}=>row.claim!=null)
    .sort((a,b)=>a.claim-b.claim||(start(a.event)===start(b.event)?0:start(a.event)-start(b.event))||a.event.eventId.localeCompare(b.event.eventId))[0]?.event;
}
/** The moments at which the next Event, or what the viewer may do in it, can change. */
export const eventMoments=(snapshot:Pick<LeagueSnapshot,'events'|'matches'>)=>[
  ...snapshot.events.flatMap(event=>[event.signupOpensAt,event.signupDeadlineAt,event.checkInOpensAt,event.checkInClosesAt,event.warmupOpensAt,event.warmupClosesAt,event.startsAt]),
  ...snapshot.matches.filter(match=>isBattleOpen(match.status)).flatMap(match=>[match.playOpensAt,match.playClosesAt])];
export function canBrowseLeague(snapshot:Pick<LeagueSnapshot,'membership'|'enteredSeason'|'hasLeagueHistory'>){return snapshot.membership==='ACTIVE'&&(snapshot.enteredSeason||snapshot.hasLeagueHistory);}
export function canCheckDraw(snapshot:LeagueSnapshot,id:string){
  return snapshot.membership==='ACTIVE'&&!!snapshot.viewer&&snapshot.viewer.playerId===snapshot.emperor?.playerId&&
    snapshot.events.some(e=>e.eventId===id&&['PUBLISHED','ACTIVE'].includes(e.status)&&!e.officialMatchIds?.length);
}
export interface LeagueRepository {
  seasonHonours?(seasonId:string):Promise<SeasonHonours>;
  requestBattleReckoningReview?(matchId:string,fallenPlayerId:string):Promise<import('./battleReckoning').BattleReckoning>;
  warmupByeReviews?(eventId:string):Promise<{reviews:WarmupByeReview[]}>;
  reviewWarmupBye?(eventId:string,review:WarmupByeReview,decision:'CONFIRM'|'WITHDRAW',reason:string):Promise<unknown>;
  battleReckoningReviews?(matchId:string):Promise<{claims:import('./battleReckoning').ReckoningReviewClaim[]}>;
  resolveBattleReckoningReview?(matchId:string,claim:import('./battleReckoning').ReckoningReviewClaim,
    decision:'UPHOLD'|'REJECT',reason:string):Promise<{resolved:boolean}>;
  battleReckoning?(matchId:string):Promise<import('./battleReckoning').BattleReckoning>;
  submitBattleReckoning?(matchId:string,testimony:import('./battleReckoning').BattleTestimony):Promise<import('./battleReckoning').BattleReckoning>;
  seasonSetup?():Promise<import('./seasonAdministration').SeasonAdministrationData>;
  createSeason?(input:import('./seasonAdministration').SeasonCreationInput):Promise<{success?:boolean;seasonId:string;status:'DRAFT'}>;
  activateSeason?(seasonId:string,requestId:string,goldPolicyFingerprint:string|null):Promise<void>;
  seasonClosing?(seasonId:string):Promise<import('./seasonAdministration').SeasonClosing>;
  closeSeason?(seasonId:string,requestId:string):Promise<void>;
  reopenSeason?(seasonId:string,requestId:string,reason:string):Promise<void>;
  cancelEvent?(eventId:string,reason:string):Promise<void>;
  /** `data`: the prepared JPEG in base64. Gives back its link. */
  uploadEventPicture?(kind:import('../../../functions/src/domain/eventTile').EventPictureKind,data:string):Promise<{url:string}>;
  manageEvent?(eventId:string,changes:Record<string,unknown>|import('./eventAdministration').EventEditorValues,options?:Record<string,unknown>):Promise<import('./eventAdministration').EventManagementPreview>;
  manageEventRoster?(eventId:string,input:Record<string,unknown>):Promise<void>;
  adjustWarmupPairings?(eventId:string,input:Record<string,unknown>):Promise<import('./eventAdministration').WarmupAdjustmentPreview>;

  createEvent?(input:Record<string,unknown>):Promise<{eventId:string}>;
  publishEvent?(eventId:string):Promise<void>;
  markEventAttendance?(eventId:string,playerId:string,status:"LATE_ADDED"|"NO_SHOW",reason:string):Promise<void>;
  adjustMainEventBattle?(eventId:string,input:{matchId:string;requestId:string;removePlayerId:string;addPlayerId:string;reason:string;confirmUnplayed:true}):Promise<void>;
  approveEventPairing?(eventId:string,planId:string,reviewRevision:string):Promise<void>;
  reviewRecordingResult?(matchId:string,gameId:string,sourceHash:string,outcome:Record<string,unknown>,reason:string,playedWithinWindow:boolean,mapException?:import('./recordingNames').MapExceptionInput):Promise<void>;
  resolveResultDispute?(matchId:string,gameId:string,disputeId:string,resolution:"UPHOLD"|"CORRECT",outcome:Record<string,unknown>,reason:string,expectedSourceHash?:string,mapException?:import('./recordingNames').MapExceptionInput):Promise<void>;
  finalizeSeries?(matchId:string,expectedResultRevision:number,reason:string):Promise<void>;
  retryResultProcessing?(matchId:string,reason:string):Promise<void>;
  confirmStarters?(matchId:string,starterPlayerIds:string[],reason:string,confirmUnplayed?:boolean):Promise<void>;
  bindReplayParticipants?(matchId:string,gameId:string,bindings:{playerId:string;sourceName:string}[],reason:string,expectedRevision?:number):Promise<{success:boolean;revision:number;readingAgain:boolean}|void>;
  /** Emperor only. */
  recordingNames?(matchId:string,gameId:string):Promise<import('./recordingNames').RecordingNames>;
  readonly mode:'preview'|'live';
  assignUnpairedWarmup?(eventId:string,opponentPlayerId:string,reason:string):Promise<void>;
  replaceWarmupOpponent?(matchId:string,withdrawnPlayerId:string,replacementPlayerId:string,reason:string):Promise<void>;
  rejectUnresolvedEventMatch?(matchId:string,reason:string):Promise<void>;
  resolveUnpairedWarmup?(eventId:string,reason:string):Promise<void>;
  configureWarmups?(eventId:string,map:string):Promise<void>;
  challengeEventWarmup?(eventId:string,requestId:string,selection:EventWarmupChallengeInput):Promise<void>;
  manageMercenaryWarmup?(eventId:string,input:{action:'OFFER'|'CONSENT'|'DECLINE';requestId?:string;
    assistedPlayerId?:string;challengeId?:string}):Promise<void>;
  respondEventWarmup?(eventId:string,challengeId:string,response:'ACCEPT'|'DECLINE'):Promise<void>;
  cancelEventWarmup?(eventId:string,challengeId:string):Promise<void>;
  challengeGuest?(eventId:string,guestPlayerId:string):Promise<void>;
  respondGuest?(eventId:string,challengeId:string,accept:boolean):Promise<void>;
  finaliseEvent?(eventId:string,expectedRevision:number):Promise<void>;
  concludeEventWithoutMain?(eventId:string,expectedRevision:number,reason:string):Promise<void>;
  resolveUnplayedMatch?(matchId:string,reason:string,confirmUnplayed?:boolean):Promise<void>;
  reviewLateWarmup?(matchId:string,gameId:string,submissionId:string,sourceHash:string|undefined,reason:string,rejectTimingEvidence?:boolean,requiresTimingReview?:boolean,retainedReview?:RetainedSpecialReview):Promise<void>;
  load():Promise<LeagueSnapshot>;signIn():Promise<void>;signOut():Promise<void>;
  requestMembership(steamName:string,discordName:string,favor:string):Promise<void>;
  generateEmperorsFavors(batchName:string,count:number):Promise<EmperorsFavorBatch>;
  enterSeason(seasonId:string):Promise<void>;
  rsvp(eventId:string,value:'YES'|'NO'):Promise<void>;checkIn(eventId:string):Promise<void>;formEventMatches(eventId:string,options?:{planId?:string;reviewRevision?:string;pairingMode:"RANDOM"|"ELO_BALANCED";force:boolean;reason:string}):Promise<void>;
  ensureCivilizationDraft(matchId:string,gameId:string):Promise<void>;pickCivilization(matchId:string,gameId:string,civilization:string):Promise<void>;resetCivilizationDraft(matchId:string,gameId:string,reason:string,rerollOrder:boolean):Promise<void>;watchCivilizationDraft(matchId:string,gameId:string,callback:()=>void):()=>void;
  stagingNativeValidate?(matchId:string,gameId:string,file:File):Promise<NativeValidationCandidateResult>;
  stagingNativeStatus?(matchId:string,gameId:string,expectedCommit:string):Promise<NativeE2eEnvironmentStatus>;
  stagingNativeReview?(matchId:string,gameId:string,candidateId:string):Promise<NativeE2eReview>;
  stagingNativePublish?(request:NativeE2ePublishRequest):Promise<NativeE2ePublicationResult>;
  submitGameResult?(matchId:string,gameId:string,outcome:{winnerTeam?:number;winnerPlayerId?:string;winnerPlayerIds?:string[]}):Promise<{submissionId:string}>;
  confirmGameResult?(matchId:string,gameId:string,submissionId:string):Promise<void>;
  stagingSubmitGameResult?(matchId:string,gameId:string,outcome:{winnerTeam?:number;winnerPlayerId?:string;winnerPlayerIds?:string[]}):Promise<{submissionId:string}>;
  stagingConfirmGameResult?(matchId:string,gameId:string,submissionId:string):Promise<void>;
  uploadReplay(matchId:string,gameId:string,file:File):Promise<ReplayUploadResult|RecordingUploadReceipt>;
  /** The newest receipt of a Battle, or the viewer's own newest one for exactly this file. */ recordingUploadStatus?(matchId:string,file?:{gameId:string;sourceHash:string}):Promise<RecordingUploadReceipt|null>;
  cancelRecordingUpload?(matchId:string,uploadId:string):Promise<RecordingUploadReceipt|null>;
  replayStatistics(matchId:string,gameId:string):Promise<ReplayStatisticsResult>;activeNativeBattleDetail?(query:ActiveNativeDetailRequest):Promise<ActiveNativeDetailResult>;activeNativeBattleRecord?(query:ActiveNativeBattleRecordQuery):Promise<ActiveNativeBattleRecordResult>;statisticsExperience(scope:import('./statistics').StatisticsScope):Promise<import('./statistics').StatisticsDataset>;
  mySocialExperience?(request:{matchId:string;gameId:string}):Promise<import('./intV1Experience').IntV1PrivateExperience>;
  canConfirmBattleOccurrence?():boolean;
  getMyBattleOccurrence?(battleId:string):Promise<import('./battleOccurrence').BattleOccurrenceRead>;
  confirmBattleOccurrence?(battleId:string,expectedSourceBinding:string,
    bounds:import('./battleOccurrence').BattleOccurrenceBound[]):Promise<{status:'PENDING'|'APPROVED';revision:number;idempotent?:boolean}>;
  /** First Inscription ceremony (design 11 section 3). Absent or resolving null means the feature is off. */
  /** Synchronous: true only when this build is pointed at an isolated ceremony environment. Gate-off builds never render
   * any ceremony or waiting overlay. */
  firstInscriptionAvailable?():boolean;
  firstInscription?():Promise<import('./firstInscription').FirstInscriptionState|null>;
  saveFirstInscriptionAnswer?(promptId:string,answerId:string,expectedRevision:number):Promise<import('./firstInscription').FirstInscriptionState>;
  completeFirstInscription?(expectedRevision:number):Promise<import('./firstInscription').FirstInscriptionState>;
  myPrivateChronicle?():Promise<PlayerChronicleResponse>;
  myCouncil?(eventId:string,seal?:import('./council').Choice,details?:boolean):Promise<import('./council').CouncilView>;
  myChronicleInvitations?():Promise<import('./privateChronicleInteractions').PrivateChronicleInvitations>;
  checkMyChronicleMoments?():Promise<{offered:boolean;reason?:string}>;
  actOnChronicleInvitation?(input:import('./privateChronicleInteractions').ChronicleInvitationAction):Promise<{success:true;revision:number;state:string;idempotent:boolean}>;
  myPersonalityHistory?():Promise<import('./privateHistory').PrivatePersonalityHistory>;
  myLivingHistory?():Promise<import('./livingHistory').LivingHistory>;
  selectEarnedIdentity?(identityId:string):Promise<import('./livingHistory').LivingHistory>;
  myRetainerStanding?():Promise<import('./retainerStanding').RetainerStanding>;
  /** One allowlisted summary of another Retainer, under the disclosure approval (default off). */
  retainerSummary?(playerId:string,summary:import('./retainerSummary').SummaryKind):Promise<import('./retainerSummary').RetainerSummary>;
  /** Formal Duels (default off). Every state, fee and turn is the server's; the client only asks and answers. */
  myWarRoomDuels?():Promise<import('./warRoomDuel').DuelsRead>;
  issueWarRoomDuel?(input:import('./warRoomDuel').DuelIssue):Promise<{contractId:string;status:string}>;
  answerWarRoomDuel?(contractId:string,revision:number,answer:import('./warRoomDuel').DuelAnswer):Promise<{contractId:string;status:string}>;
  /** Emperor only: readiness, then opening against the exact readiness reviewed and the Events confirmed. */
  adminGrandOpeningReadiness?():Promise<import('./grandOpeningAdmin').OpeningReadiness>;
  adminOpenWarRoom?(readinessRevision:string,officialEventIds:string[]):Promise<{open:true;alreadyOpen:boolean}>;
  /** Owner-private recognition (default off). */
  myHighDistinctions?():Promise<import('./recognition').HighDistinctions>;
  myUnbroken?():Promise<import('./recognition').Unbroken>;
  /** Owner-private live profile: the actual Firebase adapter authorizes this
   * capability from staging configuration; never a caller-provided player ID. */
  canReadMyPersonalityHistory?():boolean;
  /** Current SDK user UID for distinguishing onAuthStateChanged's initial
   * unchanged-user delivery from an actual logout/account replacement.
   * Absence must fail closed; the playerId and UID are different identities. */
  currentAuthUid?():string|null;
  myGameplayPreview?():Promise<import('./gameplayPreview').PrivateGameplayPreview>;
  mySocialProgression?():Promise<import('./privateProgression').PrivateProgression>;
  myHostedSocialProgression?():Promise<import('./hostedSocialProgression').HostedSocialProgression>;
  canReadMyHostedSocialProgression?():boolean;
  myGameplayCandidates?():Promise<import('./gameplayPreview').PrivateGameplayCandidates>;
  warRoom?():Promise<import('./warRoom').WarRoomData>;
  createWarRoomChallenge?(challengedPlayerId:string):Promise<void>;
  respondWarRoomChallenge?(challengeId:string,response:'ACCEPT'|'DECLINE'):Promise<void>;
  playerChronicle?():Promise<PlayerChronicleResponse>;
  setShowcasedRecords?(codes:string[]):Promise<{codes:string[]}>;
  setMyWornHonours?(choice:Partial<WornChoice>):Promise<{worn:NonNullable<PlayerRecord['worn']>;choice:WornChoice}>;
  socialHistory?():Promise<SocialHistoryResponse>;
  event(id:string):Promise<EventDetail>;match(id:string):Promise<MatchDetail>;player(id:string):Promise<PlayerProfile>;
  /** Optional split on the existing Event callable; paired capability keeps
   * preview and older repositories on their unchanged full-data path. */
  eventEssential?(id:string):Promise<EventDetail>;
  eventRoundoff?(id:string):Promise<{eventId:string;roundoff:EventRoundoff}>;
  dispute(matchId:string,gameId:string,category:string,reason:string):Promise<void>;
  onAuthChange(callback:()=>void):()=>void;
}
export class LeagueService {
  constructor(readonly repository:LeagueRepository){}
  async rsvp(snapshot:LeagueSnapshot,id:string,value:'YES'|'NO'){
    if(snapshot.membership!=='ACTIVE')throw new Error('Join the league before answering an event.');
    if(value==='YES'&&!snapshot.enteredSeason)throw new Error('Enter this season before signing up.');
    const event=snapshot.events.find(e=>e.eventId===id);
    if(!event||!new LeagueEvent(event).canRsvp())throw new Error('Sign-ups are not open for this event.');
    await this.repository.rsvp(id,value);
  }
  nextTarget(s:LeagueSnapshot){const i=s.standings.findIndex(p=>p.playerId===s.viewer?.playerId);return i>0?s.standings.slice(0,i).reverse().find(p=>p.rank==null||p.rank!==s.standings[i].rank)??null:null;}
}
export class RelationshipPolicy {
  static readonly tracks=[
    {name:'Rivalry',axis:'RECIPROCAL CONTEST',description:'Repeated, reciprocal contest between two players.',stages:['Friction','Contest','Rivalry','Nemesis']},
    {name:'Hostility',axis:'ANTAGONISM',description:'Directed antagonism that becomes a feud only when it is returned.',stages:['Tension','Grudge','Feud','Blood Feud'],secretLegendaryStage:'Internecine Strife'},
    {name:'Bond',axis:'COOPERATION',description:'Cooperation, reinforcement and meaningful support between players.',stages:['Fellowship','Comrades','Trusted Allies','Oathbound']}
  ];
  static canUnlock(e:{model:string;qualified:boolean;rivalryStage:number;hostilityStage:number}|null){return e?.model==='AOF_RELATIONSHIP_ENGINE_V2'&&e.qualified&&(e.rivalryStage>=3||e.hostilityStage>=3);}
}
export function formatName(format:string|null|undefined){
  const labels:Record<string,string>={ONE_V_ONE:'1v1',TWO_V_TWO:'2v2',THREE_V_THREE:'3v3',FOUR_V_FOUR:'4v4',ASYMMETRIC_TEAM:'Asymmetric teams',FFA:'Free-for-all',BIG_TEAM:'Team battle'};
  return format?labels[format]??format.replaceAll('_',' '):'Format to be announced';
}
/** The two pictures of an Event: the square tile, and the wide banner behind its panel and its window. Without a banner the tile serves for both. */
export const eventArtwork=(event:EventRecord):string|null=>event.artworkUrl||(isLombardia(event)?'/artwork/event-lombardia.png':null);
export const eventBanner=(event:EventRecord):string|null=>event.bannerUrl||eventArtwork(event);
export function isLombardia(event:EventRecord){return event.eventId==='E001'||/lombardia/i.test(event.title);}

export const isWarmupMatch=(m:MatchRecord)=>m.scoringAct?m.scoringAct==='WARMUP':m.format==='ONE_V_ONE';
export const isMainEventMatch=(m:MatchRecord)=>m.scoringAct?m.scoringAct==='MAIN':m.format!=='ONE_V_ONE';

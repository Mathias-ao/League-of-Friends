import {shownPlacementReason} from '../engines/ffaPlacementProducer.js';
import {isSeasonPointsVersion} from "../engines/seasonPointsBalance.js";
import {storedSeasonPoints} from "../engines/seasonPoints.js";
import {declarations,qualifyReplay,readEvidence} from '../services/evidenceReader.js';
import {matchPlayWindow} from "../services/eventTiming.js";
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { callableOptions } from "../config/runtime.js";
import { collections } from "../domain/collections.js";
import type {
  CanonicalGameResult,
  GameConfiguration,
  GamePlayer,
  MatchParticipant,
  SeriesRule,
} from "../domain/types.js";
import {
  availableCivilizationsForPlayer,
  type CivilizationDraftState,
} from "../engines/civilizationDraftEngine.js";
import { iso, playerMap, publicPlayer } from "./querySupport.js";
import {currentBoundGameOutcome,currentOfficialBattleWinners} from "../engines/recordingMatchFacts.js";
import {playedCivilizations} from '../engines/playedCivilization.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {currentMapException,recordingReview} from '../services/recordingReview.js';
import {readRecordingStates} from '../services/recordingStates.js';
import {currentSpecialReviewOriginal} from '../services/recordingIngress.js';

interface MatchDetailInput {
  matchId: string;
}

interface MatchDocument {
  gameConfigSnapshot?: GameConfiguration;
  mercenary?:unknown;
  warmupChallenge?:{mode?:string};
  warmupScoringPolicy?:string;
  opponentKind?:string;aiOpponent?:any;aiParticipation?:any;
  seasonId?: string | null;
  scoringSnapshot?:{rules?:Record<string,unknown>};
  eventEconomyTerms?:{agreement?:{balance?:{finalEventRewards?:unknown}}};
  scoringState?:string;
  scoringResultRevision?:number;
  scoringBreakdown?:unknown[];
  eventId?: string | null;
  challengeId?: string | null;
  sourceRivalryId?: string | null;
  matchNumber?: number | null;
  format?: string;
  teamSizes?: [number, number] | null;
  participants?: MatchParticipant[];
  status?: string;
  playOpensAt?:Timestamp|null;
  playClosesAt?:Timestamp|null;
  seriesRule?: SeriesRule;
  context?: Record<string, unknown> | null;
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  processingState?: string | null;
  completedAt?: Timestamp | null;
  firstCompletedAt?: Timestamp | null;
}

interface GameDocument {
  gameNumber?: number;
  status?: string;
  players?: GamePlayer[];
  gameConfigSnapshot?: GameConfiguration;
  civilizationDraftId?: string | null;
  civilizationDraftStatus?: string | null;
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  activeResultDisputeId?: string | null;
  activeReplayStatisticsId?: string | null;
  replayStatisticsState?: string | null;
  replayStatisticsRevision?: number | null;
  startedAt?: Timestamp | null;
  completedAt?: Timestamp | null;
}

interface SubmissionDocument {
  requiresTimingReview?:boolean;
  submittedBy?: string;
  outcome?: Record<string, unknown>;
  status?: string;
  submittedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

function canonicalResult(result: MatchDocument["canonicalResult"] | GameDocument["canonicalResult"]) {
  if (!result) return null;
  return {
    type: result.type ?? null,
    revision: Number(result.revision ?? 1),
    source: result.source ?? null,
    winnerTeam: result.winnerTeam ?? null,
    winnerPlayerId: result.winnerPlayerId ?? null,
    winnerPlayerIds:result.winnerPlayerIds??null,
    winningPlayerIds: Array.isArray(result.winningPlayerIds) ? result.winningPlayerIds : [],
    submittedBy: result.submittedBy ?? null,
    confirmedBy: result.confirmedBy ?? null,
  };
}

/** What a member may read of the review of a recording. The winner a recording proves is known only with the official result. */
function forReader(qualification:Record<string,unknown>|null|undefined,admin:boolean,official:boolean){
  if(!qualification||admin)return qualification??null;
  const {reviewReason:_,...shown}=qualification;
  return official?shown:{...shown,outcome:null,evidenceToken:null};
}

export const getMatchDetail = onCall<MatchDetailInput>(callableOptions, async (request) => {
  const actor = await requireLeaguePlayer(request);
  const matchId = request.data.matchId?.trim();
  if (!matchId || matchId.includes("/")) throw new HttpsError("invalid-argument", "matchId is required.");

  const matchRef = db.collection(collections.matches).doc(matchId);
  const [matchSnapshot, gamesSnapshot, playersSnapshot, draftsSnapshot] = await Promise.all([
    matchRef.get(),
    matchRef.collection("games").get(),
    db.collection(collections.players).get(),
    matchRef.collection("civilizationDrafts").get(),
  ]);
  if (!matchSnapshot.exists || matchSnapshot.data()?.status === "PROPOSED") throw new HttpsError("not-found", "Match not found.");

  const match = matchSnapshot.data() as MatchDocument;
  const eventRef=match.eventId?db.collection(collections.events).doc(match.eventId):null;
  const [event,warmupSelections]=await Promise.all([
    eventRef&&match.scoringSnapshot?.rules?.act==="WARMUP"&&!(match.playOpensAt instanceof Timestamp)?eventRef.get().then(row=>row.data()):undefined,
    eventRef&&match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1'?eventRef.collection('warmupSelections').get().then(rows=>rows.docs):[]]);
  const window=matchPlayWindow(match,event);
  const participants = Array.isArray(match.participants) ? match.participants : [];
  const viewerIsParticipant = participants.some((participant) => participant.playerId === actor.playerId);
  const canSeePendingResultClaims = viewerIsParticipant || actor.role === "ADMIN";
  // An Event announces its rules to everyone. The terms of a Duel or a Special Warmup stay with its players until it is played.
  const showsSettings=canSeePendingResultClaims||!!match.eventId&&match.warmupChallenge?.mode!=="SPECIAL";
  const players = playerMap(playersSnapshot);
  const drafts = new Map(
    draftsSnapshot.docs.map((document) => [document.id, document.data() as CivilizationDraftState]),
  );

  const readingStates=readRecordingStates(matchRef,match,window.opensAt?.toMillis()??null,gamesSnapshot.docs);
  const gameAuthorities:Parameters<typeof currentOfficialBattleWinners>[1][number][]=[];
  const gameRows = await Promise.all(gamesSnapshot.docs.map(async (gameSnapshot) => {
    const game = gameSnapshot.data() as GameDocument;
    const draft = drafts.get(gameSnapshot.id) ?? null;
    const gamePlayers = Array.isArray(game.players) ? game.players : [];
    const viewerGamePlayer = gamePlayers.find((player) => player.playerId === actor.playerId) ?? null;
    const viewerAvailableCivilizations = draft && viewerGamePlayer
      ? availableCivilizationsForPlayer(draft, actor.playerId, viewerGamePlayer.team)
      : [];
    const placementSource=game.activeReplayStatisticsId?(await readEvidence(gameSnapshot.ref,game.activeReplayStatisticsId)).row:null;
    const outcome=currentBoundGameOutcome(game,match,
      placementSource?.matchId===matchId&&placementSource?.gameId===gameSnapshot.id?placementSource:null);
    gameAuthorities.push({gameId:gameSnapshot.id,game,outcome});
    const nativeSourceActive=!!game.activeReplayStatisticsId&&qualifyReplay(
      matchId,gameSnapshot.id,match,game,game.activeReplayStatisticsId,placementSource,
      process.env.AOF_ACTIVE_NATIVE_PLAYER_READS==='1',true).kind==='NATIVE';
    const played=outcome.qualification==='OFFICIAL'&&placementSource?.state==='READY'&&placementSource.matchId===matchId&&placementSource.gameId===gameSnapshot.id?
      playedCivilizations(placementSource):null;
    const submissionsSnapshot = canSeePendingResultClaims
      ? await declarations.result.collection(gameSnapshot.ref).get()
      : null;
    await Promise.all((submissionsSnapshot?.docs??[]).map(d=>declarations.result.verified(d)));
    const submissions = submissionsSnapshot?.docs.map((document) => {
      const data = declarations.result.from(document).payload as SubmissionDocument;
      const submittedBy = data.submittedBy ?? document.id;
      return {
        submissionId: document.id,
        submittedBy: publicPlayer(submittedBy, players.get(submittedBy)),
        outcome: data.outcome ?? null,
        status: data.status ?? "UNKNOWN",
        requiresTimingReview:data.requiresTimingReview===true,
        ...(actor.role==='ADMIN'?{reviewRevision:bindingDigest(data)}:{}),
        submittedAt: iso(data.submittedAt),
        updatedAt: iso(data.updatedAt),
      };
    }) ?? [];
    const viewerSubmission = submissions.find((submission) => submission.submittedBy.playerId === actor.playerId) ?? null;
    const confirmationRequests = viewerIsParticipant
      ? submissions.filter((submission) => (
        submission.submittedBy.playerId !== actor.playerId && submission.status === "PENDING_CONFIRMATION"
      ))
      : [];
    const retained=actor.role==='ADMIN'&&submissions.some(submission=>submission.status==='PENDING_ADMIN_REVIEW'&&submission.requiresTimingReview)?
      await currentSpecialReviewOriginal(matchRef,gameSnapshot.id,match,game):null;

    const {recordings}=await readingStates;
    const exception=outcome.qualification==='OFFICIAL'?currentMapException(game):null;
    const recorded=placementSource?.state==='READY'&&placementSource.matchId===matchId&&placementSource.gameId===gameSnapshot.id;
    const reviewable=actor.role==='ADMIN'&&outcome.qualification!=='OFFICIAL'&&match.opponentKind!=='AI'&&recorded;
    return {
      gameId: gameSnapshot.id,
      gameNumber: Number(game.gameNumber ?? 0),
      status: game.status ?? "UNKNOWN",
      startedAt: iso(game.startedAt),
      completedAt: iso(game.completedAt),
      players: gamePlayers.map((gamePlayer) => ({
        ...publicPlayer(gamePlayer.playerId, players.get(gamePlayer.playerId)),
        team: gamePlayer.team,
        slot: gamePlayer.slot,
        color: gamePlayer.color,
        civilization: gamePlayer.civilization,
        // What the recording proves was played, once the result is official. The choice before the Game stays beside it.
        ...(played?{playedCivilization:played.get(gamePlayer.playerId)??null}:{}),
        civilizationSelection: gamePlayer.civilizationSelection,
        position: gamePlayer.position,
      })),
      ...(showsSettings||recorded||game.canonicalResult?{gameConfig:game.gameConfigSnapshot??match.gameConfigSnapshot??null}:{}),
      draftRequired: game.gameConfigSnapshot?.civilizations.mode === "DRAFT",
      draft: draft ? {
        draftId: gameSnapshot.id,
        ruleVersion: draft.ruleVersion,
        status: draft.status,
        revision: draft.revision,
        stateVersion: draft.stateVersion,
        gameNumber: draft.gameNumber,
        turnOrder: draft.turnOrder,
        reusePolicy: draft.reusePolicy,
        uniqueWithinGame: draft.uniqueWithinGame,
        pool: draft.pool,
        available: draft.available,
        viewerAvailable: viewerAvailableCivilizations,
        currentTurnIndex: draft.currentTurnIndex,
        turns: draft.turns,
        selections: draft.selections,
        viewerCanPick: Boolean(
          viewerGamePlayer
          && draft.status === "ACTIVE"
          && draft.currentTurnIndex != null
          && draft.turns[draft.currentTurnIndex]?.playerId === actor.playerId
        ),
      } : null,
      result: canonicalResult(game.canonicalResult),
      officialWinningPlayerIds:outcome.qualification==='OFFICIAL'?outcome.winnerPlayerIds:null,
      resultDisputeOpen: Boolean(game.activeResultDisputeId),
      activeResultDisputeId:actor.role==='ADMIN'?game.activeResultDisputeId??null:null,
      /** Null when there is nothing to tell. Missing when it could not be read. */
      ...(recordings===null?{}:{recording:recordings?.find(state=>state.gameId===gameSnapshot.id)??null}),
      /** Accepted by the Emperor although the recording proves another map. */
      ...(exception?{mapException:{announcedMaps:exception.announcedMaps,recordedMap:exception.recordedMap}}:{}),
      ...(reviewable?{recordingReview:recordingReview(match,game,placementSource!)}:{}),
      // The Emperor's written reason is for the Emperor.
      outcomeQualification:forReader(placementSource?.outcomeQualification,actor.role==='ADMIN',outcome.qualification==='OFFICIAL'),
      replay: {
        statisticsId: game.activeReplayStatisticsId ?? null,
        statisticsState: game.replayStatisticsState ?? null,
        statisticsRevision: game.replayStatisticsRevision ?? null,
        statisticsDelivery:nativeSourceActive?'NATIVE_BOUNDED_V1':'LEGACY',
        nativeSocialRecordAvailable:nativeSourceActive&&process.env.AOF_ACTIVE_NATIVE_SOCIAL_READS==='1',
        nativePlayerMapping:nativeSourceActive?(placementSource?.playerMapping??[]).map((p:any)=>({playerId:p.playerId,replaySlot:p.replaySlot})):null,
        placementReason:shownPlacementReason(match,placementSource),
      },
      viewerSubmission,
      confirmationRequests,
      timingReviewRequests:actor.role==='ADMIN'?submissions.filter(s=>s.status==='PENDING_ADMIN_REVIEW'):[],
      retainedReview:retained?{uploadId:retained.uploadId,fileName:retained.fileName}:null,
    };
  }));

  gameRows.sort((left, right) => left.gameNumber - right.gameNumber || left.gameId.localeCompare(right.gameId));
  const officialWinningPlayerIds=currentOfficialBattleWinners(match,gameAuthorities);
  const currentPoints=!!officialWinningPlayerIds&&match.scoringResultRevision===match.canonicalResult?.revision;
  const countedWarmups=match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1';
  const selectionsReady=!countedWarmups||participants.every(p=>{
    const selection=warmupSelections.find(s=>s.id===p.playerId)?.data()?.selected;
    return !!selection&&(selection.matchId!==matchId||selection.revision===match.canonicalResult?.revision);
  });
  const pointsReady=currentPoints&&selectionsReady;
  const warmupPoints=pointsReady&&countedWarmups?storedSeasonPoints(match.scoringSnapshot?.rules).warmup:null;

  return {
    schemaVersion: "MATCH_DETAIL_V1",
    generatedAt: new Date().toISOString(),
    match: {
      matchId,opponentKind:match.opponentKind??"HUMAN",aiOpponent:match.aiOpponent??null,aiParticipation:match.aiParticipation??null,
      warmupScoringPolicy:match.warmupScoringPolicy??null,
      warmupMode:match.warmupChallenge?.mode??null,
      ...(match.mercenary?{mercenary:true}:{}),
      finalReckoning:match.format==='FFA'&&!!match.eventEconomyTerms?.agreement?.balance?.finalEventRewards&&
        match.seriesRule?.maxGames===1&&match.warmupChallenge?.mode!=='SPECIAL',
      warmupCountedPlayerIds:match.status==='COMPLETED'?warmupSelections.filter(s=>s.data().selected?.matchId===matchId&&s.data().selected?.revision===match.canonicalResult?.revision).map(s=>s.id):[],
      seasonId: match.seasonId ?? null,
      eventId: match.eventId ?? null,
      challengeId: match.challengeId ?? null,
      sourceRivalryId: match.sourceRivalryId ?? null,
      matchNumber: match.matchNumber ?? null,
      format: match.format ?? null,
      teamSizes: match.teamSizes ?? null,
      status: match.status ?? "UNKNOWN",
      playOpensAt:iso(window.opensAt),playClosesAt:iso(window.closesAt),
      seriesRule: match.seriesRule ?? { maxGames: 1, gamesRequiredToWin: 1 },
      processingState: match.processingState ?? null,
      context: match.context ?? {},
      scoringAct:match.scoringSnapshot?.rules?.act??null,
      scoringRules:match.scoringSnapshot?.rules??null,
      scoringState:match.status==="DISPUTED" ? "DISPUTED":
        isSeasonPointsVersion(match.scoringSnapshot?.rules?.modelVersion) && match.canonicalResult && !pointsReady&&match.opponentKind!=='AI' ? "PENDING":match.scoringState??null,
      scoringBreakdown:pointsReady||match.opponentKind==='AI'&&match.status==='COMPLETED'&&match.scoringResultRevision===match.canonicalResult?.revision ? warmupPoints?participants.map(p=>{const selected=warmupSelections.find(s=>s.id===p.playerId)?.data().selected,counted=selected?.matchId===matchId&&selected?.revision===match.canonicalResult?.revision;return {playerId:p.playerId,matchCompletion:counted?warmupPoints.participation:0,matchWin:counted&&selected.win?warmupPoints.victory:0,placement:0,emperor:0,placementState:'NOT_APPLICABLE'};}):match.scoringBreakdown??[]:[],
      completedAt: iso(match.completedAt ?? match.firstCompletedAt),
      participants: participants.map((participant) => ({
        ...publicPlayer(participant.playerId, players.get(participant.playerId)),
        team: participant.team,
        slot: participant.slot,
      })),
      result: canonicalResult(match.canonicalResult),
      officialWinningPlayerIds,
    },
    viewer: {
      playerId: actor.playerId,
      isParticipant: viewerIsParticipant,
      canSubmitResult: match.opponentKind!=='AI' && viewerIsParticipant && (!window.opensAt||Date.now()>=window.opensAt.toMillis()) && !["COMPLETED", "CANCELLED", "DISPUTED", "VOID"].includes(match.status ?? ""),
    },
    games: gameRows,
  };
});

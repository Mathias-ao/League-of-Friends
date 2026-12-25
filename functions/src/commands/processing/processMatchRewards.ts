import {assertSeasonOpen} from '../../services/seasonLock.js';
import type {ResultProvenance} from "../../domain/resultProvenance.js";
import {readEvidence} from '../../services/evidenceReader.js';
import {reconcileBestWarmups,BEST_WARMUP_POLICY} from "../../services/bestWarmup.js";
import {createHash} from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireAdmin } from "../../auth/authorization.js";
import { db } from "../../config/firebase.js";
import { callableOptions } from "../../config/runtime.js";
import { collections } from "../../domain/collections.js";
import type { CanonicalGameResult, MatchParticipant, MatchFormat } from "../../domain/types.js";
import { computeMatchRewards, RewardConfigurationError } from "../../engines/rewardEngine.js";
import {validateSeasonScoringRules,scoringSlotId,POINT_UNITS,seasonPointUnits} from "../../engines/seasonPoints.js";
import { writeAdminAudit } from "../../services/audit.js";
import { reserveIdempotencyKey } from "../../services/idempotency.js";
import {
  adminResultProcessingActor,
  type ResultProcessingActor,
} from "../../services/resultProcessingActor.js";
import { canonicalRevision, resultProcessingJobId } from "../results/resultSupport.js";

export interface ProcessMatchRewardsInput {
  requestId: string;
  matchId: string;
}

interface MatchForRewards {
  warmupScoringPolicy?:string;
  warmupChallenge?:{challengeId:string};
  seasonId?: string | null;
  format?:MatchFormat;
  scoringSourceToken?:string;
  scoringPass?:number;
  eventId?: string | null;
  status?: string;
  participants?: MatchParticipant[];
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  activeResultDisputeId?: string | null;
  processingState?: string | null;
  context?: {
    affectsLeaguePoints?: boolean;
    affectsWarRoomPoints?: boolean;
    affectsGold?: boolean;
  } | null;
  scoringSnapshot?: {
    rules?: Record<string, unknown>;
  } | null;
  goldRewardSnapshot?: {
    matchCompletion?: number;
    matchWin?: number;
  } | null;
}

interface ProcessingJob {
  status?: string;
  resultRevision?: number;
  pendingSteps?: string[];
  completedSteps?: string[];
}

interface LedgerDocument {
  playerId?: string;
  matchId?: string | null;
  component?: string;
  amount?: number;
  amountUnits?: number;
}

function netForComponent(
  docs: FirebaseFirestore.QueryDocumentSnapshot[],
  playerId: string,
  component: string,
  units=false,
): number {
  return docs.reduce((total, document) => {
    const data = document.data() as LedgerDocument;
    if (data.playerId !== playerId || data.component !== component) return total;
    return total + (units ? data.amountUnits??seasonPointUnits(data.amount??0) : data.amount??0);
  }, 0);
}

function ledgerId(matchId: string, revision: number, playerId: string, component: string): string {
  return `${matchId}_R${revision}_${playerId}_${component}`;
}

export async function processMatchRewards(
  input: ProcessMatchRewardsInput,
  actor: ResultProcessingActor,
  /** Settling a whole Season recalculates the best Warmups once per Event instead. */
  bestWarmups = true,
) {
  const { requestId, matchId } = input;

  if (!matchId) {
    throw new HttpsError("invalid-argument", "matchId is required.");
  }

  const matchRef = db.collection(collections.matches).doc(matchId);

  const result = await db.runTransaction(async (transaction) => {
    const matchSnapshot = await transaction.get(matchRef);
    if (!matchSnapshot.exists) throw new HttpsError("not-found", "Match not found.");

    const match = matchSnapshot.data() as MatchForRewards;
    if (match.status !== "COMPLETED" || !match.canonicalResult) {
      throw new HttpsError("failed-precondition", "Only a completed Match with a canonical result can be processed.");
    }
    if (match.activeResultDisputeId) {
      throw new HttpsError("failed-precondition", "Result processing is blocked while a correction dispute is open.");
    }
    if (!Array.isArray(match.participants) || match.participants.length < 2) {
      throw new HttpsError("failed-precondition", "Match participants are missing.");
    }

    await assertSeasonOpen((ref) => transaction.get(ref), match.seasonId);

    const revision = canonicalRevision(match.canonicalResult);
    const revisionedJobRef = db.collection(collections.processingJobs)
      .doc(resultProcessingJobId(matchId, revision));
    const legacyJobRef = db.collection(collections.processingJobs).doc(`MATCH_RESULT_${matchId}`);

    const [
      revisionedJobSnapshot,
      legacyJobSnapshot,
      leagueLedgerSnapshot,
      warRoomLedgerSnapshot,
      goldLedgerSnapshot,
    ] = await Promise.all([
      transaction.get(revisionedJobRef),
      transaction.get(legacyJobRef),
      transaction.get(db.collection(collections.leaguePointLedger).where("matchId", "==", matchId)),
      transaction.get(db.collection(collections.warRoomPointLedger).where("matchId", "==", matchId)),
      transaction.get(db.collection(collections.goldLedger).where("matchId", "==", matchId)),
    ]);

    const jobSnapshot = revisionedJobSnapshot.exists
      ? revisionedJobSnapshot
      : revision === 1 && legacyJobSnapshot.exists
        ? legacyJobSnapshot
        : null;

    if (!jobSnapshot) {
      throw new HttpsError("failed-precondition", "No processing job exists for the current result revision.");
    }

    const job = jobSnapshot.data() as ProcessingJob;
    if (job.status === "BLOCKED") {
      throw new HttpsError("failed-precondition", "The current processing job is blocked.");
    }
    if (job.status === "SUPERSEDED") {
      throw new HttpsError("failed-precondition", "The current processing job has been superseded.");
    }
    if (typeof job.resultRevision === "number" && job.resultRevision !== revision) {
      throw new HttpsError("failed-precondition", "Processing job revision does not match the canonical result.");
    }

    let seasonRules;
    try{seasonRules=validateSeasonScoringRules(match.scoringSnapshot?.rules??{});}
    catch(error){throw new HttpsError("failed-precondition",(error as Error).message);}
    let placementEvidence=null,placementSourceBinding;
    let sourceToken="LEGACY";
    let provenance:ResultProvenance|null=null;
    if(seasonRules) {
      if(!match.eventId||!match.seasonId)throw new HttpsError("failed-precondition","Season points require an Event and Season.");
      const eventRef=db.collection(collections.events).doc(match.eventId);
      const slots=await Promise.all(match.participants.map(p=>transaction.get(eventRef.collection("scoringSlots").doc(scoringSlotId(seasonRules!.act,p.playerId)))));
      if(match.warmupScoringPolicy!==BEST_WARMUP_POLICY && slots.some((slot,index)=>slot.data()?.matchId!==matchId||slot.data()?.seasonId!==match.seasonId||
        slot.data()?.playerId!==match.participants![index].playerId||slot.data()?.act!==seasonRules!.act)) {
        throw new HttpsError("failed-precondition","This Match does not own its players' designated scoring slots.");
      }
      if(match.warmupScoringPolicy===BEST_WARMUP_POLICY) {
        const event=(await transaction.get(eventRef)).data();
        if(seasonRules.act!=="WARMUP"||event?.warmupPolicy?.scoringPolicy!==BEST_WARMUP_POLICY||!event.warmupMatchIds?.includes(matchId)||slots.some((slot,index)=>slot.data()?.playerId!==match.participants![index].playerId||slot.data()?.seasonId!==match.seasonId||slot.data()?.act!=="WARMUP"))throw new HttpsError("failed-precondition","The warm-up is not registered under the Event best-result policy.");
      }
      const gameId=typeof match.canonicalResult.sourceGameId==="string" ? match.canonicalResult.sourceGameId:null;
      const gameRef=gameId ? matchRef.collection("games").doc(gameId):null;
      const game=gameRef ? (await transaction.get(gameRef)).data():null;
      const statisticsId=game?.activeReplayStatisticsId;
      const evidence=typeof statisticsId==="string"&&gameRef ? await readEvidence(gameRef,statisticsId,transaction):null;
      const source=evidence?.source;
      provenance={evidence:evidence?.fingerprint??null,processorRevision:source?.processorRevision??null,
        configuration:seasonRules.modelVersion};
      const mappedIds=Array.isArray(source?.playerMapping) ? source!.playerMapping.map((p:{playerId:string})=>p.playerId):[];
      if(source?.state==="READY"&&source.matchId===matchId&&source.gameId===gameId&&source.sourceHash===statisticsId&&
        game?.replayStatisticsState==="READY"&&game?.status==="COMPLETED"&&!game.activeResultDisputeId&&
        game.canonicalResult?.revision===revision&&mappedIds.length===match.participants.length&&
        new Set(mappedIds).size===mappedIds.length&&mappedIds.every((id:string)=>match.participants!.some(p=>p.playerId===id))) {
        placementEvidence=source.qualifiedFFAPlacements??null;
        placementSourceBinding={sourceStatisticsId:statisticsId,replaySha256:source.sourceHash,
          rosterIds:match.participants.map(p=>p.playerId),resultRevision:revision,
          policy:seasonRules.placementPolicy,winnerIds:match.canonicalResult.winningPlayerIds??[]};
      }
      sourceToken=createHash("sha256").update(JSON.stringify([revision,statisticsId??null,placementSourceBinding??null,placementEvidence,provenance])).digest("hex");
    }
    const completedSteps = new Set(job.completedSteps ?? []);
    if (completedSteps.has("SCORING") && completedSteps.has("GOLD") && (!seasonRules || match.scoringSourceToken===sourceToken)) {
      return {
        resultRevision: revision,
        alreadyProcessed: true,
        leaguePointDelta: 0,
        warRoomPointDelta: 0,
        goldDelta: 0,
      };
    }

    const canonicalResult = {
      ...match.canonicalResult,
      revision,
    } as CanonicalGameResult;

    let rewards;
    try {
      rewards = computeMatchRewards({
        participants: match.participants,
        format:match.format,
        mutualWarmup:match.warmupScoringPolicy===BEST_WARMUP_POLICY&&!!match.warmupChallenge,
        placementEvidence,
        placementSourceBinding,
        canonicalResult,
        context: match.context,
        scoringSnapshot: match.scoringSnapshot,
        goldRewardSnapshot: match.goldRewardSnapshot,
      });
    } catch (error) {
      if (error instanceof RewardConfigurationError) {
        throw new HttpsError("failed-precondition", error.message);
      }
      throw error;
    }

    // Event best-result reconciliation owns warm-up points. Other Battle
    // rewards and evidence still follow the normal per-Match pipeline.
    if(match.warmupScoringPolicy===BEST_WARMUP_POLICY)for(const reward of rewards) {
      reward.leaguePoints.matchCompletion=0;reward.leaguePoints.matchWin=0;
    }
    if ((match.context?.affectsLeaguePoints || match.context?.affectsWarRoomPoints) && !match.seasonId) {
      throw new HttpsError("failed-precondition", "A Season is required for competition point rewards.");
    }

    const playerRefs = rewards.map((reward) => db.collection(collections.players).doc(reward.playerId));
    const standingRefs = match.seasonId
      ? rewards.map((reward) => db.collection(collections.seasons)
        .doc(match.seasonId!)
        .collection("standings")
        .doc(reward.playerId))
      : [];
    const warRoomStandingRefs = match.seasonId
      ? rewards.map((reward) => db.collection(collections.seasons)
        .doc(match.seasonId!)
        .collection("warRoomStandings")
        .doc(reward.playerId))
      : [];

    const [playerSnapshots, standingSnapshots, warRoomStandingSnapshots] = await Promise.all([
      Promise.all(playerRefs.map((ref) => transaction.get(ref))),
      Promise.all(standingRefs.map((ref) => transaction.get(ref))),
      Promise.all(warRoomStandingRefs.map((ref) => transaction.get(ref))),
    ]);

    for (const snapshot of playerSnapshots) {
      if (!snapshot.exists) {
        throw new HttpsError("failed-precondition", `Match player ${snapshot.id} no longer exists.`);
      }
    }

    if (actor.source === "ADMIN") {
      await reserveIdempotencyKey(
        transaction,
        requestId,
        "adminProcessMatchRewards",
        actor.authUid,
      );
    }

    const now = Timestamp.now();
    const scoringPass=Number(match.scoringPass??0)+1;
    let totalLeaguePointDelta = 0;
    let totalWarRoomPointDelta = 0;
    let totalGoldDelta = 0;

    rewards.forEach((reward, index) => {
      const leagueComponents = [
        ["MATCH_COMPLETION", reward.leaguePoints.matchCompletion],
        ["MATCH_WIN", reward.leaguePoints.matchWin],
        ["FFA_PLACEMENT",reward.leaguePoints.placement],
        ["EMPEROR_DEFEATED",reward.leaguePoints.emperor],
      ] as const;
      let playerLeagueDelta = 0;
      let playerLeagueUnits = 0;

      for (const [component, desired] of leagueComponents) {
        const current = netForComponent(leagueLedgerSnapshot.docs, reward.playerId, component,!!seasonRules);
        const deltaUnits=seasonRules ? seasonPointUnits(desired)-current:0;
        const delta = seasonRules ? deltaUnits/POINT_UNITS:desired-current;
        if (delta === 0) continue;

        const entryRef = db.collection(collections.leaguePointLedger)
          .doc(ledgerId(matchId, revision, reward.playerId, seasonRules ? component+"_P"+scoringPass : component));
        transaction.create(entryRef, {
          seasonId: match.seasonId,
          playerId: reward.playerId,
          eventId: match.eventId ?? null,
          matchId,
          gameId: null,
          amount: delta,
          ...(seasonRules?{amountUnits:deltaUnits}:{}),
          component,
          reasonCode: component,
          description: revision === 1
            ? `Match reward: ${component}`
            : `Result correction reconciliation: ${component}`,
          sourceId: matchId,
          sourceVersion: revision,
          ...(provenance ? { provenance } : {}),
          correction: revision > 1,
          reversalOfEntryId: null,
          idempotencyKey: entryRef.id,
          createdAt: now,
        });
        playerLeagueDelta += delta;
        playerLeagueUnits += deltaUnits;
        totalLeaguePointDelta += delta;
      }

      // Exact units: sums of rounded shares can leave a remainder after several corrections.
      const previousWin=netForComponent(leagueLedgerSnapshot.docs,reward.playerId,"MATCH_WIN",!!seasonRules)>0;
      const winDelta=Number(reward.leaguePoints.matchWin>0)-Number(previousWin);
      const previousParticipation=netForComponent(leagueLedgerSnapshot.docs,reward.playerId,"MATCH_COMPLETION",!!seasonRules)>0;
      const participationDelta=Number(reward.leaguePoints.matchCompletion>0)-Number(previousParticipation);
      if (match.seasonId && (playerLeagueDelta!==0 || seasonRules && (winDelta!==0 || participationDelta!==0))) {
        const standingSnapshot = standingSnapshots[index];
        const previousPoints = standingSnapshot?.exists
          ? Number(standingSnapshot.data()?.leaguePoints ?? 0)
          : 0;
        transaction.set(
          standingRefs[index],
          {
            playerId: reward.playerId,
            leaguePoints:seasonRules ? (Number(standingSnapshot?.data()?.leaguePointUnits??previousPoints*POINT_UNITS)+playerLeagueUnits)/POINT_UNITS:previousPoints+playerLeagueDelta,
            ...(seasonRules ? {
              leaguePointUnits:Number(standingSnapshot?.data()?.leaguePointUnits??previousPoints*POINT_UNITS)+playerLeagueUnits,
              mainEventWins:Number(standingSnapshot?.data()?.mainEventWins??0)+(seasonRules.act==="MAIN" ? winDelta:0),
              warmupWins:Number(standingSnapshot?.data()?.warmupWins??0)+(seasonRules.act==="WARMUP" ? winDelta:0),
              mainEventsPlayed:Number(standingSnapshot?.data()?.mainEventsPlayed??0)+(seasonRules.act==="MAIN" ? participationDelta:0),
              warmupsPlayed:Number(standingSnapshot?.data()?.warmupsPlayed??0)+(seasonRules.act==="WARMUP" ? participationDelta:0),
            }:{}),
            updatedAt: now,
          },
          { merge: true },
        );
      }

      const warRoomComponents = [
        ["MATCH_COMPLETION", reward.warRoomPoints.matchCompletion],
        ["MATCH_WIN", reward.warRoomPoints.matchWin],
      ] as const;
      let playerWarRoomDelta = 0;

      for (const [component, desired] of warRoomComponents) {
        const current = netForComponent(warRoomLedgerSnapshot.docs, reward.playerId, component);
        // War Room invitation mutations are paused, but old accepted Battles
        // may still reach result processing. Do not mint or transfer legacy
        // generic challenge points without an approved challenge/stakes source.
        // Preserve historic credit unless a correction lowers its entitlement;
        // the old winner can be debited, never silently paid to a new winner.
        const delta = Math.min(0, desired - current);
        if (delta === 0) continue;

        const entryRef = db.collection(collections.warRoomPointLedger)
          .doc(ledgerId(matchId, revision, reward.playerId, component));
        transaction.create(entryRef, {
          seasonId: match.seasonId,
          playerId: reward.playerId,
          matchId,
          challengeId: null,
          amount: delta,
          component,
          reasonCode: `WAR_ROOM_${component}`,
          description: revision === 1
            ? `War Room match reward: ${component}`
            : `War Room result correction reconciliation: ${component}`,
          sourceId: matchId,
          sourceVersion: revision,
          correction: revision > 1,
          reversalOfEntryId: null,
          idempotencyKey: entryRef.id,
          createdAt: now,
        });
        playerWarRoomDelta += delta;
        totalWarRoomPointDelta += delta;
      }

      if (match.seasonId && playerWarRoomDelta !== 0) {
        const standingSnapshot = warRoomStandingSnapshots[index];
        const previousPoints = standingSnapshot?.exists
          ? Number(standingSnapshot.data()?.warRoomPoints ?? 0)
          : 0;
        transaction.set(
          warRoomStandingRefs[index],
          {
            playerId: reward.playerId,
            warRoomPoints: previousPoints + playerWarRoomDelta,
            updatedAt: now,
          },
          { merge: true },
        );
      }

      const goldComponents = [
        ["MATCH_COMPLETION", reward.gold.matchCompletion],
        ["MATCH_WIN", reward.gold.matchWin],
      ] as const;
      let playerGoldDelta = 0;

      for (const [component, desired] of goldComponents) {
        const current = netForComponent(goldLedgerSnapshot.docs, reward.playerId, component);
        const delta = desired - current;
        if (delta === 0) continue;

        const entryRef = db.collection(collections.goldLedger)
          .doc(ledgerId(matchId, revision, reward.playerId, `GOLD_${component}`));
        transaction.create(entryRef, {
          playerId: reward.playerId,
          amount: delta,
          transactionType: "MATCH_REWARD",
          component,
          eventId: match.eventId ?? null,
          matchId,
          achievementId: null,
          challengeId: null,
          sourceVersion: revision,
          correction: revision > 1,
          reversalOfEntryId: null,
          idempotencyKey: entryRef.id,
          createdAt: now,
        });
        playerGoldDelta += delta;
        totalGoldDelta += delta;
      }

      if (playerGoldDelta !== 0) {
        const playerSnapshot = playerSnapshots[index];
        const previousBalance = Number(playerSnapshot.data()?.goldBalance ?? 0);
        transaction.update(playerRefs[index], {
          goldBalance: previousBalance + playerGoldDelta,
          updatedAt: now,
        });
      }
    });

    if(seasonRules)transaction.update(matchRef,{
      scoringSourceToken:sourceToken,scoringProvenance:provenance,scoringPass,scoringResultRevision:revision,
      scoringState:rewards.some(reward=>reward.placementState==="PENDING") ? "PLACEMENTS_PENDING":"COMPLETE",
      scoringBreakdown:rewards.map(reward=>({playerId:reward.playerId,...reward.leaguePoints,placementState:reward.placementState})),
      updatedAt:now,
    });
    completedSteps.add("SCORING");
    completedSteps.add("GOLD");
    const pendingSteps = (job.pendingSteps ?? []).filter((step) => step !== "SCORING" && step !== "GOLD");
    const jobCompleted = pendingSteps.length === 0;

    transaction.update(jobSnapshot.ref, {
      status: jobCompleted ? "COMPLETED" : "PENDING",
      completedSteps: [...completedSteps],
      pendingSteps,
      attempts: Number(jobSnapshot.data()?.attempts ?? 0) + 1,
      lastError: null,
      updatedAt: now,
      ...(jobCompleted ? { completedAt: now } : {}),
    });

    transaction.update(matchRef, {
      processingState: jobCompleted ? "COMPLETE" : "PENDING",
      updatedAt: now,
    });

    writeAdminAudit(transaction, {
      actorUid: actor.authUid,
      actorPlayerId: actor.playerId,
      action: "MATCH_REWARDS_PROCESSED",
      targetType: "MATCH",
      targetId: matchId,
      after: {
        resultRevision: revision,
        leaguePointDelta: totalLeaguePointDelta,
        warRoomPointDelta: totalWarRoomPointDelta,
        goldDelta: totalGoldDelta,
        processingSource: actor.source,
      },
    });

    return {
      resultRevision: revision,
      alreadyProcessed: false,
      leaguePointDelta: totalLeaguePointDelta,
      warRoomPointDelta: totalWarRoomPointDelta,
      goldDelta: totalGoldDelta,
    };
  });

  const current=bestWarmups?(await matchRef.get()).data():null;
  if(current?.warmupScoringPolicy===BEST_WARMUP_POLICY&&current.eventId)await reconcileBestWarmups(current.eventId);
  return {
    success: true,
    matchId,
    completedSteps: ["SCORING", "GOLD"],
    ...result,
  };
}

export const adminProcessMatchRewards = onCall<ProcessMatchRewardsInput>(callableOptions, async (request) => {
  const actor = await requireAdmin(request);
  return processMatchRewards(request.data, adminResultProcessingActor(actor));
});

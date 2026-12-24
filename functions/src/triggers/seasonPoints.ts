import {seasonIsClosed} from '../services/seasonLock.js';
import {reconcileOperationalStreakGold} from '../services/operationalStreakGold.js';
import {reconcileOperationalEventGold} from "../services/operationalEventGold.js";
import {reconcileBestWarmups,BEST_WARMUP_POLICY} from "../services/bestWarmup.js";
import {reconcileAIWarmupParticipation} from '../services/aiWarmupParticipation.js';
import {onDocumentUpdated,onDocumentWritten} from "firebase-functions/v2/firestore";
import {db} from "../config/firebase.js";
import {collections} from "../domain/collections.js";
import {isSeasonPointsVersion} from "../engines/seasonPointsBalance.js";
import {processMatchRewards} from "../commands/processing/processMatchRewards.js";
import {SYSTEM_RESULT_PROCESSING_ACTOR} from "../services/resultProcessingActor.js";
import {advanceFinalReckoning} from '../services/reckoningAuthority.js';
async function reconcile(matchId:string,eventId:string) {
  const snapshot=await db.collection(collections.matches).doc(matchId).get(),match=snapshot.data();
  if(await seasonIsClosed(row=>row.get(),match?.seasonId))return;
  if(match?.warmupScoringPolicy===BEST_WARMUP_POLICY&&match.eventId)await reconcileBestWarmups(match.eventId);
  if(match?.opponentKind==='AI'){await reconcileAIWarmupParticipation(matchId);return;}
  if(match?.status==="COMPLETED"&&!match.activeResultDisputeId&&match.canonicalResult&&
    isSeasonPointsVersion(match.scoringSnapshot?.rules?.modelVersion)){
    await processMatchRewards({matchId,requestId:"SOURCE_"+eventId},SYSTEM_RESULT_PROCESSING_ACTOR);
  }
  if(match?.eventId){
    await advanceFinalReckoning(matchId);
    await reconcileOperationalEventGold(match.eventId);
  }
  await reconcileOperationalStreakGold();
}
export const reconcileBestWarmupsOnMatch=onDocumentWritten({document:"matches/{matchId}",region:"europe-west1",retry:true},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  const relevant=(m:any)=>JSON.stringify([m?.eventId,m?.status,m?.activeResultDisputeId,m?.canonicalResult?.revision,m?.scoringResultRevision,m?.eventEconomyTerms,m?.mercenary]);
  if(relevant(before)!==relevant(after)){
    await advanceFinalReckoning(event.params.matchId);
    for(const id of new Set([before?.eventId,after?.eventId].filter(Boolean))){
      await reconcileBestWarmups(id);
      await reconcileOperationalEventGold(id);
    }
  }
  const streak=(match:any)=>JSON.stringify([relevant(match),match?.canonicalResult,match?.participants,match?.seasonId,
    match?.format,match?.opponentKind,match?.replacementMatchId,match?.scoringSnapshot?.rules?.act,
    match?.sourceMatchPlanId,match?.matchNumber,match?.warmupChallenge?.mode,match?.gameConfigSnapshot?.diplomacyEnabled,match?.seriesRule]);
  if(streak(before)!==streak(after))await reconcileOperationalStreakGold();
});

export const reconcileEventGoldOnReckoning=onDocumentWritten({
  document:'battleReckonings/{ceremonyId}',region:'europe-west1',retry:true,
},async event=>{
  if(process.env.AOF_RECKONING_V1!=='enabled')return;
  const rows=[event.data?.before.data(),event.data?.after.data()];
  const ids=new Set(rows.flatMap(row=>typeof row?.eventId==='string'?[row.eventId]:[]));
  for(const id of ids)await reconcileOperationalEventGold(id);
});

export const reconcileEventGoldOnBye=onDocumentWritten({
  document:'events/{eventId}/warmupByes/{playerId}',region:'europe-west1',retry:true,
},async event=>{await reconcileOperationalEventGold(event.params.eventId);});
export const reconcileSeasonPointsOnGameSource=onDocumentUpdated({
  document:"matches/{matchId}/games/{gameId}",region:"europe-west1",retry:true,
},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  if(before?.activeReplayStatisticsId===after?.activeReplayStatisticsId &&
    before?.replayStatisticsState===after?.replayStatisticsState &&
    before?.status===after?.status && before?.activeResultDisputeId===after?.activeResultDisputeId &&
    before?.canonicalResult?.revision===after?.canonicalResult?.revision)return;
  await reconcile(event.params.matchId,event.id);
});
export const reconcileSeasonPointsOnPlacementSource=onDocumentWritten({
  document:"matches/{matchId}/games/{gameId}/replaySources/{sourceId}",region:"europe-west1",retry:true,
},async event=>{
  const before=event.data?.before.data(),after=event.data?.after.data();
  if(JSON.stringify([before?.qualifiedFFAPlacements,before?.playerMapping,before?.opponentMapping])===JSON.stringify([after?.qualifiedFFAPlacements,after?.playerMapping,after?.opponentMapping])&&before?.state===after?.state){
    if(JSON.stringify(before)!==JSON.stringify(after))await reconcileOperationalStreakGold();
    return;
  }
  await reconcile(event.params.matchId,event.id);
});


/** Cover the ledger writers that do not change Match authority. Operational
 * entries never cause another delivery to reconcile their own Event. */
export const reconcileOperationalGoldOnLegacyAward=onDocumentWritten({
  document:"goldLedger/{entryId}",region:"europe-west1",retry:true,
},async event=>{
  const rows=[event.data?.before.data(),event.data?.after.data()];
  const legacyComponents=['MATCH_COMPLETION','MATCH_WIN','WARMUP_CHALLENGE_COMPLETION'];
  const ids=new Set(rows.filter(row=>row?.transactionType==='MATCH_REWARD'&&
    legacyComponents.includes(row.component)&&typeof row.eventId==='string').map(row=>row!.eventId as string));
  for(const id of ids)await reconcileOperationalEventGold(id);
  if(ids.size)await reconcileOperationalStreakGold();
});


// The streak receipt and ledger live outside these input paths.
const streakDependency=(document:string)=>onDocumentWritten({document,region:'europe-west1',retry:true},
  async ()=>{await reconcileOperationalStreakGold();});
export const reconcileStreakGoldOnOccurrence=streakDependency('matches/{matchId}/occurrence/current');
export const reconcileStreakGoldOnPlan=streakDependency('events/{eventId}/matchPlans/{planId}');
export const reconcileStreakGoldOnGame=streakDependency('matches/{matchId}/games/{gameId}');
export const reconcileStreakGoldOnGameClaim=streakDependency('recordingGameClaims/{claimId}');
export const reconcileStreakGoldOnSeason=streakDependency('seasons/{seasonId}');
export const reconcileStreakGoldOnEvent=onDocumentWritten({document:'events/{eventId}',region:'europe-west1',retry:true},async event=>{
  const binding=(row:any)=>JSON.stringify([row?.seasonId,row?.warmupMatchIds,row?.officialMatchIds,row?.approvedMatchPlanId,
    row?.matchPlanStatus,row?.eventEconomyBalance]);
  const before=event.data?.before.data(),after=event.data?.after.data();
  if(binding(before)!==binding(after))await reconcileOperationalStreakGold();
  const bye=(row:any)=>JSON.stringify([row?.status,row?.warmupEnabled,row?.warmupClosesAt,row?.warmupMatchIds,row?.eventEconomyBalance]);
  if((before?.eventEconomyBalance?.finalEventRewards||after?.eventEconomyBalance?.finalEventRewards)&&bye(before)!==bye(after)){
    await reconcileOperationalEventGold(event.params.eventId);
  }
});

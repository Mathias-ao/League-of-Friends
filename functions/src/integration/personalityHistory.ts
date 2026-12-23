import {practicalPolicyApproval} from '../engines/personalityV1/practicalPolicy.js';
import type {BattleFeature,SourceSnapshot} from '../domain/socialV1.js';
import {validateSharedRecord} from '../domain/socialV1Validation.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {PERSONALITY_AXES,SETTLEMENT_FEATURE_VERSION,projectPersonalityPreview,
  type AuthorizedGame,type GameContext,type PersonalityCalibration,type SettlementEvidence}
  from '../engines/personalityV1/personalityV1.js';
import {toPrivateShared1Personality} from '../engines/personalityV1/shared1Adapter.js';
import type {SocialScheduleOrder} from './socialScheduleOrder.js';
import {nativeContestedCommandEvidence} from '../engines/nativeStatisticsDetail.js';
import {comparisonMap,qualifyPracticalBuild} from '../engines/personalityV1/buildQualification.js';
import type {ReviewedContextProof} from '../engines/personalityV1/contextAdmission.js';
import {projectSharedEconomicEvidence,type BoundEconomicSource} from './sharedEconomicEvidence.js';

type Bag=Record<string,any>;
export interface PersonalityHistoryBattle {
  battleId:string;gameIds:string[];
  unusedGameIds?:string[];gameManifestComplete?:boolean;
  sources:Array<{source:SourceSnapshot;statistics:Bag;match:Bag;game:Bag;
    statisticsArtifact?:BoundEconomicSource['statisticsArtifact']}>;
}

export function settlementEvidence(item:PersonalityHistoryBattle['sources'][number],owner:string,
  reviewed?:ReviewedContextProof,minimumPlacements=6):SettlementEvidence{
  if(!item.statisticsArtifact)return {status:'PENDING',reason:'STATISTICS_REVISION_UNVERIFIED'};
  const {comparability,measures}=projectSharedEconomicEvidence({...item,statisticsArtifact:item.statisticsArtifact},owner,reviewed);
  if(comparability?.format!=='ONE_V_ONE'||!comparability.mapId||!comparability.gameBuild||
    !comparability.civilizationOpportunityKey)
    return {status:'PENDING',reason:'STANDARD_LAND_SETTLEMENT_OPPORTUNITY_UNVERIFIED'};
  const {startingTownCenter,homeEconomicClusters,remoteEconomicClusters,uniqueEconomicPlacements}=measures;
  for(const measure of [startingTownCenter,homeEconomicClusters,remoteEconomicClusters,uniqueEconomicPlacements]){
    if(measure.status==='PENDING')return {status:'PENDING',reason:measure.reason};
  }
  const {value:home}=homeEconomicClusters,{value:remote}=remoteEconomicClusters,
    {value:placements}=uniqueEconomicPlacements;
  if(typeof home!=='number'||typeof remote!=='number'||typeof placements!=='number'||home+remote>placements)
    return {status:'PENDING',reason:'SETTLEMENT_SITE_MEMBERSHIP_UNVERIFIED'};
  if(placements<minimumPlacements)return {status:'PENDING',reason:'INSUFFICIENT_UNIQUE_ECONOMIC_PLACEMENTS'};
  // Remote-only development leaves no evidence of an established home
  // economy. It cannot distinguish voluntary expansion from relocation.
  if(home===0)return {status:'PENDING',reason:'HOME_DEVELOPMENT_OR_RELOCATION_UNVERIFIED'};
  // Changed starts and reviewed open land maps count together (08 section 9).
  const {mapFamily,format,mapId,gameBuild,civilizationOpportunityKey}=comparability;
  return {status:'QUALIFIED',home,remote,
    opportunityKey:JSON.stringify([SETTLEMENT_FEATURE_VERSION,{mapFamily,format,
      map:comparisonMap(gameBuild,mapId),gameBuild,civilizationOpportunityKey}]),
    sourceEventIds:[...new Set([startingTownCenter,homeEconomicClusters,remoteEconomicClusters,uniqueEconomicPlacements]
      .flatMap(measure=>measure.sourceEventIds))]};
}
/** No episode-complete claim from a mere numeric count or empty array. The
 * hydrated player arrays must be present in the immutable verified artifact and
 * its producer-unique chronology envelope; compact-only shared refs do not
 * qualify command-posture without an actual expansion. */
function verifiedCommandChronology(statistics:Bag,participant:Bag,replaySlot:number):boolean{
  const delivery=statistics.sharedEpisodeDelivery;
  const engagement=participant?.military?.engagements;
  const producer=delivery?.producerGroups;
  const ref=delivery?.playerRefs?.find?.((x:Bag)=>x.replaySlot===replaySlot&&x.playerId===replaySlot);
  return delivery?.version==='AOF_DIRECT_SHARED_EPISODES_V1_EXPERIMENTAL'&&
    delivery?.sourceMode==='producer_unique_episodes'&&
    Array.isArray(producer?.battles)&&Array.isArray(producer?.skirmishes)&&
    Array.isArray(producer?.reinforcements)&&
    Array.isArray(ref?.groups?.battles)&&
    Array.isArray(engagement?.engagementEvidence?.battles)&&
    Array.isArray(engagement?.raidEvidence?.initiatedEpisodes)&&
    engagement.engagementModelVersion==='AOF_ENGAGEMENT_STATISTICS_V4';
}

/** Future context admission is server-owned, never request/config supplied by a
 * player. No context classifier or numerical policy is installed in INT-B. */
export type AdmittedPersonalityContext=(input:PersonalityHistoryBattle['sources'][number])=>GameContext|null;

export function preparePersonalityHistoryGames(ownerPlayerId:string,battles:PersonalityHistoryBattle[],
  contextAdmission?:AdmittedPersonalityContext,
  calibration:PersonalityCalibration|null=null,
  scheduleOrders:readonly SocialScheduleOrder[]=[],automaticCommandEvidence=false,
  settlementMethod?:typeof SETTLEMENT_FEATURE_VERSION){
  const games:AuthorizedGame[]=[],pending:BattleFeature[]=[];
  const schedules=new Map<string,SocialScheduleOrder>();
  for(const order of scheduleOrders){
    const k=JSON.stringify([order.battleId,order.gameId]);
    if(schedules.has(k))throw Error('DUPLICATE_PERSONALITY_SCHEDULE_ORDER');
    schedules.set(k,order);
  }
  // All sources must agree on the scheduling authority before a missing
  // completion timestamp can be replaced by *actual approved schedule order*.
  // Neither uploading order nor invented completion time is a valid witness.
  const verifiedOrder=(battle:PersonalityHistoryBattle,item:PersonalityHistoryBattle['sources'][number])=>{
    const row=schedules.get(JSON.stringify([battle.battleId,item.source.gameId]));
    const o=row?.order;
    return row?.status==='ORDERED'&&row.basis==='APPROVED_EVENT_SCHEDULE_AND_PLAN_GAME_NUMBER'&&
      row.battleId===battle.battleId&&row.gameId===item.source.gameId&&
      row.eventId===item.source.eventId&&row.seasonId===item.source.seasonId&&
      o&&Number.isSafeInteger(o.event)&&o.event>0&&
      Number.isSafeInteger(o.battle)&&o.battle>0&&
      Number.isSafeInteger(o.game)&&o.game===item.game.gameNumber&&
      typeof row.revision==='string'&&/^[a-f0-9]{64}$/.test(row.revision)?o:null;
  };
  for(const battle of battles){
    const scheduled=battle.sources.map(s=>verifiedOrder(battle,s));
    const completed=battle.sources.map(s=>s.match.firstCompletedAt?.toMillis?.());
    // Prefer the canonical plan even with firstCompletedAt present, so recency
    // does not change when a result is later accepted or a completion appears.
    const allScheduled=scheduled.length>0&&scheduled.every(Boolean);
    const allCompleted=completed.length>0&&completed.every(t=>Number.isSafeInteger(t)&&t>0);
    const historic=allScheduled||allCompleted;
    const complete=battle.gameManifestComplete!==false&&battle.sources.length===battle.gameIds.length&&
      new Set(battle.sources.map(s=>s.source.gameId)).size===battle.gameIds.length&&
      battle.sources.every(s=>battle.gameIds.includes(s.source.gameId)&&
        ['OFFICIAL','UNRESOLVED'].includes(s.source.outcome.qualification)&&
        s.source.roster.some(p=>p.playerId===ownerPlayerId))&&historic;
    const contexts=battle.sources.map(s=>contextAdmission?.(s)??null);
    if(complete&&contexts.every(c=>c!==null)){
      battle.sources.forEach((item,index)=>{
        const mapped=item.source.roster.find(p=>p.playerId===ownerPlayerId)!;
        let participant=item.statistics.participants?.find((p:Bag)=>p.replaySlot===mapped.replaySlot);
        const quality=calibration?.practical?.sources[item.source.authorityRevision];
        if(automaticCommandEvidence&&quality?.commandAttributionVerified&&participant){
          const commands=nativeContestedCommandEvidence(item.statistics,mapped.replaySlot);
          if(commands)participant={...participant,military:{...participant.military,engagements:{
            ...participant.military.engagements,engagementEvidence:{battles:commands}}}};
        }
        games.push({battleId:battle.battleId,matchId:battle.battleId,gameId:item.source.gameId,
          gameNumber:item.game.gameNumber,playerId:ownerPlayerId,replaySlot:mapped.replaySlot,
          sourceHash:item.source.sourceHash,sourceAuthority:item.source.authorityRevision,
          mappingDigest:item.source.mappingDigest,authorityRevision:item.source.statisticsRevision,
          sourceStatus:'READY',
          outcome:item.source.outcome.qualification==='OFFICIAL'?'OFFICIAL':'PENDING',admitted:true,
          episodeChronologyComplete:verifiedCommandChronology(item.statistics,participant,mapped.replaySlot),
          playedAtMs:allScheduled?scheduled[index]!.event:completed[index],
          historicalOrder:allScheduled?{event:scheduled[index]!.event,battle:scheduled[index]!.battle,
            game:scheduled[index]!.game,
            revision:schedules.get(JSON.stringify([battle.battleId,item.source.gameId]))!.revision}:undefined,
          context:contexts[index]!,statistics:participant,
          ...(settlementMethod?{settlement:settlementEvidence(item,ownerPlayerId)}:{})});
      });
    }else if(battle.sources.length){
      const digest=bindingDigest([battle.battleId,battle.gameIds,battle.sources.map(s=>s.source)]);
      for(const axis of Object.keys(PERSONALITY_AXES))pending.push(validateSharedRecord('BattleFeature',{
        playerId:ownerPlayerId,battleId:battle.battleId,matchId:battle.battleId,inputDigest:digest,
        // A source-bound *unmeasured intake* row, never labelled as an engine measurement.
        featureVersion:'AOF_INT_B_PENDING_FEATURE_1',contextKey:'PERSONALITY_CONTEXT_NOT_ADMITTED',featureId:axis,
        numerator:null,denominator:null,normalized:null,sampleUnit:'INDEPENDENT_BATTLE',
        evidenceRefs:battle.sources.map(s=>({kind:'CONTEXT',id:battle.battleId+'/'+s.source.gameId,
          revision:String(s.source.statisticsRevision),digest:s.source.authorityRevision})),
        coverage:{tier:'INSUFFICIENT',ruleId:'AOF_INT_B_PENDING_FEATURE_1',
          missing:[...(!historic?['APPROVED_SCHEDULE_OR_SOURCE_COMPLETION_ORDER_UNAVAILABLE']:[]),
            ...(!complete?['INCOMPLETE_OR_UNORDERED_BATTLE_INPUT']:[]),
            ...(contexts.some(c=>c===null)?['CONTEXT_ADMISSION_PENDING']:[]),
            ...(calibration?[]:['CALIBRATION_NOT_CONFIGURED'])],
          limitations:['UNMEASURED_SOURCE_INTAKE_NOT_A_PERSONALITY_SCORE']},
      }));
    }
  }
  return {games,pending};
}

export function projectPrivatePersonalityHistory(ownerPlayerId:string,battles:PersonalityHistoryBattle[],
  inputDigest:string,contextAdmission?:AdmittedPersonalityContext,
  calibration:PersonalityCalibration|null=null,
  scheduleOrders:readonly SocialScheduleOrder[]=[],automaticCommandEvidence=false,
  settlementMethod?:typeof SETTLEMENT_FEATURE_VERSION){
  const {games,pending}=preparePersonalityHistoryGames(ownerPlayerId,battles,contextAdmission,calibration,
    scheduleOrders,automaticCommandEvidence,settlementMethod);
  // Accepted #137 engine + converter. There are deliberately no numeric defaults.
  const preview=projectPersonalityPreview(ownerPlayerId,games,calibration);
  const candidate=toPrivateShared1Personality(preview,calibration,
    calibration?.configurationVersion??'AOF_PERSONALITY_UNCONFIGURED_1');
  const battleFeatures=[...candidate.battleFeatures,...pending].sort((a,b)=>a.battleId.localeCompare(b.battleId)||a.featureId.localeCompare(b.featureId));
  for(const f of battleFeatures)validateSharedRecord('BattleFeature',f);
  const personalityProfile=validateSharedRecord('PersonalityProfile',{...candidate.personalityProfile,
    projectionRevision:bindingDigest([candidate.personalityProfile.projectionRevision,inputDigest,battleFeatures])});
  return {publication:candidate.publication,battleFeatures,personalityProfile,
    contextAdmission:contextAdmission?'SOURCE_QUALIFIED' as const:'PENDING' as const,
    calibration:practicalPolicyApproval(calibration)?'APPROVED' as const:calibration?'PROPOSED' as const:'UNCONFIGURED' as const};
}

/** Separate internal read model until the authorized V1 presentation exists. */
export function projectPrivateSettlerExpansionistHistory(ownerPlayerId:string,battles:PersonalityHistoryBattle[],
  inputDigest:string,scheduleOrders:readonly SocialScheduleOrder[]=[]){
  const candidate=projectPrivatePersonalityHistory(ownerPlayerId,battles,inputDigest,
    item=>qualifyPracticalBuild(item,ownerPlayerId).context,null,scheduleOrders,false,SETTLEMENT_FEATURE_VERSION);
  return {method:SETTLEMENT_FEATURE_VERSION,battles:candidate.battleFeatures.filter(row=>row.featureId==='COMPACT_EXPANSIVE')
    .map(row=>({battleId:row.battleId,inputDigest:row.inputDigest,
      score:row.numerator===null?null:100*row.numerator/(row.denominator!),
      status:row.numerator===null?'PENDING' as const:'QUALIFIED' as const,
      reasons:row.coverage.missing.filter(reason=>reason!=='CONTEXT_NORMALIZATION_ANCHOR_UNAVAILABLE'),
      evidenceRefs:row.evidenceRefs}))};
}

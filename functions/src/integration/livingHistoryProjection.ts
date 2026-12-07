import {admitPersonalityContext} from '../engines/personalityV1/contextAdmission.js';
import {qualifyPracticalBuild} from '../engines/personalityV1/buildQualification.js';
import {buildPersonalityBattles} from '../engines/personalityV1/personalityV1.js';
import {qualifyPersonalityGameUnlock} from '../engines/personalityV1/gameUnlock.js';
import type {LivingHistoryConfig} from '../engines/personalityV1/livingHistoryConfig.js';
import {aggregateRequired,identitySeries,livingAxes,pending,personalitySeries,traditions}
  from '../engines/personalityV1/livingHistoryMeasures.js';
import {aggregateAxis,livingGameMeasurements,type LivingSourceProof} from './livingHistoryEvidence.js';
import {preparePersonalityHistoryGames,type PersonalityHistoryBattle} from './personalityHistory.js';
import type {SocialScheduleOrder} from './socialScheduleOrder.js';

type Chronology={playedAtMs:number;historicalOrder?:{event:number;battle:number}};
function compareChronology(left:Chronology,right:Chronology){
  return left.historicalOrder&&right.historicalOrder?
    left.historicalOrder.event-right.historicalOrder.event||left.historicalOrder.battle-right.historicalOrder.battle:
    left.playedAtMs-right.playedAtMs;
}

export function projectLivingHistory(owner:string,battles:PersonalityHistoryBattle[],orders:readonly SocialScheduleOrder[],
  config:LivingHistoryConfig,proofs:ReadonlyMap<string,LivingSourceProof>=new Map()){
  if(new Set(battles.map(b=>b.battleId)).size!==battles.length)throw Error('LIVING_HISTORY_DUPLICATE_BATTLE');
  const unlock=qualifyPersonalityGameUnlock(owner,battles.flatMap(b=>b.sources.map(row=>row.source)));
  const {games}=preparePersonalityHistoryGames(owner,battles,item=>{
    const proof=proofs.get(item.source.authorityRevision)?.spatial;
    return proof?admitPersonalityContext(item,owner,proof).behaviorContext:qualifyPracticalBuild(item,owner).context;
  },null,orders);
  const canonical=buildPersonalityBattles(games,null);
  const byGame=new Map(battles.flatMap(b=>b.sources.map(item=>[
    JSON.stringify([b.battleId,item.source.gameId]),item] as const)));
  const complete=canonical.map(battle=>({...battle,measures:battle.gameIds.map(gameId=>{
    const item=byGame.get(JSON.stringify([battle.battleId,gameId]))!;
    return livingGameMeasurements(item,owner,config,proofs.get(item.source.authorityRevision));
  })}));
  const byBattle=new Map(complete.map(battle=>[battle.battleId,battle]));
  const knownOrders=new Map<string,Map<string,SocialScheduleOrder>>();
  for(const order of orders){
    if(order.status!=='ORDERED'||order.basis!=='APPROVED_EVENT_SCHEDULE_AND_PLAN_GAME_NUMBER'||!order.order)continue;
    const rows=knownOrders.get(order.battleId)??new Map();
    rows.set(order.gameId,order);
    knownOrders.set(order.battleId,rows);
  }
  const recentOrder=battles.map(battle=>{
    const measured=byBattle.get(battle.battleId);
    if(measured)return {chronology:measured,measured};
    const ordersByGame=knownOrders.get(battle.battleId);
    const positions=battle.gameIds.map(gameId=>ordersByGame?.get(gameId)?.order??null);
    const first=positions[0];
    const chronology=first&&battle.gameManifestComplete!==false&&positions.every(row=>
      row?.event===first.event&&row.battle===first.battle)?
      {playedAtMs:first.event,historicalOrder:{event:first.event,battle:first.battle}}:null;
    return {chronology,measured:null};
  }).sort((a,b)=>a.chronology&&b.chronology?compareChronology(a.chronology,b.chronology):Number(!!a.chronology)-Number(!!b.chronology));
  const boundary=recentOrder.length-config.affinityBattles;
  const affinityOrder=recentOrder.every(row=>row.chronology)&&
    (boundary<=0||compareChronology(recentOrder[boundary-1].chronology!,recentOrder[boundary].chronology!)!==0);
  const progress=traditions.map(tradition=>{
    const values=recentOrder.map(row=>row.measured?
      aggregateRequired(row.measured.measures.map(game=>game.marks[tradition])):pending);
    const result=identitySeries(tradition,values,config);
    return affinityOrder?result:{...result,affinity:null,affinityBand:null,
      identities:result.identities.map(identity=>({...identity,affinityBand:null}))};
  });
  const minimum=unlock.eligibleGames>=config.minimumProfileGames&&complete.length>=config.minimumProfileBattles;
  const sliders=livingAxes.map(axis=>{
    const rows=complete.flatMap(battle=>{
      const {context,observation}=aggregateAxis(battle.measures.map(game=>game.axes[axis]));
      return observation.status==='QUALIFIED'?[{context,value:observation.value,battle}]:[];
    });
    const orderAmbiguous=rows.some((row,index)=>row.context===rows[index-1]?.context&&
      compareChronology(row.battle,rows[index-1].battle)===0);
    return personalitySeries(axis,rows,minimum&&!orderAmbiguous,config);
  });
  return {sliders,progress,completeBattles:complete.length,eligibleGames:unlock.eligibleGames};
}

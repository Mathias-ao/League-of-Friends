import {battleOccurrenceEvidenceEnabled} from './battleOccurrence.js';
import {deriveScopedOccurrenceOrders} from './socialScheduleOrder.js';
import {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {evaluateHistory,type HistoricalChapter,type HistoricalEventContribution} from '../engines/socialV1History/history.js';
import {readQualifiedEventEvidence,type QualifiedEventEvidence} from './eventEvidence.js';
import {SOCIAL_EVENT_CALIBRATION} from './socialEventCalibration.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
type Input=Parameters<typeof collectMyCurrentBattleHistory>[0];

export function projectSocialEventProgression(owner:string,current:Pick<Current,'battles'|'occurrenceBattles'>,
  deeds:readonly QualifiedEventEvidence[],occurrenceEnabled:boolean){
  const battles=new Map(current.battles.map(battle=>[battle.battleId,battle]));
  const histories=new Map<string,QualifiedEventEvidence[]>();
  const group=(id:string,deed:QualifiedEventEvidence)=>JSON.stringify([id,...(id==='G1'||id==='CH2'?
    [deed.actorPlayerId]:[deed.actorPlayerId,deed.targetPlayerId].sort())]);
  function add(rule:string,deed:QualifiedEventEvidence){
    if((rule==='G1'||rule==='CH2')&&deed.actorPlayerId!==owner)return;
    const key=group(rule,deed);
    const entries=histories.get(key)??[];
    entries.push(deed);
    histories.set(key,entries);
  }
  for(const deed of deeds){
    if(deed.actorPlayerId!==owner&&deed.targetPlayerId!==owner)continue;
    if(deed.kind==='MERCENARY_ASSISTANCE'){add('B3',deed);add('CH2',deed);}
    else if(deed.kind==='RECKONING_ELIMINATION')add('R1',deed);
    else {add('R1',deed);if(deed.gallantry)add('G1',deed);}
  }
  return [...histories].map(([key,rows])=>{
    const scope=[...new Set(rows.map(row=>row.battleId))];
    const orders=occurrenceEnabled?deriveScopedOccurrenceOrders(current.occurrenceBattles,scope):[];
    const byGame=new Map(orders.map(row=>[JSON.stringify([row.battleId,row.gameId]),row.order]));
    const known=new Map<string,HistoricalChapter>();
    for(const id of scope){
      const battle=battles.get(id);
      if(!battle?.gameManifestComplete||!battle.gameIds.length||battle.sources.length!==battle.gameIds.length||
        new Set(battle.sources.map(item=>item.source.gameId)).size!==battle.gameIds.length||
        battle.sources.some(item=>!battle.gameIds.includes(item.source.gameId)||item.source.outcome.qualification!=='OFFICIAL'))continue;
      const latest=[...battle.sources].sort((a,b)=>a.game.gameNumber-b.game.gameNumber).at(-1)!;
      const s=latest.source;
      if(s.battleId!==id||!battle.sources.every(item=>item.source.battleId===id&&item.source.eventId===s.eventId))continue;
      known.set(id,{battleId:id,matchId:id,gameId:s.gameId,gameGuid:s.gameGuid,eventId:s.eventId,
        seasonId:s.seasonId,sourceAuthority:s.authorityRevision,revision:s.statisticsRevision,state:'READY',
        order:byGame.get(JSON.stringify([id,s.gameId]))??null});
    }
    const contributions:HistoricalEventContribution[]=rows.flatMap(row=>{
      const chapter=known.get(row.battleId);
      if(!chapter||chapter.eventId!==row.eventId)return [];
      const family=JSON.parse(key)[0] as string;
      const ruleId=family==='R1'&&row.kind==='RECKONING_ELIMINATION'?'R3':family;
      return [{battleId:row.battleId,eventId:row.eventId,gameId:chapter.gameId,sourceAuthority:chapter.sourceAuthority,
        actorPlayerId:row.actorPlayerId,targetPlayerId:row.targetPlayerId,evidenceRevision:row.sourceRevision,
        ruleId,significanceBandId:String(ruleId==='G1'?row.gallantry:row.significance),
        contributionKey:JSON.stringify(['EVENT',row.kind,row.actorPlayerId,row.targetPlayerId])}];
    });
    const history=evaluateHistory({chapters:[...known.values()],eventContributions:contributions,
      calibration:SOCIAL_EVENT_CALIBRATION});
    return {history,missingBattles:scope.filter(id=>!known.has(id))};
  });
}

/** Internal owner-only projection. Consent and testimony are read in the
 * same transaction that verifies current membership, Battle and source. */
export async function readMySocialEventProgression(input:Input){
  const current=await collectMyCurrentBattleHistory({...input,includeScheduleOrder:true,includeLegacyEnrichment:false});
  const actual=battleOccurrenceEvidenceEnabled(input.env);
  let facts:QualifiedEventEvidence[]=[];
  await current.revalidate(async tx=>{
    const completed=current.occurrenceBattles.filter(b=>b.match.status==='COMPLETED');
    const matches=await Promise.all(completed.map(b=>tx.get(input.db.doc('matches/'+b.battleId))));
    facts=await readQualifiedEventEvidence(tx,matches,input.actor.playerId,{
      occurrenceEnabled:actual,reckoningEnabled:input.env.AOF_RECKONING_V1==='enabled'});
  });
  return projectSocialEventProgression(input.actor.playerId,current,facts,actual);
}

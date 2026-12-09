import {battleOccurrenceEvidenceEnabled} from './battleOccurrence.js';
import {deriveScopedOccurrenceOrders} from './socialScheduleOrder.js';
import {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {evaluateHistory,type ActorConductWitness,type AdmittedEffect,type HistoricalChapter,type HistoricalEventContribution} from '../engines/socialV1History/history.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {readQualifiedEventEvidence,type QualifiedEventEvidence} from './eventEvidence.js';
import {SOCIAL_EVENT_CALIBRATION} from './socialEventCalibration.js';
import type {RecordingCompetitionEvidence,RecordingEffect,RecordingTrack,WithheldRecordingClaim} from './recordingCompetition.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
type Input=Parameters<typeof collectMyCurrentBattleHistory>[0];

export type RecordingWithheld=WithheldRecordingClaim|{battleId:string;gameId:string;claimId:string;
  track:RecordingTrack;reason:'SOURCE_NOT_CURRENT'|'ORDER_DEPENDENCY_UNAVAILABLE'|'EVENT_OVERLAP_UNRESOLVED'};

/** Reputation rule group per track: Cruelty C1 has no Event-derived deed, so it is recording-only. */
const repRule=(track:string)=>track==='CHIVALRY'?'CH2':track==='CRUELTY'?'C1':'G1';

/** `recording` is optional, source-bound and owner-private. Without it the
 * projection is exactly the accepted Event-only evaluator input. */
export function projectSocialEventProgression(owner:string,current:Pick<Current,'battles'|'occurrenceBattles'>,
  deeds:readonly QualifiedEventEvidence[],occurrenceEnabled:boolean,recording?:RecordingCompetitionEvidence){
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
  // Recording-derived R2/G2/B1/CH1/C1 enter the same Rivalry or Bond pair, or owner
  // Gallantry or Chivalry group, as their Event deeds, so one evaluator applies
  // one cap and one order. Protection joins the Mercenary-service groups (B3, CH2).
  const pairKey=(id:string,a:string,b:string)=>JSON.stringify([id,...[a,b].sort()]);
  const recorded=new Map<string,RecordingEffect[]>();
  for(const row of recording?.effects??[]){
    const s=row.effect.claim.subject;
    if(s.system==='REPUTATION'?s.playerId!==owner:s.fromPlayerId!==owner&&s.toPlayerId!==owner)continue;
    const key=s.system==='REPUTATION'?JSON.stringify([repRule(s.track),s.playerId]):
      pairKey(s.track==='BOND'?'B3':'R1',s.fromPlayerId,s.toPlayerId);
    recorded.set(key,[...(recorded.get(key)??[]),row]);
  }
  const keys=[...histories.keys(),...[...recorded.keys()].filter(key=>!histories.has(key))];
  return keys.map(key=>{
    const rows=histories.get(key)??[],recordedRows=recorded.get(key)??[];
    const family=JSON.parse(key)[0] as string;
    const occurrenceIds=new Set(current.occurrenceBattles.map(b=>b.battleId));
    const recordedScope=[...new Set(recordedRows.map(row=>row.effect.battleId))].filter(id=>occurrenceIds.has(id));
    const scope=[...new Set([...rows.map(row=>row.battleId),...recordedScope])];
    const orders=occurrenceEnabled?deriveScopedOccurrenceOrders(current.occurrenceBattles,scope):[];
    const byGame=new Map(orders.map(row=>[JSON.stringify([row.battleId,row.gameId]),row.order]));
    const known=new Map<string,HistoricalChapter>();
    for(const id of [...new Set(rows.map(row=>row.battleId))]){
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
      const ruleId=family==='R1'&&row.kind==='RECKONING_ELIMINATION'?'R3':family;
      return [{battleId:row.battleId,eventId:row.eventId,gameId:chapter.gameId,sourceAuthority:chapter.sourceAuthority,
        actorPlayerId:row.actorPlayerId,targetPlayerId:row.targetPlayerId,evidenceRevision:row.sourceRevision,
        ruleId,significanceBandId:String(ruleId==='G1'?row.gallantry:row.significance),
        contributionKey:JSON.stringify(['EVENT',row.kind,row.actorPlayerId,row.targetPlayerId])}];
    });
    // Recording chapters bind each current READY Game of a complete Battle. An
    // official result is not required for source-derived conduct, and a Game
    // that is withdrawn, replaced or not in the current manifest has no chapter.
    const chapters=new Map([...known.values()].map(chapter=>[JSON.stringify([chapter.battleId,chapter.gameId]),chapter]));
    const withheld:RecordingWithheld[]=[...(recording?.withheld??[])];
    const effects:AdmittedEffect[]=[],effectBuckets=new Map<string,RecordingEffect[]>();
    const gameChapter=(battleId:string,gameId:string):HistoricalChapter|null=>{
      const battle=battles.get(battleId);
      if(!battle?.gameManifestComplete||!battle.gameIds.length||battle.sources.length!==battle.gameIds.length||
        new Set(battle.sources.map(item=>item.source.gameId)).size!==battle.gameIds.length||
        battle.sources.some(item=>!battle.gameIds.includes(item.source.gameId)||item.source.battleId!==battleId||
          item.source.eventId!==battle.sources[0].source.eventId))return null;
      const s=battle.sources.find(item=>item.source.gameId===gameId)?.source;
      return s?{battleId,matchId:battleId,gameId,gameGuid:s.gameGuid,eventId:s.eventId,seasonId:s.seasonId,
        sourceAuthority:s.authorityRevision,revision:s.statisticsRevision,state:'READY',
        order:byGame.get(JSON.stringify([battleId,gameId]))??null}:null;
    };
    for(const row of recordedRows){
      const e=row.effect,track=e.claim.subject.track as RecordingTrack;
      const base={battleId:e.battleId,gameId:e.gameId,claimId:e.claim.claimId,track};
      const chapter=gameChapter(e.battleId,e.gameId);
      if(!chapter||chapter.sourceAuthority!==e.sourceAuthority||chapter.eventId!==e.eventId){
        withheld.push({...base,reason:'SOURCE_NOT_CURRENT'});continue;}
      if(!occurrenceIds.has(e.battleId)&&occurrenceEnabled){withheld.push({...base,reason:'ORDER_DEPENDENCY_UNAVAILABLE'});continue;}
      const existing=chapters.get(JSON.stringify([e.battleId,e.gameId]));
      if(existing&&bindingDigest(existing)!==bindingDigest(chapter)){withheld.push({...base,reason:'SOURCE_NOT_CURRENT'});continue;}
      chapters.set(JSON.stringify([e.battleId,e.gameId]),chapter);
      const subject=e.claim.subject;
      const bucket=JSON.stringify(subject.system==='REPUTATION'?[repRule(subject.track),e.battleId,row.counterpartPlayerId]:
        [subject.track==='BOND'?'B3':'R1',e.battleId,subject.fromPlayerId,subject.toPlayerId]);
      effectBuckets.set(bucket,[...(effectBuckets.get(bucket)??[]),row]);
    }
    // No Event deed carries a recorded-episode identity (spec 10 s22), so independence is
    // established per Event deed kind by what that deed attests, never assumed, and anything
    // not demonstrably independent fails closed as EVENT_OVERLAP_UNRESOLVED (the Event deed
    // is always credited exactly as #308):
    //  - R1 challenge/acceptance attests a deliberate contest choice, not battlefield
    //    conduct: a recorded R2 (own source-bound conduct) is independent of it.
    //  - B3/CH2 Mercenary service attests an agreed service. Recorded B1/CH1 protection
    //    (its own threat-linked third-party assistance) is independent only in a team
    //    Battle of at least three players: the 1v1 Mercenary Battle has no third party,
    //    so there the recorded claims stay withheld.
    //  - R3 Reckoning attribution, G1 (same-track Gallantry, spec 09 s12.4) and anything
    //    else cannot be shown independent of a recorded claim without a source-bound link.
    const teamBattle=(battleId:string)=>{
      const format=current.occurrenceBattles.find(b=>b.battleId===battleId)?.match?.format;
      return ['TWO_V_TWO','THREE_V_THREE','FOUR_V_FOUR'].includes(format);
    };
    const eventKinds=(bucket:string)=>{
      const [kind,battleId,a,b]=JSON.parse(bucket) as string[];
      const career=kind==='G1'||kind==='CH2'||kind==='C1';
      return contributions.filter(c=>c.battleId===battleId&&(career?
        c.ruleId===kind&&c.targetPlayerId===a:c.actorPlayerId===a&&c.targetPlayerId===b))
        .map(c=>(JSON.parse(c.contributionKey) as string[])[1]);
    };
    const independentOfEvent=(bucket:string)=>{
      const kinds=eventKinds(bucket);
      if(!kinds.length)return true;
      const [kind,battleId]=JSON.parse(bucket) as string[];
      if(kind==='R1')return kinds.every(k=>k==='CHALLENGE_INITIATIVE'||k==='VOLUNTARY_ACCEPTANCE');
      if(kind==='B3'||kind==='CH2')return kinds.every(k=>k==='MERCENARY_ASSISTANCE')&&teamBattle(battleId);
      return false;
    };
    for(const [bucket,items] of effectBuckets){
      if(!independentOfEvent(bucket)){
        for(const row of items)withheld.push({battleId:row.effect.battleId,gameId:row.effect.gameId,
          claimId:row.effect.claim.claimId,track:row.effect.claim.subject.track as RecordingTrack,
          reason:'EVENT_OVERLAP_UNRESOLVED'});
        continue;
      }
      const ordered=[...items].sort((x,y)=>{
        const p=x.effect.claim.historicalPosition,q=y.effect.claim.historicalPosition;
        return (p.recordingAtMs??Infinity)-(q.recordingAtMs??Infinity)||(p.operationOrdinal??Infinity)-(q.operationOrdinal??Infinity)||
          x.effect.claim.claimId.localeCompare(y.effect.claim.claimId);
      });
      for(const row of ordered){
        const e=row.effect,order=byGame.get(JSON.stringify([e.battleId,e.gameId]))??null;
        const position={...e.claim.historicalPosition,leagueOrderKey:order?.key??null,
          order:order?'ORDERED' as const:'UNKNOWN' as const};
        effects.push({...e,claim:{...e.claim,historicalPosition:position,
          claimRevision:bindingDigest([e.claim.claimRevision,order?.key??null])}});
      }
    }
    const kept=new Set(effects.map(e=>e.claim.claimId));
    const actorWitnesses:ActorConductWitness[]=(recording?.actorWitnesses??[]).filter(w=>kept.has(w.claimId));
    const history=evaluateHistory({chapters:[...chapters.values()],eventContributions:contributions,effects,actorWitnesses,
      calibration:SOCIAL_EVENT_CALIBRATION});
    const covered=new Set([...rows.map(row=>row.battleId)]);
    return {history,withheldRecording:withheld.sort((a,b)=>a.claimId.localeCompare(b.claimId)),
      missingBattles:scope.filter(id=>covered.has(id)&&!known.has(id))};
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

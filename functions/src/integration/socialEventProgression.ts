import {qualifyStrict} from './strictBetrayal.js';
import {prepareBilateral} from './bilateralHistory.js';
import {grievanceOpeners,recordedEscalations} from './relationshipEvidence.js';
import {linkedFindings} from './linkedFindings.js';
import {interact} from './linkedQuestions.js';
import {linkedEnabled,unavailable} from './linkedHistoryPolicy.js';
import {collectLinkedReplay} from './linkedHistory.js';
import {battleOccurrenceEvidenceEnabled} from './battleOccurrence.js';
import {deriveScopedOccurrenceOrders} from './socialScheduleOrder.js';
import {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {evaluateHistory,type LinkedHistory,type StrictTreacheryInput,type ActorConductWitness,type AdmittedEffect,type HistoricalChapter,type HistoricalEventContribution} from '../engines/socialV1History/history.js';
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
export function projectSocialEventProgression(owner:string,
  current:Pick<Current,'battles'|'occurrenceBattles'>&Partial<Pick<Current,'progressionExcludedBattles'>>,
  deeds:readonly QualifiedEventEvidence[],occurrenceEnabled:boolean,recording?:RecordingCompetitionEvidence,
  privateReplay?:{reviewedLosses?:Record<string,any>[];anchors?:{battleId:string}[];policy?:{questionCodes:string[];seriousAttacks?:boolean;acceptedEliminations?:boolean};orders?:ReturnType<typeof deriveScopedOccurrenceOrders>;linkedHistory:LinkedHistory;treachery?:StrictTreacheryInput[]}){
  // Supplied only by trusted server readers and the private calibration runner. No callable accepts snapshots.
  // Cross-track gates and career limits need the complete timeline, not a series
  // of independently evaluated per-track projections.
  const battles=new Map(current.battles.map(battle=>[battle.battleId,battle]));
  // A genuine Event deed in a Battle whose recording is excluded from progression
  // still binds to that Battle's current source authority; no recording effect does.
  const deedBattles=new Map([...current.battles,...(current.progressionExcludedBattles??[])]
    .map(battle=>[battle.battleId,battle]));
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
  const contests=privateReplay?.linkedHistory.contestVersion==='PLAYED_CONTEST_1';
  const played=[...deeds];
  if(contests)for(const d of privateReplay?.linkedHistory.duels??[]){
   for(const issue of [true,false])played.push({kind:issue?'CHALLENGE_INITIATIVE':'VOLUNTARY_ACCEPTANCE',
     actorPlayerId:issue?d.issuer:d.opponent,targetPlayerId:issue?d.opponent:d.issuer,
     battleId:d.battleId,eventId:d.eventId,sourceRevision:d.revision,significance:0.5,repeatedChallenge:false});
  }
  for(const deed of played){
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
  const prepared=keys.map(key=>{
    const rows=histories.get(key)??[],recordedRows=recorded.get(key)??[];
    const family=JSON.parse(key)[0] as string;
    const occurrenceIds=new Set(current.occurrenceBattles.map(b=>b.battleId));
    const recordedScope=[...new Set(recordedRows.map(row=>row.effect.battleId))].filter(id=>occurrenceIds.has(id));
    const scope=[...new Set([...rows.map(row=>row.battleId),...recordedScope])];
    const orders=privateReplay?.orders??(occurrenceEnabled?deriveScopedOccurrenceOrders(current.occurrenceBattles,scope):[]);
    const byGame=new Map(orders.map(row=>[JSON.stringify([row.battleId,row.gameId]),row.order]));
    const known=new Map<string,HistoricalChapter>();
    for(const id of [...new Set(rows.map(row=>row.battleId))]){
      const battle=deedBattles.get(id);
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
      // Only a completed bilateral choice earns the contest exception.
      const counterpart=rows.some(other=>other.battleId===row.battleId&&other.eventId===row.eventId&&
        other.actorPlayerId===row.targetPlayerId&&other.targetPlayerId===row.actorPlayerId&&
        other.kind===(row.kind==='CHALLENGE_INITIATIVE'?'VOLUNTARY_ACCEPTANCE':'CHALLENGE_INITIATIVE'));
      const role=ruleId==='R3'?'ELIMINATOR':ruleId==='B3'?'SERVICE':ruleId==='R1'&&counterpart?
        row.kind==='CHALLENGE_INITIATIVE'?'ISSUER':'ACCEPTOR':undefined;
      return [{...(contests&&role?{contestRole:role}:{}),battleId:row.battleId,eventId:row.eventId,gameId:chapter.gameId,sourceAuthority:chapter.sourceAuthority,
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
    // Nothing in the source links an Event deed to a specific recorded episode
    // (spec 10 s22 leaves the overlap binding open), so no contributionKey is
    // ever aliased. Where an Event deed already exists for the same Battle and
    // directed pair, opponent or beneficiary, those recorded claims fail closed as
    // EVENT_OVERLAP_UNRESOLVED and the Event deed is credited exactly as #308.
    const hasEventDeed=(bucket:string)=>{
      const [kind,battleId,a,b]=JSON.parse(bucket) as string[];
      const career=kind==='G1'||kind==='CH2'||kind==='C1';
      return contributions.some(c=>c.battleId===battleId&&
        // Choosing to play and competing inside the Game are distinct.
        // An elimination or service can still overlap the recorded deed.
        !(kind==='R1'&&['ISSUER','ACCEPTOR'].includes(c.contestRole??''))&&(career?
        c.ruleId===kind&&c.targetPlayerId===a:c.actorPlayerId===a&&c.targetPlayerId===b));
    };
    for(const [bucket,items] of effectBuckets){
      if(hasEventDeed(bucket)){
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
    const inputs={chapters:[...chapters.values()],eventContributions:contributions,effects,actorWitnesses};
    const covered=new Set([...rows.map(row=>row.battleId)]);
    return {inputs,withheldRecording:withheld.sort((a,b)=>a.claimId.localeCompare(b.claimId)),
      missingBattles:scope.filter(id=>covered.has(id)&&!known.has(id))};
  });
  const calibration=SOCIAL_EVENT_CALIBRATION;
  if(privateReplay){
    const effects=prepared.flatMap(g=>g.inputs.effects);
    const linkedHistory={...privateReplay.linkedHistory,
      skillReflections:privateReplay.linkedHistory.skillReflections?.map(a=>{
        // An explicitly reviewed raw R2 claim survives only through the same
        // binder and schedule commitments used by the Council. Without an
        // explicit claim, ambiguity leaves the episode unchanged.
        const eligible=effects.filter(e=>e.gameId===a.gameId&&e.battleId===a.battleId&&e.eventId===a.eventId&&
          e.sourceAuthority===a.sourceAuthority&&e.claim.ruleId==='R2'&&e.claim.subject.system==='RELATIONSHIP'&&
          e.claim.subject.fromPlayerId===a.counterpart&&e.claim.subject.toPlayerId===a.respondent&&
          (!a.claimId||e.claim.claimId===a.claimId&&e.claim.claimRevision===bindingDigest([
            bindingDigest([a.claimRevision,'AOF_LIVING_HISTORY_RECORDING_COMPETITION_1','R2',e.claim.policy]),
            e.claim.historicalPosition.leagueOrderKey])));
        const claim=eligible.length===1?eligible[0].claim:null;
        return {...a,claimId:claim?.claimId,claimRevision:claim?.claimRevision};
      })};
    if(privateReplay.anchors&&privateReplay.policy?.questionCodes.length){
      linkedHistory.findings=linkedFindings(current,privateReplay.anchors.map(a=>a.battleId),effects,privateReplay.policy.questionCodes);
    }
    const chapters=prepared.flatMap(g=>g.inputs.chapters);
    if(privateReplay.anchors&&privateReplay.orders){
     // A strict incident, an attack opening only speech, or the end of a
     // streak need not have an ordinary graded claim in the same Game.
     for(const b of current.battles)for(const {source:s} of b.sources){
      if(chapters.some(ch=>ch.battleId===b.battleId&&ch.gameId===s.gameId))continue;
      const order=privateReplay.orders.find(o=>o.battleId===b.battleId&&o.gameId===s.gameId)?.order;
      if(!order||s.outcome.qualification!=='OFFICIAL')continue;
      chapters.push({battleId:b.battleId,matchId:b.battleId,gameId:s.gameId,gameGuid:s.gameGuid,eventId:s.eventId,
       seasonId:s.seasonId,sourceAuthority:s.authorityRevision,revision:s.statisticsRevision,state:'READY',order});
     }
     if(privateReplay.policy)linkedHistory.openers=grievanceOpeners(current,deeds,privateReplay.policy);
     if(privateReplay.policy?.questionCodes.includes('Q12')&&linkedHistory.pairOwner)
      linkedHistory.escalations=recordedEscalations(current,privateReplay.anchors.map(a=>a.battleId),linkedHistory,chapters,effects);
    }
    const treachery=[...privateReplay.treachery??[]];
    for(const proof of privateReplay.reviewedLosses??[]){
     const b=linkedHistory.battles.find(b=>b.battleId===proof.battleId);
     const games=battles.get(proof.battleId)?.sources;
     if(!b||games?.length!==1||owner!==proof.victim)continue;
     const chapter=chapters.find(c=>c.battleId===b.battleId&&c.gameId===games[0].source.gameId);
     const row=chapter&&qualifyStrict(games[0],chapter,b,deeds,proof);
     if(row)treachery.push(row);
    }
    const history=evaluateHistory({calibration,linkedHistory,treachery,
      chapters,eventContributions:prepared.flatMap(g=>g.inputs.eventContributions),
      effects,actorWitnesses:prepared.flatMap(g=>g.inputs.actorWitnesses)});
    return [{history,withheldRecording:prepared.flatMap(g=>g.withheldRecording),
      missingBattles:[...new Set(prepared.flatMap(g=>g.missingBattles))]}];
  }
  return prepared.map(({inputs,...rest})=>({history:evaluateHistory({...inputs,calibration}),...rest}));
}

/** Server only. Never return the raw history, audit or questions from a callable. Consent and testimony are read in the
 * same transaction that verifies current membership, Battle and source. */
export async function linkedProgression(input:Input,question?:{mode:'offer'|'list'|'act';request:Record<string,unknown>}){
    if(!linkedEnabled(input.env))throw unavailable();
    let response:unknown;
    if(!input.request||Array.isArray(input.request)||typeof input.request!=='object'||Object.keys(input.request).length)throw unavailable();
    const {collectV1Sources}=await import('../queries/getMyCommonSocialHistory.js');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
    try{
      const started=Date.now();
      const sources=await collectV1Sources({...input,linkedPreview:true},controller,started,()=>controller.signal.throwIfAborted());
      const {current,policy,qualified,pendingSources}=sources;
      if(pendingSources.length)throw unavailable();
      const join=await prepareBilateral(input,controller,started,()=>controller.signal.throwIfAborted());
      const recording=qualified(input.actor.playerId);
      let replay:Awaited<ReturnType<typeof collectLinkedReplay>>|undefined;
      let facts:QualifiedEventEvidence[]=[];
      await current.revalidate(async tx=>{
        const matches=await Promise.all(current.occurrenceBattles.map(b=>tx.get(input.db.doc('matches/'+b.battleId))));
        facts=await readQualifiedEventEvidence(tx,matches,input.actor.playerId,{occurrenceEnabled:true,
          reckoningEnabled:input.env.AOF_RECKONING_V1==='enabled'});
        replay=await collectLinkedReplay(input,tx,current,policy.revision,sources.bound);
        await policy.revalidate(tx);
        await join(tx,replay,()=>projectSocialEventProgression(input.actor.playerId,current,facts,true,recording,replay)[0].history);
        if(question){
          const groups=projectSocialEventProgression(input.actor.playerId,current,facts,true,recording,replay);
          if(groups.some(g=>g.missingBattles.length||g.history.projections.some(p=>p.status==='PENDING')))throw unavailable();
          response=await interact(input.db,tx,input.actor,replay,groups.flatMap(g=>g.history.questions??[]),
            question.mode,question.request);
        }
      });
      controller.signal.throwIfAborted();
      if(!replay||Date.now()>=replay.expiresMs)throw unavailable();
      return {response,groups:question?[]:projectSocialEventProgression(input.actor.playerId,current,facts,true,recording,replay)};
    }finally{clearTimeout(timer);}
}

export async function readMySocialEventProgression(input:Input){
  if(linkedEnabled(input.env))return (await linkedProgression(input)).groups;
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

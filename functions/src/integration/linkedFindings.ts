import type {AdmittedEffect,LinkedHistory} from '../engines/socialV1History/history.js';
import type {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
import {conflictDecision} from '../engines/gameConditions.js';
import {occasionId} from './battleOccurrence.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
type Game=Current['battles'][number]['sources'][number];
type Bag=Record<string,any>;

import {opposed,significantHelp} from './relationshipEvidence.js';

// Require actual raids on a second eligible opponent during the same series.
// A spare roster slot does not prove that another target was available.
function focused(game:Game,actor:string,target:string){
 const {source,statistics}=game,players=statistics.participants;
 if(!Array.isArray(players)||players.length!==source.roster.length||
    conflictDecision(statistics.gameConditions,players.length).status!=='COUNTS')return;
 const slot=source.roster.find(p=>p.playerId===actor)?.replaySlot;
 const rows=players.filter((p:Bag)=>p.replaySlot===slot);
 const raids=rows.length===1?rows[0].military?.engagements?.raidEvidence?.initiatedEpisodes:null;
 if(!Array.isArray(raids)||raids.length<5)return;
 const seen=new Set<string>(),targets:string[]=[];
 for(const r of raids){
  const victim=source.roster.find(p=>p.replaySlot===r?.victimPlayerId)?.playerId;
  if(!victim||!opposed(game,actor,victim)||!Number.isSafeInteger(r.startedAtMs)||
     !Number.isSafeInteger(r.endedAtMs)||r.startedAtMs<0||r.endedAtMs<r.startedAtMs)return;
  const key=JSON.stringify([victim,r.startedAtMs,r.endedAtMs]);
  if(seen.has(key))return;
  seen.add(key);targets.push(victim);
 }
 const directed=targets.filter(t=>t===target).length;
 if(directed===targets.length||4*directed<3*targets.length)return;
 return {raids:targets.length,directed,otherTargetsAvailable:true};
}

export function linkedFindings(current:Pick<Current,'battles'|'occurrenceBattles'>,orderedIds:string[],
 effects:AdmittedEffect[],codes:string[]){
 const out:NonNullable<LinkedHistory['findings']>=[];
 const battles=new Map(current.battles.map(b=>[b.battleId,b]));
 const events=[...new Set(orderedIds.map(id=>occasionId(current.occurrenceBattles.find(b=>b.battleId===id)!.match)))];
 for(const row of effects){
  const {claim,battleId,gameId,eventId,sourceAuthority}=row,s=claim.subject;
  if(s.system!=='RELATIONSHIP'||claim.decision!=='QUALIFIED')continue;
  const game=battles.get(battleId)?.sources.find(g=>g.source.gameId===gameId&&g.source.authorityRevision===sourceAuthority);
  const match=current.occurrenceBattles.find(b=>b.battleId===battleId)?.match;
  const index=orderedIds.indexOf(battleId);
  if(!game||!match||index<0||occasionId(match)!==eventId||match.mercenary||match.mercenaryId)continue;
  const a=s.fromPlayerId,b=s.toPlayerId;
  let facts;
  if(claim.ruleId==='B1'&&codes.includes('Q02')){
   const prior=orderedIds.slice(0,index).filter(id=>{
    const games=battles.get(id)?.sources;
    return games?.length&&games.every(g=>opposed(g,a,b));
   });
   const help=significantHelp(game,a,b,claim.historicalPosition.recordingAtMs);
   if(prior.length<3&&!help)continue;
   facts={...help,mercenary:false,earlierOpposedBattles:prior.length};
  }else if(['H1','R2'].includes(claim.ruleId)&&codes.includes('Q03')){
   facts=focused(game,a,b);
  }
  if(!facts)continue;
  out.push({...facts,status:'SOURCE_ADMITTED',claimId:claim.claimId,claimRevision:claim.claimRevision,
    eventNumber:events.indexOf(eventId)+1,revision:digest(['LINKED_FINDING_1',battleId,gameId,sourceAuthority,claim.claimRevision,facts])});
 }
 return out;
}

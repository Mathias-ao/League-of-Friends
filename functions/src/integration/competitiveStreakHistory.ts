import {eventEconomyDigest,extendVerifiedStreak,proposeVerifiedDuelStreakBreak,type CompetitiveWarmupTerms,
  type ProposedEventGold,type VerifiedStreakRun} from '../engines/eventEconomy.js';
import {currentBoundGameOutcome,currentOfficialBattleWinners} from '../engines/recordingMatchFacts.js';
import {createOccurrenceComparator,standaloneBattle,verifiedOccurrence,type OccurrenceBattle} from './battleOccurrence.js';

const formats=new Set(['ONE_V_ONE','TWO_V_TWO','THREE_V_THREE','FOUR_V_FOUR','ASYMMETRIC_TEAM']);
const excludedStates=new Set(['PROPOSED','CANCELLED','VOID','SUPERSEDED']);

function eligible(battle:OccurrenceBattle){
  const match=battle.match;
  const act=match.scoringSnapshot?.rules?.act;
  return formats.has(match.format)&&(act==='WARMUP'||act==='MAIN'||standaloneBattle(match))&&match.opponentKind!=='AI'&&
    match.gameConfigSnapshot?.diplomacyEnabled!==true&&match.warmupChallenge?.mode!=='SPECIAL'&&
    !excludedStates.has(match.status)&&!match.replacementMatchId;
}

function qualify(battle:OccurrenceBattle){
  const occurrence=verifiedOccurrence(battle);
  if(!occurrence)return null;
  const match=battle.match;
  const winners=currentOfficialBattleWinners(match,battle.games.map(({gameId,game,source})=>({
    gameId,game,outcome:currentBoundGameOutcome(game,match,source&&{state:'READY',sourceHash:source.sourceHash}),
  })));
  const result=match.canonicalResult;
  const revision=result?.revision;
  const sourceHash=battle.games.find(row=>row.gameId===result?.sourceGameId)?.source?.sourceHash;
  if(!winners||!sourceHash||!Number.isSafeInteger(revision)||revision<1)return null;
  const participants:string[]=match.participants.map((player:{playerId:string})=>player.playerId).sort();
  if(match.format==='ONE_V_ONE'&&(participants.length!==2||winners.length!==1))return null;
  if(result.type==='TEAM_WIN'){
    if(!Number.isInteger(result.winnerTeam))return null;
    const teamWinners=match.participants.filter((player:{team:number})=>player.team===result.winnerTeam)
      .map((player:{playerId:string})=>player.playerId).sort();
    if(teamWinners.length!==winners.length||teamWinners.some((playerId:string,i:number)=>playerId!==winners[i]))return null;
  }else if(match.format!=='ONE_V_ONE'||result.type!=='PLAYER_WIN'||
    (result.winnerPlayerId!=null&&result.winnerPlayerId!==winners[0]))return null;
  return {battle,participants,winners,revision,sourceHash,occurrenceEvidence:eventEconomyDigest([occurrence])};
}

type QualifiedBattle=NonNullable<ReturnType<typeof qualify>>;
export type WinningStreakHistory =
  | {playerId:string;status:'PENDING';reason:'COVERAGE'|'CHRONOLOGY'}
  | {playerId:string;status:'VERIFIED';current:VerifiedStreakRun|null;breaks:StreakBreak[]};

export interface StreakBreak {
  battleId:string;
  eventId:string;
  defeatedPlayerId:string;
  winningPlayerIds:readonly string[];
  run:VerifiedStreakRun;
  breakingEvidence:string;
}

/** Pass the complete server-read cohort, including potentially eligible
 * unresolved Battles. Chronology is checked per Retainer so unrelated gaps
 * do not contaminate their history. The caller supplies all authorized Seasons. */
export function evaluateCompetitiveStreakHistory(input:{
  battles:readonly OccurrenceBattle[];
  coverage:'COMPLETE'|'PENDING';
  ordinaryWarmupTerms?:ReadonlyMap<string,CompetitiveWarmupTerms>;
}):{coverage:'COMPLETE'|'PENDING';players:WinningStreakHistory[];proposedGold:ProposedEventGold[]}{
  const battles=input.battles.filter(eligible);
  const roster=new Map<string,OccurrenceBattle[]>();
  let complete=input.coverage==='COMPLETE'&&new Set(input.battles.map(b=>b.battleId)).size===input.battles.length;
  for(const battle of battles){
    const participants=battle.match.participants;
    if(!Array.isArray(participants)||participants.length<2||
      participants.some(player=>typeof player?.playerId!=='string'||!player.playerId)||
      new Set(participants.map(player=>player.playerId)).size!==participants.length){
      complete=false;
      continue;
    }
    for(const {playerId} of participants){
      const history=roster.get(playerId)??[];
      history.push(battle);
      roster.set(playerId,history);
    }
  }
  const qualified=new Map(battles.map(b=>[b.battleId,qualify(b)]));
  // A Battle can prove precedence without contributing its result to a streak.
  const compareWitnesses=createOccurrenceComparator(input.battles);
  const comparisons=new Map<string,'BEFORE'|'AFTER'|'UNKNOWN'|'CONFLICT'>();
  function compare(a:OccurrenceBattle,b:OccurrenceBattle){
    const key=JSON.stringify([a.battleId,b.battleId]);
    const cached=comparisons.get(key);
    if(cached)return cached;
    const result=compareWitnesses(a.battleId,b.battleId);
    comparisons.set(key,result);
    comparisons.set(JSON.stringify([b.battleId,a.battleId]),result==='BEFORE'?'AFTER':result==='AFTER'?'BEFORE':result);
    return result;
  }

  const proposedGold:ProposedEventGold[]=[];
  const players:WinningStreakHistory[]=[];
  for(const [playerId,history] of [...roster].sort(([first],[second])=>first.localeCompare(second))){
    if(!complete){players.push({playerId,status:'PENDING',reason:'COVERAGE'});continue;}
    const missing=history.some(b=>!qualified.get(b.battleId));
    const unordered=!missing&&history.some((b,i)=>history.slice(0,i).some(other=>{
      const order=compare(b,other);
      return order!=='BEFORE'&&order!=='AFTER';
    }));
    if(missing||unordered){players.push({playerId,status:'PENDING',reason:'CHRONOLOGY'});continue;}

    const ordered=history.sort((a,b)=>a===b?0:compare(a,b)==='BEFORE'?-1:1)
      .map(b=>qualified.get(b.battleId) as QualifiedBattle);
    const breaks:StreakBreak[]=[];
    let current:VerifiedStreakRun|undefined;
    for(const {battle,participants,winners,revision,sourceHash,occurrenceEvidence} of ordered){
      if(winners.includes(playerId)){
        current=extendVerifiedStreak(current,battle.battleId,revision,occurrenceEvidence);
        continue;
      }
      if(!current)continue;
      breaks.push({battleId:battle.battleId,eventId:battle.match.eventId,defeatedPlayerId:playerId,winningPlayerIds:winners,run:current,breakingEvidence:occurrenceEvidence});
      const terms=input.ordinaryWarmupTerms?.get(battle.battleId);
      if(terms&&battle.match.format==='ONE_V_ONE'&&battle.match.scoringSnapshot?.rules?.act==='WARMUP'){
        const proposed=proposeVerifiedDuelStreakBreak(terms,{
          eventId:battle.match.eventId,matchId:battle.battleId,participants:[participants[0],participants[1]],
          winnerId:winners[0],resultRevision:revision,sourceHash,
        },current,occurrenceEvidence);
        if(proposed)proposedGold.push(proposed);
      }
      current=undefined;
    }
    players.push({playerId,status:'VERIFIED',current:current??null,breaks});
  }
  return {coverage:complete?'COMPLETE':'PENDING',players,proposedGold};
}

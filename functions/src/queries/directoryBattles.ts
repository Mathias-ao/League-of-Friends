import {FORMAL_DUEL_VERSION} from '../domain/formalDuel.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';

type Data=FirebaseFirestore.DocumentData;
/** The challenges of the War Room (12 §5) that can be played today. The Battle itself names its contract, so nothing more is
 * read. A Battle of the old rivalry system names none and stays without one. */
const ARCHETYPES={[FORMAL_DUEL_VERSION]:'FORMAL_DUEL'} as const;
export type ChallengeArchetype=typeof ARCHETYPES[keyof typeof ARCHETYPES];

/** Which challenge a Battle without an Event is. Its two sides know it from the moment it is arranged. The league learns it
 * with the official result, because the rules (12) name no earlier moment: a challenge speaks of a Relationship. Nothing
 * before the Grand Opening. */
export function challengeArchetype(match:Data,playerId:string,opened:boolean,official:boolean):ChallengeArchetype|null{
  if(!opened||match.eventId||match.context?.type!=='WAR_ROOM'||typeof match.warRoomContractId!=='string')return null;
  if(!official&&!(match.participants??[]).some((player:Data)=>player.playerId===playerId))return null;
  const version=match.scoringSnapshot?.profileId;
  return Object.hasOwn(ARCHETYPES,version)?ARCHETYPES[version as keyof typeof ARCHETYPES]:null;
}

export const isSeries=(match:Data)=>Number(match.seriesRule?.maxGames)>1;
/** Only a series still being played needs its Games read: a concluded one is told by its result. */
export const seriesNeedsGames=(match:Data)=>isSeries(match)&&['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.status)&&!match.activeResultDisputeId;

/** The format of a series, and the Games each side has won by accepted results. `wins` is null while that is not known. */
export function seriesStanding(match:Data,games:readonly Data[]|null){
  if(!isSeries(match))return null;
  const {maxGames,gamesRequiredToWin}=match.seriesRule as {maxGames:number;gamesRequiredToWin:number};
  const side=new Map<string,number>((match.participants??[]).map((player:Data)=>[player.playerId,player.team]));
  const teams=[...new Set(side.values())].sort((a,b)=>a-b),wins=new Map(teams.map(team=>[team,0]));
  const answer=(known:boolean)=>({maxGames,gamesRequiredToWin,wins:known?teams.map(team=>({team,games:wins.get(team)!})):null});
  // Two sides. Who won a Game among more of them is not one side's score.
  if(match.format==='FFA'||teams.length!==2||teams.some(team=>!Number.isInteger(team)))return answer(false);
  const winner=(ids:readonly string[])=>{
    const won=new Set(ids.map(id=>side.get(id)));
    return won.size===1?[...won][0]:undefined;
  };
  if(match.activeResultDisputeId)return answer(false);
  if(match.status==='COMPLETED'){
    const played=Object.keys(match.canonicalResult?.seriesGameRevisions??{}).length,team=winner(match.canonicalResult?.winningPlayerIds??[]);
    if(team===undefined||played<gamesRequiredToWin||played>maxGames)return answer(false);
    wins.set(team,gamesRequiredToWin);wins.set(teams.find(other=>other!==team)!,played-gamesRequiredToWin);
    return answer(true);
  }
  if(!games)return answer(false);
  for(const game of games){
    const outcome=currentOfficialGameOutcome(game,match);
    if(outcome.qualification!=='OFFICIAL'||game.recordingResultBinding&&game.replayStatisticsState!=='READY')continue;
    const team=winner(outcome.winnerPlayerIds);
    if(team===undefined)return answer(false);
    wins.set(team,wins.get(team)!+1);
  }
  return answer([...wins.values()].every(count=>count<=gamesRequiredToWin));
}

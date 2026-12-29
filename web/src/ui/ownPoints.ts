import {useEffect,useRef,useState} from 'react';
import {battlePoints,officialWinners,type LeagueRepository,type MatchRecord} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';

/** The viewer's own points from settled Battles, as the Battle itself tells them. Until they are known nothing is said.
 * Read beside the Event, never before it: the winner does not wait for the points. */
export function useOwnPoints(repository:LeagueRepository,matches:MatchRecord[],viewerId:string){
  const [known,setKnown]=useState<Record<string,number>>({});
  const reading=useRef(new Set<string>());
  const keyOf=(match:MatchRecord)=>match.matchId+'/'+(match.result?.revision??0);
  const own=matches.filter(match=>officialWinners(match)&&match.participants.some(player=>player.playerId===viewerId));
  // Every new answer of the Event asks again for what is still open.
  useEffect(()=>{
    for(const match of own){
      const key=keyOf(match);
      if(known[key]!==undefined||reading.current.has(key))continue;
      reading.current.add(key);
      void Promise.resolve().then(()=>repository.match(match.matchId)).then(detail=>{
        const points=detail.viewer.playerId===viewerId&&detail.match.matchId===match.matchId?battlePoints(detail.match,viewerId):null;
        if(points!==null&&detail.match.result?.revision===match.result?.revision)setKnown(previous=>({...previous,[key]:points}));
      }).catch(()=>{}).finally(()=>reading.current.delete(key));
    }
  },[matches,repository,viewerId]);// eslint-disable-line react-hooks/exhaustive-deps
  return (match:MatchRecord)=>{
    const points=officialWinners(match)?known[keyOf(match)]:undefined;
    return points===undefined?null:`You +${formatLeaguePoints(points)} ${points===1?'pt':'pts'}`;
  };
}

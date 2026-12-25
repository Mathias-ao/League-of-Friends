import {Crown} from 'lucide-react';
import type {PlayerRecord} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';

export const winLoss=(row:PlayerRecord)=>row.wins!=null&&row.losses!=null?row.wins+'–'+row.losses:'—';

/** The Emperor above the ladder, then everyone by rank: the open Season and the past ones alike. */
export function SeasonLadder({rows,emperor,viewerId,champions=[],all=rows,offset=0,openPlayer}:{
  rows:readonly PlayerRecord[];emperor:PlayerRecord|null;viewerId?:string;champions?:readonly string[];
  /** The whole ladder and the number of rows shown elsewhere, when this is only its lower part. */
  all?:readonly PlayerRecord[];offset?:number;openPlayer:(id:string)=>void;
}){
  const line=(row:PlayerRecord,rank:number|null)=>{
    const mine=row.playerId===viewerId,points=row.leaguePoints??0;
    // Wins break a tie, so they are shown only where they did.
    const tied=rank!==null&&all.some(other=>other!==row&&(other.leaguePoints??0)===points&&other.rank!==row.rank);
    return <tr key={row.playerId} className={[rank===null?'emperor':'',champions.includes(row.playerId)?'champion':'',mine?'mine you':''].join(' ').trim()||undefined}>
      <td>{rank===null?<Crown size={18} aria-label="Emperor"/>:rank}</td>
      <th scope="row"><button type="button" className="archive-name" onClick={()=>openPlayer(row.playerId)}>{row.steamName}{mine&&<span className="visually-hidden"> (you)</span>}</button>
        {tied&&<small>{row.mainEventWins??0} Main Event wins, {row.warmupWins??0} Warmup wins</small>}</th>
      <td>{winLoss(row)}</td><td>{formatLeaguePoints(points)}</td></tr>;
  };
  if(!rows.length&&!emperor)return <p>No player has earned Season Points yet.</p>;
  return <table className="season-ladder"><thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">W–L</th><th scope="col">Points</th></tr></thead>
    <tbody>{emperor&&line(emperor,null)}{rows.map((row,i)=>line(row,row.rank??offset+i+1))}</tbody></table>;
}

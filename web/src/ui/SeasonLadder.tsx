import type {CSSProperties} from 'react';
import {Crown} from 'lucide-react';
import type {PlayerRecord} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';

const record=(row:PlayerRecord)=>row.wins!=null&&row.losses!=null?row.wins+'–'+row.losses:'—';

/** The Emperor above the ladder, then everyone by rank: the open Season and the past ones alike. */
export function SeasonLadder({rows,emperor,viewerId,champions=[],chase,openPlayer}:{
  rows:readonly PlayerRecord[];emperor:PlayerRecord|null;viewerId?:string;champions?:readonly string[];
  /** The viewer's way to the next player above. */
  chase?:{name:string;own:number;target:number};openPlayer:(id:string)=>void;
}){
  const line=(row:PlayerRecord,rank:number|null)=>{
    const mine=row.playerId===viewerId,points=row.leaguePoints??0;
    // Wins break a tie, so they are shown only where they did.
    const tied=rank!==null&&rows.some(other=>other!==row&&(other.leaguePoints??0)===points&&other.rank!==row.rank);
    const behind=chase?Math.max(0,chase.target-chase.own):0;
    return <tr key={row.playerId} className={[rank===null?'emperor':'',champions.includes(row.playerId)?'champion':'',mine?'mine you':''].join(' ').trim()||undefined}>
      <td>{rank===null?<Crown size={18} aria-label="Emperor"/>:rank}</td>
      <th scope="row"><button type="button" className="archive-name" onClick={()=>openPlayer(row.playerId)}>{row.steamName}{mine&&<span className="visually-hidden"> (you)</span>}</button>
        {tied&&<small>{row.mainEventWins??0} Main Event wins, {row.warmupWins??0} Warmup wins</small>}
        {mine&&rank!==null&&chase&&chase.target>0&&behind>0&&<span className="ladder-chase" role="img" aria-label={`${formatLeaguePoints(behind)} points behind ${chase.name}`}
          style={{'--way':Math.min(100,Math.max(0,chase.own/chase.target*100))+'%'} as CSSProperties}><i/><small aria-hidden="true">{formatLeaguePoints(behind)} to {chase.name}</small></span>}</th>
      <td>{record(row)}</td><td>{formatLeaguePoints(points)}</td></tr>;
  };
  if(!rows.length&&!emperor)return <p>No player has earned Season Points yet.</p>;
  return <table className="season-ladder"><thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">W–L</th><th scope="col">Points</th></tr></thead>
    <tbody>{emperor&&line(emperor,null)}{rows.map((row,i)=>line(row,row.rank??i+1))}</tbody></table>;
}

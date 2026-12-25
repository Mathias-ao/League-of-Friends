import {Crown} from 'lucide-react';
import {Player,type PlayerRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {StoneArch} from './RetainerPortrait';

const winLoss=(row:PlayerRecord)=>row.wins!=null&&row.losses!=null?row.wins+'–'+row.losses:'—';

/** The Emperor's banner: royal cloth with an embroidered hem, above and outside the ranking. */
export function EmperorBanner({emperor,mine=false,openPlayer}:{emperor:PlayerRecord;mine?:boolean;openPlayer:(id:string)=>void}){
  return <button type="button" className={'emperor-banner'+(mine?' mine':'')} onClick={()=>openPlayer(emperor.playerId)}>
    <Crown size={34} strokeWidth={1.4} aria-label="Emperor"/><StoneArch mark={new Player(emperor).initials}/><strong>{emperor.steamName}</strong>
    <span>{winLoss(emperor)}</span><b>{formatLeaguePoints(emperor.leaguePoints??0)}<span className="visually-hidden"> points</span></b></button>;
}

/** Everyone by rank, the first three in gold, silver and bronze: the open Season and the past ones alike. */
export function SeasonLadder({rows,viewerId,openPlayer}:{rows:readonly PlayerRecord[];viewerId?:string;openPlayer:(id:string)=>void}){
  if(!rows.length)return <p className="campaign-quiet">No player has earned Season Points yet.</p>;
  return <table className="season-ladder"><thead><tr><th scope="col">#</th><th scope="col">Retainer</th><th scope="col">W–L</th><th scope="col">Points</th></tr></thead>
    <tbody>{rows.map((row,i)=>{
      const rank=row.rank??i+1,points=row.leaguePoints??0,mine=row.playerId===viewerId,metal=rank<=3&&points>0;
      // Wins break a tie, so they are shown only where they did.
      const tied=rows.some(other=>other!==row&&(other.leaguePoints??0)===points&&other.rank!==row.rank);
      return <tr key={row.playerId} className={[metal?'place-'+rank:'',mine?'mine':''].join(' ').trim()||undefined}>
        <td>{metal?<><span aria-hidden="true">{numeral(rank)}</span><span className="visually-hidden">{rank}</span></>:rank}</td>
        <th scope="row"><button type="button" className="ladder-name" onClick={()=>openPlayer(row.playerId)}><StoneArch mark={new Player(row).initials}/><span>{row.steamName}{mine&&<span className="visually-hidden"> (you)</span>}
          {tied&&<small>{row.mainEventWins??0} Main Event wins, {row.warmupWins??0} Warmup wins</small>}</span></button></th>
        <td>{winLoss(row)}</td><td>{formatLeaguePoints(points)}</td></tr>;
    })}</tbody></table>;
}

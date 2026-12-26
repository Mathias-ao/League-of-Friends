import {Crown} from 'lucide-react';
import {Player,type PlayerRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {HeraldicShield,StoneArch} from './RetainerPortrait';

const winLoss=(row:PlayerRecord)=>row.wins!=null&&row.losses!=null?row.wins+'–'+row.losses:'—';

/** The Emperor's banner: royal cloth with an embroidered hem, above and outside the ranking. */
export function EmperorBanner({emperor,mine=false,openPlayer}:{emperor:PlayerRecord;mine?:boolean;openPlayer:(id:string)=>void}){
  return <button type="button" className={'emperor-banner'+(mine?' mine':'')} onClick={()=>openPlayer(emperor.playerId)}>
    <Crown size={34} strokeWidth={1.4} aria-label="Emperor"/><StoneArch mark={new Player(emperor).initials}/><strong>{emperor.steamName}</strong>
    <span>{winLoss(emperor)}</span><b>{formatLeaguePoints(emperor.leaguePoints??0)}<span className="visually-hidden"> points</span></b></button>;
}

const leaves=[0,1,2,3,4,5].flatMap(i=>[[24+i*25,1],[-24-i*25,-1]]);
/** A struck medal in its laurel, for the first three. */
function RankMedal({rank}:{rank:number}){
  return <span className="rank-medal" aria-hidden="true">
    <svg viewBox="0 0 64 64" focusable="false">{leaves.map(([turn,side])=><path key={turn} className="medal-leaf" d="M32 63q-5-5 0-13 5 8 0 13z" transform={`rotate(${turn} 32 32) rotate(${side*38} 32 57)`}/>)}
      <circle className="medal-face" cx="32" cy="32" r="20"/><circle className="medal-ring" cx="32" cy="32" r="16.5"/></svg>
    <b>{numeral(rank)}</b></span>;
}

/** Places won or lost since the last Event, in Roman numerals. Without the server's earlier rank nothing is said. */
function Movement({row,rank}:{row:PlayerRecord;rank:number}){
  if(row.rankBefore==null)return null;
  const places=row.rankBefore-rank,count=Math.abs(places),direction=places>0?'up':places<0?'down':'level';
  return <span className={'rank-movement '+direction} title={(count?`${direction==='up'?'Up':'Down'} ${count} ${count===1?'place':'places'}`:'Unchanged')+' since the last Event'}>
    <svg viewBox="0 0 12 8" aria-hidden="true" focusable="false"><path d={places>0?'M6 0l6 8-6-2.6L0 8z':places<0?'M6 8l6-8-6 2.6L0 0z':'M1 3h10v2H1z'}/></svg>
    {count>0&&<span aria-hidden="true">{numeral(count)}</span>}
    <span className="visually-hidden">{count?` ${direction} ${count}`:' unchanged'} since the last Event</span></span>;
}

/** The roll: everyone by rank, the first three under their medals and the first place alone on gold, in the open Season and the past ones alike. */
export function SeasonLadder({rows,viewerId,openPlayer}:{rows:readonly PlayerRecord[];viewerId?:string;openPlayer:(id:string)=>void}){
  if(!rows.length)return <p className="campaign-quiet">No player has earned Season Points yet.</p>;
  const rankOf=(row:PlayerRecord)=>row.rank??rows.indexOf(row)+1,isHonoured=(row:PlayerRecord)=>rankOf(row)<=3&&(row.leaguePoints??0)>0;
  const entry=(row:PlayerRecord)=>{
    const rank=rankOf(row),points=row.leaguePoints??0,mine=row.playerId===viewerId,honoured=isHonoured(row);
    // Wins break a tie, so they are shown only where they did.
    const tied=rows.some(other=>other!==row&&(other.leaguePoints??0)===points&&other.rank!==row.rank);
    return <tr key={row.playerId} className={[honoured?'place-'+rank:'',mine?'mine':''].join(' ').trim()||undefined}>
      <td><span className="ladder-rank">{honoured?<><RankMedal rank={rank}/><span className="visually-hidden">{rank}</span></>:<b>{rank}</b>}<Movement row={row} rank={rank}/></span></td>
      <th scope="row"><button type="button" className="ladder-name" onClick={()=>openPlayer(row.playerId)}><HeraldicShield player={row}/><span>{row.steamName}{mine&&<span className="visually-hidden"> (you)</span>}
        {tied&&<small>{row.mainEventWins??0} Main Event wins, {row.warmupWins??0} Warmup wins</small>}</span></button></th>
      <td>{winLoss(row)}</td><td>{formatLeaguePoints(points)}</td></tr>;
  };
  const honoured=rows.filter(isHonoured),others=rows.filter(row=>!isHonoured(row));
  return <table className="season-ladder"><thead><tr><th scope="col">#</th><th scope="col">Retainer</th><th scope="col">W–L</th><th scope="col">Points</th></tr></thead>
    {honoured.length>0&&<tbody>{honoured.map(entry)}</tbody>}{others.length>0&&<tbody>{others.map(entry)}</tbody>}</table>;
}

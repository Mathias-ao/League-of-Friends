import type {EventHonour} from '../domain/league';
import {Medal,Shield} from './HonourArt';
import {TrophyRelief} from './TrophyCase';
import './VerdictHonours.css';

const labels:Record<EventHonour['kind'],string>={HIGH_DISTINCTION:'High Distinction',TROPHY:'Imperial trophy',RARE:'Rare Distinction',DISTINCTION:'Distinction'};
const SHOWN=4;

/** Honours won in the Event. Their size is their weight (owner, 25 December 2026): High Distinctions in the
 * largest frames, then trophies and rare Distinctions, and the ranks of ordinary Distinctions in one small line for each
 * Retainer. All of it stays low, so that the standings before it and the Commendations after it keep their place. */
export function VerdictHonours({honours,name}:{honours?:readonly EventHonour[];name:(id:string)=>string}){
  if(!honours?.length)return null;
  const framed=(size:'great'|'middle',kinds:EventHonour['kind'][])=>{
    const rows=honours.filter(row=>kinds.includes(row.kind));
    return rows.length>0&&<div className={'verdict-frames '+size}>{rows.map(row=><figure key={row.kind+row.name+row.playerId} data-kind={row.kind}>
      {row.kind==='HIGH_DISTINCTION'?<Medal name={row.name}/>:row.kind==='TROPHY'?<TrophyRelief name={row.name}/>:<Shield name={row.name} rare/>}
      <figcaption><small>{labels[row.kind]}</small><strong>{row.name}{row.matchIds.length>1&&` ×${row.matchIds.length}`}</strong><b>{name(row.playerId)}</b><p>{row.description}</p></figcaption>
    </figure>)}</div>;
  };
  const ranks=honours.filter(row=>row.kind==='DISTINCTION'),climbers=[...new Set(ranks.map(row=>row.playerId))].sort((a,b)=>name(a).localeCompare(name(b)));
  const chip=(row:EventHonour)=><li key={row.name} data-rank={row.rank} title={row.description}><Shield name={row.name} rank={row.rank}/>{row.name}</li>;
  return <section className="verdict-honours" aria-label="Honours won">
    <h3>Honours won</h3>
    {framed('great',['HIGH_DISTINCTION'])}
    {framed('middle',['TROPHY','RARE'])}
    {climbers.length>0&&<div className="verdict-ranks"><h4>Distinctions</h4>{climbers.map(id=>{
      const own=ranks.filter(row=>row.playerId===id),more=own.slice(SHOWN);
      return <div key={id}><b>{name(id)}</b><ul>{own.slice(0,SHOWN).map(chip)}</ul>
        {more.length>0&&<details><summary>{more.length} more</summary><ul>{more.map(chip)}</ul></details>}</div>;
    })}</div>}
  </section>;
}

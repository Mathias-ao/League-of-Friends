import type {EventHonour} from '../domain/league';
import type {ShowcaseEmblem} from '../domain/eventRoundoffShowcase';
import {AccomplishmentEmblem} from './AccomplishmentEmblem';
import './VerdictHonours.css';

const emblems:Record<EventHonour['kind'],ShowcaseEmblem>={HIGH_DISTINCTION:'laurel',TROPHY:'crown',RARE:'shield',DISTINCTION:'banner'};
const labels:Record<EventHonour['kind'],string>={HIGH_DISTINCTION:'High Distinction',TROPHY:'Imperial trophy',RARE:'Rare Distinction',DISTINCTION:'Distinction'};
const SHOWN=6;

/** Honours won in the Event. Their size is their weight (owner, 25 December 2026): High Distinctions and trophies in
 * great frames, then the rare Distinctions, and the ranks of ordinary Distinctions in one small line for each Retainer. */
export function VerdictHonours({honours,name}:{honours?:readonly EventHonour[];name:(id:string)=>string}){
  if(!honours?.length)return null;
  const framed=(size:'great'|'middle',kinds:EventHonour['kind'][])=>{
    const rows=honours.filter(row=>kinds.includes(row.kind));
    return rows.length>0&&<div className={'verdict-frames '+size}>{rows.map(row=><figure key={row.kind+row.name+row.playerId} data-kind={row.kind}>
      <AccomplishmentEmblem kind={emblems[row.kind]}/>
      <figcaption><small>{labels[row.kind]}</small><strong>{row.name}{row.matchIds.length>1&&` ×${row.matchIds.length}`}</strong><b>{name(row.playerId)}</b><p>{row.description}</p></figcaption>
    </figure>)}</div>;
  };
  const ranks=honours.filter(row=>row.kind==='DISTINCTION'),climbers=[...new Set(ranks.map(row=>row.playerId))].sort((a,b)=>name(a).localeCompare(name(b)));
  const chip=(row:EventHonour)=><li key={row.name} data-rank={row.rank} title={row.description}>{row.name}</li>;
  return <section className="verdict-honours" aria-label="Honours won">
    <h3>Honours won</h3>
    {framed('great',['HIGH_DISTINCTION','TROPHY'])}
    {framed('middle',['RARE'])}
    {climbers.length>0&&<div className="verdict-ranks"><h4>Distinctions</h4>{climbers.map(id=>{
      const own=ranks.filter(row=>row.playerId===id),more=own.slice(SHOWN);
      return <div key={id}><b>{name(id)}</b><ul>{own.slice(0,SHOWN).map(chip)}</ul>
        {more.length>0&&<details><summary>{more.length} more</summary><ul>{more.map(chip)}</ul></details>}</div>;
    })}</div>}
  </section>;
}

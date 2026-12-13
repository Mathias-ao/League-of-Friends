import {ArrowRight} from 'lucide-react';
import {useState} from 'react';
import type {EventShowcaseItem} from '../domain/eventRoundoffShowcase';
import type {MatchRecord,PlayerRecord} from '../domain/league';
import {BattleOverlay} from './BattleOverlay';
import {Decoration} from './VerdictArt';

const tiers={SPECIAL:'Special distinction',EXTRAORDINARY:'Extraordinary',EXCEPTIONAL:'Exceptional',NOTABLE:'Notable'};
export function EventRoundoffShowcase({items,matches,players,openMatch}:{items?:EventShowcaseItem[];matches:MatchRecord[];players:PlayerRecord[];openMatch:(id:string)=>void}){
  const [chosen,choose]=useState<string>();
  const names=new Map([...players,...matches.flatMap(m=>m.participants)].map(p=>[p.playerId,p.steamName]));
  const selected=[...(items??[])].sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id)).slice(0,5);
  const item=selected.find(entry=>entry.id===chosen);
  const recipients=(row:EventShowcaseItem)=>row.playerIds.map(id=>names.get(id)??'Retainer').join(' · ');
  return <section className="event-showcase" aria-label="Battlefield Commendations">
    <h3>Battlefield Commendations</h3>
    {selected.length?<ol className="medals">{selected.map(row=>
      <li key={row.id}><button data-tier={row.tier} aria-haspopup="dialog" onClick={()=>choose(row.id)}>
        <Decoration item={row}/><strong>{row.title}</strong><span>{recipients(row)}</span><small>{tiers[row.tier]}</small>
      </button></li>)}</ol>:<p>{items?'No accomplishments have qualified from this Event’s available recordings.':'Commendations have not yet been included in this Event record.'}</p>}
    {item&&<BattleOverlay title={item.title} onClose={()=>choose(undefined)}>
      <div className="medal-evidence" data-tier={item.tier}>
        <Decoration item={item}/><strong>{recipients(item)} · {tiers[item.tier]}</strong>
        <h3>{item.value}</h3><p>{item.detail}</p>
        {[...new Map(item.sources.map(source=>[source.matchId,source])).values()].map(source=>{
          const match=matches.find(m=>m.matchId===source.matchId);
          const act=source.act??match?.scoringAct;
          return <button key={source.matchId} className="text-button" onClick={()=>openMatch(source.matchId)}>
            {source.role==='HISTORY'?'Previous record':act==='MAIN'?'Main Battle':act==='WARMUP'?'Warmup':'Battle'}
            {match&&' · '+match.participants.map(p=>p.steamName).join(' & ')} <ArrowRight size={14}/>
          </button>;
        })}
      </div>
    </BattleOverlay>}
  </section>;
}

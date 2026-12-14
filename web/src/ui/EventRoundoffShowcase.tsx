import {ArrowRight,Info} from 'lucide-react';
import {useEffect,useId,useState} from 'react';
import type {EventShowcaseItem} from '../domain/eventRoundoffShowcase';
import type {MatchRecord,PlayerRecord} from '../domain/league';
import {BattleOverlay} from './BattleOverlay';
import {Decoration} from './VerdictArt';

const tiers={SPECIAL:'Special distinction',EXTRAORDINARY:'Extraordinary',EXCEPTIONAL:'Exceptional',NOTABLE:'Notable'};
export function EventRoundoffShowcase({items,matches,players,openMatch}:{items?:EventShowcaseItem[];matches:MatchRecord[];players:PlayerRecord[];openMatch:(id:string)=>void}){
  const [chosen,choose]=useState<string>();
  const tipId=useId();
  const [preview,setPreview]=useState<{id:string;anchor:HTMLElement}>();
  useEffect(()=>{
    if(!preview)return;
    const dismiss=()=>setPreview(undefined);
    const onScroll=()=>{
      if(preview.anchor.matches(':focus-visible'))setPreview({...preview});
      else dismiss();
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss();}
    };
    document.addEventListener('keydown',escape,true);
    window.addEventListener('scroll',onScroll,true);
    window.addEventListener('resize',dismiss);
    return ()=>{
      document.removeEventListener('keydown',escape,true);
      window.removeEventListener('scroll',onScroll,true);
      window.removeEventListener('resize',dismiss);
    };
  },[preview]);
  const names=new Map([...players,...matches.flatMap(m=>m.participants)].map(p=>[p.playerId,p.steamName]));
  const selected=[...(items??[])].sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id)).slice(0,5);
  const item=selected.find(entry=>entry.id===chosen);
  const recipients=(row:EventShowcaseItem)=>row.playerIds.map(id=>names.get(id)??'Retainer').join(' · ');
  return <section className="event-showcase" aria-label="Battlefield Commendations">
    <h3>Battlefield Commendations</h3>
    {selected.length?<ol className="medals">{selected.map(row=>{
      const source=row.sources.find(s=>s.role==='EVENT')??row.sources.find(s=>s.role!=='HISTORY');
      const explain=()=>{setPreview(undefined);choose(row.id);};
      const rect=preview?.id===row.id&&!chosen?preview.anchor.getBoundingClientRect():null;
      return <li key={row.id} data-tier={row.tier}
        onPointerLeave={()=>setPreview(undefined)}>
        <button className="medal-action" data-tier={row.tier}
          aria-label={[row.title,recipients(row),tiers[row.tier],source?'Open Battle Statistics':'View evidence'].join(' · ')}
          aria-describedby={rect?tipId:undefined}
          onPointerEnter={e=>{if(e.pointerType==='mouse')setPreview({id:row.id,anchor:e.currentTarget});}}
          onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setPreview({id:row.id,anchor:e.currentTarget});}}
          onBlur={()=>setPreview(undefined)}
          onClick={()=>{setPreview(undefined);if(source)openMatch(source.matchId);else explain();}}>
          <Decoration item={row}/><strong>{row.title}</strong><span>{recipients(row)}</span><small>{tiers[row.tier]}</small>
        </button>
        <button className="medal-info" aria-haspopup="dialog" aria-label={'View evidence for '+row.title} onClick={explain}>
          <Info size={17} aria-hidden="true"/>
        </button>
        {rect&&<div id={tipId} role="tooltip" className="medal-tip" style={{
          left:Math.max(8,Math.min(window.innerWidth-328,rect.left+rect.width/2-160)),
          ...(rect.top>window.innerHeight-rect.bottom?{bottom:window.innerHeight-rect.top}:{top:rect.bottom})
        }}>
          <strong>{row.value}</strong><p>{row.detail}</p>
        </div>}
      </li>;
    })}</ol>:<p>{items?'No accomplishments have qualified from this Event’s available recordings.':'Commendations have not yet been included in this Event record.'}</p>}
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

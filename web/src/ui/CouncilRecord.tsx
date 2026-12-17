import {useState} from 'react';
import {Flag} from 'lucide-react';
import type {Choice,CouncilView} from '../domain/council';
import type {MatchRecord} from '../domain/league';

export function CouncilRecord({view,matches,seal}:{view:CouncilView;matches:MatchRecord[];seal?:(c:Choice)=>void}){
 const [word,set]=useState('');
 const names=new Map(matches.flatMap(m=>m.participants.map(p=>[p.playerId,p.steamName] as const)));
 const who=(id:string)=>names.get(id)??'Retainer';
 const rows=(view.entries??[]).filter(r=>seal||r.recipient===view.owner||r.slot!=='honour'&&r.author===view.owner);
 const honours=new Set(rows.filter(r=>r.slot==='honour').map(r=>r.author));
 if(!rows.length)return null;
 return <section className="council-record">
  <h4>{seal?'Proceedings of the Council':'From the Council · '+view.eventId}</h4>
  {!seal&&honours.size>=2&&<p>{honours.size>=3?'Many banners gathered in your honour. Their words are remembered here.':'Two Retainers spoke in your honour.'}</p>}
  {rows.map(r=>{
   const reply=r.slot==='grievance'&&view.choices.find(c=>c.name==='Reply'&&c.recipient===r.author&&c.battleId===r.battleId);
   const id=r.author+r.slot+r.at;
   if(!seal&&r.slot==='honour')return <span key={id} title={new Date(r.at).toLocaleString()}>
    <Flag size={14}/> {who(r.author)} · {r.name}{r.corrected?' (record corrected)':''} </span>;
   return <article key={id}><strong>{who(r.author)}</strong> {r.slot==='reply'?'answered':r.slot==='honour'?'honoured':'brought a grievance against'} {who(r.recipient)}
    {r.slot!=='reply'&&' · '+r.name}<p>“{r.words}”</p>
    <small>Main Battle {matches.findIndex(m=>m.matchId===r.battleId)+1} · {new Date(r.at).toLocaleString()}
     {r.corrected&&' · Battle record corrected. The original words remain.'}</small>
    {seal&&reply&&<details><summary>Answer once</summary>
     <p>Permanent reply heard by {view.audience?.map(who).join(', ')}. Reply before {new Date(reply.until!).toLocaleString()}.</p>
     {reply.phrases?.map(line=><button type="button" key={line} aria-pressed={word===id+line} onClick={()=>set(id+line)}>{line}</button>)}
     <button type="button" disabled={!reply.phrases?.some(line=>word===id+line)} onClick={()=>seal({name:reply.name,
      revision:reply.revision,recipient:reply.recipient,words:word.slice(id.length)})}>Seal my reply</button>
    </details>}
   </article>;
  })}
 </section>;
}

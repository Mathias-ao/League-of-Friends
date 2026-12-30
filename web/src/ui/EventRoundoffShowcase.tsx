import type {EventShowcaseItem} from '../domain/eventRoundoffShowcase';
import type {MatchRecord,PlayerRecord} from '../domain/league';
import {RoundTableBanner} from './RoundTableSeats';
import {Decoration} from './VerdictArt';
import {VerdictDetail} from './VerdictDetail';

const tiers={SPECIAL:'Special distinction',EXTRAORDINARY:'Extraordinary',EXCEPTIONAL:'Exceptional',NOTABLE:'Notable'};
export function EventRoundoffShowcase({items,matches,players,openMatch,order=[]}:{items?:EventShowcaseItem[];matches:MatchRecord[];
  players:PlayerRecord[];openMatch:(id:string)=>void;order?:string[]}){
  const identities=new Map([...matches.flatMap(m=>m.participants),...players].map(p=>[p.playerId,p]));
  const recipients=new Map<string,EventShowcaseItem[]>(order.map(id=>[id,[]]));
  for(const item of [...(items??[])].sort((a,b)=>a.rank-b.rank)){
    for(const id of new Set(item.playerIds)){
      if(!recipients.has(id))recipients.set(id,[]);
      recipients.get(id)!.push(item);
    }
  }
  const groups=[...recipients].filter(([,marks])=>marks.length).sort((a,b)=>b[1].length-a[1].length);
  return <section className="event-showcase" aria-label="Battlefield Commendations">
    <h3>Battlefield Commendations</h3>
    {groups.length?<ol className="medals">{groups.map(([id,marks])=>{
      const player=identities.get(id),name=player?.steamName??'Retainer';
      return <li key={id}>
        <h4>{player&&<RoundTableBanner player={player}/>}{name}</h4>
        <div className="earned-marks">{marks.map(row=>{
          const sources=[...new Map(row.sources.map(source=>[source.matchId,source])).values()];
          const primary=row.sources.find(s=>s.role==='EVENT')??row.sources.find(s=>s.role!=='HISTORY');
          return <VerdictDetail key={row.id} className="earned-mark" tier={row.tier}
            label={[row.title,name,tiers[row.tier],row.provisional?'Provisional':'View evidence'].join(' · ')}
            inspect={primary?()=>openMatch(primary.matchId):undefined}
            button={<><Decoration item={row}/><strong>{row.title}</strong>{row.provisional&&<span>Provisional · Under review</span>}</>}>
            <strong>{row.title} · {row.value}</strong>
            <p>{row.detail}</p>
            {sources.map(source=>{
              const match=matches.find(m=>m.matchId===source.matchId);
              const act=source.act??match?.scoringAct;
              return <button type="button" className="text-button" key={source.matchId} onClick={()=>openMatch(source.matchId)}>
                {source.role==='HISTORY'?'Previous record':act==='MAIN'?'Main Battle':act==='WARMUP'?'Warmup':'Battle'} · War Audit
                {match&&' · '+match.participants.map(p=>identities.get(p.playerId)?.steamName??'Retainer').join(' & ')}
              </button>;
            })}
            <small>{tiers[row.tier]}</small>
          </VerdictDetail>;
        })}</div>
      </li>;
    })}</ol>:<p>{items?'No accomplishments have qualified from this Event’s available recordings.':'Commendations have not yet been included in this Event record.'}</p>}
  </section>;
}

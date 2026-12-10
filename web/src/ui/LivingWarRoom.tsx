import {useState} from 'react';
import {Player,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {relationshipStages,trackTitle,type RetainerStanding} from '../domain/retainerStanding';
import {GrandOpening} from './GrandOpening';
import {standingText,Unread,useOwnerRead} from './RevealedRetainer';
import {WarRoomView} from './WarRoom';

const nameOf=(player:PlayerRecord)=>new Player(player).name;
const seenKey=(id:string)=>'aof-grand-opening-seen:'+id;
// Whether the ceremony has been watched is a per-browser convenience, never authority.
const seen=(id:string)=>{try{return localStorage.getItem(seenKey(id))==='1';}catch{return false;}};

/** The Living War Room (design 12 §15): the Emperor at the centre, one column of Retainers each side in
 * name order, and the chosen Retainer's panel with only the viewer's own half of any history. */
export function LivingWarRoom({snapshot,repository,openPlayer,openMatch}:{
  snapshot:LeagueSnapshot;repository:LeagueRepository;openPlayer:(id:string)=>void;openMatch:(id:string)=>void;
}){
  const viewerId=snapshot.viewer!.playerId;
  const standing=useOwnerRead<RetainerStanding>(repository,viewerId,repository.myRetainerStanding?.bind(repository));
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [ceremony,setCeremony]=useState(()=>!seen(viewerId));
  const emperor=snapshot.players.find(player=>player.playerId===snapshot.emperor?.playerId);
  const others=snapshot.players.filter(player=>player!==emperor)
    .sort((a,b)=>nameOf(a).localeCompare(nameOf(b))||a.playerId.localeCompare(b.playerId));
  const split=Math.ceil(others.length/2);
  const selected=snapshot.players.find(player=>player.playerId===selectedId);
  const rows=standing.value?.relationships.filter(row=>row.otherPlayerId===selectedId)??[];
  const close=()=>{setCeremony(false);try{localStorage.setItem(seenKey(viewerId),'1');}catch{/* revisitable anyway */}};
  const retainer=(player:PlayerRecord,central=false)=><button type="button" key={player.playerId}
    className={'war-retainer'+(central?' war-emperor':'')} aria-pressed={player.playerId===selectedId}
    onClick={()=>setSelectedId(player.playerId)}>
    <span className="retainer-portrait" aria-hidden="true">{new Player(player).initials}</span>
    <span>{nameOf(player)}</span>{central&&<small>Emperor</small>}</button>;
  return <>
    <section className="living-war-room" aria-label="Living War Room">
      <header><h1>The War Room</h1>
        <button type="button" className="text-button" onClick={()=>setCeremony(true)}>Revisit the Grand Opening</button></header>
      <div className="war-table">
        <div className="war-column">{others.slice(0,split).map(player=>retainer(player))}</div>
        <div className="war-centre">{emperor&&retainer(emperor,true)}</div>
        <div className="war-column">{others.slice(split).map(player=>retainer(player))}</div>
        <aside className="war-parchment" aria-live="polite">
          {!selected?<p>Choose a Retainer.</p>:<>
            <h2>{nameOf(selected)}</h2>
            {selected.playerId===viewerId?<p>This is you.</p>
              :!standing.value?<Unread {...standing} label="your shared history"/>
              :!rows.length?<p>{standing.value.complete?'No rivalry or bond is yet established between you.':'Developing.'}</p>
              :<dl>{rows.map(row=><div key={row.track+row.direction}>
                <dt>{trackTitle[row.track]} · {row.direction==='OUTGOING'?'yours toward them':'theirs toward you'}</dt>
                <dd>{standingText(row,relationshipStages[row.track])}</dd></div>)}</dl>}
            <button type="button" className="text-button" onClick={()=>openPlayer(selected.playerId)}>Open record</button>
          </>}
        </aside>
      </div>
    </section>
    <div id="war-challenges"><WarRoomView snapshot={snapshot} repository={repository} openPlayer={openPlayer} openMatch={openMatch}/></div>
    {ceremony&&<GrandOpening repository={repository} ownerId={viewerId} players={snapshot.players} standing={standing} onClose={close}
      onChallenges={()=>{close();requestAnimationFrame(()=>document.getElementById('war-challenges')?.scrollIntoView());}}/>}
  </>;
}

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {Player,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {RetainerArch} from './RetainerPortrait';
import {TrophyCase} from './TrophyCase';

const nameOf=(player:PlayerRecord)=>new Player(player).name;
const calm=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** One row of portraits; the chosen Retainer's profile stands below it in the same page (design 12a §11.2).
 * The row itself reads nothing: `profile` owns every read and every permission. */
export function RetainerGallery({snapshot,profile}:{
  snapshot:LeagueSnapshot;profile:(playerId:string,choose:(id:string)=>void)=>ReactNode;
}){
  // The Emperor leads as an office. Everyone else stands by name, never by rank or hidden progression.
  const emperorId=snapshot.emperor?.playerId;
  const players=[...snapshot.players].sort((a,b)=>Number(b.playerId===emperorId)-Number(a.playerId===emperorId)||
    nameOf(a).localeCompare(nameOf(b))||a.playerId.localeCompare(b.playerId));
  const [chosenId,setChosenId]=useState(snapshot.viewer?.playerId??'');
  const selected=players.find(player=>player.playerId===chosenId)??players[0];
  const arcade=useRef<HTMLDivElement>(null),row=useRef<HTMLElement>(null),active=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!row.current||!active.current)return;
    const frame=row.current.getBoundingClientRect(),arch=active.current.getBoundingClientRect();
    if(arch.right>frame.right)row.current.scrollLeft+=arch.right-frame.right;
    else if(arch.left<frame.left)row.current.scrollLeft+=arch.left-frame.left;
  },[selected?.playerId]);
  // The arrows appear only when the row is wider than the page.
  const [wide,setWide]=useState(false);
  useEffect(()=>{
    const measure=()=>setWide(!!row.current&&row.current.scrollWidth>row.current.clientWidth+1);
    measure();window.addEventListener('resize',measure);
    return()=>window.removeEventListener('resize',measure);
  },[players.length]);
  if(!selected)return <section className="retainer-gallery"><p className="retainer-empty">No Retainer has yet been admitted.</p></section>;
  const choose=(id:string)=>{
    if(!players.some(player=>player.playerId===id))return;
    setChosenId(id);
    // On a low screen the profile would open out of sight; the row stays visible above it.
    const target=arcade.current;
    if(target&&row.current&&row.current.getBoundingClientRect().bottom>window.innerHeight*.7)
      target.scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'});
  };
  const turn=(direction:-1|1)=>row.current?.scrollBy({left:direction*row.current.clientWidth*.8,behavior:calm()?'auto':'smooth'});
  return <section className="retainer-gallery" aria-label="Retainer Gallery">
    <header className="retainer-cornice"><h1>Retainer Gallery</h1></header>
    <div className="retainer-screen">
      {snapshot.trophies&&!snapshot.revelation?.open&&<TrophyCase trophies={snapshot.trophies}/>}
      <div ref={arcade} className="retainer-arcade">
        <button type="button" className="retainer-turn" hidden={!wide} aria-label="Earlier Retainers" onClick={()=>turn(-1)}><ChevronLeft aria-hidden="true"/></button>
        <nav ref={row} className="retainer-row" aria-label="Retainers">{players.map(player=>{
          const chosen=player.playerId===selected.playerId;
          return <button type="button" className="retainer-niche" key={player.playerId} aria-pressed={chosen}
            ref={chosen?active:undefined} onClick={()=>choose(player.playerId)}>
            <RetainerArch player={player}/>
            <span className="retainer-niche-name">{nameOf(player)}</span>
            <small>{player.playerId===emperorId?'Emperor':'Retainer'}</small>
          </button>;
        })}</nav>
        <button type="button" className="retainer-turn" hidden={!wide} aria-label="Later Retainers" onClick={()=>turn(1)}><ChevronRight aria-hidden="true"/></button>
      </div>
    </div>
    <div className="retainer-profile">{profile(selected.playerId,choose)}</div>
  </section>;
}

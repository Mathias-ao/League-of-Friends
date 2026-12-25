import {useEffect,useRef,useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {Player,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {livingHistoryEnabled} from '../domain/livingHistory';
import {PlayerLivingHistory} from './PlayerLivingHistory';
import {RetainerPortrait} from './RetainerPortrait';
import {TrophyCase} from './TrophyCase';

const nameOf=(player:PlayerRecord)=>new Player(player).name;

/** This surface reads only the selected owner's existing earned identity. */
export function RetainerGallery({snapshot,repository,openPlayer}:{
  snapshot:LeagueSnapshot;repository:LeagueRepository;openPlayer:(id:string)=>void;
}){
  const players=[...snapshot.players].sort((a,b)=>nameOf(a).localeCompare(nameOf(b))||a.playerId.localeCompare(b.playerId));
  const viewerId=snapshot.viewer?.playerId;
  const [chosenId,setChosenId]=useState(viewerId??'');
  const selected=players.find(player=>player.playerId===chosenId)??players[0];
  const rail=useRef<HTMLElement>(null);
  const activeBanner=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!rail.current||!activeBanner.current)return;
    const frame=rail.current.getBoundingClientRect();
    const active=activeBanner.current.getBoundingClientRect();
    if(active.right>frame.right)rail.current.scrollLeft+=active.right-frame.right;
    else if(active.left<frame.left)rail.current.scrollLeft+=active.left-frame.left;
  },[selected?.playerId]);
  if(!selected)return <section className="retainer-gallery"><p className="retainer-empty">No Retainer has yet been admitted.</p></section>;
  const own=selected.playerId===viewerId;
  const living=own&&repository.mode==='live'&&livingHistoryEnabled(import.meta.env);
  return <section className="retainer-gallery" aria-label="Retainer Gallery">
    <header className="retainer-cornice"><h1>Retainer Gallery</h1></header>
    <article className="retainer-wall" aria-live="polite">
      <div className="retainer-frame"><RetainerPortrait player={selected}/></div>
      <div className="retainer-plaque">
        <h2 className="retainer-name">{nameOf(selected)}</h2>
        {living?<div className="retainer-identity"><PlayerLivingHistory repository={repository} ownerId={selected.playerId} identityOnly/></div>
          :<p className="retainer-identity">Retainer</p>}
        <button type="button" className="retainer-open" onClick={()=>openPlayer(selected.playerId)}>
          {own?'Your record and Chronicle':'Open record'}<ArrowRight size={15} aria-hidden="true"/>
        </button>
      </div>
    </article>
    {snapshot.trophies&&!snapshot.revelation?.open&&<TrophyCase trophies={snapshot.trophies}/>}
    <nav ref={rail} className="retainer-rail" aria-label="Retainers">{players.map(player=>
      <button type="button" className="retainer-banner" key={player.playerId} aria-pressed={player.playerId===selected.playerId}
        ref={player.playerId===selected.playerId?activeBanner:undefined} onClick={()=>setChosenId(player.playerId)}>
        <RetainerPortrait player={player}/>
        <span>{nameOf(player)}</span>
      </button>)}</nav>
  </section>;
}

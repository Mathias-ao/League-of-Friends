import {useState} from 'react';
import {Player,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {livingHistoryEnabled} from '../domain/livingHistory';
import {PlayerLivingHistory} from './PlayerLivingHistory';

const nameOf=(player:PlayerRecord)=>new Player(player).name;

/** The Retainer Gallery (design 12a §2): one Retainer holds the wall, the others wait in the rail.
 * It reads no Personality, Reputation or Relationship data and says nothing about them. */
export function RetainerGallery({snapshot,repository,openPlayer}:{
  snapshot:LeagueSnapshot;repository:LeagueRepository;openPlayer:(id:string)=>void;
}){
  // Stable order by name: never by rank, rating or anything concealed.
  const players=[...snapshot.players].sort((a,b)=>nameOf(a).localeCompare(nameOf(b))||a.playerId.localeCompare(b.playerId));
  const viewerId=snapshot.viewer?.playerId;
  const [chosenId,setChosenId]=useState(viewerId??'');
  const selected=players.find(player=>player.playerId===chosenId)??players[0];
  if(!selected)return <section className="retainer-gallery"><p className="retainer-empty">No Retainer has yet been admitted.</p></section>;
  const own=selected.playerId===viewerId;
  const living=own&&repository.mode==='live'&&livingHistoryEnabled(import.meta.env);
  return <section className="retainer-gallery" aria-label="Retainer Gallery">
    <article className="retainer-wall" aria-live="polite">
      <div className="retainer-frame"><span className="retainer-portrait" aria-hidden="true">{new Player(selected).initials}</span></div>
      <h1 className="retainer-name">{nameOf(selected)}</h1>
      {living?<div className="retainer-identity"><PlayerLivingHistory repository={repository} ownerId={selected.playerId} identityOnly/></div>
        :<p className="retainer-identity">Retainer</p>}
      <button type="button" className="retainer-open" onClick={()=>openPlayer(selected.playerId)}>
        {own?'Your record and Chronicle':'Open record'}</button>
    </article>
    <nav className="retainer-rail" aria-label="Retainers">{players.map(player=>
      <button type="button" className="retainer-banner" key={player.playerId} aria-pressed={player.playerId===selected.playerId}
        onClick={()=>setChosenId(player.playerId)}>
        <span className="retainer-portrait" aria-hidden="true">{new Player(player).initials}</span>
        <span>{nameOf(player)}</span>
      </button>)}</nav>
  </section>;
}

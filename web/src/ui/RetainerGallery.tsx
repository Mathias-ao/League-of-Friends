import {type ReactNode} from 'react';
import {Player,type LeagueSnapshot,type PlayerRecord} from '../domain/league';
import {ArchRow} from './ArchRow';
import {usePlayersRoute,type ChronicleRoute} from './playersRoute';
import {TrophyCase} from './TrophyCase';
import '../loggia.css';

const nameOf=(player:PlayerRecord)=>new Player(player).name;

/** One row of portraits; the chosen Retainer's profile stands below it in the same page (design 12a §2).
 * The row itself reads nothing: `profile` owns every read and every permission. */
export function RetainerGallery({snapshot,profile}:{
  snapshot:LeagueSnapshot;profile:(playerId:string,choose:(id:string)=>void,chronicle:ChronicleRoute)=>ReactNode;
}){
  // The Emperor leads as an office. Everyone else stands by name, never by rank or hidden progression.
  const emperorId=snapshot.emperor?.playerId;
  const players=[...snapshot.players].sort((a,b)=>Number(b.playerId===emperorId)-Number(a.playerId===emperorId)||
    nameOf(a).localeCompare(nameOf(b))||a.playerId.localeCompare(b.playerId));
  const {route,choose:go,chronicle}=usePlayersRoute(),find=(id:string|undefined)=>players.find(player=>player.playerId===id);
  const selected=find(route.player)??find(snapshot.viewer?.playerId)??players[0];
  if(!selected)return <section className="retainer-gallery"><p className="retainer-empty">No Retainer has yet been admitted.</p></section>;
  const choose=(id:string)=>{if(players.some(player=>player.playerId===id))go(id);};
  return <section className="retainer-gallery" aria-label="Retainer Gallery">
    <h1 className="visually-hidden">Players</h1>
    <ArchRow label="Retainers" chosenId={selected.playerId} onChoose={choose}
      before={snapshot.trophies&&!snapshot.revelation?.open&&<TrophyCase trophies={snapshot.trophies}/>}
      niches={players.map(player=>({id:player.playerId,mark:new Player(player).initials,name:nameOf(player),player,emperor:player.playerId===emperorId,
        caption:player.playerId===emperorId?'Emperor':'Retainer'}))}/>
    <div className="retainer-profile">{profile(selected.playerId,choose,chronicle(selected.playerId))}</div>
  </section>;
}

import {useState,type ReactNode} from 'react';
import {Castle,Crown,Trophy} from 'lucide-react';
import type {LeagueRepository} from '../domain/league';
import {numeral,type PastSeason,type SeasonHonours} from '../domain/pastSeasons';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {formatRecord} from '../domain/statistics';
import {ArchRow} from './ArchRow';
import {useServerRead} from './useServerRead';
import '../season-archive.css';

const champions=(season:PastSeason)=>season.standings.filter(row=>season.championPlayerIds.includes(row.playerId));
const initials=(name:string)=>name.replace(/[^\p{L}\p{N} ]/gu,'').split(' ').filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase();
const day=(value:string)=>new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric'}).format(new Date(value));

/** Reads on its own, so a slow or failed read never hides the standings. */
function Honours({repository,seasonId,openPlayer,openMatch}:{repository:LeagueRepository;seasonId:string;openPlayer:(id:string)=>void;openMatch:(id:string)=>void}){
  const read=useServerRead<SeasonHonours>(repository.seasonHonours?()=>repository.seasonHonours!(seasonId):undefined);
  const value=read.value;
  if(!repository.seasonHonours)return null;
  if(read.error)return <section className="archive-honours"><p role="alert">Trophies and records could not be loaded. <button type="button" disabled={read.loading} onClick={()=>void read.retry()}>Retry</button></p></section>;
  if(!value)return <section className="archive-honours"><p role="status">Reading trophies and records…</p></section>;
  return <section className="archive-honours">
    {value.settling&&<p role="status">The last Battles are still being entered. Trophies and records can change within the next minutes.</p>}
    {value.trophies.length>0&&<section aria-label="Trophies"><h3>Trophies</h3><ul className="archive-trophies">{value.trophies.map(trophy=>{
      const Icon=trophy.name==='Fast Castle'?Castle:Trophy;
      return <li key={trophy.name}><Icon size={30} strokeWidth={1.3} aria-hidden="true"/><span><small>{trophy.name} Trophy</small><strong>{trophy.holder}</strong><em>{trophy.record}</em></span></li>;
    })}</ul></section>}
    <section aria-label="Records"><h3>Records</h3>
      {value.records.length?<ul className="archive-records">{value.records.map(record=>{
        const matchId=record.holders.length===1?record.holders[0].matchId:null;
        return <li key={record.code}><span><strong>{record.name}</strong>{record.holders.map(holder=>
            <button type="button" className="archive-name" key={holder.playerId} onClick={()=>openPlayer(holder.playerId)}>{holder.name}</button>)}</span>
          {matchId?<button type="button" className="archive-value" aria-label={`${record.name}, ${formatRecord(record.value,record.unit)}. Open the Battle`} onClick={()=>openMatch(matchId)}>{formatRecord(record.value,record.unit)}</button>
            :<b className="archive-value">{formatRecord(record.value,record.unit)}</b>}</li>;
      })}</ul>:<p>No record was set in this Season.</p>}
    </section>
  </section>;
}

export function SeasonArchive({seasons,repository,viewerId,openPlayer,openMatch,title,children}:{
  seasons:PastSeason[];repository:LeagueRepository;viewerId?:string;openPlayer:(id:string)=>void;openMatch:(id:string)=>void;
  title:ReactNode;children?:ReactNode;
}){
  const [chosenId,setChosenId]=useState('');
  const season=seasons.find(row=>row.seasonId===chosenId)??seasons[0];
  if(!season)return null;
  const won=champions(season),label='Season '+numeral(season.number);
  return <section className="retainer-gallery season-archive">
    <header className="retainer-cornice">{title}</header>
    {children}
    <ArchRow label="Seasons" chosenId={season.seasonId} onChoose={setChosenId} niches={seasons.map(row=>{
      const names=champions(row);
      return {id:row.seasonId,mark:names.length===1?initials(names[0].steamName):numeral(row.number),
        name:names.length?names.map(entry=>entry.steamName).join(' · '):row.name,
        caption:(names.length?names.length>1?'Champions of ':'Champion of ':'')+'Season '+numeral(row.number)};
    })}/>
    <div className="retainer-profile">
      <header className="archive-bar"><h2>{season.name}</h2><em>{label}</em>
        <p><span><strong>{season.mainEventsPlayed}</strong> of {season.plannedMainEvents} Main Events</span>{season.closedAt&&<span>Closed {day(season.closedAt)}</span>}</p></header>
      {won.length>0&&<p className="archive-champion"><Crown size={20} aria-hidden="true"/><span><strong>{won.map(row=>row.steamName).join(' and ')}</strong>{' '}
        {won.length>1?'share the title Champion of ':'is Champion of '}{season.name}</span></p>}
      {season.beingCorrected&&<p className="archive-note" role="note">This Season is open again for corrections. These are the standings as announced.</p>}
      {season.correction&&<p className="archive-note" role="note">{season.correction.championChanged?'A correction changed the Champion and the standings':'A correction changed the standings'} after they were first announced.</p>}
      <div className="archive-ledger">
        <section aria-label="Final standings"><h3>Final standings</h3>
          {season.standings.length?<table><thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col">W–L</th><th scope="col">Points</th></tr></thead>
            <tbody>{season.standings.map(row=><tr key={row.playerId} className={(season.championPlayerIds.includes(row.playerId)?'champion ':'')+(row.playerId===viewerId?'mine':'')}>
              <td>{row.rank}</td><td><button type="button" className="archive-name" onClick={()=>openPlayer(row.playerId)}>{row.steamName}</button>
                <small>Wins: {row.mainEventWins} Main Event, {row.warmupWins} Warmup</small></td>
              <td>{row.wins}–{row.losses}</td><td>{formatLeaguePoints(row.leaguePoints)}</td></tr>)}</tbody></table>
            :<p>No player earned Season Points.</p>}
          {season.emperor&&<p className="archive-emperor"><Crown size={16} aria-hidden="true"/><span>Emperor{' '}<button type="button" className="archive-name" onClick={()=>openPlayer(season.emperor!.playerId)}>{season.emperor.steamName}</button><small>Outside the ladder · {season.emperor.wins}–{season.emperor.losses} · {formatLeaguePoints(season.emperor.leaguePoints)} points</small></span></p>}
        </section>
        <Honours key={season.seasonId} repository={repository} seasonId={season.seasonId} openPlayer={openPlayer} openMatch={openMatch}/>
      </div>
    </div>
  </section>;
}

/** The Season tab between two Seasons (design 01). */
export function SeasonBreak({seasons,onAdminister,...rest}:Omit<Parameters<typeof SeasonArchive>[0],'title'|'children'>&{onAdminister?:()=>void}){
  const message=<><p>{seasons[0]?`${seasons[0].name} has ended. `:''}No official Games are played, Warmups included, until the Emperor opens the next Season.</p>
    {seasons[0]&&<p>Gold, Power Rating, winning streaks and earned honours carry over. Season Points start again at zero.</p>}
    {onAdminister&&<button type="button" onClick={onAdminister}>Season administration</button>}</>;
  if(!seasons.length)return <section className="retainer-gallery season-archive"><header className="retainer-cornice"><h1>The next Season is being prepared</h1></header><div className="archive-break">{message}</div></section>;
  return <SeasonArchive {...rest} seasons={seasons} title={<h1>Between two Seasons</h1>}><div className="archive-break">{message}</div></SeasonArchive>;
}

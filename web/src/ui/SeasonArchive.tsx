import {useState,type ReactNode} from 'react';
import {Castle,Trophy} from 'lucide-react';
import type {LeagueRepository} from '../domain/league';
import {numeral,type PastSeason,type SeasonHonours} from '../domain/pastSeasons';
import {formatRecord} from '../domain/statistics';
import {ArchRow} from './ArchRow';
import {EmperorBanner,SeasonLadder} from './SeasonLadder';
import {useServerRead} from './useServerRead';
import '../season-archive.css';
import '../season-campaign.css';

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

export function SeasonArchive({seasons,repository,viewerId,openPlayer,openMatch,title,children,below=false}:{
  seasons:PastSeason[];repository:LeagueRepository;viewerId?:string;openPlayer:(id:string)=>void;openMatch:(id:string)=>void;
  title:ReactNode;children?:ReactNode;
  /** Under an open Season nothing is open until a Season is chosen. */
  below?:boolean;
}){
  const [chosenId,setChosenId]=useState('');
  const season=seasons.find(row=>row.seasonId===chosenId)??(below?undefined:seasons[0]);
  if(!seasons.length)return null;
  return <section className={'retainer-gallery season-archive'+(below?' below':'')}>
    <header className="retainer-cornice">{title}</header>
    {children}
    <ArchRow label="Seasons" chosenId={season?.seasonId??''} onChoose={setChosenId} niches={seasons.map(row=>{
      const names=champions(row);
      return {id:row.seasonId,mark:names.length===1?initials(names[0].steamName):numeral(row.number),
        name:names.length?names.map(entry=>entry.steamName).join(' · '):row.name,
        caption:names.length?(names.length>1?'Champions of ':'Champion of ')+row.name:'No Champion'};
    })}/>
    {season&&<div className="retainer-profile">
      <header className="archive-bar"><h2>Season {numeral(season.number)}</h2>
        <p><span><strong>{season.mainEventsPlayed}</strong> of {season.plannedMainEvents} Main Events</span>{season.closedAt&&<span>Closed {day(season.closedAt)}</span>}</p></header>
      {season.beingCorrected&&<p className="archive-note" role="note">This Season is open again for corrections. These are the standings as announced.</p>}
      {season.correction&&<p className="archive-note" role="note">{season.correction.championChanged?'A correction changed the Champion and the standings':'A correction changed the standings'} after they were first announced.</p>}
      <div className="archive-ledger">
        <section aria-label="Final standings"><h3>Final standings</h3>
          {season.emperor&&<EmperorBanner emperor={season.emperor} mine={season.emperor.playerId===viewerId} openPlayer={openPlayer}/>}
          <SeasonLadder rows={season.standings} viewerId={viewerId} openPlayer={openPlayer}/>
        </section>
        <Honours key={season.seasonId} repository={repository} seasonId={season.seasonId} openPlayer={openPlayer} openMatch={openMatch}/>
      </div>
    </div>}
  </section>;
}

/** The Season tab between two Seasons (design 01). */
export function SeasonBreak({seasons,onAdminister,...rest}:Omit<Parameters<typeof SeasonArchive>[0],'title'|'children'|'below'>&{onAdminister?:()=>void}){
  const message=<><p>No official Games until the Emperor opens the next Season.{seasons[0]&&' Gold, Power Rating, winning streaks and honours carry over; Season Points start again at zero.'}</p>
    {onAdminister&&<button type="button" onClick={onAdminister}>Season administration</button>}</>;
  if(!seasons.length)return <section className="retainer-gallery season-archive"><header className="retainer-cornice"><h1>The next Season is being prepared</h1></header><div className="archive-break">{message}</div></section>;
  return <SeasonArchive {...rest} seasons={seasons} title={<h1>Between two Seasons</h1>}><div className="archive-break">{message}</div></SeasonArchive>;
}

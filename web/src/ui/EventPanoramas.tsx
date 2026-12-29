import type {ReactNode} from 'react';
import {ArrowRight} from 'lucide-react';
import {LeagueEvent,currentLeagueEvent,eventBanner,eventMoments,formatName,type EventRecord,type MatchRecord} from '../domain/league';
import {eventStanding} from '../domain/eventStanding';
import {nextStep,stepWhen} from '../domain/nextStep';
import {numeral} from '../domain/pastSeasons';
import {useScheduleClock} from '../hooks/useScheduleClock';
import type {ViewProps} from './App';
import {eventTiles,type EventTile} from './EventGallery';
import {verdictIsSealed} from './EventDetails';
import {Insignia} from './Insignia';
import {DateLabel} from './Primitives';
import {Banners} from './SeasonCampaign';
import '../event-panoramas.css';

/** Said of an Event nobody knows yet: pure atmosphere, so it can tell nothing. */
const whispers=['The heralds have not yet ridden','Beyond the horizon','Orders under seal','A page still unwritten'];

/** One Event in its own wide picture. The whole panorama is one button; its call to action only looks like another. */
function Panorama({tile,event,now,openEvent,publish,battles,viewerId}:{battles:MatchRecord[];viewerId?:string;publish?:(event:EventRecord)=>void;tile:EventTile&{number:number|null};event:EventRecord;now:number;openEvent:ViewProps['openEvent']}){
  const draft=event.status==='DRAFT',next=tile.state==='next',concluded=tile.state==='concluded',place=eventStanding(event,now),step=draft||concluded?null:nextStep({event,battles,viewerId},now),art=draft?null:eventBanner(event);
  const verdict=concluded&&!verdictIsSealed(event,now);
  const when=<DateLabel value={event.startsAt}/>;
  const status=['CANCELLED','POSTPONED'].includes(event.status)?formatName(event.status):draft?'Draft':concluded?'Concluded':null;
  return <li><button type="button" className={'event-panorama '+(event.status==='CANCELLED'?'concluded':tile.state)} onClick={()=>openEvent(event.eventId,verdict?'roundoff':undefined)}>
    {art?<img className="panorama-art" src={art} alt="" loading={next?undefined:'lazy'} draggable={false}/>:<Insignia className="panorama-emblem" id={tile.icon??'swords'}/>}
    <span className="panorama-text">
      <small>{tile.number!=null&&`Event ${numeral(tile.number)} · `}{formatName(event.competitionStyle)}</small>
      <strong>{event.title}</strong>
      {event.motto&&<em>{event.motto}</em>}
      <span className="panorama-facts">{next?<><b className="panorama-countdown">{new LeagueEvent(event).countdown(now).replace(/^(?=\d)/,'In ')}</b><Banners raised={event.confirmedCount??0} places={event.maxParticipants}/><b className="panorama-date">Main Battle · {when}</b></>:
        <b>{status&&status.charAt(0).toUpperCase()+status.slice(1).toLowerCase()+' · '}{when}</b>}
        {step&&<b className={'panorama-standing '+place.state}>{[step.text,stepWhen(step,now,event.timezone)].filter(Boolean).join(' · ')}</b>}</span>
    </span>
    <span className="panorama-open">{next?'Enter the Event':verdict?'See the Verdict':'Open'}<ArrowRight size={17} aria-hidden="true"/></span>
  </button>{draft&&publish&&<span className="panorama-deeds"><button type="button" aria-label={'Publish '+event.title} onClick={()=>publish(event)}>Publish</button></span>}</li>;
}

/** The Season's Events as one column of panoramas: the next one, what lies ahead, what is teased or unknown, and the past from its latest. */
export function EventPanoramas({snapshot,openEvent,empty,publish}:Pick<ViewProps,'snapshot'|'openEvent'>&{empty:ReactNode;publish?:(event:EventRecord)=>void}){
  const now=useScheduleClock(eventMoments(snapshot)),next=currentLeagueEvent(snapshot,now);
  const tiles=eventTiles(snapshot,next?.eventId).map((tile,i)=>({...tile,number:i+1}));
  const records=new Map(snapshot.events.map(event=>[event.eventId,event])),of=(...states:EventTile['state'][])=>tiles.filter(tile=>states.includes(tile.state));
  const concluded=of('concluded').reverse(),cancelled=snapshot.events.filter(event=>event.status==='CANCELLED');
  const panorama=(tile:EventTile&{number:number|null})=><Panorama key={tile.id} tile={tile} event={records.get(tile.id)!} now={now} openEvent={openEvent} publish={publish}
    battles={snapshot.matches.filter(match=>match.eventId===tile.id)} viewerId={snapshot.viewer?.playerId}/>;
  if(!tiles.length&&!cancelled.length)return <>{empty}</>;
  return <><ul className="event-panoramas">
    {of('next').map(panorama)}{of('announced','draft').map(panorama)}
    {of('teased').map(tile=>
      <li key={tile.id} className="event-panorama teased"><Insignia size={58} id={tile.icon??'swords'}/><strong>{tile.title||'A secret of the Emperor'}</strong></li>)}
    {of('undisclosed').map((tile,i)=><li key={tile.id} className="event-panorama teased undisclosed"><i aria-hidden="true">?</i>
      <span><strong>{whispers[i%whispers.length]}</strong><small>An Event yet to be announced</small></span></li>)}
  </ul>
  {concluded.length>0&&<header className="inscription campaign-record"><h2>The Campaign Record</h2><p>Events concluded</p></header>}
  {concluded.length+cancelled.length>0&&<ul className="event-panoramas past">
    {concluded.map(panorama)}
    {cancelled.map(event=>panorama({id:event.eventId,title:event.title,caption:'',art:null,icon:event.tileIcon??null,state:'announced',number:null}))}
  </ul>}</>;
}

import {useState,type ReactNode} from 'react';
import {ArrowRight,BookOpen,Crown,Flag,RefreshCw,ScrollText,Swords} from 'lucide-react';
import {LeagueEvent,LeagueService,Player,currentLeagueEvent,eventArtwork,formatName,isBattleOpen,type EventRecord,type MatchRecord} from '../domain/league';
import {assignmentStatus,currentEventAssignments,eventParticipation,mainAttendance,publishedEventTime,publishedEventWindow,publishedGameRules,type PlaqueEvent} from '../domain/eventPlaque';
import {numeral} from '../domain/pastSeasons';
import {useScheduleClock} from '../hooks/useScheduleClock';
import type {ViewProps} from './App';
import {CampaignBriefing} from './CampaignBriefing';
import {EventGallery,eventTiles} from './EventGallery';
import {StoneArch} from './RetainerPortrait';
import {SeasonStanding} from './SeasonStanding';
import '../season-archive.css';
import '../season-campaign.css';

type Campaign=ViewProps&{onRules:()=>void;onAdminister?:()=>void};

/** Raised banners as flags; a large or open field as a number. */
function Banners({raised,places}:{raised:number;places:number|null|undefined}){
  return <span className="campaign-banners" role="img" aria-label={`${raised} of ${places??'any number of'} banners raised`}>
    {places&&places<=16?Array.from({length:places},(_,i)=><Flag key={i} size={17} className={i<raised?'raised':''}/>):<><Flag size={17} className="raised"/> {raised}{places?` / ${places}`:''}</>}
  </span>;
}

/** The viewer's own Battle: who stands against whom. */
function OwnBattle({match,event,viewerId,openMatch}:{match:MatchRecord;event:PlaqueEvent;viewerId?:string;openMatch:(id:string)=>void}){
  const own=match.participants.find(player=>player.playerId===viewerId),others=match.participants.filter(player=>player.playerId!==viewerId);
  const foes=own?.team!=null&&others.some(player=>player.team!==own.team)?others.filter(player=>player.team!==own.team):others;
  const duel=!!own&&foes.length===1&&others.length===1;
  return <li><button type="button" className="campaign-battle" onClick={()=>openMatch(match.matchId)}>
      {duel&&<><StoneArch mark={new Player(own).initials}/><Swords size={20} aria-hidden="true"/><StoneArch mark={new Player(foes[0]).initials}/></>}
      <strong>{foes.map(player=>player.steamName).join(' · ')||formatName(match.format)}</strong><ArrowRight size={16} aria-hidden="true"/></button>
    <p>{assignmentStatus(match)}</p>
    {(match.playOpensAt||match.playClosesAt)&&<p className="event-window">{publishedEventWindow(match.playOpensAt,match.playClosesAt,event.timezone)}</p>}</li>;
}

/** The next Event at a glance, in the order and the words of its own window: each part opens the matching tab there. */
function NextEvent({event,props}:{event:PlaqueEvent;props:Campaign}){
  const {snapshot:s,repository,busy,act,enter,openEvent,openMatch}=props,viewerId=s.viewer?.playerId;
  const now=useScheduleClock([event.signupOpensAt,event.signupDeadlineAt,event.checkInOpensAt,event.checkInClosesAt,event.warmupOpensAt,event.warmupClosesAt,event.startsAt]);
  const {warmups,mains}=currentEventAssignments(event,s.matches,viewerId),at=(value:string|null|undefined)=>Date.parse(value??'');
  const main=mains.find(match=>isBattleOpen(match.status))??mains[0],fighting=!!main&&isBattleOpen(main.status);
  const started=at(event.startsAt)<=now,place=eventParticipation(event),record=new LeagueEvent(event),confirmed=place.kind==='confirmed';
  const answering=!fighting&&record.canRsvp(now),ready=!fighting&&record.canCheckIn(now),art=eventArtwork(event);
  const letter=event.pendingWarmupChallenge&&!(at(event.pendingWarmupChallenge.deadlineAt)<=now)?event.pendingWarmupChallenge:null;
  const table=!fighting&&!ready&&confirmed&&!warmups.length&&event.warmupEnabled!==false&&at(event.warmupOpensAt)<=now&&at(event.warmupClosesAt)>now;
  const [scroll,setScroll]=useState(false);
  const rsvp=(value:'YES'|'NO')=>{
    if(s.membership!=='ACTIVE'||value==='YES'&&!s.enteredSeason){enter();return;}
    void act(()=>new LeagueService(repository).rsvp(s,event.eventId,value),'Your event response has been saved.');
  };
  const heading=(tab:'battles'|'main',text:string):ReactNode=><h3><button type="button" onClick={()=>openEvent(event.eventId,tab)}>{text}</button></h3>;
  // An assigned Battle keeps the rules and window it was given, so the announced ones are shown only without one.
  return <section className="next-event" aria-label={'Next Event: '+event.title}>
    {art&&<span className="campaign-art" aria-hidden="true" style={{backgroundImage:`url(${JSON.stringify(art)})`}}/>}
    <header className="campaign-title"><h2><button type="button" onClick={()=>openEvent(event.eventId)}>{event.title}</button></h2>
      <span>{fighting?(started?'Battle in progress':'Battle ready'):record.countdown(now).replace(/^(?=\d)/,'In ')}</span>
      <button type="button" className="campaign-scroll" onClick={()=>setScroll(true)} aria-haspopup="dialog"><ScrollText size={18} aria-hidden="true"/>Read the Event scroll</button></header>
    <div className={'campaign-acts'+(event.warmupEnabled===false?' main-only':'')}>
      {event.warmupEnabled!==false&&<section>{heading('battles','Warmup')}
        {letter&&<button type="button" className="campaign-letter" onClick={()=>openEvent(event.eventId,'battles')}><strong>{letter.challengerName}</strong> challenges you<ArrowRight size={16} aria-hidden="true"/></button>}
        {warmups.length?<ul className="event-assignments">{warmups.map(match=><OwnBattle key={match.matchId} match={match} event={event} viewerId={viewerId} openMatch={openMatch}/>)}</ul>
          :<>{event.warmupGameConfig&&<p>{publishedGameRules(event.warmupGameConfig)}</p>}
            {(event.warmupOpensAt||event.warmupClosesAt)&&<p className="event-window">{publishedEventWindow(event.warmupOpensAt,event.warmupClosesAt,event.timezone)}</p>}</>}
      </section>}
      <section>{heading('main','Main Battle')}
        {mains.length?<ul className="event-assignments">{mains.map(match=><OwnBattle key={match.matchId} match={match} event={event} viewerId={viewerId} openMatch={openMatch}/>)}</ul>
          :<p>{formatName(event.competitionStyle)}{event.gameConfig&&' · '+publishedGameRules(event.gameConfig)}</p>}
        <p className="event-window">{publishedEventTime(event.startsAt,event.timezone)}</p>
        {(event.checkInOpensAt||event.checkInClosesAt)&&<p className="event-window">Check-in {publishedEventWindow(event.checkInOpensAt,event.checkInClosesAt,event.timezone)}</p>}
        {confirmed&&(event.viewer?.attendanceStatus!=='NOT_CHECKED'||at(event.checkInOpensAt)<=now)&&<p className="event-attendance">{mainAttendance(event).replace('Main event · ','')}</p>}
      </section>
    </div>
    <footer className="campaign-answer"><Banners raised={event.confirmedCount??0} places={event.maxParticipants}/>
      {(!answering||event.viewer?.rsvp==='YES')&&<span className={'participation '+place.kind}>{confirmed?'Your banner is raised':place.label}</span>}
      <div className="actions">
        {answering&&<button type="button" disabled={busy||event.viewer?.rsvp==='NO'} onClick={()=>rsvp('NO')}>{event.viewer?.rsvp==='NO'?'Declined':'Decline'}</button>}
        {fighting?<button type="button" className="primary" onClick={()=>openMatch(main.matchId)}>Enter the Field of Battle<ArrowRight size={16} aria-hidden="true"/></button>
          :ready?<button type="button" className="primary" onClick={()=>openEvent(event.eventId,'briefing')}>Draw Steel<ArrowRight size={16} aria-hidden="true"/></button>
          :table?<button type="button" className="primary" onClick={()=>openEvent(event.eventId,'battles')}>Join the Round Table<ArrowRight size={16} aria-hidden="true"/></button>
          :answering&&event.viewer?.rsvp!=='YES'&&<button type="button" className="primary" disabled={busy} onClick={()=>rsvp('YES')}>{s.enteredSeason?'Raise Banner':'Enter season first'}</button>}
      </div>
    </footer>
    {scroll&&<CampaignBriefing event={event} onClose={()=>setScroll(false)}/>}
  </section>;
}

/** The open Season: its Events, the next one at a glance, and the standing they are fought for. */
export function SeasonCampaign(props:Campaign){
  const {snapshot:s,preview,busy,enter,navigate,openEvent,openPlayer,onRules,onAdminister}=props;
  const next=currentLeagueEvent(s) as (EventRecord&PlaqueEvent)|undefined,viewerId=s.viewer?.playerId,tiles=eventTiles(s,next?.eventId);
  return <div className="season-page">
    <section className="retainer-gallery season-campaign">
      <header className="retainer-cornice"><small>Season {numeral(s.seasonPlan?.number??1)}</small><h1>{s.season!.name}</h1>
        <div className="campaign-tools">{!!viewerId&&viewerId===s.emperor?.playerId&&onAdminister&&<button type="button" title="Season administration" onClick={onAdminister}><Crown size={18} aria-hidden="true"/><span className="visually-hidden">Season administration</span></button>}
          {!preview&&props.refreshStandings&&<button type="button" title="Refresh standings" disabled={busy} onClick={props.refreshStandings}><RefreshCw size={17} aria-hidden="true"/><span className="visually-hidden">Refresh standings</span></button>}
          <button type="button" title="Season rules" onClick={onRules}><BookOpen size={18} aria-hidden="true"/><span className="visually-hidden">Season rules</span></button></div></header>
      {tiles.length>0&&<EventGallery tiles={tiles} open={tile=>tile.state==='planned'?navigate('events'):openEvent(tile.id,tile.state==='concluded'?'roundoff':undefined)}/>}
      {next?<NextEvent event={next} props={props}/>:<p className="campaign-quiet">The next Event has not been announced.</p>}
    </section>
    <SeasonStanding snapshot={s} next={next} openPlayer={openPlayer} enter={enter}/>
  </div>;
}

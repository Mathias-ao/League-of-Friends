import {ArrowRight,BookOpen,Crown,Flag,RefreshCw} from 'lucide-react';
import {LeagueEvent,LeagueService,currentLeagueEvent,formatName,isBattleOpen,type EventRecord,type MatchRecord} from '../domain/league';
import {assignmentStatus,currentEventAssignments,eventParticipation,mainAttendance,publishedEventTime,publishedEventWindow,publishedGameRules,type PlaqueEvent} from '../domain/eventPlaque';
import {numeral} from '../domain/pastSeasons';
import {plannedEvents} from '../data/content';
import type {ViewProps} from './App';
import {ArchRow,type Niche} from './ArchRow';
import {SeasonLadder} from './SeasonLadder';
import '../season-archive.css';

type Campaign=ViewProps&{onRules:()=>void;onAdminister?:()=>void};
const day=(value:string)=>new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric'});

/** The planned Events are those of Season I. One that has been announced since is no longer only planned. */
export const plannedAhead=(snapshot:ViewProps['snapshot'])=>snapshot.season&&(snapshot.seasonPlan?.number??1)===1?
  plannedEvents.filter(plan=>!snapshot.events.some(event=>event.eventId===plan.id||event.title.trim().toLowerCase()===plan.title.toLowerCase())):[];

/** One arch for each Event of the Season, up to the planned number: concluded, next, announced, and still dark. */
export function campaignRoad(snapshot:ViewProps['snapshot'],nextId:string|undefined):Niche[]{
  const road:Niche[]=snapshot.events.filter(event=>event.status!=='CANCELLED').map((event,i)=>({id:event.eventId,mark:numeral(i+1),name:event.title,
    caption:event.startsAt?day(event.startsAt):'Date to be announced',done:event.status==='COMPLETED'&&event.eventId!==nextId}));
  for(const plan of plannedAhead(snapshot))road.push({id:'plan:'+plan.id,mark:numeral(road.length+1),name:plan.title,caption:formatName(plan.format),dark:true});
  while(road.length<(snapshot.seasonPlan?.plannedMainEvents??0))road.push({id:'open:'+road.length,mark:numeral(road.length+1),name:'',caption:'',dark:true});
  return road;
}

/** Raised banners as flags; a large or open field as a number. */
function Banners({raised,places}:{raised:number;places:number|null|undefined}){
  return <span className="campaign-banners" role="img" aria-label={`${raised} of ${places??'any number of'} banners raised`}>
    {places&&places<=16?Array.from({length:places},(_,i)=><Flag key={i} size={17} className={i<raised?'raised':''}/>):<><Flag size={17} className="raised"/> {raised}{places?` / ${places}`:''}</>}
  </span>;
}

function Assignment({match,name,event,openMatch}:{match:MatchRecord;name:string;event:PlaqueEvent;openMatch:(id:string)=>void}){
  return <li><button type="button" className="archive-name" onClick={()=>openMatch(match.matchId)}>{name}<ArrowRight size={15} aria-hidden="true"/></button>
    <p>{assignmentStatus(match)}</p>
    {(match.playOpensAt||match.playClosesAt)&&<p className="event-window">{publishedEventWindow(match.playOpensAt,match.playClosesAt,event.timezone)}</p>}</li>;
}

function NextEvent({event,props}:{event:PlaqueEvent;props:Campaign}){
  const {snapshot:s,repository,busy,act,enter,openEvent,openMatch}=props;
  const {warmups,mains}=currentEventAssignments(event,s.matches,s.viewer?.playerId);
  const main=mains.find(match=>isBattleOpen(match.status))??mains[0],fighting=!!main&&isBattleOpen(main.status);
  const started=!!event.startsAt&&Date.parse(event.startsAt)<=Date.now(),place=eventParticipation(event);
  const service=new LeagueService(repository),answering=!fighting&&new LeagueEvent(event).canRsvp();
  const rsvp=(value:'YES'|'NO')=>{
    if(s.membership!=='ACTIVE'||value==='YES'&&!s.enteredSeason){enter();return;}
    void act(()=>service.rsvp(s,event.eventId,value),'Your event response has been saved.');
  };
  // An assigned Battle keeps the rules and window it was given, so the announced ones are shown only without one.
  return <section className="next-event" aria-label={'Next Event: '+event.title}>
    <header className="archive-bar"><h2>{event.title}</h2><p><strong>{fighting?(started?'Battle in progress':'Battle ready'):new LeagueEvent(event).countdown().replace(/^(?=\d)/,'In ')}</strong></p></header>
    <div className={'campaign-acts'+(event.warmupEnabled===false?' main-only':'')}>
      {event.warmupEnabled!==false&&<section><h3>Warmup</h3>
        {warmups.length?<ul className="event-assignments">{warmups.map(match=><Assignment key={match.matchId} match={match} event={event} openMatch={openMatch}
          name={match.participants.filter(player=>player.playerId!==s.viewer?.playerId).map(player=>player.steamName).join(' · ')||formatName(match.format)}/>)}</ul>
          :<>{event.warmupGameConfig&&<p>{publishedGameRules(event.warmupGameConfig)}</p>}
            {(event.warmupOpensAt||event.warmupClosesAt)&&<p className="event-window">{publishedEventWindow(event.warmupOpensAt,event.warmupClosesAt,event.timezone)}</p>}</>}
      </section>}
      <section><h3>Main Event</h3>
        {mains.length?<ul className="event-assignments">{mains.map(match=><Assignment key={match.matchId} match={match} event={event} openMatch={openMatch} name={formatName(match.format)}/>)}</ul>
          :<p>{formatName(event.competitionStyle)}{event.gameConfig&&' · '+publishedGameRules(event.gameConfig)}</p>}
        <p className="event-window">{publishedEventTime(event.startsAt,event.timezone)}</p>
        {(event.checkInOpensAt||event.checkInClosesAt)&&<p className="event-window">Check-in {publishedEventWindow(event.checkInOpensAt,event.checkInClosesAt,event.timezone)}</p>}
        {place.kind==='confirmed'&&(event.viewer?.attendanceStatus!=='NOT_CHECKED'||!!event.checkInOpensAt&&Date.parse(event.checkInOpensAt)<=Date.now())&&<p className="event-attendance">{mainAttendance(event).replace('Main event · ','')}</p>}
      </section>
    </div>
    <footer className="campaign-answer"><Banners raised={event.confirmedCount??0} places={event.maxParticipants}/>
      {!answering&&<span className={'participation '+place.kind}>{place.label}</span>}
      <div className="actions"><button type="button" onClick={()=>openEvent(event.eventId)}>Event details</button>
        {fighting?<button type="button" className="primary" onClick={()=>openMatch(main.matchId)}>Open current Battle<ArrowRight size={16} aria-hidden="true"/></button>:answering&&<>
          <button type="button" disabled={busy||event.viewer?.rsvp==='NO'} onClick={()=>rsvp('NO')}>{event.viewer?.rsvp==='NO'?'Declined':'Decline'}</button>
          <button type="button" className={'primary '+place.kind} disabled={busy||event.viewer?.rsvp==='YES'} onClick={()=>rsvp('YES')}>
            {event.viewer?.rsvp==='YES'?(place.kind==='confirmed'?'Banner raised':place.kind==='waiting'?'Waiting list':'Response saved'):s.enteredSeason?'I’m in':'Enter season'}</button></>}
      </div>
    </footer>
  </section>;
}

/** The open Season: its road of Events, the next one, and the standings. Every fact stands once. */
export function SeasonCampaign(props:Campaign){
  const {snapshot:s,preview,busy,enter,navigate,openEvent,openPlayer,onRules,onAdminister}=props;
  const next=currentLeagueEvent(s) as (EventRecord&PlaqueEvent)|undefined,number=numeral(s.seasonPlan?.number??1);
  const viewerId=s.viewer?.playerId,road=campaignRoad(s,next?.eventId),target=new LeagueService(props.repository).nextTarget(s);
  const own=s.standings.find(row=>row.playerId===viewerId);
  return <section className="retainer-gallery season-campaign">
    <header className="retainer-cornice"><small>Season {number}</small><h1>{s.season!.name}</h1>
      <div className="campaign-tools">{!!viewerId&&viewerId===s.emperor?.playerId&&onAdminister&&<button type="button" title="Season administration" onClick={onAdminister}><Crown size={18} aria-hidden="true"/><span className="visually-hidden">Season administration</span></button>}
        <button type="button" title="Season rules" onClick={onRules}><BookOpen size={18} aria-hidden="true"/><span className="visually-hidden">Season rules</span></button></div></header>
    {road.length>0&&<ArchRow label="Events" chosenId={next?.eventId??''} niches={road} opens
      onChoose={id=>id.startsWith('plan:')?navigate('events'):openEvent(id)}/>}
    <div className="retainer-profile">
      {next?<NextEvent event={next} props={props}/>:<p className="campaign-quiet">The next Event has not been announced.</p>}
      <section className="campaign-standings" aria-label="Season standing"><header><h2>Standings</h2>
        {!preview&&props.refreshStandings&&<button type="button" title="Refresh standings" disabled={busy} onClick={props.refreshStandings}><RefreshCw size={16} aria-hidden="true"/><span className="visually-hidden">Refresh standings</span></button>}</header>
        <SeasonLadder rows={s.standings} emperor={s.emperor} viewerId={viewerId} openPlayer={openPlayer}
          chase={own&&target?{name:target.steamName,own:own.leaguePoints??0,target:target.leaguePoints??0}:undefined}/>
        {!s.enteredSeason&&<button type="button" className="campaign-enter" onClick={enter}>Enter Season {number}<ArrowRight size={16} aria-hidden="true"/></button>}
      </section>
    </div>
  </section>;
}

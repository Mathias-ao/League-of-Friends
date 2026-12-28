import {useState,type ReactNode} from 'react';
import {ArrowRight,BookOpen,Crown,Flag,RefreshCw,ScrollText,Swords} from 'lucide-react';
import {LeagueEvent,LeagueService,currentLeagueEvent,eventBanner,eventMoments,formatName,isBattleOpen,type EventRecord,type MatchRecord} from '../domain/league';
import {battleState} from '../domain/battleRegister';
import {currentEventAssignments,publishedEventTime,publishedEventWindow,publishedGameRules,type PlaqueEvent} from '../domain/eventPlaque';
import {awaitingEmperor,outlook} from '../domain/outlook';
import {eventStanding} from '../domain/eventStanding';
import {numeral} from '../domain/pastSeasons';
import {useScheduleClock} from '../hooks/useScheduleClock';
import type {ViewProps} from './App';
import {CampaignBriefing} from './CampaignBriefing';
import {WithdrawDialog,answered,deeds} from './EventAnswer';
import {EventGallery,eventTiles} from './EventGallery';
import {HeraldicShield} from './RetainerPortrait';
import {SeasonStanding} from './SeasonStanding';
import '../season-archive.css';
import '../season-campaign.css';

type Campaign=ViewProps&{onRules:()=>void;onAdminister?:()=>void};

/** Raised banners as flags; a large or open field as a number. */
export function Banners({raised,places}:{raised:number;places:number|null|undefined}){
  return <span className="campaign-banners" role="img" aria-label={`${raised} of ${places??'any number of'} banners raised`}>
    {places&&places<=16?Array.from({length:places},(_,i)=><Flag key={i} size={17} className={i<raised?'raised':''}/>):<><Flag size={17} className="raised"/> {raised}{places?` / ${places}`:''}</>}
  </span>;
}

/** The viewer's own Battle: who stands against whom. */
function OwnBattle({match,event,now,viewerId,openMatch}:{now:number;match:MatchRecord;event:PlaqueEvent;viewerId?:string;openMatch:(id:string)=>void}){
  const own=match.participants.find(player=>player.playerId===viewerId),others=match.participants.filter(player=>player.playerId!==viewerId);
  const foes=own?.team!=null&&others.some(player=>player.team!==own.team)?others.filter(player=>player.team!==own.team):others;
  const state=battleState(match,now),duel=!!own&&foes.length===1&&others.length===1;
  return <li><button type="button" className="campaign-battle" onClick={()=>openMatch(match.matchId)}>
      {duel&&<><HeraldicShield player={own}/><Swords size={20} aria-hidden="true"/><HeraldicShield player={foes[0]}/></>}
      <strong>{foes.map(player=>player.steamName).join(' · ')||formatName(match.format)}</strong><ArrowRight size={16} aria-hidden="true"/></button>
    <p>{state.label}{state.detail&&<> · {state.detail}</>}</p>
    {['ready','opens','active'].includes(state.state)&&(match.playOpensAt||match.playClosesAt)&&<p className="event-window">{publishedEventWindow(match.playOpensAt,match.playClosesAt,event.timezone)}</p>}</li>;
}

/** The next Event at a glance, in the order and the words of its own window: each part opens the matching tab there. */
function NextEvent({event,now,props}:{event:PlaqueEvent;now:number;props:Campaign}){
  const {snapshot:s,repository,busy,act,enter,openEvent,openMatch}=props,viewerId=s.viewer?.playerId;
  const {warmups,mains}=currentEventAssignments(event,s.matches,viewerId),at=(value:string|null|undefined)=>Date.parse(value??'');
  const main=mains.find(match=>isBattleOpen(match.status))??mains[0],fighting=!!main&&isBattleOpen(main.status);
  const started=at(event.startsAt)<=now,place=eventStanding(event,now),record=new LeagueEvent(event),confirmed=event.viewer?.rsvp==='YES'&&event.viewer.signupState==='CONFIRMED';
  const ready=!fighting&&place.act==='CHECK_IN',art=eventBanner(event);
  const letter=event.pendingWarmupChallenge&&!(at(event.pendingWarmupChallenge.deadlineAt)<=now)?event.pendingWarmupChallenge:null;
  const table=!fighting&&!ready&&confirmed&&!warmups.length&&event.warmupEnabled!==false&&at(event.warmupOpensAt)<=now&&at(event.warmupClosesAt)>now;
  const [scroll,setScroll]=useState(false),[leaving,setLeaving]=useState(false);
  const rsvp=(value:'YES'|'NO')=>{
    if(s.membership!=='ACTIVE'||value==='YES'&&!s.enteredSeason){enter();return;}
    void act(()=>new LeagueService(repository).rsvp(s,event.eventId,value),answered(event.title,value,place.leave==='WITHDRAW'));setLeaving(false);
  };
  const heading=(tab:'battles'|'main',text:string):ReactNode=><h3><button type="button" onClick={()=>openEvent(event.eventId,tab)}>{text}</button></h3>;
  // An assigned Battle keeps the rules and window it was given, so the announced ones are shown only without one.
  return <section className="next-event" aria-label={'Next Event: '+event.title}>
    {art&&<span className="campaign-art" aria-hidden="true" style={{backgroundImage:`url(${JSON.stringify(art)})`}}/>}
    <header className="campaign-title"><h2><button type="button" onClick={()=>openEvent(event.eventId)}>{event.title}</button></h2>
      <p className="campaign-when"><b>{fighting?battleState(main,now).state==='ready'?(started?'Battle in progress':'Battle ready'):battleState(main,now).label:record.countdown(now).replace(/^(?=\d)/,'In ')}</b>
        {event.startsAt&&<span>Main Battle · {publishedEventTime(event.startsAt,event.timezone)}</span>}</p>
      <button type="button" className="campaign-scroll" onClick={()=>setScroll(true)} aria-haspopup="dialog"><ScrollText size={18} aria-hidden="true"/>Read the Event scroll</button></header>
    <div className={'campaign-acts'+(event.warmupEnabled===false?' main-only':'')}>
      {event.warmupEnabled!==false&&<section>{heading('battles','Warmup')}
        {letter&&<button type="button" className="campaign-letter" onClick={()=>openEvent(event.eventId,'battles')}><strong>{letter.challengerName}</strong> challenges you<ArrowRight size={16} aria-hidden="true"/></button>}
        {warmups.length?<ul className="event-assignments">{warmups.map(match=><OwnBattle key={match.matchId} now={now} match={match} event={event} viewerId={viewerId} openMatch={openMatch}/>)}</ul>
          :<>{event.warmupGameConfig&&<p>{publishedGameRules(event.warmupGameConfig)}</p>}
            {(event.warmupOpensAt||event.warmupClosesAt)&&<p className="event-window">{publishedEventWindow(event.warmupOpensAt,event.warmupClosesAt,event.timezone)}</p>}</>}
      </section>}
      <section>{heading('main','Main Battle')}
        {mains.length?<ul className="event-assignments">{mains.map(match=><OwnBattle key={match.matchId} now={now} match={match} event={event} viewerId={viewerId} openMatch={openMatch}/>)}</ul>
          :<p>{formatName(event.competitionStyle)}{event.gameConfig&&' · '+publishedGameRules(event.gameConfig)}</p>}
        {(event.checkInOpensAt||event.checkInClosesAt)&&<p className="event-window">Check-in {publishedEventWindow(event.checkInOpensAt,event.checkInClosesAt,event.timezone)}</p>}
        {place.state==='registered'&&at(event.checkInClosesAt)<=now&&<p className="event-attendance">Not checked in</p>}
      </section>
    </div>
    <footer className="campaign-answer"><Banners raised={event.confirmedCount??0} places={event.maxParticipants}/>
      {place.state!=='unanswered'&&place.label&&<span className={'participation '+(confirmed?'confirmed':place.state)}>{place.state==='registered'?'Registered · your banner is raised':place.label}</span>}
      <div className="actions">
        {!fighting&&place.leave&&<button type="button" disabled={busy} onClick={()=>place.leave==='DECLINE'?rsvp('NO'):setLeaving(true)}>{place.leave==='DECLINE'?'Decline':'Withdraw'}</button>}
        {fighting?<button type="button" className="primary" onClick={()=>openMatch(main.matchId)}>Enter the Field of Battle<ArrowRight size={16} aria-hidden="true"/></button>
          :ready?<button type="button" className="primary" disabled={busy} onClick={()=>void act(()=>repository.checkIn(event.eventId),'You are checked in for '+event.title+'.')}>{deeds.CHECK_IN}<ArrowRight size={16} aria-hidden="true"/></button>
          :table?<button type="button" className="primary" onClick={()=>openEvent(event.eventId,'battles')}>Join the Round Table<ArrowRight size={16} aria-hidden="true"/></button>
          :!fighting&&place.act==='REGISTER'&&<button type="button" className="primary" disabled={busy} onClick={()=>rsvp('YES')}>{s.enteredSeason?deeds.REGISTER:'Enter season first'}</button>}
      </div>
    </footer>
    {leaving&&place.leave==='WITHDRAW'&&<WithdrawDialog event={event} warmups={warmups} checkedIn={place.state==='checked-in'} viewerId={viewerId} busy={busy} onClose={()=>setLeaving(false)} onWithdraw={()=>rsvp('NO')}/>}
    {scroll&&<CampaignBriefing event={event} onClose={()=>setScroll(false)}/>}
  </section>;
}

/** The open Season: its Events, the next one at a glance, and the standing they are fought for. */
export function SeasonCampaign(props:Campaign){
  const {snapshot:s,preview,busy,enter,openEvent,openPlayer,onRules,onAdminister}=props;
  const now=useScheduleClock(eventMoments(s)),next=currentLeagueEvent(s,now) as (EventRecord&PlaqueEvent)|undefined,viewerId=s.viewer?.playerId,tiles=eventTiles(s,next?.eventId,now);
  const waiting=onAdminister?awaitingEmperor(s,now).length:0,administration='Season administration'+(waiting?`, ${waiting} waiting for you`:'');
  return <div className="season-page">
    <section className="retainer-gallery season-campaign">
      <header className="inscription"><small>Season {numeral(s.seasonPlan?.number??1)}</small><h1>{s.season!.name}</h1>
        <div className="campaign-tools">{!!viewerId&&viewerId===s.emperor?.playerId&&onAdminister&&<button type="button" title={administration} onClick={onAdminister}><Crown size={18} aria-hidden="true"/><span className="visually-hidden">{administration}</span>{waiting>0&&<b aria-hidden="true">{waiting}</b>}</button>}
          {!preview&&props.refreshStandings&&<button type="button" title="Refresh standings" disabled={busy} onClick={props.refreshStandings}><RefreshCw size={17} aria-hidden="true"/><span className="visually-hidden">Refresh standings</span></button>}
          <button type="button" className="campaign-rules" onClick={onRules}><BookOpen size={18} aria-hidden="true"/>Rules</button></div></header>
      {tiles.length>0&&<EventGallery tiles={tiles} open={tile=>openEvent(tile.id,tile.state==='concluded'?'roundoff':undefined)}/>}
      {next?<NextEvent key={next.eventId} event={next} now={now} props={props}/>:<p className="campaign-quiet">{outlook(s,now).text}</p>}
    </section>
    <SeasonStanding snapshot={s} next={next} openPlayer={openPlayer} enter={enter}/>
  </div>;
}

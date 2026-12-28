import {Fragment,useState,type ReactNode} from 'react';
import {ArrowRight,Search,Swords} from 'lucide-react';
import {awaitingBattles,battleOrigin,battleSides,battleState,isPastBattle,pastBattles,type BattleSide} from '../domain/battleRegister';
import {publishedEventWindow} from '../domain/eventPlaque';
import {outlook} from '../domain/outlook';
import {eventMoments,formatName,isWarmupMatch,type EventRecord,type MatchRecord} from '../domain/league';
import {numeral} from '../domain/pastSeasons';
import {useScheduleClock} from '../hooks/useScheduleClock';
import type {ViewProps} from './App';
import {ChallengeInsignia} from './ChallengeInsignia';
import {formatIcon} from './EventGallery';
import {Insignia} from './Insignia';
import {DateLabel} from './Primitives';
import {HeraldicShield} from './RetainerPortrait';
import {TeamStandard} from './TeamStandard';
import {Laurels} from './VerdictArt';
import {WarBanner} from './WarBanner';
import './Procession.css';
import '../season-campaign.css';
import '../battle-register.css';

const PAGE=20;

function Fighters({side,viewerId,individual}:{side:BattleSide;viewerId?:string;individual:boolean}){
  return <span className="register-fighters">{side.players.map(player=>
    <span key={player.playerId} className={'register-fighter'+(player.playerId===viewerId?' mine':'')} data-victor={individual&&side.won||undefined}>
      <span className="register-shield">{individual&&side.won&&<Laurels/>}<HeraldicShield player={player}/></span>
      <span><strong>{player.steamName}</strong>{individual&&side.won&&<small>Victory</small>}</span></span>)}</span>;
}

/** The encounter in the form of its kind: two shields, two standards with their companies, or an assembly without sides. */
function Confrontation({match,viewerId}:{match:MatchRecord;viewerId?:string}){
  const {shape,sides}=battleSides(match),clash=<Swords className="register-clash" strokeWidth={1.3} role="img" aria-label="against"/>;
  const computer=match.opponentKind==='AI'&&<span className="register-computer">Age of Empires II AI{match.aiOpponent&&' · '+match.aiOpponent.difficulty}</span>;
  if(shape==='assembly')return <span className="register-assembly">{sides.map(side=><Fighters key={side.players[0].playerId} side={side} viewerId={viewerId} individual/>)}{computer&&<>{clash}{computer}</>}</span>;
  return <span className={'register-'+shape+(sides.length>2?' many':'')}>{sides.map((side,i)=><Fragment key={i}>{i>0&&clash}<span className="register-side">
    {shape==='teams'&&<TeamStandard team={side.team!} won={side.won??undefined}/>}<Fighters side={side} viewerId={viewerId} individual={shape==='duel'}/></span></Fragment>)}
    {computer&&<>{clash}<span className="register-side">{computer}</span></>}</span>;
}

function Entry({match,events,viewerId,now,featured=false,openMatch}:{match:MatchRecord;events:EventRecord[];viewerId?:string;now:number;featured?:boolean;openMatch:(id:string)=>void}){
  const {event,number,act}=battleOrigin(match,events),{state,label,detail}=battleState(match,now),past=isPastBattle(match);
  const insignia=event?event.tileIcon??formatIcon(event.competitionStyle):'swords',mine=match.participants.some(player=>player.playerId===viewerId);
  const action=state==='confirm'?'Review the result':state==='disputed'?'Review the dispute':state==='opens'?'View the schedule':state==='review'||state==='reading'?'View the recording':state==='failed'?'Send the recording again':'Enter the Field of Battle';
  const challenge=event?undefined:match.challengeArchetype;
  const origin:ReactNode=challenge?<span className="register-origin"><ChallengeInsignia id={challenge} form={featured?'ceremonial':'register'} height={featured?92:42}>{name=>
    <span><b>{name??'War Room challenge'}</b><small>{name?'War Room challenge':'A Battle of its own'}</small></span>}</ChallengeInsignia></span>:<span className="register-origin"><Insignia id={insignia} size={featured?50:34}/>
    <span><b>{event?event.title:'Beyond the Events'}</b><small>{number!=null&&`Event ${numeral(number)} · `}{act??'A Battle of its own'}</small></span></span>;
  return <li><button type="button" className={['register-entry',battleSides(match).shape,match.participants.length>4?'large':'',state,featured?'featured':'',mine?'mine':''].filter(Boolean).join(' ')} onClick={()=>openMatch(match.matchId)}>
    {origin}<Confrontation match={match} viewerId={viewerId}/>
    <span className="register-facts"><b>{formatName(match.format)}</b><span className="register-state">{label}</span>{detail&&<span>{detail}</span>}
      <span>{past?<DateLabel value={match.completedAt??match.playClosesAt}/>:match.playOpensAt||match.playClosesAt?publishedEventWindow(match.playOpensAt,match.playClosesAt,event?.timezone):['ready','opens','active'].includes(state)?'Time to be announced':null}</span></span>
    {featured?<span className="register-open">{action}<ArrowRight size={17} aria-hidden="true"/></span>:<ArrowRight className="register-arrow" size={18} aria-hidden="true"/>}
  </button></li>;
}

/** The Hall of Standards: what still awaits on the field, and the register of what was fought. */
export function BattleRegister({snapshot,openMatch,openEvent,navigate}:Pick<ViewProps,'snapshot'|'openMatch'|'openEvent'|'navigate'>){
  const [query,setQuery]=useState(''),[kind,setKind]=useState('all'),[eventId,setEventId]=useState(''),[order,setOrder]=useState('newest'),[shown,setShown]=useState(PAGE);
  const now=useScheduleClock(eventMoments(snapshot)),ahead=outlook(snapshot,now);
  const viewerId=snapshot.viewer?.playerId,{events}=snapshot,{featured,others}=awaitingBattles(snapshot,now),past=pastBattles(snapshot.matches,order==='oldest');
  const words=query.trim().toLowerCase(),titles=new Map(events.map(event=>[event.eventId,event.title]));
  const found=past.filter(match=>(kind==='all'||(kind==='mine'?match.participants.some(player=>player.playerId===viewerId):!!match.eventId&&(kind==='warmup')===isWarmupMatch(match)))&&
    (!eventId||match.eventId===eventId)&&[match.matchId,formatName(match.format),titles.get(match.eventId??''),match.eventId?'':match.challengeArchetype?.replaceAll('_',' '),...match.participants.map(player=>player.steamName)].join(' ').toLowerCase().includes(words));
  const change=(set:(value:string)=>void)=>(input:{target:{value:string}})=>{set(input.target.value);setShown(PAGE);};
  const entry=(match:MatchRecord,isFeatured=false)=><Entry key={match.matchId} match={match} events={events} viewerId={viewerId} now={now} featured={isFeatured} openMatch={openMatch}/>;
  return <section className="battle-hall">
    <h1 className="visually-hidden">Battles</h1>
    <span className="hall-banners left"><WarBanner charge="eagle" cloth="blue"/><WarBanner charge="tower" cloth="bronze"/></span>
    <div className="battle-register">
      <header className="inscription"><h2>The Field Awaits</h2></header>
      {featured||others.length?<>{featured&&<ul>{entry(featured,true)}</ul>}{others.length>0&&<ul className="register-roll">{others.map(match=>entry(match))}</ul>}</>:
        <p className="register-quiet">{snapshot.season?<>No Battle is called. {ahead.text} <button type="button" onClick={()=>ahead.event?openEvent(ahead.event.eventId):navigate('events')}>{ahead.event?'View the Event':'See the Events'}</button></>:'No Battles are fought between two Seasons.'}</p>}
      <header className="inscription"><h2>The Battle Register</h2></header>
      {past.length>0&&<div className="register-tools">
        <label className="register-search"><Search size={17} aria-hidden="true"/><input aria-label="Search battles" placeholder="Player, Event or format" value={query} onChange={change(setQuery)}/></label>
        <select aria-label="Filter battles" value={kind} onChange={change(setKind)}><option value="all">All Battles</option><option value="mine">My Battles</option><option value="main">Main Battles</option><option value="warmup">Warmups</option></select>
        <select aria-label="Filter by Event" value={eventId} onChange={change(setEventId)}><option value="">Every Event</option>{events.filter(event=>past.some(match=>match.eventId===event.eventId)).map(event=><option key={event.eventId} value={event.eventId}>{event.title}</option>)}</select>
        <select aria-label="Sort battles" value={order} onChange={change(setOrder)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>}
      {found.length>0?<ul className="register-roll past">{found.slice(0,shown).map(match=>entry(match))}</ul>:
        <p className="register-quiet" role="status">{past.length?'No Battle in the register answers to this.':'The first page is still unwritten.'}</p>}
      {found.length>shown&&<button type="button" className="register-more" onClick={()=>setShown(shown+PAGE)}>Turn back further · {found.length-shown} more</button>}
    </div>
    <span className="hall-banners right"><WarBanner charge="lily" cloth="green"/><WarBanner charge="swords" cloth="wine"/></span>
  </section>;
}

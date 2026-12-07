import {PrivateProgression} from './PrivateProgression';
import {privateProgressionEnabled} from '../domain/privateProgression';
import {PrivatePersonalityHistory} from './PrivatePersonalityHistory';
import {PlayerLivingHistory} from './PlayerLivingHistory';
import {livingHistoryEnabled} from '../domain/livingHistory';
import {PrivateGameplayPreview} from './PrivateGameplayPreview';
import {gameplayCandidatesEnabled,gameplayPreviewEnabled} from '../domain/gameplayPreview';
import {privateHistoryEnabled} from '../domain/privateHistory';
import {PrivateHonoursPreview} from './PrivateHonoursPreview';
import {privateHonoursPreviewEnabled} from '../domain/privateHonoursPreview';
import {EmperorCampaignControls} from './EmperorCampaignControls';
import {EmperorBattleControls} from './EmperorControls';
import {BattleOverlay} from './BattleOverlay';
import type {GameStatistics} from '../domain/statistics';
import {AIWarmupReview,LateWarmupReview} from './EventLifecycle';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {formatLeaguePoints} from "../domain/seasonPoints";
import {chooseRecording,readRecordingUpload,receiptActive,receiptText,trackRecordingUpload} from '../domain/recordingSubmission';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,BookOpen,Users,Crown,Check,Search,Shield,Upload,X} from 'lucide-react';
import {isWarmupMatch,isMainEventMatch,LeagueEvent,LeagueService,currentLeagueEvent,formatName,isBattleOpen,isLombardia,type EventDetail,type MatchDetail,type PlayerProfile,type RecordingUploadReceipt} from '../domain/league';
import {plannedEvents,lombardia} from '../data/content';
import {civilizationById,civilizationName} from '../data/civilizations';
import {Avatar,DateLabel,Empty,Sigil} from './Primitives';
import {AofSeal} from './AofSeal';
import type {ViewProps} from './App';
import {assignmentStatus,currentEventAssignments,eventParticipation,mainAttendance,publishedEventTime,publishedGameRules,type PlaqueEvent} from '../domain/eventPlaque';

export function SeasonView(props:ViewProps&{onRules:()=>void}){
  const {snapshot:s,preview,busy,repository,openEvent,openMatch,openPlayer,act,enter,navigate,onRules}=props;
  const service=new LeagueService(repository);
  const now=Date.now();
  const next=currentLeagueEvent(s,now) as PlaqueEvent|undefined;
  const assignments=next?currentEventAssignments(next,s.matches,s.viewer?.playerId):{warmups:[],mains:[]};
  const main=assignments.mains.find(m=>isBattleOpen(m.status))??assignments.mains[0];
  const participation=next?eventParticipation(next):null;
  const hasWarmup=next?.warmupEnabled!==false;
  const mainBattleOpen=!!main&&isBattleOpen(main.status);
  const eventStarted=!!next?.startsAt&&Date.parse(next.startsAt)<=now;
  const eventPhase=mainBattleOpen?(eventStarted?'BATTLE IN PROGRESS':'BATTLE READY'):'NEXT EVENT';
  const viewerIsEmperor=!!s.viewer&&s.viewer.playerId===s.emperor?.playerId;
  const own=viewerIsEmperor?s.emperor:s.standings.find(p=>p.playerId===s.viewer?.playerId),target=service.nextTarget(s),points=own?.leaguePoints??0,targetPoints=target?.leaguePoints??0;
  const progress=targetPoints>0?Math.min(100,Math.max(0,points/targetPoints*100)):0;
  const rsvp=(value:'YES'|'NO')=>{if(!next)return;if(s.membership!=='ACTIVE'||value==='YES'&&!s.enteredSeason){enter();return;}void act(()=>service.rsvp(s,next.eventId,value),'Your event response has been saved.');};
  return <>
    <div className="section-heading season-heading"><div><span className="eyebrow">SEASON I</span><h1>{s.season?.name??'The Fiefdom of Bad Neighbors'}</h1></div><button className="text-button" onClick={onRules}><BookOpen size={16}/>Season rules</button></div>
    <section className="schedule-section"><div className="section-heading"><h2>Event schedule</h2><button className="text-button" onClick={()=>navigate('events')}>All events<ArrowRight size={15}/></button></div><div className="schedule">{s.events.map((e,i)=><button key={e.eventId} className={e.eventId===next?.eventId?'next':''} onClick={()=>openEvent(e.eventId)}><span className="eyebrow">{e.startsAt?new Date(e.startsAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'DATE TBA'}</span><i/><strong>{e.title}</strong><small>{formatName(e.competitionStyle)}{e.eventId===next?.eventId?' · '+(mainBattleOpen&&e.eventId===next.eventId?(eventStarted?'LIVE':'READY'):'NEXT'):''}</small></button>)}{plannedEvents.map(e=><button key={e.id} onClick={()=>navigate('events')}><span className="eyebrow">{e.period}</span><i/><strong>{e.title}</strong><small>{e.format}</small></button>)}</div></section>
    {next?<section className="next-event panel">
      <div className="event-intro"><div className="event-title"><Sigil kind="flag" size={32}/><div><span className="eyebrow">{eventPhase}</span><h2>{next.title}</h2></div></div><div className="countdown"><strong>{mainBattleOpen&&eventStarted?'BATTLE IN PROGRESS':new LeagueEvent(next).countdown()}</strong></div></div>
      <div className={'acts'+(hasWarmup?'':' main-only')}>
        {hasWarmup&&<div className="act"><Sigil kind="duel"/><div><span className="eyebrow">YOUR WARM-UP{assignments.warmups.length===1?'':'S'}</span>{assignments.warmups.length?<ul className="event-assignments">{assignments.warmups.map(match=><li key={match.matchId}><h3><button className="text-button" onClick={()=>openMatch(match.matchId)}>{match.aiOpponent?'AI · '+match.aiOpponent.difficulty:match.participants.filter(p=>p.playerId!==s.viewer?.playerId).map(p=>p.steamName).join(' · ')}<ArrowRight size={15}/></button></h3><p>{assignmentStatus(match)}</p><p className="event-window">Original Battle window · {match.playOpensAt?publishedEventTime(match.playOpensAt,next.timezone):'See Battle details'} — {match.playClosesAt?publishedEventTime(match.playClosesAt,next.timezone):'See Battle details'}</p><p>Original rules · open Battle details</p></li>)}</ul>:<h3>No current assignment</h3>}<p>Latest Event announcement · {publishedGameRules(next.warmupGameConfig)}</p><p>Each assigned Battle retains its own orders and window.</p>{(next.warmupOpensAt||next.warmupClosesAt)&&<p className="event-window">Play window · {publishedEventTime(next.warmupOpensAt,next.timezone)} — {publishedEventTime(next.warmupClosesAt,next.timezone)}</p>}</div></div>}
        <div className="act"><Sigil/><div><span className="eyebrow">MAIN EVENT</span>{assignments.mains.length?<ul className="event-assignments">{assignments.mains.map(match=><li key={match.matchId}><h3><button className="text-button" onClick={()=>openMatch(match.matchId)}>{formatName(match.format)} · View your match<ArrowRight size={15}/></button></h3><p>{assignmentStatus(match)}</p><p className="event-window">Original Battle window · {match.playOpensAt?publishedEventTime(match.playOpensAt,next.timezone):'See Battle details'} — {match.playClosesAt?publishedEventTime(match.playClosesAt,next.timezone):'See Battle details'}</p><p>Original rules · open Battle details</p></li>)}</ul>:<h3>{formatName(next.competitionStyle)} · Plan pending</h3>}<p>Latest Event announcement · {publishedGameRules(next.gameConfig)}</p><p>Each assigned Battle retains its own orders and window.</p><p className="event-window">Starts · {publishedEventTime(next.startsAt,next.timezone)}</p><p className="event-attendance">{mainAttendance(next)}</p>{(next.checkInOpensAt||next.checkInClosesAt)&&<p className="event-window">Check-in · {publishedEventTime(next.checkInOpensAt,next.timezone)} — {publishedEventTime(next.checkInClosesAt,next.timezone)}</p>}</div></div>
      </div>
      <div className="event-footer"><span className="attendance"><Users size={16}/>{next.confirmedCount??0} / {next.maxParticipants??'—'} banners raised<span className={'participation '+participation!.kind}>{participation!.kind==='confirmed'&&<Check size={14}/>} {participation!.label}</span></span><div className="actions"><button className="text-button" onClick={()=>openEvent(next.eventId)}>Event details<ArrowRight size={15}/></button>{mainBattleOpen&&main?<button className="primary" onClick={()=>openMatch(main.matchId)}>Open current Battle<ArrowRight size={16}/></button>:new LeagueEvent(next).canRsvp()&&<><button className="text-button" disabled={busy||next.viewer?.rsvp==='NO'} onClick={()=>rsvp('NO')}>Decline</button><button className="primary" disabled={busy||next.viewer?.rsvp==='YES'} onClick={()=>rsvp('YES')}>{next.viewer?.rsvp==='YES'?(participation!.kind==='confirmed'?'Banner raised':participation!.kind==='waiting'?'On waiting list':'Response saved'):s.enteredSeason?'I’m in':'Enter season'}</button></>}</div></div>
    </section>:<section className="panel"><Empty title="The next muster is being prepared">Published events will appear here when announced.</Empty></section>}
    <section className="standings-section"><div className="section-heading"><h2>Season standing</h2><span className="eyebrow">{preview?'ILLUSTRATIVE STANDINGS':'THE THRONE · PLAYER LADDER'}</span>{!preview&&props.refreshStandings&&<button className="text-button" disabled={busy} onClick={props.refreshStandings}>Refresh standings</button>}</div><div className="panel standings">{s.emperor&&<section className="emperor-seat" aria-label={'Emperor '+s.emperor.steamName}><div className="emperor-office"><Crown size={24}/><span><span className="eyebrow">THE THRONE</span><strong>Emperor</strong></span></div><button className="emperor-identity" onClick={()=>openPlayer(s.emperor!.playerId)}><Avatar player={s.emperor}/><span><strong>{s.emperor.steamName}</strong><small>Fixed office · outside player ranking</small></span></button><div className="emperor-record"><span><small>W–L</small><strong>{s.emperor.wins!=null&&s.emperor.losses!=null?s.emperor.wins+'–'+s.emperor.losses:'—'}</strong></span><span><small>Points</small><strong>{formatLeaguePoints(s.emperor.leaguePoints??0)}</strong></span></div></section>}<div className="player-ladder-label"><span className="eyebrow">PLAYER LADDER</span><span>Points · main-event wins · warm-up wins</span></div><table><thead><tr><th scope="col" className="rank">#</th><th scope="col">Player</th><th scope="col" className="record">W–L</th><th scope="col" className="points">Points</th></tr></thead><tbody>{s.standings.map((p,i)=><tr key={p.playerId} className={p.playerId===s.viewer?.playerId?'you':''}><td className={'rank '+(i===0?'gold':'')}>{p.rank??i+1}</td><th scope="row"><button className="player-link" onClick={()=>openPlayer(p.playerId)}><Avatar player={p}/><span>{p.steamName}</span>{p.playerId===s.viewer?.playerId&&<small>YOU</small>}</button></th><td className="record">{p.wins!=null&&p.losses!=null?p.wins+'–'+p.losses:'—'}</td><td className="points">{formatLeaguePoints(p.leaguePoints??0)}</td></tr>)}</tbody></table>
      {!s.standings.length&&<Empty title="The player ladder awaits">The first qualified player results will establish the standings.</Empty>}
      <div className="progression">{s.viewer&&s.enteredSeason?<><div><span className="eyebrow">YOUR SEASON</span><strong>{formatLeaguePoints(points)} <small>LEAGUE POINTS</small></strong></div><div className="progress-target">{viewerIsEmperor?<><span className="eyebrow">IMPERIAL OFFICE</span><p>Your place is fixed above the ladder. Your matches still count as competitive league results.</p></>:target?<><span className="eyebrow">NEXT TARGET · {target.steamName}</span><div className="target-line"><span style={{width:progress+'%'}}/></div><p>{formatLeaguePoints(Math.max(0,targetPoints-points))} points to draw level</p></>:<p>{s.standings[0]?.playerId===s.viewer.playerId?'You lead the player ladder.':'Your first qualified result begins your climb.'}</p>}</div></>:<><div><span className="eyebrow">YOUR SEASON</span><p>Raise your banner. Take your place.</p></div><button className="text-button gold" onClick={enter}>Enter Season I<ArrowRight size={16}/></button></>}</div>
    </div></section>
  </>;
}
export function EventsView(props:ViewProps){
  const {snapshot,openEvent}=props;
  const featured=currentLeagueEvent(snapshot);
  const eventCard=(event:typeof snapshot.events[number],featured=false)=><article key={event.eventId} className={'panel event-list-card'+(featured?' event-gateway-featured':'')}>
    <Sigil kind="flag" size={32}/><div><span className="eyebrow">{formatName(event.status)}</span><h2>{event.title}</h2>
      <p>{formatName(event.competitionStyle)} · <DateLabel value={event.startsAt}/></p></div>
    <button className="primary" aria-label={'Open Event '+event.title} onClick={()=>openEvent(event.eventId)}>
      {featured?'Enter Event':'Open Event'}<ArrowRight size={16}/>
    </button>
  </article>;
  return <section className="section event-gateway">
    <div className="section-heading"><h1>Events</h1></div>
    {snapshot.viewer?.role==='ADMIN'&&<EmperorCampaignControls {...props}/>}
    <div className="event-list">
      {featured&&eventCard(featured,true)}
      {snapshot.events.filter(event=>event.eventId!==featured?.eventId).map(event=>eventCard(event))}
      {plannedEvents.map((event,index)=><article className="panel event-list-card planned" key={event.id}>
        <Sigil kind={index?'ffa':'team'} size={32}/><div><span className="eyebrow">{event.period} · Planned</span>
          <h2>{event.title}</h2><p>{event.format}</p><p className="muted">{event.description}</p></div>
      </article>)}
    </div>
  </section>;
}
export function BattlesView({snapshot,openMatch}:ViewProps){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');
  const matches=snapshot.matches.filter(m=>(filter==='all'||(filter==='mine'?m.participants.some(p=>p.playerId===snapshot.viewer?.playerId):filter==='completed'?m.status==='COMPLETED':['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(m.status)))&&(m.matchId+' '+m.format+' '+m.participants.map(p=>p.steamName).join(' ')).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>(a.completedAt??'9999').localeCompare(b.completedAt??'9999'));
  return <section className="section"><div className="section-heading"><div><span className="eyebrow">THE BATTLE ARCHIVE</span><h1>Every encounter leaves a mark</h1></div></div><div className="filter-bar"><label className="search"><Search size={18}/><input aria-label="Search battles" placeholder="Search player or battle…" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Filter battles" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All battles</option><option value="mine">My battles</option><option value="upcoming">Upcoming & underway</option><option value="completed">Completed</option></select></div><div className="panel">
    {!matches.length?(query||filter!=='all'?<Empty title="No matching battles" icon="duel">Try another player or change the filter.</Empty>:<div className="empty aof-record-empty"><AofSeal variant="simple" tone="faint" size={118}/><h3>The battlefield is quiet</h3><p>Your approved warm-up and main-event matches will appear here after check-in and match-plan approval.</p></div>):matches.map(m=><button className="battle-row" key={m.matchId} onClick={()=>openMatch(m.matchId)}><Sigil kind={m.format==='ONE_V_ONE'?'duel':'team'}/><span><span className="eyebrow">{formatName(m.format)} · {m.status.replaceAll('_',' ')}</span><strong>{m.participants.map(p=>p.steamName).join(' · ')}</strong><small>{m.matchId}{m.completedAt&&<> · <DateLabel value={m.completedAt}/></>}</small></span><ArrowRight size={18}/></button>)}
  </div></section>;
}
export function PlayersView({snapshot,openPlayer}:ViewProps){
  const [query,setQuery]=useState('');const players=snapshot.players.filter(p=>p.steamName.toLowerCase().includes(query.toLowerCase()));
  return <section className="section"><div className="section-heading"><div><span className="eyebrow">THE LEAGUE ROSTER</span><h1>The people behind the banners</h1></div><label className="search"><Search size={18}/><input aria-label="Search players" placeholder="Find a player…" value={query} onChange={e=>setQuery(e.target.value)}/></label></div><div className="player-grid">
    {players.map((p,i)=><button className={'portrait-card banner-'+i%4} key={p.playerId} onClick={()=>openPlayer(p.playerId)}><div className="portrait-door"><Shield size={72} strokeWidth={.6}/><Avatar player={p} large/><span className="door-line"/></div><div className="portrait-caption"><span className="eyebrow">LEAGUE MEMBER</span><h2>{p.steamName}</h2><span className="profile-hint">Open profile<ArrowRight size={14}/></span></div></button>)}
  </div>{!players.length&&<Empty title="No players found">Try another name.</Empty>}<p className="footnote">Portraits begin as a newcomer identity. Earned military identities will follow validated match evidence.</p></section>;
}
export {WarRoomView} from './WarRoom';
export function StatisticsView(){
  const [scope,setScope]=useState('season'),[category,setCategory]=useState('Economy');
  const groups:Record<string,{label:string;description:string}[]>={
    Economy:[{label:'Economy & tribute',description:'Qualified economy and support measures will appear here.'},{label:'Age progression',description:'Observed age timings will be distinguished from estimates.'}],
    Military:[{label:'Military production',description:'Completed units need evidence beyond a queue request.'},{label:'Engagements',description:'Skirmishes, Battles, Great Battles, Raids and qualified ally interactions belong to Military.'}],
    'Map Presence':[{label:'Map activity',description:'Spatial activity will carry its evidence and coverage.'},{label:'Territory & zones',description:'Forward presence, economic zones and base geography stay spatial; engagement statistics remain under Military.'}],
    Execution:[{label:'Player commands',description:'Command counts exist in the extraction foundation; the player-facing contract is pending.'},{label:'Research requests',description:'Research requests do not prove an age was reached.'}]
  };
  const categories=Object.keys(groups);
  return <section className="section"><div className="section-heading"><div><span className="eyebrow">BEHIND THE BATTLES</span><h1>League statistics</h1></div><select aria-label="Statistics scope" value={scope} onChange={e=>setScope(e.target.value)}><option value="season">This season</option><option value="recent">Recent games</option><option value="lifetime">Lifetime</option></select></div><div className="stats-note"><Shield size={21}/><div><strong>Every statistic needs a battle behind it.</strong><p>Replay statistics are being qualified. Unavailable values stay empty; they are never treated as zero.</p></div></div><div className="category-tabs" role="tablist" aria-label="Statistics categories">
    {categories.map((c,i)=><button key={c} id={'category-'+i} role="tab" aria-selected={category===c} aria-controls="statistics-panel" tabIndex={category===c?0:-1} className={category===c?'active':''} onClick={()=>setCategory(c)} onKeyDown={e=>{let index=i;if(e.key==='ArrowRight')index=(i+1)%categories.length;else if(e.key==='ArrowLeft')index=(i+categories.length-1)%categories.length;else if(e.key==='Home')index=0;else if(e.key==='End')index=categories.length-1;else return;e.preventDefault();setCategory(categories[index]);document.getElementById('category-'+index)?.focus();}}>{c}</button>)}
    </div><div id="statistics-panel" role="tabpanel" aria-labelledby={'category-'+categories.indexOf(category)} className="stat-grid">{groups[category].map(m=><article className="panel stat-card" key={m.label}><span className="eyebrow">{scope==='season'?'THIS SEASON':scope==='recent'?'RECENT GAMES':'LIFETIME'}</span><h2>{m.label}</h2><strong className="stat-unavailable">—</strong><span className="quiet-badge">Awaiting qualified data</span><p>{m.description}</p></article>)}</div><div className="section-heading"><h2>Achievements, awards & trophies</h2></div><div className="panel"><Empty title="Distinctions must be earned">Definitions and earning rules are pending reliable statistics. Selected achievements will appear on profiles; full collections remain private.</Empty></div></section>;
}
export {EventDetails as EventDialog} from './EventDetails';

function DraftTeamBoard({data,draft,currentPlayerId}:{data:MatchDetail;draft:NonNullable<MatchDetail['games'][number]['draft']>;currentPlayerId:string|null}){
  const teams=new Map<number|null,typeof draft.turns>();
  for(const turn of draft.turns){
    const list=teams.get(turn.team)??[];
    list.push(turn);
    teams.set(turn.team,list);
  }
  const entries=[...teams.entries()].sort(([left],[right])=>left==null?1:right==null?-1:left-right);
  const teamGame=entries.some(([team])=>team!=null);
  const playerName=(playerId:string)=>data.match.participants.find(player=>player.playerId===playerId)?.steamName??playerId;
  const teamColumn=(team:number|null,turns:typeof draft.turns)=><section className="draft-team" key={String(team)}>
    <div className="draft-team-heading"><span className="eyebrow">{team==null?'FREE FOR ALL':'TEAM '+team}</span><strong>{turns.length} {turns.length===1?'banner':'banners'}</strong></div>
    <div className="draft-team-roster">{turns.sort((a,b)=>a.slot-b.slot).map(turn=><div key={turn.playerId} className={'draft-player '+(turn.status==='COMPLETED'?'done ':'')+(currentPlayerId===turn.playerId?'current':'')}>
      <span className="draft-pick-order">PICK {String(turn.index+1).padStart(2,'0')}</span><strong>{playerName(turn.playerId)}</strong><small>{turn.civilization?civilizationName(turn.civilization):'Awaiting civilization'}</small>
    </div>)}</div>
  </section>;
  if(!teamGame)return <div className="draft-ffa-board">{entries.flatMap(([team,turns])=>turns.map(turn=><div key={turn.playerId} className={'draft-player '+(turn.status==='COMPLETED'?'done ':'')+(currentPlayerId===turn.playerId?'current':'')}><span className="draft-pick-order">PICK {String(turn.index+1).padStart(2,'0')}</span><strong>{playerName(turn.playerId)}</strong><small>{turn.civilization?civilizationName(turn.civilization):'Awaiting civilization'}</small></div>))}</div>;
  if(entries.length===2)return <div className="draft-team-board two-teams">{teamColumn(entries[0][0],entries[0][1])}<div className="draft-versus" aria-hidden="true">VS</div>{teamColumn(entries[1][0],entries[1][1])}</div>;
  return <div className="draft-team-board">{entries.map(([team,turns])=>teamColumn(team,turns))}</div>;
}

function CivilizationDraftCard({civilization,selected,selectedBy,canPick,viewerCanPick,busy,onPick}:{civilization:string;selected:boolean;selectedBy:string;canPick:boolean;viewerCanPick:boolean;busy:boolean;onPick:()=>Promise<void>}){
  const civ=civilizationById(civilization);
  const detailId='civ-'+civilization.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  return <article className={'draft-civ '+(selected?'claimed ':'')+(canPick?'available':'')} tabIndex={0} aria-describedby={detailId}>
    <div className="draft-civ-title"><strong>{civ?.name??civilizationName(civilization)}</strong><span>{civ?.identity??'Civilization profile pending'}</span></div>
    <div id={detailId} className="draft-civ-detail" role="tooltip">
      <span className="eyebrow">{civ?.typeLabel??'Civilization'}</span>
      {civ?.bonuses?.length?<><strong>Civilization bonuses</strong><ul>{civ.bonuses.map(bonus=><li key={bonus}>{bonus}</li>)}</ul></>:null}
      {civ?.teamBonus&&<p><strong>Team bonus</strong><span>{civ.teamBonus}</span></p>}
      {civ?.uniqueUnits?.length?<p><strong>Unique {civ.uniqueUnits.length===1?'unit':'units'}</strong><span>{civ.uniqueUnits.map(unit=>unit.name+(unit.role?' · '+unit.role:'')).join(' · ')}</span></p>:null}
    </div>
    <button className="draft-civ-action" disabled={!canPick||busy} onClick={()=>void onPick()}>
      {selected?'Claimed by '+selectedBy:canPick?'Choose this civilization':viewerCanPick?'Unavailable to you':'Available'}
    </button>
  </article>;
}

function BattleOrdersTeam({team,players,teamGame}:{team:number|null;players:MatchDetail['games'][number]['players'];teamGame:boolean}){
  return <article className="battle-orders-side">
    <div className="battle-orders-side-heading">
      <span className="eyebrow">{teamGame&&team!=null?'TEAM '+team:'BATTLEFIELD'}</span>
      <strong>{players.length} {players.length===1?'player':'players'}</strong>
    </div>
    <div className="battle-orders-player-list">{players.sort((a,b)=>(a.slot??0)-(b.slot??0)).map(player=>{
      const civ=civilizationById(player.civilization);
      return <div className="battle-orders-player" key={player.playerId}>
        <Avatar player={player}/>
        <div className="battle-orders-player-identity">
          <strong>{player.steamName}</strong>
          <span className="battle-orders-civ">{player.civilization?(civ?.name??civilizationName(player.civilization)):'Player choice'}</span>
          <span className="battle-orders-civ-strength">{player.civilization?(civ?.identity??'Civilization profile pending'):'Choose in Age of Empires II: DE'}</span>
        </div>
      </div>;
    })}</div>
    {teamGame&&<div className="battle-orders-team-bonuses">
      <span className="eyebrow">TEAM BONUSES</span>
      {players.map(player=>{
        const civ=civilizationById(player.civilization);
        return civ?.teamBonus?<div className="battle-orders-team-bonus" key={player.playerId}>
          <strong>{civ.name}</strong><span>{civ.teamBonus}</span>
        </div>:null;
      })}
    </div>}
  </article>;
}

function BattleOrdersDialog({data,game,onClose}:{data:MatchDetail;game:MatchDetail['games'][number];onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    dialog.showModal();
    const previous=document.activeElement as HTMLElement|null;
    return ()=>{if(dialog.open)dialog.close();previous?.focus();};
  },[]);
  const teamMap=new Map<number|null,typeof game.players>();
  for(const player of game.players){const list=teamMap.get(player.team??null)??[];list.push(player);teamMap.set(player.team??null,list);}
  const teams=[...teamMap.entries()].sort(([a],[b])=>a==null?1:b==null?-1:a-b);
  const teamGame=teams.some(([team])=>team!=null);
  const twoTeams=teamGame&&teams.length===2;
  return <dialog ref={ref} className="battle-orders-dialog" aria-labelledby="battle-orders-title" onCancel={onClose} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="battle-orders-parchment">
      <button className="battle-orders-close" aria-label="Close Battle Orders" onClick={onClose}><X size={24}/></button>
      <header className="battle-orders-heading">
        <span className="eyebrow">BATTLE ORDERS · GAME {game.gameNumber}</span>
        <h2 id="battle-orders-title">{game.status==='COMPLETED'?'The Battle orders':game.draftRequired?'The hosts are ready':'Warm-up battle ready'}</h2>
        <p>{game.draftRequired?'Draft complete. Form the lobby in Age of Empires II: DE exactly as ordered below.':'No Age of Friends civilization draft. Choose civilizations in Age of Empires II: DE and play the Game.'}</p>
      </header>
      <div className={'battle-orders-confrontation '+(twoTeams?'two-teams':'multi-team')}>
        {twoTeams?<><BattleOrdersTeam team={teams[0][0]} players={teams[0][1]} teamGame={teamGame}/><div className="battle-orders-versus" aria-label="versus"><span>VS</span></div><BattleOrdersTeam team={teams[1][0]} players={teams[1][1]} teamGame={teamGame}/></>:teams.map(([team,players])=><BattleOrdersTeam key={String(team)} team={team} players={players} teamGame={teamGame}/>)}
      </div>
      <footer className="battle-orders-footer">
        <span className="battle-orders-rule"/>
        <strong>Battle orders confirmed</strong>
        <p>Proceed to AoE2:DE.</p>
      </footer>
    </div>
  </dialog>;
}


function ReplayConclusion({data,game,repository,onUpdated,onViewStatistics,compact=false,droppedFile,processed=false,admin=false}:{admin?:boolean;processed?:boolean;compact?:boolean;droppedFile?:{gameId:string;file:File}|null;onViewStatistics?:()=>void;data:MatchDetail;game:MatchDetail['games'][number];repository:ViewProps['repository'];onUpdated:()=>void}){
  const inputRef=useRef<HTMLInputElement>(null),uploading=useRef(false),lastReady=useRef<string|null>(null);
  const actionRevision=useRef(0),submittedId=useRef<string|null>(null);
  const unknownSince=useRef<number|null>(null);
  const update=useRef(onUpdated);update.current=onUpdated;
  const [receipt,setReceipt]=useState<RecordingUploadReceipt|null>(null);
  const [sending,setSending]=useState(false),[checking,setChecking]=useState(false),[cancelling,setCancelling]=useState(false);
  const [error,setError]=useState('');
  const [selectedRecording,setSelectedRecording]=useState<File|null>(null);
  const now=useScheduleClock([data.match.playOpensAt]);
  const playLocked=!!data.match.playOpensAt&&Date.parse(data.match.playOpensAt)>now;
  const ready=processed||game.replay?.statisticsState==='READY'&&!!game.replay.statisticsId;
  const recordingClosed=['CANCELLED','VOID'].includes(game.status)||data.match.status==='CANCELLED';
  const canUpload=!game.result&&(data.viewer.isParticipant||admin)||ready&&admin&&game.resultDisputeOpen;
  const {matchId}=data.match;
  const playerId=data.viewer.playerId;
  const mayRead=data.viewer.isParticipant||admin;
  const active=receiptActive(receipt);
  const waiting=sending||checking||active||cancelling;
  useEffect(()=>{
    if(!mayRead||!repository.recordingUploadStatus)return;
    let mounted=true;
    const check=()=>{
      const revision=actionRevision.current;
      void readRecordingUpload(repository,matchId).then(status=>{
        if(!mounted||revision!==actionRevision.current)return;
        if(unknownSince.current!==null){
          const started=unknownSince.current;
          if(!receiptActive(status)&&(!status||status.receivedAt<started-1000)){
            if(Date.now()-started<10_000)return;
            setError('No new recording receipt appeared. You can try the same original recording again.');
            status=null;
          }
          unknownSince.current=null;
        }
        setReceipt(status);setChecking(false);
      }).catch(()=>{});
    };
    check();
    const interval=window.setInterval(check,active||checking||sending?2500:12000);
    return()=>{mounted=false;window.clearInterval(interval);};
  },[active,checking,matchId,mayRead,repository,sending]);
  useEffect(()=>{
    if(receipt?.state!=='READY'||receipt.gameId!==game.gameId||lastReady.current===receipt.uploadId)return;
    lastReady.current=receipt.uploadId;
    if(!ready||submittedId.current===receipt.uploadId)update.current();
  },[receipt,game.gameId,ready]);
  const analyze=async(recording:File)=>{
    if(uploading.current||waiting)return;
    if(recordingClosed){setError('This Battle is cancelled. Recording upload is closed.');return;}
    if(playLocked||!canUpload){setError(playLocked?'The play window has not opened.':'Recording replacement requires an unresolved result or authorized correction review.');return;}
    if(!/\.(aoe2record|mgz)$/i.test(recording.name)||!recording.size){setError('Choose or drop one non-empty .aoe2record file.');return;}
    const started=Date.now();
    actionRevision.current++;uploading.current=true;setSending(true);setError('');setSelectedRecording(recording);
    trackRecordingUpload(repository,playerId,matchId);
    try{
      const result=await repository.uploadReplay(matchId,game.gameId,recording);
      if('uploadId' in result){
        submittedId.current=result.uploadId;setReceipt(result);
        trackRecordingUpload(repository,playerId,matchId,true,result.receivedAt);
      }
      else{trackRecordingUpload(repository,playerId,matchId,false);update.current();}
    }catch(cause){
      const code=typeof cause==='object'&&cause&&'code' in cause?String(cause.code):'';
      const mayHaveReceived=['functions/unavailable','functions/unknown','functions/deadline-exceeded','functions/cancelled','functions/internal','functions/already-exists','functions/aborted'].includes(code)||cause instanceof TypeError;
      if(mayHaveReceived&&repository.recordingUploadStatus){
        unknownSince.current=started;
        setChecking(true);
      }else{
        trackRecordingUpload(repository,playerId,matchId,false);
        const message=cause instanceof Error?cause.message:'Recording upload failed.';
        setError(/Replay identity .*cannot be bound uniquely to this Game/.test(message)
          ?message+' Ask the Emperor to verify the recording names, then upload the same original recording again.':message);
      }
    }finally{actionRevision.current++;uploading.current=false;setSending(false);}
  };
  useEffect(()=>{if(droppedFile)void analyze(droppedFile.file);},[droppedFile]);
  const cancel=async()=>{
    if(!receipt?.canCancel||!repository.cancelRecordingUpload||cancelling)return;
    if(!window.confirm('Are you sure you want to cancel this upload?'))return;
    actionRevision.current++;setCancelling(true);setError('');
    try{setReceipt(await repository.cancelRecordingUpload(matchId,receipt.uploadId));}
    catch{setError('Cancellation could not be confirmed. Checking the current upload.');setChecking(true);}
    finally{actionRevision.current++;setCancelling(false);}
  };
  const progress=sending?'Sending recording…':checking?'Checking for a receipt…':
    receipt&&(active||receipt.gameId===game.gameId)?receiptText(receipt):null;
  const title=ready?game.resultDisputeOpen?'Replace disputed recording':'Replace unresolved recording':'Upload recording';
  const buttonProgress=canUpload&&waiting?progress:null;
  const fileName=(sending||checking||error?selectedRecording?.name:null)??receipt?.fileName??selectedRecording?.name;
  const controls=<div className={compact?'battle-recording-action':'replay-upload-form'}>
    {ready&&(!progress||progress==='Recording processed')&&<span className="battle-recording-ready"><Check size={14}/>Recording processed</span>}
    {canUpload&&<><button className={compact?'battle-upload-button':'primary'} disabled={waiting||playLocked||recordingClosed}
      onClick={()=>{
        const uid=repository.currentAuthUid?.();
        void chooseRecording(window,()=>inputRef.current?.click()).then(file=>{
          if(file&&uid===repository.currentAuthUid?.())void analyze(file);
        });
      }}>
      <Upload size={15}/><span role={buttonProgress?'status':undefined}>{buttonProgress??title}</span></button>
      <input ref={inputRef} type="file" aria-label="Choose Battle recording" hidden accept=".aoe2record,.mgz"
        disabled={waiting||playLocked||recordingClosed} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void analyze(file);}}/>
    </>}
    {progress&&!buttonProgress&&(!ready||progress!=='Recording processed')&&<small role="status">{progress}</small>}
    {fileName&&(waiting||error||receipt?.state==='FAILED')&&<small>{fileName}</small>}
    {active&&receipt?.canCancel&&repository.cancelRecordingUpload&&<button type="button" className="text-button recording-cancel-button" disabled={cancelling} onClick={()=>void cancel()}>Cancel upload</button>}
    {selectedRecording&&canUpload&&!waiting&&!recordingClosed&&(error||receipt?.state==='FAILED')&&
      <button type="button" className="text-button" onClick={()=>void analyze(selectedRecording)}>Retry same recording</button>}
    {(error||receipt?.state==='FAILED'&&receipt.gameId===game.gameId)&&<p role="alert">{error||receipt?.message}</p>}
  </div>;
  if(compact)return controls;
  return <section className={'replay-conclusion '+(ready?'ready':'')}>
    <div className="replay-conclusion-heading"><Upload size={22}/><div><strong>Battle recording</strong>
      {playLocked&&<p>This Battle opens <DateLabel value={data.match.playOpensAt}/>.</p>}
    </div></div>
    {controls}
    {game.outcomeQualification?.state==='PENDING_ADMIN_REVIEW'&&!game.result&&<p role="status">Emperor review needed: {game.outcomeQualification.reason}</p>}
    {ready&&<button className="primary" onClick={()=>onViewStatistics?onViewStatistics():document.getElementById('battle-statistics')?.scrollIntoView({behavior:'smooth'})}>View Battle statistics<ArrowRight size={16}/></button>}
  </section>;
}

export function MatchDialog({data,snapshot,busy,repository,act,onUpdated,gameId,compact=false,onViewStatistics,recordedGame}:ViewProps&{data:MatchDetail;onUpdated:()=>void;gameId?:string;compact?:boolean;onViewStatistics?:()=>void;recordedGame?:GameStatistics}){
  const now=useScheduleClock([data.match.playOpensAt]);
  const playLocked=!!data.match.playOpensAt&&Date.parse(data.match.playOpensAt)>now;
  const [drop,setDrop]=useState<{gameId:string;file:File}|null>(null),[dragging,setDragging]=useState<string|null>(null),[disputeError,setDisputeError]=useState('');
  const [dispute,setDispute]=useState<string|null>(null),[reason,setReason]=useState(''),[category,setCategory]=useState('WRONG_RESULT');
  const [resetDraft,setResetDraft]=useState<string|null>(null),[resetReason,setResetReason]=useState(''),[rerollDraft,setRerollDraft]=useState(false);
  const [battleOrdersGameId,setBattleOrdersGameId]=useState<string|null>(null);
  const completedAtMount=useRef(new Set(data.games.filter(game=>game.draft?.status==='COMPLETED').map(game=>game.gameId)));
  const announcedCompletions=useRef(new Set<string>());
  const playerName=(playerId:string)=>data.match.participants.find(player=>player.playerId===playerId)?.steamName??playerId;
  const reuseLabel=(value:string)=>({
    RESET_EACH_GAME:'Pool resets each Game',
    PLAYER_UNIQUE_IN_MATCH:'Players cannot repeat a civilization in this Match',
    TEAM_UNIQUE_IN_MATCH:'Teams cannot reuse a civilization in this Match',
    MATCH_UNIQUE:'A civilization can appear only once in this Match'
  } as Record<string,string>)[value]??value.replaceAll('_',' ');
  const liveDraftIds=data.viewer.isParticipant?data.games.filter(game=>(gameId===undefined||game.gameId===gameId)&&game.draft?.status==='ACTIVE').map(game=>game.gameId):[];
  const liveDraftKey=liveDraftIds.join('|');
  const completedDraftKey=data.games.filter(game=>(gameId===undefined||game.gameId===gameId)&&game.draft?.status==='COMPLETED').map(game=>game.gameId+':'+game.draft!.revision+':'+game.draft!.stateVersion).join('|');
  useEffect(()=>{
    if(!liveDraftKey)return;
    const stops=liveDraftIds.map(gameId=>repository.watchCivilizationDraft(data.match.matchId,gameId,onUpdated));
    return ()=>stops.forEach(stop=>stop());
  },[repository,data.match.matchId,liveDraftKey]);
  useEffect(()=>{
    for(const game of data.games.filter(game=>gameId===undefined||game.gameId===gameId)){
      if(game.draft?.status!=='COMPLETED')continue;
      if(completedAtMount.current.has(game.gameId)||announcedCompletions.current.has(game.gameId))continue;
      announcedCompletions.current.add(game.gameId);
      setBattleOrdersGameId(game.gameId);
      break;
    }
  },[completedDraftKey]);
  const battleOrdersGame=data.games.find(game=>game.gameId===battleOrdersGameId&&(!game.draftRequired||game.draft?.status==='COMPLETED'))??null;
  return <>{!compact&&<div className="detail-meta"><span className="eyebrow">{formatName(data.match.format)} · {data.match.matchId}</span><span className="quiet-badge">{data.match.status.replaceAll('_',' ')}</span></div>}
    {data.match.scoringRules?.modelVersion==='AOF_SEASON_POINTS_V1'&&<section className={compact?"battle-points":"panel"} aria-label="Season points">
      <details open={compact?undefined:true}><summary>Match points · {data.match.scoringAct==='WARMUP'?'Warm-up':'Main event'}</summary>
      <span className="eyebrow">{data.match.scoringAct==='WARMUP'?'ACT I · WARM-UP':'ACT II · MAIN EVENT'} · SEASON POINTS</span>
      <p>{data.match.opponentKind==='AI'?'1 for participation; no victory bonus':data.match.scoringAct==='WARMUP'?'1 for participation · +2 for victory':data.match.format==='FFA'&&data.match.scoringRules.diplomacyEnabled?'4 for participation · 6 victory points shared equally by the official winners':'4 for participation · +6 for victory'}{data.match.scoringAct==='MAIN'&&' · +2 for eligible winners against the Emperor'}</p>
      {data.match.format==='FFA'&&data.match.scoringRules.diplomacyEnabled===false&&<p>Second: +2 with at least 3 starters. Third: +1 with at least 5 starters. Placements require verified results.</p>}
      </details>
      {data.match.scoringState==='PLACEMENTS_PENDING'&&<p role="status">Victory and participation points are awarded. Placement points await a verified finishing order.</p>}
      {data.match.scoringState==='DISPUTED'&&<p role="status">These points are excluded from the standings while the result is disputed.</p>}
      <div className="battle-point-totals">{(data.match.scoringBreakdown??[]).map(row=><div key={row.playerId}><strong>{playerName(row.playerId)}</strong>: <span>{formatLeaguePoints(row.matchCompletion+row.matchWin+row.placement+row.emperor)} points</span><small>Participation {formatLeaguePoints(row.matchCompletion)} · victory {formatLeaguePoints(row.matchWin)}{row.placement>0&&<> · placement {formatLeaguePoints(row.placement)}</>}{row.emperor>0&&<> · Emperor {row.emperor}</>}</small></div>)}</div>
    </section>}
    {data.games.filter(game=>gameId===undefined||game.gameId===gameId).map(game=>{
      const draft=game.draft??null;
      const finished=['COMPLETED','CANCELLED','VOID'].includes(game.status)||['COMPLETED','CANCELLED'].includes(data.match.status);
      const currentTurn=draft?.currentTurnIndex!=null?draft.turns[draft.currentTurnIndex]??null:null;
      const draftPanel=game.draftRequired?<section className={'civilization-draft '+(draft?.status==='COMPLETED'?'draft-complete':'')}>
        <div className="draft-heading"><div><span className="eyebrow">{draft?.status==='COMPLETED'?'DRAFT RECORD':'CIVILIZATION MUSTER'}</span><h4>{draft?.status==='COMPLETED'?'Civilizations locked':currentTurn?playerName(currentTurn.playerId)+' chooses next':'Awaiting the draft'}</h4></div>{draft&&<span className="quiet-badge">{draft.selections.length} / {draft.turns.length} CHOSEN</span>}</div>
        {!draft?<div className="draft-unopened"><p>The Match requires a civilization draft before this Game can begin.</p>{data.viewer.isParticipant&&<button className="primary" disabled={busy} onClick={async()=>{if(await act(()=>repository.ensureCivilizationDraft(data.match.matchId,game.gameId),'The civilization muster has opened.'))onUpdated();}}>Open civilization draft</button>}</div>:<>
          <div className="draft-rule-line"><span>{draft.uniqueWithinGame?'No duplicate civilizations in this Game':'Duplicates permitted in this Game'}</span><span>{reuseLabel(draft.reusePolicy)}</span></div>
          <DraftTeamBoard data={data} draft={draft} currentPlayerId={currentTurn?.playerId??null}/>
          {draft.status==='ACTIVE'&&<div className="draft-pool" aria-label="Civilization pool">{draft.pool.map(civilization=>{
            const selections=draft.selections.filter(selection=>selection.civilization===civilization);
            const selected=selections.length>0;
            const availableToViewer=draft.viewerAvailable.includes(civilization);
            const canPick=draft.viewerCanPick&&availableToViewer&&!busy;
            return <CivilizationDraftCard key={civilization} civilization={civilization} selected={selected} selectedBy={selections.map(selection=>playerName(selection.playerId)).join(', ')} canPick={canPick} viewerCanPick={draft.viewerCanPick} busy={busy} onPick={async()=>{if(await act(()=>repository.pickCivilization(data.match.matchId,game.gameId,civilization),civilizationName(civilization)+' marches beneath your banner.'))onUpdated();}}/>;
          })}</div>}
          {draft.status==='ACTIVE'&&<p className={draft.viewerCanPick?'draft-call':'muted'}>{draft.viewerCanPick?'Your turn. Choose one civilization; the choice is final unless an administrator resets the draft.':currentTurn?'Waiting for '+playerName(currentTurn.playerId)+'.':'Waiting for the next turn.'}</p>}
          {draft.status==='COMPLETED'&&<p className="draft-call">The draft record is locked. Battle Orders contain the authoritative teams and civilizations for this Game.</p>}
          {snapshot.viewer?.role==='ADMIN'&&game.status!=='COMPLETED'&&draft.status!=='COMPLETED'&&<div className="draft-admin">
            <button className="text-button small" onClick={()=>{setResetDraft(resetDraft===game.gameId?null:game.gameId);setResetReason('');setRerollDraft(false);}}>{resetDraft===game.gameId?'Cancel reset':'Reset draft'}</button>
            {resetDraft===game.gameId&&<form className="form draft-reset-form" onSubmit={async e=>{e.preventDefault();if(await act(()=>repository.resetCivilizationDraft(data.match.matchId,game.gameId,resetReason.trim(),rerollDraft),'The civilization muster has been reset.')){setResetDraft(null);setResetReason('');setRerollDraft(false);onUpdated();}}}>
              <label>Reason<textarea required maxLength={1000} value={resetReason} onChange={e=>setResetReason(e.target.value)} placeholder="Why is this draft being reset?"/></label>
              <label className="draft-reset-check"><input type="checkbox" checked={rerollDraft} onChange={e=>setRerollDraft(e.target.checked)}/>Reroll the draft order</label>
              <button className="primary" disabled={busy||!resetReason.trim()}>Confirm reset</button>
            </form>}
          </div>}
        </>}
      </section>:null;
      return <article className={'game-panel '+(dragging===game.gameId?'is-dragging':'')} key={game.gameId} onDragOver={event=>{if(!(event.target as Element).closest('dialog')&&compact&&(data.viewer.isParticipant||snapshot.viewer?.role==='ADMIN')&&(!game.result||snapshot.viewer?.role==='ADMIN'&&game.resultDisputeOpen)&&!playLocked&&event.dataTransfer.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';setDragging(game.gameId);}}} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setDragging(null);}} onDrop={event=>{if((event.target as Element).closest('dialog'))return;event.preventDefault();setDragging(null);if(event.dataTransfer.files.length===1)setDrop({gameId:game.gameId,file:event.dataTransfer.files[0]});else setDrop({gameId:game.gameId,file:new File([],'invalid-drop')});}}><div className="section-heading"><h3>{finished?'Result':'Game '+game.gameNumber}</h3><div className="battle-result-actions">{!compact&&finished&&(!game.draftRequired||draft?.status==='COMPLETED')&&<button className="text-button small" onClick={()=>setBattleOrdersGameId(game.gameId)}>View orders</button>}{(data.viewer.isParticipant||snapshot.viewer?.role==='ADMIN')&&data.match.opponentKind!=='AI'&&game.result&&!game.resultDisputeOpen&&game.status==='COMPLETED'&&<button className="text-button small" onClick={()=>{setDispute(game.gameId);setDisputeError('');setReason('');}}>{data.viewer.isParticipant?'Dispute result':'Open correction review'}</button>}</div></div>
        {compact&&<div className="battle-command-bar"><div><span className="eyebrow">{finished?'BATTLE RESULT':playLocked?'AWAITING THE PLAY WINDOW':draft?.status==='ACTIVE'?'CIVILIZATION DRAFT':'BATTLE ORDERS'}</span><strong>{finished?'The record of the field':playLocked?'The battlefield opens soon':draft?.status==='ACTIVE'?'Gather the civilizations':'Take the field'}</strong><p>{finished?'Teams, recording and qualified performances.':playLocked?<>Opens <DateLabel value={data.match.playOpensAt}/>.</>:game.draftRequired?'Use the approved teams and drafted civilizations.':'Choose civilizations in AoE2:DE, then return with the recording.'}</p></div><div className="battle-command-actions">{(!game.draftRequired||draft?.status==='COMPLETED')&&<button className="primary" disabled={playLocked} onClick={()=>setBattleOrdersGameId(game.gameId)}>{finished?'View Battle Orders':'Open Battle Orders'}<ArrowRight size={16}/></button>}<ReplayConclusion admin={snapshot.viewer?.role==='ADMIN'} data={data} game={game} repository={repository} onUpdated={onUpdated} compact processed={!!recordedGame&&recordedGame.gameId===game.gameId} droppedFile={drop?.gameId===game.gameId?drop:null}/></div></div>}
        {!compact&&!finished&&!game.draftRequired&&<div className="battle-orders-issued"><div><span className="eyebrow">{isWarmupMatch(data.match)?'WARM-UP BATTLE ORDERS':'BATTLE ORDERS'}</span><strong>{playLocked?'The play window has not opened.':'The battlefield is ready.'}</strong><p>{playLocked?<>Opens <DateLabel value={data.match.playOpensAt}/>. Agree a time with your opponent during the warm-up window.</>:<>No civilization draft. Choose civilizations in AoE2:DE, play the Game, then return with the recording.</>}{data.match.playClosesAt&&<> Finish play before <DateLabel value={data.match.playClosesAt}/>.</>}</p></div><div className="battle-orders-issued-actions"><button className="primary" disabled={playLocked} onClick={()=>setBattleOrdersGameId(game.gameId)}>Open Battle Orders<ArrowRight size={16}/></button></div></div>}
        {!compact&&!finished&&draft?.status==='COMPLETED'&&<>
          <div className="battle-orders-issued">
            <div><span className="eyebrow">BATTLE ORDERS ISSUED</span><strong>The hosts are ready.</strong><p>Teams and civilizations are locked for this Game.</p></div>
            <div className="battle-orders-issued-actions">
              <button className="primary" disabled={playLocked} onClick={()=>setBattleOrdersGameId(game.gameId)}>Open Battle Orders<ArrowRight size={16}/></button>
              {snapshot.viewer?.role==='ADMIN'&&game.status!=='COMPLETED'&&<button className="text-button small admin-recovery-button" onClick={()=>{setResetDraft(resetDraft===game.gameId?null:game.gameId);setResetReason('');setRerollDraft(false);}}>{resetDraft===game.gameId?'Cancel recovery':'Reset / reroll draft'}</button>}
            </div>
          </div>
          {snapshot.viewer?.role==='ADMIN'&&game.status!=='COMPLETED'&&resetDraft===game.gameId&&<form className="form battle-orders-admin-recovery" onSubmit={async e=>{e.preventDefault();if(await act(()=>repository.resetCivilizationDraft(data.match.matchId,game.gameId,resetReason.trim(),rerollDraft),'The civilization muster has been reset.')){setResetDraft(null);setResetReason('');setRerollDraft(false);setBattleOrdersGameId(null);onUpdated();}}}>
            <div className="battle-orders-admin-heading"><span className="eyebrow">ADMIN ONLY · DRAFT RECOVERY</span><strong>Reset the completed draft</strong><p>All civilization picks will be cleared. Keep the existing pick order, or explicitly reroll it.</p></div>
            <label>Reason<textarea required maxLength={1000} value={resetReason} onChange={e=>setResetReason(e.target.value)} placeholder="Why is this draft being reset?"/></label>
            <label className="draft-reset-check"><input type="checkbox" checked={rerollDraft} onChange={e=>setRerollDraft(e.target.checked)}/>Reroll the draft order</label>
            <button className="primary" disabled={busy||!resetReason.trim()}>{rerollDraft?'Reset and reroll draft':'Reset draft with same order'}</button>
          </form>}
        </>}
        {compact&&draft?.status==='COMPLETED'&&!finished&&snapshot.viewer?.role==='ADMIN'&&<details className="battle-draft-recovery"><summary>Emperor · Draft recovery</summary><form className="form" onSubmit={async event=>{event.preventDefault();if(await act(()=>repository.resetCivilizationDraft(data.match.matchId,game.gameId,resetReason.trim(),rerollDraft),'The civilization muster has been reset.')){setResetReason('');setRerollDraft(false);onUpdated();}}}><label>Reason<textarea required maxLength={1000} value={resetReason} onChange={event=>setResetReason(event.target.value)}/></label><label><input type="checkbox" checked={rerollDraft} onChange={event=>setRerollDraft(event.target.checked)}/>Reroll the draft order</label><button disabled={busy||!resetReason.trim()}>Reset / reroll draft</button></form></details>}
        {draft?.status==='COMPLETED'?<details className="draft-record-details"><summary><span><strong>View draft record</strong><small>Pick order, draft rules and administrator recovery</small></span><span className="quiet-badge">{draft.selections.length} / {draft.turns.length} CHOSEN</span></summary>{draftPanel}</details>:draftPanel}
        {draft?.status!=='ACTIVE'&&<div className={'battle-roster '+(new Set(game.players.map(player=>player.team??null)).size===2?'two-sides':'')}>{[...new Set(game.players.map(player=>player.team??null))].map(team=><section className="battle-roster-side" key={String(team)}><span className="eyebrow">{team==null?'THE FIELD':'SIDE '+team}</span><div className="game-players">{game.players.filter(player=>(player.team??null)===team).map(player=><div key={player.playerId}><Avatar player={player}/><span><strong>{player.steamName}</strong><small>{player.civilization?civilizationName(player.civilization):recordedGame?.players.find(row=>row.playerId===player.playerId)?.civilization??'Civilization unavailable'}</small>{recordedGame&&<span className="battle-player-reading"><small><b>Opening</b>{recordedGame.players.find(row=>row.playerId===player.playerId)?.opening??'Unclassified'}</small><small><b>Main unit · most queued</b>{recordedGame.players.find(row=>row.playerId===player.playerId)?.mainUnit??'Unavailable'}</small></span>}</span>{!game.resultDisputeOpen&&(game.officialWinningPlayerIds===undefined?game.result?.winningPlayerIds:game.officialWinningPlayerIds)?.includes(player.playerId)&&<span className="gold battle-winner">Winner</span>}</div>)}</div></section>)}{data.match.opponentKind==='AI'&&<section className="battle-roster-side battle-ai-side"><span className="eyebrow">AI OPPONENT</span><strong>Age of Empires II AI</strong><small>{data.match.aiOpponent?.difficulty??'Announced difficulty'}</small></section>}</div>}<p className={game.resultDisputeOpen?'disputed':'muted'}>{game.resultDisputeOpen?'Result under correction review.':data.match.opponentKind==='AI'&&data.match.status==='COMPLETED'?'AI participation verified':(game.officialWinningPlayerIds===undefined?game.result?.winningPlayerIds:game.officialWinningPlayerIds)?.length?'Official result':draft?.status==='COMPLETED'?'Battle awaiting a qualified result.':'Awaiting a qualified result.'}</p>
        {dispute===game.gameId&&<BattleOverlay title="Dispute result" onClose={()=>setDispute(null)}>{disputeError&&<p className="alert" role="alert">{disputeError}</p>}<form className="form dispute-form" onSubmit={async e=>{e.preventDefault();setDisputeError('');try{if(await act(()=>repository.dispute(data.match.matchId,game.gameId,category,reason.trim()),'Dispute submitted for review.')){setDispute(null);onUpdated();}else setDisputeError('The dispute could not be submitted. Try again.');}catch(error){setDisputeError(error instanceof Error?error.message:'The dispute could not be submitted.');}}}><label>What needs correcting?<select value={category} onChange={e=>setCategory(e.target.value)}><option value="WRONG_RESULT">Wrong result</option><option value="WRONG_REPLAY">Wrong replay</option><option value="PLAYER_MISMATCH">Player mismatch</option><option value="OTHER">Other</option></select></label><label>Reason<textarea required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="primary" disabled={busy||!reason.trim()}>Submit dispute</button></form></BattleOverlay>}
        {snapshot.viewer?.role==='ADMIN'&&data.match.opponentKind!=='AI'&&<EmperorBattleControls data={data} gameId={game.gameId} repository={repository} onUpdated={onUpdated}/>}
        {compact&&game.outcomeQualification?.state==='PENDING_ADMIN_REVIEW'&&!game.result&&<p role="status">Emperor review needed: {game.outcomeQualification.reason}</p>}
        {data.match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1'&&<p>Only each player’s best warm-up counts in this Event. {data.match.warmupCountedPlayerIds?.length?`This Battle currently counts for ${data.match.participants.filter(player=>data.match.warmupCountedPlayerIds!.includes(player.playerId)).map(player=>player.steamName).join(', ')}.`:'No Event warm-up award currently selects this Battle.'}</p>}
        <AIWarmupReview data={data} gameId={game.gameId} repository={repository} admin={snapshot.viewer?.role==='ADMIN'} onUpdated={onUpdated}/>
        <LateWarmupReview data={data} gameId={game.gameId} repository={repository} onUpdated={onUpdated}/>
        {game.replay?.placementReason&&<p role="status">Finishing order pending: {game.replay.placementReason}</p>}
        {!compact&&<ReplayConclusion admin={snapshot.viewer?.role==='ADMIN'} data={data} game={game} repository={repository} onUpdated={onUpdated} onViewStatistics={onViewStatistics}/>}
        {compact&&data.viewer.isParticipant&&!recordedGame&&game.replay?.statisticsState!=='READY'&&<p className="battle-drop-hint">{playLocked?'Recording upload opens with the play window.':'Drop one .aoe2record anywhere on this battlefield, or use Upload recording.'}</p>}
      </article>;
    })}
    {!data.games.length&&<Empty title="The Game plan is not ready">Your Games will appear after the match plan is approved.</Empty>}
    {battleOrdersGame&&<BattleOrdersDialog data={data} game={battleOrdersGame} onClose={()=>setBattleOrdersGameId(null)}/>}
  </>;
}
export function ProfileDialog({data,snapshot,preview,repository}:ViewProps&{data:PlayerProfile}){
  const [scope,setScope]=useState('season'),own=data.player.playerId===snapshot.viewer?.playerId;
  const living=own&&!preview&&livingHistoryEnabled(import.meta.env);
  const stats=scope==='season'?data.activeSeason?.competition:data.lifetime.competition;
  const values:[string,string|number|null|undefined][]=[['Played',stats?.matchesPlayed],['Won',stats?.matchesWon],['Lost',stats?.matchesLost],['Win rate',stats&&stats.matchesPlayed>0?Math.round(stats.matchesWon/stats.matchesPlayed*100)+'%':null]];
  return <><div className="profile-overview"><div className="profile-portrait"><Avatar player={data.player} large/>{!living&&<span className="eyebrow">NEWCOMER</span>}</div><div><span className="eyebrow">PERSISTENT LEAGUE IDENTITY</span><h3>{data.player.steamName}</h3>{living?
    <PlayerLivingHistory repository={repository} ownerId={data.player.playerId}/>:
    <><p>Your banner outlives a single season.</p><span className="quiet-badge">Military identity awaiting qualified evidence</span></>}</div></div>
    <div className="section-heading"><h3>Battle record{preview?' · Sample':''}</h3><select aria-label="Player record scope" value={scope} onChange={e=>setScope(e.target.value)}><option value="season">This season</option><option value="lifetime">Lifetime</option></select></div><div className="profile-record">{values.map(([label,value])=><div key={label}><strong>{value??'—'}</strong><span>{label}</span></div>)}</div>
    {own&&!preview&&!living&&snapshot.viewer&&privateHistoryEnabled(import.meta.env)&&
      <PrivatePersonalityHistory repository={repository} ownerId={snapshot.viewer.playerId}/>}
    {own&&!preview&&privateHonoursPreviewEnabled(import.meta.env)&&snapshot.viewer&&<PrivateHonoursPreview repository={repository} ownerId={snapshot.viewer.playerId}/>}
    {own&&!preview&&privateProgressionEnabled(import.meta.env)&&snapshot.viewer&&<PrivateProgression repository={repository} ownerId={snapshot.viewer.playerId}/>}
    {own&&!preview&&(gameplayCandidatesEnabled(import.meta.env)||gameplayPreviewEnabled(import.meta.env))&&snapshot.viewer&&<PrivateGameplayPreview repository={repository} sourceCandidates={gameplayCandidatesEnabled(import.meta.env)} ownerId={snapshot.viewer.playerId}/>}
    <h3>Selected achievements</h3>{data.achievements.length?<div className="achievements">{data.achievements.slice(0,3).map(a=><div key={a.awardId}><Shield size={22}/><strong>{a.name}</strong><p>{a.description}</p></div>)}</div>:<p className="muted">No achievements are showcased. Achievement rules are awaiting validated statistics.</p>}{own&&<p className="footnote">Your full collection and personal progression belong only to you.</p>}<hr/><h3>Shared history</h3><div className="history-columns"><section><span className="eyebrow">ACROSS THE BATTLEFIELD</span>{data.opponents.length?data.opponents.map(r=><p key={r.player.playerId}>{r.player.steamName}<span>{r.matchesTogether} encounters</span></p>):<p className="muted">No recorded opponents yet.</p>}</section><section><span className="eyebrow">UNDER ONE BANNER</span>{data.teammates.length?data.teammates.map(r=><p key={r.player.playerId}>{r.player.steamName}<span>{r.matchesTogether} together</span></p>):<p className="muted">No recorded teammates yet.</p>}</section></div><p className="footnote">Rivalry, Enemy and Friend progression will be drawn from validated battle evidence.</p>
  </>;
}

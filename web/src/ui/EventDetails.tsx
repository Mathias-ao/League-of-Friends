import {GameSettingsSummary} from './GameSettingsEditor';
import {MainPairingControls} from './EmperorControls';
import {EventLifecycle} from './EventLifecycle';
import {EventWarmupChallenges} from './EventWarmupChallenges';
import {useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,BookOpen,Check,Clock3,Flag,Shield,Swords,Users} from 'lucide-react';
import {LeagueEvent,LeagueService,formatName,isLombardia,isMainEventMatch,isWarmupMatch,type EventDetail,type MatchRecord} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {eventDesignPreview,type EventDesignState} from '../data/eventDesignPreview';
import {lombardia} from '../data/content';
import {Avatar,DateLabel} from './Primitives';
import {EventWarmupNote} from './EventWarmupNote';
import {EventTreasury} from './EventTreasury';
import {ReckoningStatistics} from './ReckoningStatistics';
import {WarmupByeReviews} from './WarmupByeReviews';
import {CampaignBriefing} from './CampaignBriefing';
import {EventRoundoffShowcase} from './EventRoundoffShowcase';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {DetailLoadState,type DetailSectionState} from './DetailSection';
import type {ViewProps} from './App';

type Tab='briefing'|'battles'|'roundoff';
const tabs:Array<{id:Tab;label:string}>=[{id:'briefing',label:'Gathering'},{id:'battles',label:'Battles'},{id:'roundoff',label:'The Imperial Verdict'}];
export function hasAvailableRoundoff(data:EventDetail){
  const revision=data.roundoff?.revision;
  const expected=data.event.resultsRelease?.revision;
  return typeof revision==='number'&&Number.isInteger(revision)&&revision>0&&(expected==null||expected===revision);
}
const battleStatus=(match:MatchRecord)=>match.status==='COMPLETED'?'Played':match.status==='READY'?'Ready':match.status==='ACTIVE'?'Underway':match.status==='DISPUTED'?'Under review':match.status==='AWAITING_CONFIRMATION'?'Awaiting result':match.status==='CANCELLED'?'Cancelled':'Scheduled';
function battleWinners(match:MatchRecord){
  if(match.status==='DISPUTED')return [];
  const ids=match.officialWinningPlayerIds;
  if(ids===null)return [];
  if(ids)return match.participants.filter(player=>ids.includes(player.playerId)).map(player=>player.steamName);
  return match.result?.winners?.map(player=>player.steamName)??
    match.participants.filter(player=>match.result?.winningPlayerIds?.includes(player.playerId)).map(player=>player.steamName);
}
export function EventDetails(props:ViewProps&{data:EventDetail;onUpdated:()=>void;roundoffState?:DetailSectionState;selectedTab?:Tab;onSelectTab?:(tab:Tab)=>void}){
  const {snapshot,repository,busy,act,enter,onUpdated,openMatch,preview}=props;
  const [localTab,setTab]=useState<Tab>('briefing'),[designState,setDesignState]=useState<EventDesignState>('current');
  const tab=props.selectedTab??localTab;
  const tabId=useId();
  const battleDestination=useRef<'warmups'|'main'|undefined>(undefined);
  useEffect(()=>{
    if(tab!=='battles'||!battleDestination.current)return;
    document.getElementById(`${tabId}-${battleDestination.current}`)?.focus();
    battleDestination.current=undefined;
  },[tab,tabId]);
  const [storyOpen,setStoryOpen]=useState(false);
  useEffect(()=>{setTab('briefing');setDesignState('current');setStoryOpen(false);},[props.data.event.eventId]);
  const data=preview?eventDesignPreview(props.data,snapshot,designState):props.data;
  const countedWarmup=data.roundoff?.viewerWarmupSelection?.playerId===data.viewer.playerId?data.roundoff.viewerWarmupSelection:null;
  const now=useScheduleClock([data.event.checkInOpensAt,data.event.checkInClosesAt,data.event.signupDeadlineAt,data.event.warmupOpensAt,data.event.warmupClosesAt,data.event.startsAt]);
  const event=new LeagueEvent({...data.event,viewer:data.viewer});
  const official=data.matches.filter(match=>match.status!=='PROPOSED');
  const hasWarmup=data.event.warmupEnabled!==false;
  const warmups=hasWarmup?official.filter(isWarmupMatch):[],mains=official.filter(isMainEventMatch);
  const challengeWarmups=!!data.warmup?.mode;
  const current=(m:MatchRecord)=>!['CANCELLED','VOID','SUPERSEDED','PROPOSED'].includes(m.status)&&!m.replacementMatchId;
  const mine=(match:MatchRecord)=>match.participants.some(p=>p.playerId===data.viewer.playerId);
  const myWarmups=warmups.filter(m=>mine(m)&&current(m)),myWarmup=myWarmups[0],myMain=mains.find(m=>mine(m)&&current(m));
  const checkedIn=(data.signup.confirmed??[]).filter(p=>p.attendanceStatus==='CHECKED_IN').length;
  const available=hasAvailableRoundoff(data);
  const roundoffPending=!preview&&!!props.roundoffState&&props.roundoffState.status!=='ready';
  const roundoff=available&&!roundoffPending?data.roundoff:undefined;
  const eventComplete=data.event.status==='COMPLETED';
  const mainComplete=roundoff?.mainSettled??(mains.some(match=>battleWinners(match).length>0)&&
    mains.every(match=>!current(match)||battleWinners(match).length>0));
  const total=(row:NonNullable<EventDetail['roundoff']>['points'][number])=>row.warmup+row.main+row.placement+row.emperor;
  const eventPoints=[...(roundoff?.points??[])].sort((a,b)=>total(b)-total(a)||a.playerId.localeCompare(b.playerId));
  const byPlayer=(id:string)=>official.flatMap(match=>match.participants).find(player=>player.playerId===id)??snapshot.players.find(player=>player.playerId===id);
  const officialPoints=roundoff?.officialBattles;
  const finalStandings=(roundoff?.standingsSettled??eventComplete)&&!!officialPoints&&mainComplete&&
    official.filter(current).every(match=>officialPoints.some(row=>row.matchId===match.matchId&&row.pointsState==='COMPLETE'));
  const decidedBattles=official.filter(match=>battleWinners(match).length>0);
  const leaders=finalStandings&&eventPoints.length?eventPoints.filter(row=>Math.abs(total(row)-total(eventPoints[0]))<1e-9)
    .map(row=>byPlayer(row.playerId)?.steamName).filter((name):name is string=>!!name):[];
  const suspended=data.event.status==='CANCELLED'||data.event.status==='POSTPONED';
  const inactive=['COMPLETED','CANCELLED','POSTPONED'].includes(data.event.status);
  const previewing=preview&&designState!=='current';
  const actionDisabled=busy||previewing;
  const respond=async(value:'YES'|'NO')=>{
    if(snapshot.membership!=='ACTIVE'||value==='YES'&&!snapshot.enteredSeason){enter();return;}
    const fresh={...snapshot,events:[...snapshot.events.filter(e=>e.eventId!==event.id),{...data.event,viewer:data.viewer}]};
    if(await act(()=>new LeagueService(repository).rsvp(fresh,event.id,value),'Your event response has been saved.'))onUpdated();
  };
  const checkIn=async()=>{if(await act(()=>repository.checkIn(event.id),'You are checked in.'))onUpdated();};
  const ownBattleAction=(match:MatchRecord)=>match.draftRequired&&match.status==='READY'?'Enter civilization draft':'Open your Battle';
  const phaseLabel=eventComplete?'Event completed':data.event.status==='CANCELLED'?'Event cancelled':data.event.status==='POSTPONED'?'Event postponed':data.event.status==='DRAFT'?'Event draft':data.event.status==='ACTIVE'?'Campaign underway':'The call to arms';
  const artwork=data.event.artworkUrl||(isLombardia(data.event)?'/artwork/event-lombardia.png':null);
  const warmupOpensAt=data.event.warmupOpensAt||(data.event.startsAt&&Number.isFinite(Date.parse(data.event.startsAt))?new Date(Date.parse(data.event.startsAt)-7*86400000).toISOString():null);
  const checkInClosed=!!data.event.checkInClosesAt&&Date.parse(data.event.checkInClosesAt)<=now;
  const checkInMessage=data.viewer.attendanceStatus==='CHECKED_IN'?(myWarmup||myMain?'Your approved Battles are ready to open below.':'The muster is forming. Your Battles will appear once the plan is approved.'):data.viewer.signupState==='WAITING_LIST'?'A place opens when a confirmed player withdraws.':data.viewer.rsvp==='YES'?(event.canCheckIn(now)?'Check-in is open for the main Event. Confirm your attendance before the deadline.':checkInClosed?'Main-event check-in has closed. Contact the organizer if you need assistance.':hasWarmup?'Arrange your warmup during its own Battle window. Main-event attendance is confirmed separately at check-in.':'Main-event attendance is confirmed at check-in. This Event has no warmup obligation.'):'Confirm whether you will take the field.';
  const chooseTab=(next:Tab)=>{setTab(next);props.onSelectTab?.(next);if(next==='roundoff')props.roundoffState?.request?.();};
  const enterGrounds=(destination:'warmups'|'main')=>{
    battleDestination.current=destination;
    chooseTab('battles');
  };
  const tabKey=(e:React.KeyboardEvent<HTMLButtonElement>,index:number)=>{
    let next=index;
    if(e.key==='ArrowRight')next=(index+1)%tabs.length;
    else if(e.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;
    else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;
    e.preventDefault();chooseTab(tabs[next].id);document.getElementById(`${tabId}-${tabs[next].id}`)?.focus();
  };
  return <div className="event-details">
    {preview&&<div className="event-design-controls"><span>Illustrative Event states</span><label>Preview state<select value={designState} onChange={e=>{const state=e.target.value as EventDesignState;setDesignState(state);(repository as typeof repository&{setEventDesignState?:(id:string,state:EventDesignState)=>void}).setEventDesignState?.(data.event.eventId,state);chooseTab('briefing');}}><option value="current">Current preview data</option><option value="pairings">Warm-up pairings</option><option value="main">Main Battle ready</option><option value="preparing">Record being prepared</option><option value="released">Available verdict</option><option value="counted">Counted extra warm-up</option></select></label></div>}
    <header className={'event-briefing-hero '+(artwork?'with-artwork ':'')+(countedWarmup?'has-warmup-note':'')} style={artwork?{backgroundImage:`linear-gradient(90deg,rgba(22,14,10,.97),rgba(22,14,10,.76) 70%,rgba(22,14,10,.65)),url(${JSON.stringify(artwork)})`}:undefined}>
      <div><span className="event-phase"><Flag size={13}/>{phaseLabel}</span><h3>{isLombardia(data.event)?'The road to Milan':data.event.title}</h3><p>{data.event.description||(isLombardia(data.event)?lombardia.story.oneLine:'A new field of contest in the Season campaign.')}</p><button className="event-campaign-trigger" onClick={()=>setStoryOpen(true)} aria-haspopup="dialog"><BookOpen size={16}/>Read the campaign briefing<ArrowRight size={15}/></button></div>
      <div className="event-hero-facts"><span><Clock3 size={15}/><DateLabel value={data.event.startsAt}/></span><span><Swords size={15}/>{mains[0]?formatName(mains[0].format):formatName(data.event.competitionStyle)}</span><span><Users size={15}/>{data.signup.confirmedCount} / {data.event.maxParticipants??'—'} banners raised</span></div>
      {roundoffPending&&warmups.filter(mine).length>1&&<DetailLoadState label="Counted warm-up note" error={props.roundoffState?.error} retry={props.roundoffState!.retry}/>}
      {countedWarmup&&<EventWarmupNote key={data.event.eventId+'/'+data.viewer.playerId} note={countedWarmup} event={data.event} matches={official} openMatch={openMatch}/>}
    </header>
    <nav className="event-details-tabs" role="tablist" aria-label="Event details">
      {tabs.map((item,i)=><button key={item.id} id={`${tabId}-${item.id}`} role="tab" aria-selected={tab===item.id} aria-controls={`${tabId}-panel`} tabIndex={tab===item.id?0:-1} onClick={()=>chooseTab(item.id)} onKeyDown={e=>tabKey(e,i)}>{item.label}{item.id==='battles'&&<span>{official.length}</span>}</button>)}
    </nav>
    <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${tab}`} className="event-tab-panel">
    <EventLifecycle showClosure={tab==='roundoff'} data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>
    {tab==='briefing'&&<div className="event-briefing-layout"><div className="event-briefing-main">
      <div className="event-act-sequence">
        <button className={mainComplete?'is-settled':''} onClick={()=>enterGrounds('main')}><span className="event-act-index"><Shield size={19}/></span><div><strong>Tournament Grounds</strong><small>{mainComplete?'Main results are in':myMain?ownBattleAction(myMain):mains.length?`${mains.length} ${mains.length===1?'Battle':'Battles'} scheduled`:'Pairings follow check-in'}</small></div><ArrowRight size={17}/></button>
        {hasWarmup&&<button className={data.warmup?.challengeOpen?'is-actionable':''} onClick={()=>enterGrounds('warmups')}><span className="event-act-index"><Swords size={19}/></span><div><strong>{challengeWarmups?'Round Table':'Warmups'}</strong><small>{data.warmup?.challengeOpen?'Challenge players':myWarmup?'Open your Warmup Battles':now<Date.parse(warmupOpensAt??'')?<>Opens <DateLabel value={warmupOpensAt}/></>:'See the play window'}</small></div><ArrowRight size={17}/></button>}
        <button className={finalStandings?'is-settled':''} onClick={()=>chooseTab('roundoff')}><span className="event-act-index"><BookOpen size={19}/></span><div><strong>The Imperial Verdict</strong><small>{finalStandings?'Final standings':available?'Provisional standings':'Results and points'}</small></div><ArrowRight size={17}/></button>
      </div>
      <details className="event-announced-settings"><summary>Announced game settings</summary><h4>Main Event</h4><GameSettingsSummary config={data.event.gameConfig}/>{hasWarmup&&<><h4>Warmups</h4>{data.warmup?.mode==='SEMI_OPEN'?data.warmup.formats?.map((row,index)=><section key={index}><h5>{row.label} · {formatName(row.format)}</h5><GameSettingsSummary config={row.gameConfig}/></section>):<GameSettingsSummary config={data.event.warmupGameConfig}/>}</>}</details>

      <section className="event-muster"><div className="event-section-heading"><h3>The Gathering</h3><span>{data.signup.confirmedCount} confirmed · {checkedIn} checked in{data.signup.waitingListCount>0&&` · ${data.signup.waitingListCount} waiting`}</span></div>{data.signup.rosterVisible?<div className="event-roster">{(data.signup.confirmed??[]).map(p=><div key={p.playerId}><Avatar player={p}/><strong>{p.steamName}</strong>{p.playerId===data.viewer.playerId&&<small>You</small>}{p.attendanceStatus==='CHECKED_IN'&&<Check size={13} aria-label="Checked in"/>}</div>)}{!data.signup.confirmed?.length&&<p>No banners have been raised yet.</p>}</div>:<p>The roster will be revealed by the Event organizer.</p>}</section>
    </div><aside className="event-player-orders" aria-label="Your Event participation"><span className="eyebrow">YOUR PLACE IN THE EVENT</span><h3>{suspended?phaseLabel:available?'The record is open':mainComplete?'Main results are in':data.viewer.attendanceStatus==='CHECKED_IN'?'Your banner is present':data.viewer.signupState==='WAITING_LIST'?'On the waiting list':data.viewer.rsvp==='YES'?(event.canCheckIn(now)?'Time to check in':checkInClosed?'Check-in has closed':'Your banner is raised'):data.viewer.rsvp==='NO'?'You will not march':'Answer the call'}</h3>
      <p>{suspended?'Your existing Battle records remain available below.':available?'Open The Imperial Verdict to see results and honours.':mainComplete?'See the Main results. Any open Warmups remain playable.':checkInMessage}</p>
      {!inactive&&event.canRsvp(now)&&<div className="event-order-actions"><button className="primary" disabled={actionDisabled||data.viewer.rsvp==='YES'} onClick={()=>void respond('YES')}>{data.viewer.rsvp==='YES'?<><Check size={15}/>Banner raised</>:snapshot.enteredSeason?'Raise your banner':'Enter season first'}</button><button className="text-button" disabled={actionDisabled||data.viewer.rsvp==='NO'} onClick={()=>void respond('NO')}>{data.viewer.rsvp==='YES'?'Withdraw':'Decline'}</button></div>}
      {!inactive&&event.canCheckIn(now)&&<button className="primary" disabled={actionDisabled} onClick={()=>void checkIn()}>Check in now<ArrowRight size={15}/></button>}
      <dl className="event-key-dates"><div><dt>Main event</dt><dd><DateLabel value={data.event.startsAt}/></dd></div>{!inactive&&<><div><dt>Signup closes</dt><dd><DateLabel value={data.event.signupDeadlineAt}/></dd></div><div><dt>Main check-in opens</dt><dd><DateLabel value={data.event.checkInOpensAt}/></dd></div>{data.event.checkInClosesAt&&<div><dt>Check-in closes</dt><dd><DateLabel value={data.event.checkInClosesAt}/></dd></div>}</>}</dl>
      {(myWarmup||myMain)&&<div className="event-personal-battles">{myWarmups.map(myWarmup=><button key={myWarmup.matchId} onClick={()=>openMatch(myWarmup.matchId)}><span>Your warm-up<strong>{myWarmup.aiOpponent?'AI - '+myWarmup.aiOpponent.difficulty:myWarmup.participants.filter(p=>p.playerId!==data.viewer.playerId).map(p=>p.steamName).join(' · ')}</strong></span><ArrowRight size={15}/></button>)}{myMain&&<button onClick={()=>openMatch(myMain.matchId)}><span>Your main Battle<strong>{ownBattleAction(myMain)}</strong></span><ArrowRight size={15}/></button>}</div>}
      {snapshot.viewer?.role==='ADMIN'&&!mains.length&&!inactive&&!preview&&<MainPairingControls data={data} repository={repository} busy={busy} act={act} onUpdated={onUpdated}/>}
    </aside></div>}
    {tab==='battles'&&<div className="event-battle-board">
      {hasWarmup&&<section id={`${tabId}-warmups`} tabIndex={-1} aria-label={challengeWarmups?"Round Table":"Warmups"}>{(!challengeWarmups||preview)&&<div className="event-section-heading"><h3>Warmups</h3></div>}
        <p className="event-window"><Clock3 size={15}/> <DateLabel value={warmupOpensAt}/> – <DateLabel value={data.event.warmupClosesAt}/></p>
        {challengeWarmups&&!preview&&<EventWarmupChallenges data={data} repository={repository} now={now} onUpdated={onUpdated} openMatch={openMatch}/>}
        {!!warmups.length&&<div className="event-pairings">{[...warmups].sort((a,b)=>Number(mine(b)&&current(b))-Number(mine(a)&&current(a))).map(match=>{
          const winners=battleWinners(match),state=match.playOpensAt&&Date.parse(match.playOpensAt)>now&&match.status==='READY'?'Opens soon':battleStatus(match);
          const actionable=mine(match)&&['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.status);
          return <button className={'event-pairing '+(actionable?'is-yours':'')} data-personal={mine(match)||undefined} key={match.matchId} onClick={()=>openMatch(match.matchId)}>
            <div className="event-battle-meta"><span>{match.mercenary?'Mercenary · ':''}{formatName(match.format)}</span><span>{actionable&&<b>Your Battle · </b>}{state}</span></div>
            <div className="event-duel-players">{match.aiOpponent&&<span>AI · {match.aiOpponent.difficulty}</span>}{match.participants.map(player=><span key={player.playerId}><Avatar player={player}/><strong>{player.steamName}</strong></span>)}</div>
            {!!winners.length&&<strong className="event-battle-winner">{winners.join(' & ')} won</strong>}
            <span className="event-battle-link">Open Battle<ArrowRight size={15}/></span>
          </button>;
        })}</div>}
        {!warmups.length&&!challengeWarmups&&<p>Pairings will appear here once they are announced.</p>}
      </section>}
      <section id={`${tabId}-main`} tabIndex={-1} className="event-main-field" aria-label="Tournament Grounds"><div className="event-section-heading"><h3>Tournament Grounds</h3></div>
        {mains.length?mains.map(match=>{
          const winners=battleWinners(match),actionable=mine(match)&&['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.status);
          return <article className={'event-main-match '+(actionable?'is-yours':'')} key={match.matchId}>
            <div className="event-battle-meta"><span>{formatName(match.format)}</span><span>{actionable&&<b>Your Battle · </b>}{battleStatus(match)}</span></div>
            {!!winners.length&&<h4 className="event-battle-winner">{winners.join(' & ')} won</h4>}
            <div className="event-alliance-board">{[...new Set(match.participants.map(player=>player.team??null))].map(team=><section key={String(team)}>
              {team!=null&&<span className="eyebrow">Side {team}</span>}
              {match.participants.filter(player=>(player.team??null)===team).map(player=><div key={player.playerId}><Avatar player={player}/><strong>{player.steamName}</strong>{player.playerId===data.viewer.playerId&&<small>You</small>}</div>)}
            </section>)}</div>
            <button className={actionable?'primary':'text-button'} onClick={()=>openMatch(match.matchId)}>{actionable&&match.draftRequired&&match.status==='READY'?'Enter civilization draft':'Open Battle details'}<ArrowRight size={16}/></button>
          </article>;
        }):<p>Main Battle pairings follow check-in.</p>}
      </section>
    </div>}
    {tab==='roundoff'&&<section className={'event-roundoff '+(roundoff?'is-released':'')}>
      <EventRoundoffShowcase items={roundoff?.showcase} matches={official} players={snapshot.players} openMatch={openMatch}/>
      <section aria-labelledby={tabId+'-campaign'}>
        <div className="event-section-heading"><h3 id={tabId+'-campaign'}>The Season Campaign</h3></div>
        <p>{suspended?phaseLabel:finalStandings?'Final standings':'Provisional standings'}</p>
        {leaders.length===1&&<h4 className="event-battle-winner">{leaders[0]} wins the Event</h4>}
        {leaders.length>1&&<h4 className="event-battle-winner">{leaders.join(' and ')} finish level on points</h4>}
        {mainComplete&&!finalStandings&&<p>Main results are in. Overall standings remain provisional until the Event is settled.</p>}
        {roundoffPending&&props.roundoffState?<DetailLoadState label="The Imperial Verdict" error={props.roundoffState.error} retry={props.roundoffState.retry}/>:
          roundoff?<div className="event-points-scroll"><table className="event-points"><caption>Points earned in this Event</caption>
            <thead><tr><th scope="col">Player</th><th scope="col">Warmup</th><th scope="col">Main</th><th scope="col">Placement</th><th scope="col">Emperor</th><th scope="col">Total</th></tr></thead>
            <tbody>{eventPoints.map(row=><tr key={row.playerId} className={row.playerId===data.viewer.playerId?'is-yours':''}>
              <th scope="row">{byPlayer(row.playerId)?.steamName??'Player'}</th><td>{formatLeaguePoints(row.warmup)}</td><td>{formatLeaguePoints(row.main)}</td><td>{formatLeaguePoints(row.placement)}</td><td>{formatLeaguePoints(row.emperor)}</td><td>{formatLeaguePoints(total(row))}</td>
            </tr>)}{!eventPoints.length&&<tr><td colSpan={6}>No points have settled yet.</td></tr>}</tbody>
          </table></div>:<p>{suspended?'The Imperial Verdict is unavailable.':'Points appear here as Battle results settle.'}</p>}
      </section>
      <section aria-labelledby={tabId+'-results'}>
        <div className="event-section-heading"><h3 id={tabId+'-results'}>Battles of the Evening and Statistics</h3></div>
        {decidedBattles.length?<ul className="event-official-results" aria-label="Official Battle results">
          {decidedBattles.map(match=>{
            const points=officialPoints?.find(row=>row.matchId===match.matchId)?.pointsState;
            return <li key={match.matchId}><button className="text-button" onClick={()=>openMatch(match.matchId)}>{battleWinners(match).join(' & ')} won · {isMainEventMatch(match)?'Main Event':'Warmup'}</button>
              {points==='PENDING'&&<small>Points pending</small>}{points==='PLACEMENTS_PENDING'&&<small>Placement points pending</small>}</li>;
          })}
        </ul>:<p>No official Battle result is available yet.</p>}
        {roundoff?.reckoning&&<ReckoningStatistics battles={roundoff.reckoning} openBattle={openMatch}
          names={new Map(snapshot.players.map(player=>[player.playerId,player.steamName]))}/>}
      </section>
      {!preview&&(roundoff?.viewerTreasury?<EventTreasury treasury={roundoff.viewerTreasury} ready openMatch={openMatch}/>:
        <section className="event-treasury" aria-label="Your Event Treasury">
          <div className="event-section-heading"><h3>Treasury</h3></div>
          <p>{roundoff||suspended?'The Event Treasury is unavailable.':'The Event Treasury is pending.'}</p>
        </section>)}
      {!preview&&data.viewer.role==='ADMIN'&&data.event.finalEventEconomy&&data.event.warmupEnabled!==false&&
        data.event.warmupClosesAt&&Date.parse(data.event.warmupClosesAt)<=now&&repository.warmupByeReviews&&repository.reviewWarmupBye&&
        <WarmupByeReviews key={data.event.eventId+'/'+repository.currentAuthUid?.()} eventId={data.event.eventId}
          repository={repository} playerName={id=>byPlayer(id)?.steamName??'Retainer'} onUpdated={onUpdated}/>}
    </section>}
    </div>
    {storyOpen&&<CampaignBriefing event={data.event} onClose={()=>setStoryOpen(false)}/>}
  </div>;
}

import {GameSettingsSummary} from './GameSettingsEditor';
import {MainPairingControls} from './EmperorControls';
import {EventLifecycle} from './EventLifecycle';
import {EventWarmupChallenges} from './EventWarmupChallenges';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,ScrollText,Check,Clock3,Crown,Shield,Swords,Trophy} from 'lucide-react';
import {LeagueEvent,LeagueService,formatName,isLombardia,isMainEventMatch,isWarmupMatch,type EventDetail,type MatchRecord} from '../domain/league';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {eventDesignPreview,type EventDesignState} from '../data/eventDesignPreview';
import {RoundTableBanner,RoundTableDialog} from './RoundTableSeats';
import type {EventTab} from './detailNavigation';
import './EventJourney.css';
import {DateLabel} from './Primitives';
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
const tabs:Array<{id:Tab;label:string}>=[{id:'briefing',label:'Call to Arms'},{id:'battles',label:'War Effort'},{id:'roundoff',label:'Imperial Verdict'}];
export function hasAvailableRoundoff(data:EventDetail){
  const revision=data.roundoff?.revision;
  const expected=data.event.resultsRelease?.revision;
  return typeof revision==='number'&&Number.isInteger(revision)&&revision>0&&(expected==null||expected===revision);
}
const battleStatus=(match:MatchRecord)=>match.replacementMatchId?'Replaced':match.status==='COMPLETED'?'Played':match.status==='READY'?'Ready':match.status==='ACTIVE'?'Underway':match.status==='DISPUTED'?'Under review':match.status==='AWAITING_CONFIRMATION'?'Awaiting result':match.status==='CANCELLED'?'Cancelled':match.status==='VOID'?'Void':match.status==='SUPERSEDED'?'Replaced':'Scheduled';
function battleWinners(match:MatchRecord){
  if(match.status==='DISPUTED')return [];
  const ids=match.officialWinningPlayerIds;
  if(ids===null)return [];
  if(ids)return match.participants.filter(player=>ids.includes(player.playerId)).map(player=>player.steamName);
  return match.result?.winners?.map(player=>player.steamName)??
    match.participants.filter(player=>match.result?.winningPlayerIds?.includes(player.playerId)).map(player=>player.steamName);
}
export function EventDetails(props:ViewProps&{data:EventDetail;actionError?:string;onUpdated:()=>void;roundoffState?:DetailSectionState;selectedTab?:EventTab;onSelectTab?:(tab:EventTab)=>void}){
  const {snapshot,repository,busy,act,enter,onUpdated,openMatch,preview}=props;
  const [localTab,setTab]=useState<EventTab>('briefing'),[designState,setDesignState]=useState<EventDesignState>('current');
  const choice=props.selectedTab??localTab;
  const tab=choice==='main'||choice==='scouts'?'battles':choice;
  const tabId=useId();
  const [council,setCouncil]=useState(false);
  const crown=useRef<HTMLButtonElement>(null);
  const revealCouncilError=useCallback((node:HTMLDivElement|null)=>{node?.scrollIntoView?.({block:'nearest'});},[]);
  const restoreCrown=useCallback(()=>crown.current?.focus(),[]);
  const [storyOpen,setStoryOpen]=useState(false);
  useEffect(()=>{setTab('briefing');setDesignState('current');setStoryOpen(false);setCouncil(false);},[props.data.event.eventId]);
  const data=preview?eventDesignPreview(props.data,snapshot,designState):props.data;
  const now=useScheduleClock([data.event.signupOpensAt,data.event.checkInOpensAt,data.event.checkInClosesAt,data.event.signupDeadlineAt,data.event.warmupOpensAt,data.event.warmupClosesAt,data.event.startsAt]);
  const event=new LeagueEvent({...data.event,viewer:data.viewer});
  const official=data.matches.filter(match=>match.status!=='PROPOSED');
  const hasWarmup=data.event.warmupEnabled!==false;
  const warmups=hasWarmup?official.filter(isWarmupMatch):[],mains=official.filter(isMainEventMatch);
  const challengeWarmups=!!data.warmup?.mode;
  const current=(m:MatchRecord)=>!['CANCELLED','VOID','SUPERSEDED','PROPOSED'].includes(m.status)&&!m.replacementMatchId;
  const mine=(match:MatchRecord)=>match.participants.some(p=>p.playerId===data.viewer.playerId);
  const priorities=['ACTIVE','READY','SCHEDULED'];
  const next=mains.filter(m=>mine(m)&&current(m)&&priorities.includes(m.status))
    .sort((a,b)=>priorities.indexOf(a.status)-priorities.indexOf(b.status)||(Date.parse(a.playOpensAt??'')||0)-(Date.parse(b.playOpensAt??'')||0))[0];
  const field=choice==='battles'&&!hasWarmup?'main':choice;
  const admin=!preview&&data.viewer.role==='ADMIN';
  const checkedIn=(data.signup.confirmed??[]).filter(p=>p.attendanceStatus==='CHECKED_IN').length;
  const available=hasAvailableRoundoff(data);
  const roundoffPending=!preview&&!!props.roundoffState&&props.roundoffState.status!=='ready';
  const roundoff=available&&!roundoffPending?data.roundoff:undefined;
  const countedWarmup=roundoff?.viewerWarmupSelection?.playerId===data.viewer.playerId?roundoff.viewerWarmupSelection:null;
  const eventComplete=data.event.status==='COMPLETED';
  const mainComplete=roundoff?.mainSettled??(mains.some(match=>battleWinners(match).length>0)&&
    mains.every(match=>!current(match)||battleWinners(match).length>0));
  const total=(row:NonNullable<EventDetail['roundoff']>['points'][number])=>row.warmup+row.main+row.placement+row.emperor;
  const eventPoints=[...(roundoff?.points??[])].sort((a,b)=>total(b)-total(a)||a.playerId.localeCompare(b.playerId));
  const identities=new Map([...snapshot.players,...(data.signup.rosterVisible?data.signup.confirmed??[]:[]),...official.flatMap(m=>m.participants)].map(player=>[player.playerId,player]));
  const byPlayer=(id:string)=>identities.get(id);
  const officialPoints=roundoff?.officialBattles;
  const finalStandings=!['CANCELLED','POSTPONED'].includes(data.event.status)&&(roundoff?.standingsSettled??eventComplete)&&!!officialPoints&&mainComplete&&
    official.filter(current).every(match=>officialPoints.some(row=>row.matchId===match.matchId&&row.pointsState==='COMPLETE'));
  const decidedBattles=official.filter(match=>current(match)&&battleWinners(match).length>0);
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
  const phaseLabel=eventComplete?'Event completed':data.event.status==='CANCELLED'?'Event cancelled':data.event.status==='POSTPONED'?'Event postponed':data.event.status==='DRAFT'?'Event draft':data.event.status==='ACTIVE'?'Campaign underway':'The call to arms';
  const artwork=data.event.artworkUrl||(isLombardia(data.event)?'/artwork/event-lombardia.png':null);
  const warmupOpensAt=data.event.warmupOpensAt||(data.event.startsAt&&Number.isFinite(Date.parse(data.event.startsAt))?new Date(Date.parse(data.event.startsAt)-7*86400000).toISOString():null);
  const checkInClosed=!!data.event.checkInClosesAt&&Date.parse(data.event.checkInClosesAt)<=now;
  const present=data.viewer.attendanceStatus==='CHECKED_IN';
  const registered=data.viewer.signupState==='CONFIRMED';
  const waiting=data.viewer.signupState==='WAITING_LIST';
  const ready=event.canCheckIn(now);
  const registrationAhead=data.event.signupOpensAt&&Date.parse(data.event.signupOpensAt)>now;
  const me=eventPoints.find(row=>row.playerId===data.viewer.playerId);
  const formations=[...new Set(data.warmup?.formats?.map(row=>formatName(row.format)))].join(' / ');
  const chooseTab=(next:EventTab)=>{setTab(next);props.onSelectTab?.(next);if(next==='roundoff')props.roundoffState?.request?.();};
  const config=data.event.gameConfig;
  const victory=config&&[config.victory.conquest&&'Conquest',config.victory.wonder&&'Wonder',config.victory.relic&&'Relics',config.victory.customRuleCode].filter(Boolean).join(', ');
  const cards=(matches:MatchRecord[])=><div className="event-pairings">{matches.map(match=>{
    const winners=current(match)?battleWinners(match):[];
    const state=match.playOpensAt&&Date.parse(match.playOpensAt)>now&&match.status==='READY'?'Opens soon':battleStatus(match);
    const issues=admin?data.finalisation?.blockers.filter(b=>b.matchId===match.matchId):[];
    const note=admin?data.finalisation?.notices?.find(n=>n.matchId===match.matchId):null;
    const points=officialPoints?.find(row=>row.matchId===match.matchId)?.pointsState;
    const warm=isWarmupMatch(match);
    const sides=new Map<string|number,string[]>();
    for(const player of match.participants){
      const team=player.team??player.playerId;
      sides.set(team,[...(sides.get(team)??[]),player.steamName]);
    }
    return <button className={'event-pairing '+(match===next?'is-yours':'')} data-personal={mine(match)||undefined} key={match.matchId} onClick={()=>openMatch(match.matchId)}>
      <span className="event-battle-meta"><b>{match.mercenary?'Mercenary':warm?'Warmup':'Main Event'} · {formatName(match.format)}</b>{state}</span>
      <strong>{[...sides.values()].map(names=>names.join(' & ')).join(' vs ')}{match.aiOpponent&&' · AI '+match.aiOpponent.difficulty}</strong>
      {!!winners.length&&<span className="event-battle-winner">{winners.join(' & ')} won</span>}
      {match.processingState==='PENDING'&&<small>Result processing</small>}
      {match.processingState==='BLOCKED'&&<small>Processing blocked</small>}
      {points&&points!=='COMPLETE'&&<small>{points==='PLACEMENTS_PENDING'?'Placement points pending':'Points pending'}</small>}
      {issues?.map((issue,i)=><small key={i} className="event-alert">Closure blocked · {issue.message}</small>)}
      {note&&<small>{note.message}</small>}
      <span className="event-battle-link">{match===next?'Your next Battle':mine(match)?'Your Battle':'Open Battle'}<ArrowRight size={15}/></span>
    </button>;
  })}</div>;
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
      <div className="event-hero-facts">
        <span><Clock3 size={15}/><DateLabel value={data.event.startsAt}/></span>
        <span><Swords size={16}/>Main · {formatName(mains[0]?.format??data.event.competitionStyle)}</span>
        {hasWarmup&&<span><Shield size={15}/>Warmup{formations?' · '+formations:warmups.length?' · '+[...new Set(warmups.map(m=>formatName(m.format)))].join(' / '):''}</span>}
        {data.event.status!=='PUBLISHED'&&<span>{phaseLabel}</span>}
      </div>
      <div className="event-icons">
        <button className="event-campaign-trigger" aria-label="Campaign Briefing" title="Campaign Briefing" onClick={()=>setStoryOpen(true)} aria-haspopup="dialog"><ScrollText size={21}/></button>
        {admin&&<button ref={crown} aria-label="Emperor’s Council" title="Emperor’s Council" aria-haspopup="dialog" onClick={()=>setCouncil(true)}><Crown size={21}/>{!!data.finalisation?.blockers.length&&<b>{data.finalisation.blockers.length}</b>}</button>}
      </div>
      {roundoffPending&&warmups.filter(mine).length>1&&<DetailLoadState label="Counted warm-up note" error={props.roundoffState?.error} retry={props.roundoffState!.retry}/>}
      {countedWarmup&&<EventWarmupNote key={data.event.eventId+'/'+data.viewer.playerId} note={countedWarmup} event={data.event} matches={official} openMatch={openMatch}/>}
    </header>
    <nav className="event-details-tabs" role="tablist" aria-label="Event details">
      {tabs.map((item,i)=><button key={item.id} id={`${tabId}-${item.id}`} role="tab" aria-selected={tab===item.id} aria-controls={`${tabId}-panel`} tabIndex={tab===item.id?0:-1} onClick={()=>chooseTab(item.id)} onKeyDown={e=>tabKey(e,i)}>{item.id==='briefing'?<Shield size={18}/>:item.id==='battles'?<Swords size={18}/>:<Trophy size={18}/>}{item.label}</button>)}
    </nav>
    <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${tab}`} className="event-tab-panel">
    {!admin&&<EventLifecycle data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>}
    {admin&&council&&<RoundTableDialog council title="Emperor’s Council" onClose={()=>setCouncil(false)} returnFocus={restoreCrown}>
      {props.actionError&&<div className="alert" role="alert" ref={revealCouncilError}>{props.actionError}</div>}
      <EventLifecycle showClosure data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>
      {snapshot.viewer?.role==='ADMIN'&&!mains.length&&!inactive&&<MainPairingControls data={data} repository={repository} busy={busy} act={act} onUpdated={onUpdated}/>}
      {!preview&&data.viewer.role==='ADMIN'&&data.event.finalEventEconomy&&data.event.warmupEnabled!==false&&
        data.event.warmupClosesAt&&Date.parse(data.event.warmupClosesAt)<=now&&repository.warmupByeReviews&&repository.reviewWarmupBye&&
        <WarmupByeReviews key={data.event.eventId+'/'+repository.currentAuthUid?.()} eventId={data.event.eventId}
          repository={repository} playerName={id=>byPlayer(id)?.steamName??'Retainer'} onUpdated={onUpdated}/>}
    </RoundTableDialog>}
    {tab==='briefing'&&<section className="event-muster">
      <div className="event-section-heading"><h3>Banners raised · {data.signup.confirmedCount} / {data.event.maxParticipants??'—'}</h3>
        <span>{data.signup.rosterVisible&&checkedIn+' checked in'}{data.signup.waitingListCount>0&&` · ${data.signup.waitingListCount} waiting`}</span></div>
      <div className="muster-flags">
        {data.signup.rosterVisible&&(data.signup.confirmed??[]).map(player=>{
          const own=player.playerId===data.viewer.playerId;
          const checked=own?present:player.attendanceStatus==='CHECKED_IN';
          return <div key={player.playerId} data-state={checked?'present':own&&ready?'ready':'raised'}>
            <RoundTableBanner player={player}/><strong>{player.steamName}{own?' · You':''}</strong>
            <small>{checked?<><Check size={14}/>Checked in</>:own&&ready?<><Swords size={14}/>Draw Steel</>:'Raised'}</small>
          </div>;
        })}
        {(!data.signup.rosterVisible||!registered)&&<div data-state={registered?'raised':'lowered'}><Shield size={54}/><strong>You</strong><small>{waiting?'Waiting list':present?'Checked in':ready?'Draw Steel':registered?'Raised':'Not registered'}</small></div>}
      </div>
      {!data.signup.rosterVisible&&<p>The roster is hidden.</p>}
      <div className="event-player-orders">
        {!inactive&&ready?<button className="primary" disabled={actionDisabled} onClick={()=>void checkIn()}><Swords size={18}/>Draw Steel</button>:
          !inactive&&registered?<button className="primary" disabled>{present?'Your banner is present':checkInClosed?'Check-in has closed':data.event.checkInOpensAt&&Date.parse(data.event.checkInOpensAt)>now?<>Draw Steel · <DateLabel value={data.event.checkInOpensAt}/></>:'Banner raised'}</button>:
          !inactive&&waiting?<p>On the waiting list</p>:
          !inactive&&event.canRsvp(now)?<button className="primary" disabled={actionDisabled} onClick={()=>void respond('YES')}>{snapshot.enteredSeason?'Raise Banner':'Enter season first'}</button>:
          inactive?null:<p>{registrationAhead?<>Registration opens <DateLabel value={data.event.signupOpensAt}/></>:'Registration closed'}</p>}
        {!inactive&&event.canRsvp(now)&&<button className="text-button" disabled={actionDisabled||data.viewer.rsvp==='NO'} onClick={()=>void respond('NO')}>{data.viewer.rsvp==='YES'?'Withdraw':'Decline'}</button>}
      </div>
      {!inactive&&<p className="muster-deadline">{registered&&data.event.checkInClosesAt&&!present&&!checkInClosed?<>Draw Steel by <DateLabel value={data.event.checkInClosesAt}/></>:!registered&&event.canRsvp(now)&&data.event.signupDeadlineAt?<>Registration closes <DateLabel value={data.event.signupDeadlineAt}/></>:null}</p>}
      <details className="event-announced-settings"><summary>Announced game settings</summary><h4>Main Event</h4><GameSettingsSummary config={data.event.gameConfig}/>{hasWarmup&&<><h4>Warmups</h4>{data.warmup?.mode==='SEMI_OPEN'?data.warmup.formats?.map((row,index)=><section key={index}><h5>{row.label} · {formatName(row.format)}</h5><GameSettingsSummary config={row.gameConfig}/></section>):<GameSettingsSummary config={data.event.warmupGameConfig}/>}</>}</details>

    </section>}
    {tab==='battles'&&<div className="event-battle-board">
      <nav className="war-fields" aria-label="War Effort">
        {hasWarmup&&<button aria-pressed={field==='battles'} onClick={()=>chooseTab('battles')}>Warmup</button>}
        <button aria-pressed={field==='main'} onClick={()=>chooseTab('main')}>Main Event</button>
        <button aria-pressed={field==='scouts'} onClick={()=>chooseTab('scouts')}>Scouts’ Report</button>
      </nav>
      {field==='battles'&&<section aria-label="Warmup">
        <p className="event-window"><Clock3 size={15}/> <DateLabel value={warmupOpensAt}/> – <DateLabel value={data.event.warmupClosesAt}/></p>
        {challengeWarmups&&!preview&&<EventWarmupChallenges data={data} repository={repository} now={now} onUpdated={onUpdated} openMatch={openMatch}/>}
        {cards([...warmups].sort((a,b)=>Number(mine(b)&&current(b))-Number(mine(a)&&current(a))))}
        {!warmups.length&&!challengeWarmups&&<p>Pairings will appear here once they are announced.</p>}
      </section>}
      {field==='main'&&<section aria-label="Main Event">
        {next&&<article className="event-main-match is-yours">
          <h3>Your next Battle</h3>
          <span>{battleStatus(next)}{next.playOpensAt&&Date.parse(next.playOpensAt)>now&&<> · Opens <DateLabel value={next.playOpensAt}/></>}</span>
          <div className="battle-sides">{[...new Set(next.participants.map(p=>p.team??p.playerId))].map(team=>
            <div key={team}>{next.participants.filter(p=>(p.team??p.playerId)===team).map(p=>
              <div key={p.playerId}><RoundTableBanner player={p}/><strong>{p.steamName}{p.playerId===data.viewer.playerId?' · You':''}</strong></div>)}</div>)}</div>
          <p>{formatName(next.format)}{data.event.gameConfig&&' · '+(data.event.gameConfig.maps.pool.join(', ')||'Unrestricted')}{victory&&' · '+victory}{next.seriesRule&&' · Best of '+next.seriesRule.maxGames}</p>
          <button className="primary" onClick={()=>openMatch(next.matchId)}>Enter Field of Battle{next.draftRequired&&next.status==='READY'?' · Civilization draft':''}<ArrowRight size={16}/></button>
        </article>}
        {cards(mains.filter(m=>m!==next))}
        {!mains.length&&<p>Main Battle pairings follow Draw Steel.</p>}
      </section>}
      {field==='scouts'&&<section aria-label="Scouts’ Report">
        <div className="event-section-heading"><h3>Battles completed</h3>
          <span>{official.filter(m=>current(m)&&m.status==='COMPLETED').length} of {official.filter(current).length}</span></div>
        {admin&&data.finalisation?.blockers.filter(b=>!official.some(m=>m.matchId===b.matchId)).map((b,i)=><p className="event-alert" key={i}>{b.message}</p>)}
        {cards(official)}
        {!official.length&&<p>No Battles announced yet.</p>}
      </section>}
    </div>}
    {tab==='roundoff'&&<section className={'event-roundoff '+(roundoff?'is-released':'')}>
      <section className="victory">
        <h3>Event standings</h3>
        <p>{suspended?phaseLabel:finalStandings?'Final standings':'Provisional standings'}</p>
        <ol className="podium">{eventPoints.map(row=>{
          const player=byPlayer(row.playerId);
          const rank=1+eventPoints.findIndex(other=>Math.abs(total(other)-total(row))<1e-9);
          const own=row.playerId===data.viewer.playerId;
          return <li key={row.playerId} data-rank={rank} className={rank<=3?'medallist':'runner'}>
            {rank===1&&finalStandings&&<Crown size={24}/>}
            {player&&<RoundTableBanner player={player}/>}
            <div><b>#{rank}</b><strong>{player?.steamName??'Player'}{own?' · You':''}</strong>
              <span>{formatLeaguePoints(total(row))} pts</span>
              {own&&roundoff?.viewerTreasury&&<small>{roundoff.viewerTreasury.total} Gold</small>}
            </div>
          </li>;
        })}</ol>
        {leaders.length===1&&<h4 className="event-battle-winner">{leaders[0]} wins the Event</h4>}
        {leaders.length>1&&<h4 className="event-battle-winner">{leaders.join(' and ')} finish level on points</h4>}
        {mainComplete&&!finalStandings&&<p>Main results are in. Overall standings remain provisional until the Event is settled.</p>}
      </section>
      <section aria-labelledby={tabId+'-campaign'}>
        <div className="event-section-heading"><h3 id={tabId+'-campaign'}>The Season Campaign</h3></div>
        {me&&<div className="campaign-gain"><strong>{total(me)>0?'+':''}{formatLeaguePoints(total(me))}</strong> Your Season Points{!finalStandings?' · provisional':''}</div>}
        {roundoffPending&&props.roundoffState?<DetailLoadState label="The Imperial Verdict" error={props.roundoffState.error} retry={props.roundoffState.retry}/>:
          roundoff?<details><summary>Points breakdown</summary><div className="event-points-scroll"><table className="event-points"><caption>Points earned in this Event</caption>
            <thead><tr><th scope="col">Player</th><th scope="col">Warmup</th><th scope="col">Main</th><th scope="col">Placement</th><th scope="col">Emperor</th><th scope="col">Total</th></tr></thead>
            <tbody>{eventPoints.map(row=><tr key={row.playerId} className={row.playerId===data.viewer.playerId?'is-yours':''}>
              <th scope="row">{byPlayer(row.playerId)?.steamName??'Player'}</th><td>{formatLeaguePoints(row.warmup)}</td><td>{formatLeaguePoints(row.main)}</td><td>{formatLeaguePoints(row.placement)}</td><td>{formatLeaguePoints(row.emperor)}</td><td>{formatLeaguePoints(total(row))}</td>
            </tr>)}{!eventPoints.length&&<tr><td colSpan={6}>No points have settled yet.</td></tr>}</tbody>
          </table></div></details>:<p>{suspended?'The Imperial Verdict is unavailable.':'Points appear here as Battle results settle.'}</p>}
      </section>
      <details><summary>Battle results and Statistics</summary>
        {decidedBattles.length?<ul className="event-official-results" aria-label="Official Battle results">
          {decidedBattles.map(match=>{
            const points=officialPoints?.find(row=>row.matchId===match.matchId)?.pointsState;
            return <li key={match.matchId}><button className="text-button" onClick={()=>openMatch(match.matchId)}>{battleWinners(match).join(' & ')} won · {isMainEventMatch(match)?'Main Event':'Warmup'}</button>
              {points==='PENDING'&&<small>Points pending</small>}{points==='PLACEMENTS_PENDING'&&<small>Placement points pending</small>}</li>;
          })}
        </ul>:<p>No official Battle result is available yet.</p>}
        {roundoff?.reckoning&&<ReckoningStatistics battles={roundoff.reckoning} openBattle={openMatch}
          names={new Map(snapshot.players.map(player=>[player.playerId,player.steamName]))}/>}
      </details>
      {!preview&&(roundoff?.viewerTreasury?<EventTreasury treasury={roundoff.viewerTreasury} ready openMatch={openMatch}/>:
        <section className="event-treasury" aria-label="Your Event Treasury">
          <div className="event-section-heading"><h3>Treasury</h3></div>
          <p>{roundoff||suspended?'The Event Treasury is unavailable.':'The Event Treasury is pending.'}</p>
        </section>)}
      <EventRoundoffShowcase items={roundoff?.showcase} matches={official} players={snapshot.players} openMatch={openMatch}/>
    </section>}
    </div>
    {storyOpen&&<CampaignBriefing event={data.event} onClose={()=>setStoryOpen(false)}/>}
  </div>;
}

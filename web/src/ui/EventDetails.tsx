import {CommandCouncil} from './CommandCouncil';
import {ReckoningStatistics} from './ReckoningStatistics';
import {BattleOverlay} from './BattleOverlay';
import {formatLeaguePoints,mainVictoryPoints,seasonPointsFor} from '../domain/seasonPoints';
import {EventRules,Formation,victoryName} from './EventField';
import {MainPairingControls} from './EmperorControls';
import {EventLifecycle} from './EventLifecycle';
import {EventWarmupChallenges} from './EventWarmupChallenges';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,ScrollText,Check,Clock3,Crown,Eye,Lock,Shield,Swords,Trophy} from 'lucide-react';
import {useOwnPoints} from './ownPoints';
import {LeagueEvent,LeagueService,formatName,eventBanner,isMainEventMatch,isWarmupMatch,officialWinners,type EventDetail,type MatchRecord} from '../domain/league';
import {ImperialVerdict,total,type VerdictIllustration} from './ImperialVerdict';
import {eventDesignPreview,type EventDesignState} from '../data/eventDesignPreview';
import {RoundTableBanner,RoundTableDialog} from './RoundTableSeats';
import type {EventTab} from './detailNavigation';
import './EventJourney.css';
import './Procession.css';
import {DateLabel} from './Primitives';
import {WithdrawDialog,answered,deeds} from './EventAnswer';
import {PublishDialog} from './EventSummary';
import {nextStep} from '../domain/nextStep';
import {NextStrip} from './NextStrip';
import {eventStanding} from '../domain/eventStanding';
import {publishedEventTime,publishedEventWindow,publishedGameRules} from '../domain/eventPlaque';
import {battleState} from '../domain/battleRegister';
import {awaitsPlay} from '../domain/recordingState';
import {EventWarmupNote} from './EventWarmupNote';
import {WarmupByeReviews} from './WarmupByeReviews';
import {CampaignBriefing} from './CampaignBriefing';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {DetailLoadState,type DetailSectionState} from './DetailSection';
import type {ViewProps} from './App';

type TabState='upcoming'|'available'|'active'|'complete'|'locked';
type Phase='registration'|'warmup'|'checkin'|'underway'|'concluded';
const phaseOrder:Phase[]=['registration','warmup','checkin','underway','concluded'];
const tabPhases:Record<EventTab,Phase[]>={briefing:['registration'],battles:['warmup'],main:['checkin','underway'],scouts:[],roundoff:['concluded']};
const tabLabels:Record<EventTab,string>={briefing:'Call to Arms',battles:'Warmup',main:'Main Battle',scouts:'Command Post',roundoff:'Imperial Verdict'};
/** The Imperial Verdict is sealed until the Event officially starts (or completes). */
export function verdictIsSealed(event:Pick<EventDetail['event'],'status'|'startsAt'>,now=Date.now()){
  const start=event.startsAt&&Number.isFinite(Date.parse(event.startsAt))?Date.parse(event.startsAt):Infinity;
  return event.status!=='COMPLETED'&&start>now;
}
export function hasAvailableRoundoff(data:EventDetail){
  const revision=data.roundoff?.revision;
  const expected=data.event.resultsRelease?.revision;
  return typeof revision==='number'&&Number.isInteger(revision)&&revision>0&&(expected==null||expected===revision);
}
function battleWinners(match:MatchRecord){
  const ids=officialWinners(match)??[];
  return match.participants.filter(player=>ids.includes(player.playerId)).map(player=>player.steamName);
}
function AnnouncedPoints({match}:{match:EventDetail['matches'][number]}) {
  const points=seasonPointsFor(match.scoringRules),shared=match.format==='FFA'&&match.scoringRules?.diplomacyEnabled;
  if(!points||match.status==='COMPLETED')return null;
  return <small>{points.mainEvent.participation} participation points · {mainVictoryPoints(points,match.format,match.scoringRules?.diplomacyEnabled)}{shared?' victory points shared':' for victory'}</small>;
}
export function EventDetails(props:ViewProps&{authUid?:string|null;data:EventDetail;/** The Emperor came to act on this Event. */ controls?:boolean;adminReceipt?:{message?:string;pairing?:boolean};onAdminReceipt?:(message?:string,pairing?:boolean)=>void;actionError?:string;verdictIllustration?:VerdictIllustration;onUpdated:()=>void;roundoffState?:DetailSectionState&{checking?:boolean;retryStanding?:()=>void};selectedTab?:EventTab;onSelectTab?:(tab:EventTab)=>void}){
  const {snapshot,repository,busy,act,enter,onUpdated,openMatch,preview}=props;
  const initialTab=props.data.event.status==='COMPLETED'?'roundoff':'briefing';
  const [localTab,setTab]=useState<EventTab>(initialTab),[designState,setDesignState]=useState<EventDesignState>('current');
  const choice=props.selectedTab??localTab;
  const tab:EventTab=choice==='battles'&&props.data.event.warmupEnabled===false?'main':choice;
  const tabId=useId();
  const [council,setCouncil]=useState(!!props.adminReceipt?.message||!!props.controls&&props.data.event.status!=='DRAFT'),[editing,setEditing]=useState(false),[publishing,setPublishing]=useState(false);
  const crown=useRef<HTMLButtonElement>(null);
  const revealCouncilError=useCallback((node:HTMLDivElement|null)=>{node?.scrollIntoView?.({block:'nearest'});},[]);
  const reviewLink=useRef<HTMLButtonElement>(null);
  const restoreCrown=useCallback(()=>(crown.current??reviewLink.current)?.focus(),[]);
  const seenLetters=useRef(new Set<string>());
  const [eliminations,showEliminations]=useState(false);
  const [storyOpen,setStoryOpen]=useState(false),[leaving,setLeaving]=useState(false);
  const answer=useRef<HTMLDivElement>(null);
  const shownEvent=useRef(props.data.event.eventId);
  useEffect(()=>{if(shownEvent.current===props.data.event.eventId)return;shownEvent.current=props.data.event.eventId;setTab(initialTab);setDesignState('current');setStoryOpen(false);setCouncil(false);setLeaving(false);setEditing(false);setPublishing(false);},[props.data.event.eventId]);
  const data=preview?eventDesignPreview(props.data,snapshot,designState):props.data;
  const now=useScheduleClock([data.event.signupOpensAt,data.event.checkInOpensAt,data.event.checkInClosesAt,data.event.signupDeadlineAt,data.event.warmupOpensAt,data.event.warmupClosesAt,data.event.startsAt]);
  const event=new LeagueEvent({...data.event,viewer:data.viewer});
  // The first part of the Event never waits for its recordings: the league's own list tells them until the second part does.
  const listed=new Map(snapshot.matches?.map(match=>[match.matchId,match.recordings]));
  const official=data.matches.filter(match=>match.status!=='PROPOSED').map(match=>{
    const recordings=data.roundoff?.recordings?data.roundoff.recordings[match.matchId]:listed.get(match.matchId);
    return recordings===undefined?match:{...match,recordings};
  });
  const ownPoints=useOwnPoints(repository,preview?[]:data.matches,data.viewer.playerId);
  const hasWarmup=data.event.warmupEnabled!==false;
  const warmups=hasWarmup?official.filter(isWarmupMatch):[],mains=official.filter(isMainEventMatch);
  const challengeWarmups=!!data.warmup?.mode;
  const current=(m:MatchRecord)=>!['CANCELLED','VOID','SUPERSEDED','PROPOSED'].includes(m.status)&&!m.replacementMatchId;
  const mine=(match:MatchRecord)=>match.participants.some(p=>p.playerId===data.viewer.playerId);
  const priorities=['ACTIVE','READY','SCHEDULED'];
  const next=mains.filter(m=>mine(m)&&current(m)&&priorities.includes(m.status))
    .sort((a,b)=>priorities.indexOf(a.status)-priorities.indexOf(b.status)||(Date.parse(a.playOpensAt??'')||0)-(Date.parse(b.playOpensAt??'')||0))[0];
  const admin=!preview&&data.viewer.role==='ADMIN';
  const checkedIn=(data.signup.confirmed??[]).filter(p=>p.attendanceStatus==='CHECKED_IN').length;
  const available=hasAvailableRoundoff(data);
  // An answer from before the start holds no Verdict. Once it opens, the Verdict is read again.
  const roundoffPending=!preview&&!!props.roundoffState&&(props.roundoffState.status!=='ready'||!!data.roundoff?.sealed&&!verdictIsSealed(data.event,now));
  const roundoff=available&&!roundoffPending?data.roundoff:undefined;
  const countedWarmup=roundoff?.viewerWarmupSelection?.playerId===data.viewer.playerId?roundoff.viewerWarmupSelection:null;
  const eventComplete=data.event.status==='COMPLETED';
  const mainComplete=roundoff?.mainSettled??(mains.some(match=>battleWinners(match).length>0)&&
    mains.every(match=>!current(match)||battleWinners(match).length>0));
  const eventPoints=[...(roundoff?.points??[])].sort((a,b)=>total(b)-total(a)||a.playerId.localeCompare(b.playerId));
  const identities=new Map([...snapshot.players,...(data.signup.rosterVisible?data.signup.confirmed??[]:[]),...official.flatMap(m=>m.participants)].map(player=>[player.playerId,player]));
  const byPlayer=(id:string)=>identities.get(id);
  const officialPoints=roundoff?.officialBattles;
  const finalStandings=!['CANCELLED','POSTPONED'].includes(data.event.status)&&(roundoff?.standingsSettled??eventComplete)&&!!officialPoints&&mainComplete&&
    official.filter(current).every(match=>officialPoints.some(row=>row.matchId===match.matchId&&row.pointsState==='COMPLETE'));
  const decidedBattles=official.filter(match=>current(match)&&(battleWinners(match).length>0||['COMPLETED','DISPUTED','AWAITING_CONFIRMATION'].includes(match.status)));
  const leaders=finalStandings&&eventPoints.length?eventPoints.filter(row=>Math.abs(total(row)-total(eventPoints[0]))<1e-9)
    .map(row=>byPlayer(row.playerId)?.steamName).filter((name):name is string=>!!name):[];
  const suspended=data.event.status==='CANCELLED'||data.event.status==='POSTPONED';
  const inactive=['COMPLETED','CANCELLED','POSTPONED'].includes(data.event.status);
  const previewing=preview&&designState!=='current';
  const actionDisabled=busy||previewing;
  const respond=async(value:'YES'|'NO')=>{
    if(snapshot.membership!=='ACTIVE'||value==='YES'&&!snapshot.enteredSeason){enter();return;}
    const fresh={...snapshot,events:[...snapshot.events.filter(e=>e.eventId!==event.id),{...data.event,viewer:data.viewer}]};
    if(await act(()=>new LeagueService(repository).rsvp(fresh,event.id,value),answered(data.event.title,value,place.leave==='WITHDRAW'))){
      onUpdated();
      // The proof of the answer stands in the strip, on every tab. Nobody is led away from where they are.
      answer.current?.focus();
    }
    setLeaving(false);
  };
  const checkIn=async()=>{if(await act(()=>repository.checkIn(event.id),'You are checked in.')){onUpdated();answer.current?.focus();}};
  const phaseLabel=eventComplete?'Event completed':data.event.status==='CANCELLED'?'Event cancelled':data.event.status==='POSTPONED'?'Event postponed':data.event.status==='DRAFT'?'Event draft':data.event.status==='ACTIVE'?'Campaign underway':'The call to arms';
  const artwork=eventBanner(data.event);
  const warmupOpensAt=data.event.warmupOpensAt||(data.event.startsAt&&Number.isFinite(Date.parse(data.event.startsAt))?new Date(Date.parse(data.event.startsAt)-7*86400000).toISOString():null);
  const checkInClosed=!!data.event.checkInClosesAt&&Date.parse(data.event.checkInClosesAt)<=now;
  const present=data.viewer.attendanceStatus==='CHECKED_IN';
  const registered=data.viewer.signupState==='CONFIRMED';
  const place=eventStanding(event.record,now);
  const waiting=data.viewer.signupState==='WAITING_LIST';
  const ready=event.canCheckIn(now);
  const registrationAhead=data.event.signupOpensAt&&Date.parse(data.event.signupOpensAt)>now;
  const formations=[...new Set(data.warmup?.formats?.map(row=>formatName(row.format)))].join(' / ');
  const mainFormat=formatName(mains[0]?.format??data.event.competitionStyle),warmFormat=hasWarmup?formations||[...new Set(warmups.map(m=>formatName(m.format)))].join(' / '):'';
  // Presentation of the existing schedule and Battle states only; participation
  // authority stays with canRsvp/canCheckIn and the server actions.
  const at=(value:string|null|undefined)=>value&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
  const started=!verdictIsSealed(data.event,now);
  const open=!suspended&&['PUBLISHED','ACTIVE'].includes(data.event.status);
  const phase:Phase|null=eventComplete?'concluded':!open?null:started||mains.some(current)?'underway':
    (at(data.event.checkInOpensAt)??Infinity)<=now&&!checkInClosed?'checkin':
    hasWarmup&&(at(warmupOpensAt)??Infinity)<=now&&(at(data.event.warmupClosesAt)??Infinity)>now?'warmup':'registration';
  const verdictSealed=!started;
  const tabs:EventTab[]=hasWarmup?['briefing','battles','main','scouts','roundoff']:['briefing','main','scouts','roundoff'];
  const outstanding=warmups.some(m=>current(m)&&mine(m)&&m.status!=='COMPLETED'&&awaitsPlay(m));
  const letter=!inactive&&data.warmup?.challenges.some(c=>c.status==='PENDING'&&
    c.challengerPlayerId!==data.viewer.playerId&&
    (c.guestPlayerId===data.viewer.playerId||c.participantIds?.includes(data.viewer.playerId))&&
    (at(c.deadlineAt??data.event.warmupClosesAt)??Infinity)>now);
  const attention=(id:EventTab)=>id==='briefing'?ready&&!inactive:id==='battles'?letter||outstanding:id==='main'?!!next:false;
  const tabState=(id:EventTab):TabState=>{
    if(id==='roundoff'&&verdictSealed)return 'locked';
    if(phase&&tabPhases[id].includes(phase))return 'active';
    if(id==='battles'&&(outstanding||letter))return 'available';
    if(id==='scouts')return official.length?'available':'upcoming';
    if(id==='roundoff')return 'available';
    const reached=phase?phaseOrder.indexOf(phase):-1;
    return tabPhases[id].every(p=>phaseOrder.indexOf(p)<reached)?'complete':id==='briefing'?'available':'upcoming';
  };
  // One mark, one meaning: a check is a finished step of the viewer's own, a padlock a tab that is not open yet.
  const mark=(id:EventTab)=>tabState(id)==='locked'?'locked':
    id==='briefing'&&registered||id==='battles'&&warmups.some(match=>mine(match)&&!!officialWinners(match))||id==='main'&&mains.some(match=>mine(match)&&!!officialWinners(match))?'complete':'none';
  const lockedBecause=data.event.startsAt?`Opens when the Event starts, ${publishedEventTime(data.event.startsAt,data.event.timezone)}.`:'Opens when the Event starts.';
  const chooseTab=(next:EventTab)=>{setTab(next);props.onSelectTab?.(next);};
  // Unsealing while the Verdict tab is open requests it then, never earlier.
  const requestRoundoff=props.roundoffState?.request;
  useEffect(()=>{if(tab==='roundoff'&&!verdictSealed)requestRoundoff?.();},[tab,verdictSealed]);// eslint-disable-line react-hooks/exhaustive-deps
  const step=eventComplete?undefined:nextStep({event:event.record,battles:official,viewerId:data.viewer.playerId,warmup:data.warmup,points:ownPoints},now);
  const proposed=!preview&&!inactive&&!mains.length&&snapshot.emperor?.playerId===data.viewer.playerId&&
    snapshot.viewer?.playerId===data.viewer.playerId&&data.pairingPlan?.status==='PROPOSED'&&!!data.pairingPlan.reviewRevision;
  const adminUpdated=(message?:string,pairing=true)=>{
    props.onAdminReceipt?.(message,pairing);
    setCouncil(!!message);
    onUpdated();
  };
  const takeStep=(act:NonNullable<NonNullable<typeof step>['act']>)=>{
    if(act.kind==='REGISTER')void respond('YES');
    else if(act.kind==='CHECK_IN')void checkIn();
    else if(act.kind==='BATTLE')openMatch(act.matchId!);
    else chooseTab(act.kind==='WARMUP'?'battles':'roundoff');
  };
  // The strip carries the button of its Battle; the Battle's own place does not repeat it.
  const inStrip=(match:MatchRecord)=>step?.act?.matchId===match.matchId;
  const config=data.event.gameConfig;
  const victory=victoryName(config);
  const ladder=data.event.seasonId&&snapshot.season?.seasonId===data.event.seasonId?snapshot.standings:[];
  const comparison=(match:MatchRecord)=>{
    const rows=ladder.filter(row=>match.participants.some(p=>p.playerId===row.playerId)&&row.leaguePoints!=null&&row.rank!=null);
    if(rows.length!==2||match.participants.length!==2)return null;
    return <p className="stakes">{rows.map(row=>'#'+row.rank+' '+row.steamName+' · '+formatLeaguePoints(row.leaguePoints!)+' pts').join('   /   ')} · {formatLeaguePoints(Math.abs(rows[0].leaguePoints!-rows[1].leaguePoints!))} apart</p>;
  };
  /** The rules a Warmup was agreed under. Where formats were offered, only the letter knows which one it is. */
  const agreedRules=(match:MatchRecord)=>data.warmup?.challenges.find(letter=>letter.matchId===match.matchId)?.option?.gameConfig??(data.warmup?.mode==='SEMI_OPEN'?null:data.event.warmupGameConfig);
  const cards=(matches:MatchRecord[],bouts=false)=><div className={'event-pairings'+(bouts?' bouts':'')}>{matches.map(match=>{
    const winners=current(match)?battleWinners(match):[];
    const {state:phaseOf,label:state,detail}=battleState(match,now),rules=bouts?agreedRules(match):null;
    const action=match.status==='COMPLETED'?'View result':match.status==='DISPUTED'?'Review dispute':
      match.status==='AWAITING_CONFIRMATION'?'Review result':phaseOf==='opens'?'View schedule':phaseOf==='review'||phaseOf==='reading'?'View the recording':phaseOf==='failed'?'Send the recording again':'Field of Battle';
    const note=admin?data.finalisation?.notices?.find(n=>n.matchId===match.matchId):null;
    const points=officialPoints?.find(row=>row.matchId===match.matchId)?.pointsState;
    const warm=isWarmupMatch(match);
    const sides=new Map<string|number,string[]>();
    for(const player of match.participants){
      const team=player.team??player.playerId;
      sides.set(team,[...(sides.get(team)??[]),player.steamName]);
    }
    const audit=tab==='scouts'&&!!winners.length;
    return <div className="dispatch" key={match.matchId}><button className={'event-pairing '+(match===next?'is-yours':'')} data-personal={mine(match)||undefined} key={match.matchId} onClick={()=>audit?openMatch(match.matchId,true):openMatch(match.matchId)}>
      <span className="event-battle-meta"><b>{match.mercenary?'Mercenary':warm?'Warmup':'Main Battle'} · {formatName(match.format)}</b>{state}</span>
      {!bouts&&<span className="dispatch-flags">{match.participants.map(p=><RoundTableBanner key={p.playerId} player={p}/>)}</span>}
      {bouts?<Formation event={data.event} viewer={data.viewer.playerId} match={match} compact/>:<strong>{[...sides.values()].map(names=>names.join(' & ')).join(' vs ')}{match.aiOpponent&&' · AI '+match.aiOpponent.difficulty}</strong>}
      {!!winners.length&&<span className="event-battle-winner">{winners.join(' & ')} won{ownPoints(match)&&' · '+ownPoints(match)}</span>}
      {match.processingState==='PENDING'&&<small>Result processing</small>}
      {detail&&<small>{detail}</small>}
      {rules&&['ready','opens'].includes(phaseOf)&&<small>{publishedGameRules(rules)}</small>}
      {bouts&&['ready','opens'].includes(phaseOf)&&<small>{publishedEventWindow(match.playOpensAt??warmupOpensAt,match.playClosesAt??data.event.warmupClosesAt,data.event.timezone)}{phaseOf==='ready'&&' · send the recording after play'}</small>}
      {match.processingState==='BLOCKED'&&<small>Processing blocked</small>}
      {points&&points!=='COMPLETE'&&<small>{points==='PLACEMENTS_PENDING'?'Placement points pending':'Points pending'}</small>}
      {note&&<small>{note.message}</small>}
      <span className="event-battle-link">{mine(match)?'Your Battle · ':''}{audit?'War Audit':action}<ArrowRight size={15}/></span>
    </button>
    {!audit&&!!winners.length&&<button className="text-button" onClick={()=>openMatch(match.matchId,true)}>War Audit</button>}</div>;
  })}</div>;
  // The viewer's own settled Warmup stands once, close to the table. Everyone else's stays in the list below it.
  const played=warmups.filter(current).sort((a,b)=>Number(mine(b))-Number(mine(a))),ownResults=played.filter(match=>mine(match)&&battleWinners(match).length>0),bouts=played.filter(match=>!ownResults.includes(match));
  // The number counts what stands between the Event and its closing, not work that is due now.
  const unsettled=data.finalisation?.blockers.length??0,councilNote='Event administration'+(unsettled?` · ${unsettled} still open before the Event can be closed`:'');
  const tabKey=(e:React.KeyboardEvent<HTMLButtonElement>,index:number)=>{
    let next=index;
    if(e.key==='ArrowRight')next=(index+1)%tabs.length;
    else if(e.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;
    else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;
    e.preventDefault();chooseTab(tabs[next]);document.getElementById(`${tabId}-${tabs[next]}`)?.focus();
  };
  return <div className="event-details">
    {preview&&<div className="event-design-controls"><span>Illustrative Event states</span><label>Preview state<select value={designState} onChange={e=>{const state=e.target.value as EventDesignState;setDesignState(state);(repository as typeof repository&{setEventDesignState?:(id:string,state:EventDesignState)=>void}).setEventDesignState?.(data.event.eventId,state);chooseTab('briefing');}}><option value="current">Current preview data</option><option value="pairings">Warm-up pairings</option><option value="main">Main Battle ready</option><option value="preparing">Record being prepared</option><option value="released">Available verdict</option><option value="counted">Counted extra warm-up</option></select></label></div>}
    <header className={'event-briefing-hero '+(artwork?'with-artwork ':'')+(countedWarmup?'has-warmup-note':'')} style={artwork?{backgroundImage:`linear-gradient(90deg,rgba(22,14,10,.97),rgba(22,14,10,.76) 70%,rgba(22,14,10,.65)),url(${JSON.stringify(artwork)})`}:undefined}>
      <div className="event-hero-facts">
        <span><Clock3 size={15}/><DateLabel value={data.event.startsAt}/></span>
        <span><Swords size={16}/>{warmFormat&&warmFormat!==mainFormat&&'Main · '}{mainFormat}</span>
        {warmFormat&&warmFormat!==mainFormat&&<span><Shield size={15}/>Warmup · {warmFormat}</span>}
        {data.event.status!=='PUBLISHED'&&!(admin&&data.event.status==='DRAFT')&&<span>{phaseLabel}</span>}
      </div>
      <div className="event-icons">
        <button className="event-campaign-trigger" aria-label="Campaign Briefing" title="Campaign Briefing" onClick={()=>setStoryOpen(true)} aria-haspopup="dialog"><ScrollText size={21}/></button>
        {admin&&<button ref={crown} aria-label="Event administration" title={councilNote} aria-description={councilNote} aria-haspopup="dialog" onClick={()=>setCouncil(true)}><Crown size={21}/>{!!data.finalisation?.blockers.length&&<b>{data.finalisation.blockers.length}</b>}{!data.finalisation?.blockers.length&&!!data.finalisation?.notices?.length&&<i aria-label="Information">i</i>}</button>}
      </div>
      {roundoffPending&&warmups.filter(mine).length>1&&<DetailLoadState label="Counted warm-up note" error={props.roundoffState?.error} retry={props.roundoffState!.retry}/>}
      {countedWarmup&&<EventWarmupNote key={data.event.eventId+'/'+data.viewer.playerId} note={countedWarmup} event={data.event} matches={official} openMatch={openMatch}/>}
    </header>
    {admin&&data.event.status==='DRAFT'&&<div className="event-draft-notice" role="note"><p><strong>Unpublished draft.</strong> Players can register once you publish.</p>
      <button className="primary" disabled={busy||!repository.publishEvent} onClick={()=>setPublishing(true)}>Publish</button><button className="text-button" onClick={()=>{setEditing(true);setCouncil(true);}}>Edit</button></div>}
    {publishing&&admin&&data.event.status==='DRAFT'&&<PublishDialog eventId={data.event.eventId} title={data.event.title} season={snapshot.season?.name} repository={repository} act={act} busy={busy} onClose={()=>setPublishing(false)} onPublished={()=>{setPublishing(false);onUpdated();}}/>}
    <div className="event-bar"><nav className="event-details-tabs" role="tablist" aria-label="Event details">
      {tabs.map((id,i)=>{const state=tabState(id);return <button key={id} id={`${tabId}-${id}`} role="tab" data-phase={state} data-unlocked={id==='roundoff'&&!verdictSealed||undefined} data-mark={mark(id)} data-attention={attention(id)||undefined} data-plain={{scouts:'Progress and Council',roundoff:'Results',briefing:'Registration',battles:undefined,main:undefined}[id]} aria-selected={tab===id} aria-controls={`${tabId}-panel`} aria-describedby={`${tabId}-${id}-phase`} data-reason={state==='locked'?lockedBecause:undefined} tabIndex={tab===id?0:-1} onClick={()=>chooseTab(id)} onKeyDown={e=>tabKey(e,i)}>
        {id==='briefing'?<Shield size={18}/>:id==='battles'?<ScrollText size={18}/>:id==='main'?<Swords size={18}/>:id==='scouts'?<Eye size={18}/>:state==='locked'?<Lock size={18}/>:<Trophy size={18}/>}
        <span className="event-tab-label">{tabLabels[id]}</span>{mark(id)==='complete'&&<Check className="event-tab-done" size={15} aria-hidden="true"/>}</button>;})}
    </nav>
    {step&&<NextStrip step={step} now={now} timezone={data.event.timezone} busy={actionDisabled} ref={answer} run={takeStep}
      quiet={step.act?.kind==='WARMUP'&&tab==='battles'||step.act?.kind==='VERDICT'&&tab==='roundoff'}
      label={step.state==='paired'&&mains.some(match=>match.matchId===step.act?.matchId)?'Enter Field of Battle':step.act?.kind==='REGISTER'&&!snapshot.enteredSeason?'Enter season first':undefined}/>}
      {proposed&&<div className="draw-link"><button ref={reviewLink} type="button" onClick={()=>setCouncil(true)}>Review draw</button></div>}</div>
    {tabs.map(id=><span key={id} id={`${tabId}-${id}-phase`} hidden>{[mark(id)==='complete'&&'Your part is done.',mark(id)==='locked'&&'Locked. '+lockedBecause,tabState(id)==='active'&&'This is the current phase.',attention(id)&&'Something here waits for you.'].filter(Boolean).join(' ')}</span>)}
    <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${tab}`} className="event-tab-panel">
    {!admin&&<EventLifecycle data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>}
    {(admin||proposed)&&council&&<RoundTableDialog council title={admin?'Event administration':'Emperor · Review draw'} onClose={()=>{props.onAdminReceipt?.();setCouncil(false);setEditing(false);}} returnFocus={restoreCrown}>
      {props.actionError&&<div className="alert" role="alert" ref={revealCouncilError}>{props.actionError}</div>}
      {props.adminReceipt?.message&&!props.adminReceipt.pairing&&<p role="status" className="admin-success">{props.adminReceipt.message}</p>}
      {admin&&<EventLifecycle onSaved={message=>adminUpdated(message,false)} key={JSON.stringify([event.id,data.viewer.playerId,props.authUid,editing])} showClosure editing={editing} data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>}
      {(proposed||admin&&snapshot.viewer?.role==='ADMIN')&&!mains.length&&!inactive&&<MainPairingControls key={JSON.stringify([event.id,data.viewer.playerId,props.authUid,data.viewer.role])} data={proposed?data:{...data,pairingPlan:null}} repository={repository} busy={busy} act={act} receipt={props.adminReceipt?.pairing?props.adminReceipt.message:undefined} onUpdated={adminUpdated} now={now} onReschedule={()=>setEditing(true)}/>}
      {!preview&&data.viewer.role==='ADMIN'&&data.event.finalEventEconomy&&data.event.warmupEnabled!==false&&
        data.event.warmupClosesAt&&Date.parse(data.event.warmupClosesAt)<=now&&repository.warmupByeReviews&&repository.reviewWarmupBye&&
        <WarmupByeReviews key={data.event.eventId+'/'+repository.currentAuthUid?.()} eventId={data.event.eventId}
          repository={repository} playerName={id=>byPlayer(id)?.steamName??'Retainer'} onUpdated={onUpdated}/>}
    </RoundTableDialog>}
    {tab==='briefing'&&<section className="event-muster">
      <div className="event-section-heading"><h3>{data.signup.confirmedCount}{data.event.maxParticipants!=null&&` / ${data.event.maxParticipants}`} registered</h3>
        <span>{data.signup.rosterVisible&&checkedIn>0&&checkedIn+' checked in'}{data.signup.waitingListCount>0&&` · ${data.signup.waitingListCount} waiting`}</span></div>
      <div className="muster-flags">
        {data.signup.rosterVisible&&(data.signup.confirmed??[]).map(player=>{
          const own=player.playerId===data.viewer.playerId;
          const checked=own?present:player.attendanceStatus==='CHECKED_IN';
          return <div key={player.playerId} data-state={checked?'present':own&&ready?'ready':'raised'}>
            <RoundTableBanner player={player}/><strong>{player.steamName}{own?' · You':''}</strong>
            {checked&&<small><Check size={14}/>Checked in</small>}
          </div>;
        })}
        {(!data.signup.rosterVisible||!registered)&&<div data-state={registered?'raised':'lowered'}><Shield size={54}/><strong>You</strong><small>{waiting?'Waiting list':present?'Checked in':registered?'Registered':'Not registered'}</small></div>}
      </div>
      {!data.signup.rosterVisible&&<p>The roster is hidden.</p>}
      <div className="event-player-orders" data-state={place.state}>
        {place.leave&&<button className="text-button" disabled={actionDisabled} onClick={()=>place.leave==='DECLINE'?void respond('NO'):setLeaving(true)}>{place.leave==='DECLINE'?'Decline':'Withdraw'}</button>}
      </div>
      {leaving&&place.leave==='WITHDRAW'&&<WithdrawDialog event={data.event} warmups={warmups.filter(match=>mine(match)&&current(match))} checkedIn={present} viewerId={data.viewer.playerId} busy={actionDisabled} onClose={()=>setLeaving(false)} onWithdraw={()=>void respond('NO')}/>}
      <EventRules data={data}/>
    </section>}
    {(tab==='battles'||tab==='main'||tab==='scouts')&&<div className="event-battle-board">
      {tab==='battles'&&<section aria-label="Warmup">
        {(!challengeWarmups||preview)&&<p className="event-window"><Clock3 size={15}/> {publishedEventWindow(warmupOpensAt,data.event.warmupClosesAt,data.event.timezone)}</p>}
        {challengeWarmups&&!preview&&<EventWarmupChallenges seenLetters={seenLetters.current} data={{...data,matches:official}} repository={repository} now={now} onUpdated={onUpdated} openMatch={openMatch}/>}
        {ownResults.map(match=><p className="own-result" key={match.matchId}><span>{match.mercenary?'Mercenary Match':'Your Warmup'}</span><strong>{battleWinners(match).join(' & ')} won{ownPoints(match)&&' · '+ownPoints(match)}</strong>
          <span><button type="button" className="text-button" onClick={()=>openMatch(match.matchId)}>View result</button><button type="button" className="text-button" onClick={()=>openMatch(match.matchId,true)}>War Audit</button></span></p>)}
        {bouts.length>0&&<><h3 className="bouts-heading">{ownResults.length?'Other Warmup Bouts':'Signed Warmup Bouts'}</h3>{cards(bouts,true)}</>}
        {!bouts.length&&!ownResults.length&&<p>No signed bouts yet.</p>}
      </section>}
      {tab==='main'&&<section aria-label="Main Battle">
        {!mains.some(current)&&!inactive&&<article className="event-main-match awaiting">
          <h3>{proposed?'Draw ready for review':step?.state==='waiting'&&step.done?'Main Battle':'Awaiting formation'}</h3>
          <Formation event={data.event} viewer={data.viewer.playerId}/>
          <p>{formatName(data.event.competitionStyle)}{data.event.competitionStyle==='FFA'&&data.event.maxParticipants?' · Up to '+data.event.maxParticipants+' players':''}{config&&' · '+(config.maps.pool.join(', ')||'Unrestricted')}{victory&&' · '+victory}</p>
          {!proposed&&!step?.done&&<small>The pairings are made after the check-in.</small>}
        </article>}
        {mains.filter(current).sort((a,b)=>Number(b===next)-Number(a===next)||Number(mine(b))-Number(mine(a))).map(match=>
          <article key={match.matchId} className={'event-main-match'+(match===next?' is-yours':'')}>
            <h3>{match===next?'Your next Battle':mine(match)?'Your Battle':'Main Battle'}</h3>
            <span>{battleState(match,now).label}{battleState(match,now).detail&&<> · {battleState(match,now).detail}</>}{battleState(match,now).state==='opens'&&match.playOpensAt&&Date.parse(match.playOpensAt)>now&&<> · Opens <DateLabel value={match.playOpensAt}/></>}</span>
            <Formation event={data.event} viewer={data.viewer.playerId} match={match} evidence={roundoff?.reckoning}/>
            {!!battleWinners(match).length&&<strong className="event-battle-winner">{battleWinners(match).join(' & ')} won{ownPoints(match)&&' · '+ownPoints(match)}</strong>}
            <p>{formatName(match.format)}{config&&' · '+(config.maps.pool.join(', ')||'Unrestricted')}{victory&&' · '+victory}{match.seriesRule&&' · Best of '+match.seriesRule.maxGames}</p>
            {comparison(match)}
            {match.processingState==='PENDING'&&<p>Result processing</p>}{match.processingState==='BLOCKED'&&<p>Processing blocked</p>}
            <AnnouncedPoints match={match}/>
            <div className="encounter-actions">
            {!inStrip(match)&&<button className="text-button" onClick={()=>openMatch(match.matchId)}>{match.status==='COMPLETED'?'View result':match.status==='DISPUTED'?'Review dispute':match.status==='AWAITING_CONFIRMATION'?'Review result':'Enter Field of Battle'}{match.draftRequired&&match.status==='READY'?' · Civilization draft':''}<ArrowRight size={16}/></button>}
            {!!battleWinners(match).length&&<button className="text-button" onClick={()=>openMatch(match.matchId,true)}>War Audit</button>}
            </div>
          </article>)}
        {cards(mains.filter(m=>!current(m)))}
        {inactive&&!mains.length&&<p>{data.event.mainNotPlayed?'The main Battle did not take place.':'No Main Battles.'}</p>}
      </section>}
      {tab==='scouts'&&snapshot.membership==='ACTIVE'&&snapshot.viewer?.playerId===data.viewer.playerId&&
        <CommandCouncil key={JSON.stringify([event.id,data.viewer.playerId,props.authUid,snapshot.revelation?.open,data.event.officialMatchIds,data.event.status,data.matches.map(m=>[m.matchId,m.status,m.replacementMatchId,m.officialWinningPlayerIds])])}
          repository={repository} snapshot={snapshot} authUid={props.authUid} data={data} evidence={roundoff?.reckoning} preview={preview}
          eligible={!suspended&&!verdictSealed&&data.event.officialMatchIds?.every(id=>mains.some(m=>m.matchId===id&&current(m)&&m.status==='COMPLETED'))===true&&mains.some(m=>data.event.officialMatchIds?.includes(m.matchId)&&mine(m)&&m.opponentKind!=='AI')}/>}
      {tab==='scouts'&&<section aria-label="Scouts’ Report">
        <div className="main-audits">{mains.filter(m=>current(m)&&battleWinners(m).length).map((m,i)=>
          <button key={m.matchId} className="text-button" onClick={()=>openMatch(m.matchId,true)}>
           Main Battle {mains.length>1?i+1:''} · War Audit <ArrowRight size={15}/></button>)}</div>
        {cards(mains.filter(m=>!current(m)||!battleWinners(m).length))}
        <div className="scout-crier"><img src="/town-crier.png" alt="" loading="lazy"/><div><h3>Scouts’ Report</h3>
         <small>{warmups.length?'Warmups · '+warmups.filter(m=>current(m)&&m.status==='COMPLETED').length+' of '+warmups.filter(current).length+' completed':'No warmups for this Event.'}</small>
        </div></div>
        {warmups.some(m=>current(m)&&m.status!=='COMPLETED')&&<><h3>Battles Underway</h3>{cards(warmups.filter(m=>current(m)&&m.status!=='COMPLETED'))}</>}
        {warmups.some(m=>!current(m)||m.status==='COMPLETED')&&<>{cards(warmups.filter(m=>!current(m)||m.status==='COMPLETED'))}</>}
        {!!roundoff?.reckoning?.length&&<button className="text-button" onClick={()=>showEliminations(true)}>Elimination statistics</button>}
        {eliminations&&roundoff?.reckoning&&<BattleOverlay title="Elimination statistics" wide onClose={()=>showEliminations(false)}>
          <ReckoningStatistics battles={roundoff.reckoning} openBattle={openMatch} names={new Map([...identities].map(([id,p])=>[id,p.steamName]))}/>
        </BattleOverlay>}
        {!official.length&&<p>No Battles announced yet.</p>}
      </section>}
    </div>}
    {tab==='roundoff'&&verdictSealed&&<section className="verdict-sealed" aria-label="Imperial Verdict sealed">
      <span className="imperial-seal" aria-hidden="true"><Crown size={34}/></span><p>Glory is yet to be earned.</p></section>}
    {tab==='roundoff'&&!verdictSealed&&<ImperialVerdict key={data.event.eventId+'/'+data.viewer.playerId+'/'+roundoff?.revision}
      roundoff={roundoff} checking={props.roundoffState?.checking} retryStanding={props.roundoffState?.retryStanding}
      unranked={!!data.event.seasonId&&snapshot.season?.seasonId===data.event.seasonId&&
        (snapshot.season.currentEmperorPlayerId??snapshot.emperor?.playerId)===data.viewer.playerId}
      rows={eventPoints} viewer={data.viewer.playerId} players={identities} final={finalStandings}
      status={suspended?phaseLabel:finalStandings?'Final standings':'Provisional standings'} suspended={suspended}
      leaders={leaders} battles={decidedBattles} openMatch={openMatch}
      illustration={import.meta.env?.DEV?props.verdictIllustration:undefined}
      pending={roundoffPending&&props.roundoffState?<DetailLoadState label="The Imperial Verdict" error={props.roundoffState.error} retry={props.roundoffState.retry}/>:undefined}/>}
    </div>
    {storyOpen&&<CampaignBriefing event={data.event} onClose={()=>setStoryOpen(false)}/>}
  </div>;
}

import {CommandCouncil} from './CommandCouncil';
import {EventTreasury} from './EventTreasury';
import {ReckoningStatistics} from './ReckoningStatistics';
import {BattleOverlay} from './BattleOverlay';
import {formatLeaguePoints,mainVictoryPoints,seasonPointsFor} from '../domain/seasonPoints';
import {EventRules,Formation,victoryName} from './EventField';
import {MainPairingControls} from './EmperorControls';
import {EventLifecycle} from './EventLifecycle';
import {EventWarmupChallenges} from './EventWarmupChallenges';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {ArrowRight,ScrollText,Check,Clock3,Crown,Eye,Lock,Shield,Swords,Trophy} from 'lucide-react';
import {LeagueEvent,LeagueService,formatName,eventBanner,isMainEventMatch,isWarmupMatch,type EventDetail,type MatchRecord} from '../domain/league';
import {ImperialVerdict,total,type VerdictIllustration} from './ImperialVerdict';
import {eventDesignPreview,type EventDesignState} from '../data/eventDesignPreview';
import {RoundTableBanner,RoundTableDialog} from './RoundTableSeats';
import type {EventTab} from './detailNavigation';
import './EventJourney.css';
import './Procession.css';
import {DateLabel} from './Primitives';
import {WithdrawDialog,answered,deeds} from './EventAnswer';
import {PublishDialog} from './EventSummary';
import {eventSteps} from '../domain/outlook';
import {eventStanding} from '../domain/eventStanding';
import {publishedEventWindow,publishedGameRules} from '../domain/eventPlaque';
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
  if(match.status!=='COMPLETED'||match.replacementMatchId)return [];
  const ids=match.officialWinningPlayerIds;
  if(ids===null)return [];
  if(ids)return match.participants.filter(player=>ids.includes(player.playerId)).map(player=>player.steamName);
  return match.result?.winners?.map(player=>player.steamName)??
    match.participants.filter(player=>match.result?.winningPlayerIds?.includes(player.playerId)).map(player=>player.steamName);
}
function AnnouncedPoints({match}:{match:EventDetail['matches'][number]}) {
  const points=seasonPointsFor(match.scoringRules),shared=match.format==='FFA'&&match.scoringRules?.diplomacyEnabled;
  if(!points||match.status==='COMPLETED')return null;
  return <small>{points.mainEvent.participation} participation points · {mainVictoryPoints(points,match.format,match.scoringRules?.diplomacyEnabled)}{shared?' victory points shared':' for victory'}</small>;
}
export function EventDetails(props:ViewProps&{authUid?:string|null;data:EventDetail;actionError?:string;verdictIllustration?:VerdictIllustration;onUpdated:()=>void;roundoffState?:DetailSectionState;selectedTab?:EventTab;onSelectTab?:(tab:EventTab)=>void}){
  const {snapshot,repository,busy,act,enter,onUpdated,openMatch,preview}=props;
  const [localTab,setTab]=useState<EventTab>('briefing'),[designState,setDesignState]=useState<EventDesignState>('current');
  const choice=props.selectedTab??localTab;
  const tab:EventTab=choice==='battles'&&props.data.event.warmupEnabled===false?'main':choice;
  const tabId=useId();
  const [council,setCouncil]=useState(false),[editing,setEditing]=useState(false),[publishing,setPublishing]=useState(false);
  const crown=useRef<HTMLButtonElement>(null);
  const revealCouncilError=useCallback((node:HTMLDivElement|null)=>{node?.scrollIntoView?.({block:'nearest'});},[]);
  const restoreCrown=useCallback(()=>crown.current?.focus(),[]);
  const seenLetters=useRef(new Set<string>());
  const [eliminations,showEliminations]=useState(false);
  const [storyOpen,setStoryOpen]=useState(false),[leaving,setLeaving]=useState(false);
  const answer=useRef<HTMLDivElement>(null);
  useEffect(()=>{setTab('briefing');setDesignState('current');setStoryOpen(false);setCouncil(false);setLeaving(false);setEditing(false);setPublishing(false);},[props.data.event.eventId]);
  const data=preview?eventDesignPreview(props.data,snapshot,designState):props.data;
  const now=useScheduleClock([data.event.signupOpensAt,data.event.checkInOpensAt,data.event.checkInClosesAt,data.event.signupDeadlineAt,data.event.warmupOpensAt,data.event.warmupClosesAt,data.event.startsAt]);
  const event=new LeagueEvent({...data.event,viewer:data.viewer});
  // The first part of the Event never waits for its recordings: the league's own list tells them until the second part does.
  const listed=new Map(snapshot.matches?.map(match=>[match.matchId,match.recordings]));
  const official=data.matches.filter(match=>match.status!=='PROPOSED').map(match=>{
    const recordings=data.roundoff?.recordings?data.roundoff.recordings[match.matchId]:listed.get(match.matchId);
    return recordings===undefined?match:{...match,recordings};
  });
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
      // The proof of the answer stands where it was given: on the Call to Arms.
      if(value==='YES')chooseTab('briefing');
      answer.current?.focus();
    }
    setLeaving(false);
  };
  const checkIn=async()=>{if(await act(()=>repository.checkIn(event.id),'You are checked in.')){onUpdated();chooseTab('main');}};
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
  const mark=(id:EventTab)=>{
    if(attention(id))return 'ready';
    if(id==='briefing'&&present||id==='main'&&mainComplete)return 'complete';
    if(id==='battles'&&data.warmup?.challengeOpen&&!inactive)return 'ready';
    const state=tabState(id);
    return state==='active'||state==='available'?'ready':state==='complete'?'complete':'waiting';
  };
  const chooseTab=(next:EventTab)=>{setTab(next);props.onSelectTab?.(next);};
  // Unsealing while the Verdict tab is open requests it then, never earlier.
  const requestRoundoff=props.roundoffState?.request;
  useEffect(()=>{if(tab==='roundoff'&&!verdictSealed)requestRoundoff?.();},[tab,verdictSealed]);// eslint-disable-line react-hooks/exhaustive-deps
  type NextStep={label:string;icon:'banner'|'table'|'steel'|'verdict';run:()=>void;acting:boolean};
  const nextStep:NextStep|null=place.act==='REGISTER'?(tab!=='briefing'?{label:snapshot.enteredSeason?deeds.REGISTER:'Enter season first',icon:'banner',run:()=>void respond('YES'),acting:true}:null):
    ready&&!inactive?(tab!=='briefing'?{label:deeds.CHECK_IN,icon:'steel',run:()=>void checkIn(),acting:true}:null):
    phase==='warmup'&&registered&&!['briefing','battles'].includes(tab)?{label:'Join the Round Table',icon:'table',run:()=>chooseTab('battles'),acting:false}:
    phase==='underway'&&next&&tab!=='main'?{label:'Enter the Field of Battle',icon:'steel',run:()=>openMatch(next.matchId),acting:false}:
    phase==='concluded'&&tab!=='roundoff'?{label:'Witness the Imperial Verdict',icon:'verdict',run:()=>chooseTab('roundoff'),acting:false}:null;
  const besideField=tab==='main'&&ready&&!inactive&&!!next;
  const participation=nextStep&&<div className="event-next-step"><button className="primary" disabled={nextStep.acting&&actionDisabled} onClick={nextStep.run}>
      {nextStep.icon==='steel'?<Swords size={18}/>:nextStep.icon==='verdict'?<Trophy size={18}/>:nextStep.icon==='table'?<ScrollText size={18}/>:<Shield size={18}/>}{nextStep.label}<ArrowRight size={16}/></button></div>;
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
      {!!winners.length&&<span className="event-battle-winner">{winners.join(' & ')} won</span>}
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
        <span><Swords size={16}/>Main · {formatName(mains[0]?.format??data.event.competitionStyle)}</span>
        {hasWarmup&&<span><Shield size={15}/>Warmup{formations?' · '+formations:warmups.length?' · '+[...new Set(warmups.map(m=>formatName(m.format)))].join(' / '):''}</span>}
        {data.event.status!=='PUBLISHED'&&!(admin&&data.event.status==='DRAFT')&&<span>{phaseLabel}</span>}
        {nextStep?.icon==='verdict'&&participation}
      </div>
      <div className="event-icons">
        <button className="event-campaign-trigger" aria-label="Campaign Briefing" title="Campaign Briefing" onClick={()=>setStoryOpen(true)} aria-haspopup="dialog"><ScrollText size={21}/></button>
        {admin&&<button ref={crown} aria-label="Emperor’s Council" title={councilNote} aria-description={councilNote} aria-haspopup="dialog" onClick={()=>setCouncil(true)}><Crown size={21}/>{!!data.finalisation?.blockers.length&&<b>{data.finalisation.blockers.length}</b>}{!data.finalisation?.blockers.length&&!!data.finalisation?.notices?.length&&<i aria-label="Information">i</i>}</button>}
      </div>
      {roundoffPending&&warmups.filter(mine).length>1&&<DetailLoadState label="Counted warm-up note" error={props.roundoffState?.error} retry={props.roundoffState!.retry}/>}
      {countedWarmup&&<EventWarmupNote key={data.event.eventId+'/'+data.viewer.playerId} note={countedWarmup} event={data.event} matches={official} openMatch={openMatch}/>}
    </header>
    {admin&&data.event.status==='DRAFT'&&<div className="event-draft-notice" role="note"><p><strong>Unpublished draft.</strong> Players can register once you publish.</p>
      <button className="primary" disabled={busy||!repository.publishEvent} onClick={()=>setPublishing(true)}>Publish</button><button className="text-button" onClick={()=>{setEditing(true);setCouncil(true);}}>Edit</button></div>}
    {publishing&&admin&&data.event.status==='DRAFT'&&<PublishDialog eventId={data.event.eventId} title={data.event.title} season={snapshot.season?.name} repository={repository} act={act} busy={busy} onClose={()=>setPublishing(false)} onPublished={()=>{setPublishing(false);onUpdated();}}/>}
    <nav className="event-details-tabs" role="tablist" aria-label="Event details">
      {tabs.map((id,i)=>{const state=tabState(id);return <button key={id} id={`${tabId}-${id}`} role="tab" data-phase={state} data-mark={mark(id)} data-attention={attention(id)||undefined} data-plain={{scouts:'Progress and rewards',roundoff:'Results',briefing:'Registration',battles:undefined,main:undefined}[id]} aria-selected={tab===id} aria-controls={`${tabId}-panel`} aria-describedby={`${tabId}-${id}-phase`} tabIndex={tab===id?0:-1} onClick={()=>chooseTab(id)} onKeyDown={e=>tabKey(e,i)}>
        {id==='briefing'?<Shield size={18}/>:id==='battles'?<ScrollText size={18}/>:id==='main'?<Swords size={18}/>:id==='scouts'?<Eye size={18}/>:state==='locked'?<Lock size={18}/>:<Trophy size={18}/>}
        <span className="event-tab-label">{tabLabels[id]}</span><i className="event-phase-mark" aria-hidden="true"/></button>;})}
    </nav>
    {tabs.map(id=><span key={id} id={`${tabId}-${id}-phase`} hidden>{mark(id)==='ready'?'Ready':mark(id)==='complete'?'Completed':'Not ready'}{tabState(id)==='active'?' · current phase':tabState(id)==='locked'?' · sealed':''}{attention(id)?' · needs attention':''}</span>)}
    <div id={`${tabId}-panel`} role="tabpanel" aria-labelledby={`${tabId}-${tab}`} className="event-tab-panel">
    {!besideField&&nextStep?.icon!=='verdict'&&participation}
    {!admin&&<EventLifecycle data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>}
    {admin&&council&&<RoundTableDialog council title="Emperor’s Council · Event administration" onClose={()=>{setCouncil(false);setEditing(false);}} returnFocus={restoreCrown}>
      {props.actionError&&<div className="alert" role="alert" ref={revealCouncilError}>{props.actionError}</div>}
      <EventLifecycle showClosure editing={editing} data={data} repository={repository} busy={busy} act={act} preview={preview} onUpdated={onUpdated}/>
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
      <div className="event-player-orders" data-state={place.state} ref={answer} tabIndex={-1}>
        {event.record.viewer?.rsvp==='YES'&&!inactive?<><div className="muster-standing">
            <strong>{place.state!=='absent'&&place.state!=='waiting'&&<Check size={17} aria-hidden="true"/>}{place.state==='check-in'?'Registered':place.label}</strong>
            <span>Main Battle · <DateLabel value={data.event.startsAt}/></span>
            {['registered','check-in'].includes(place.state)&&<span>{checkInClosed?'Check-in has closed':<>Draw Steel (check-in) · {publishedEventWindow(data.event.checkInOpensAt,data.event.checkInClosesAt,data.event.timezone)}</>}</span>}
            {hasWarmup&&registered&&!((at(data.event.warmupClosesAt)??Infinity)<=now)&&<button type="button" className="text-button" onClick={()=>chooseTab('battles')}>To the Warmups<ArrowRight size={15}/></button>}</div>
            {ready&&<button className="primary" disabled={actionDisabled} onClick={()=>void checkIn()}><Swords size={18}/>{deeds.CHECK_IN}</button>}</>:
          place.act==='REGISTER'?<button className="primary" disabled={actionDisabled} onClick={()=>void respond('YES')}>{snapshot.enteredSeason?deeds.REGISTER:'Enter season first'}</button>:
          !inactive&&<p>{place.state==='opens'&&data.event.status!=='DRAFT'?<>Registration opens <DateLabel value={data.event.signupOpensAt}/></>:place.label}</p>}
        {place.leave&&<button className="text-button" disabled={actionDisabled} onClick={()=>place.leave==='DECLINE'?void respond('NO'):setLeaving(true)}>{place.leave==='DECLINE'?'Decline':'Withdraw'}</button>}
      </div>
      {place.state==='unanswered'&&<ol className="event-steps" aria-label="How this Event goes">{eventSteps(data.event).map(step=><li key={step}>{step}</li>)}</ol>}
      {place.act==='REGISTER'&&<p className="muster-deadline">{place.state==='declined'&&'You declined. '}{data.event.signupDeadlineAt&&<>Registration closes <DateLabel value={data.event.signupDeadlineAt}/></>}</p>}
      {leaving&&place.leave==='WITHDRAW'&&<WithdrawDialog event={data.event} warmups={warmups.filter(match=>mine(match)&&current(match))} checkedIn={present} viewerId={data.viewer.playerId} busy={actionDisabled} onClose={()=>setLeaving(false)} onWithdraw={()=>void respond('NO')}/>}
      <EventRules data={data}/>
    </section>}
    {(tab==='battles'||tab==='main'||tab==='scouts')&&<div className="event-battle-board">
      {tab==='battles'&&<section aria-label="Warmup">
        <p className="event-window"><Clock3 size={15}/> <DateLabel value={warmupOpensAt}/> – <DateLabel value={data.event.warmupClosesAt}/></p>
        {challengeWarmups&&!preview&&<EventWarmupChallenges seenLetters={seenLetters.current} data={data} repository={repository} now={now} onUpdated={onUpdated} openMatch={openMatch}/>}
        <h3 className="bouts-heading">Signed Warmup Bouts</h3>
        {cards(warmups.filter(current).sort((a,b)=>Number(mine(b))-Number(mine(a))),true)}
        {!warmups.some(current)&&<p>No signed bouts yet.</p>}
      </section>}
      {tab==='main'&&<section aria-label="Main Battle">
        {!mains.some(current)&&!inactive&&<article className="event-main-match awaiting">
          <h3>Awaiting formation</h3>
          <Formation event={data.event} viewer={data.viewer.playerId}/>
          <p>{formatName(data.event.competitionStyle)}{data.event.competitionStyle==='FFA'&&data.event.maxParticipants?' · Up to '+data.event.maxParticipants+' players':''}{config&&' · '+(config.maps.pool.join(', ')||'Unrestricted')}{victory&&' · '+victory}</p>
          <small>Pairings follow Draw Steel.</small>
        </article>}
        {mains.filter(current).sort((a,b)=>Number(b===next)-Number(a===next)||Number(mine(b))-Number(mine(a))).map(match=>
          <article key={match.matchId} className={'event-main-match'+(match===next?' is-yours':'')}>
            <h3>{match===next?'Your next Battle':mine(match)?'Your Battle':'Main Battle'}</h3>
            <span>{battleState(match,now).label}{battleState(match,now).detail&&<> · {battleState(match,now).detail}</>}{battleState(match,now).state==='opens'&&match.playOpensAt&&Date.parse(match.playOpensAt)>now&&<> · Opens <DateLabel value={match.playOpensAt}/></>}</span>
            <Formation event={data.event} viewer={data.viewer.playerId} match={match} evidence={roundoff?.reckoning}/>
            {!!battleWinners(match).length&&<strong className="event-battle-winner">{battleWinners(match).join(' & ')} won</strong>}
            <p>{formatName(match.format)}{config&&' · '+(config.maps.pool.join(', ')||'Unrestricted')}{victory&&' · '+victory}{match.seriesRule&&' · Best of '+match.seriesRule.maxGames}</p>
            {comparison(match)}
            {match.processingState==='PENDING'&&<p>Result processing</p>}{match.processingState==='BLOCKED'&&<p>Processing blocked</p>}
            <AnnouncedPoints match={match}/>
            <div className="encounter-actions">
            {besideField&&match===next&&participation}
            <button className={match===next?'primary':'text-button'} onClick={()=>openMatch(match.matchId)}>{match.status==='COMPLETED'?'View result':match.status==='DISPUTED'?'Review dispute':match.status==='AWAITING_CONFIRMATION'?'Review result':'Enter Field of Battle'}{match.draftRequired&&match.status==='READY'?' · Civilization draft':''}<ArrowRight size={16}/></button>
            {!!battleWinners(match).length&&<button className="text-button" onClick={()=>openMatch(match.matchId,true)}>War Audit</button>}
            </div>
          </article>)}
        {cards(mains.filter(m=>!current(m)))}
        {inactive&&!mains.length&&<p>No Main Battles.</p>}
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
        {admin&&data.finalisation?.blockers.filter(b=>!official.some(m=>m.matchId===b.matchId)).map((b,i)=><p className="event-alert" key={i}>{b.message}</p>)}
        {warmups.some(m=>current(m)&&m.status!=='COMPLETED')&&<><h3>Battles Underway</h3>{cards(warmups.filter(m=>current(m)&&m.status!=='COMPLETED'))}</>}
        {warmups.some(m=>!current(m)||m.status==='COMPLETED')&&<>{cards(warmups.filter(m=>!current(m)||m.status==='COMPLETED'))}</>}
        <section className="scout-treasury">
          <h3>Treasury Rewards</h3>
          {roundoff?.viewerTreasury?<EventTreasury ready treasury={roundoff.viewerTreasury}/>:
            roundoffPending&&!verdictSealed&&props.roundoffState?<DetailLoadState label="Treasury Rewards" error={props.roundoffState.error} retry={props.roundoffState.retry}/>:
            <p>{verdictSealed?'Rewards appear as results settle.':'Your Event Gold is unavailable.'}</p>}
        </section>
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
      roundoff={roundoff} rows={eventPoints} viewer={data.viewer.playerId} players={identities} final={finalStandings}
      status={suspended?phaseLabel:finalStandings?'Final standings':'Provisional standings'} suspended={suspended}
      leaders={leaders} battles={decidedBattles} openMatch={openMatch}
      illustration={import.meta.env?.DEV?props.verdictIllustration:undefined}
      pending={roundoffPending&&props.roundoffState?<DetailLoadState label="The Imperial Verdict" error={props.roundoffState.error} retry={props.roundoffState.retry}/>:undefined}/>}
    </div>
    {storyOpen&&<CampaignBriefing event={data.event} onClose={()=>setStoryOpen(false)}/>}
  </div>;
}

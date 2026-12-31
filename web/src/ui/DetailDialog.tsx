import {useCallback,useEffect,useRef,useState} from 'react';
import {canCheckDraw,canBrowseLeague,formatName,isWarmupMatch,officialWinners,type EventDetail,type EventRoundoff,type MatchDetail,type PlayerProfile} from '../domain/league';
import {Avatar,DateLabel,Modal} from './Primitives';
import {MatchDialogWithStatistics,ProfileDialogWithIdentity} from './StatisticsExperience';
import {MainPairingControls} from './EmperorControls';
import {EventDetails,verdictIsSealed} from './EventDetails';
import {DetailLoadState} from './DetailSection';
import {accessCurrent,detailRevision,leagueAgrees,leagueBehind,summaryPlayer,type DetailRequests,type DetailSelection,type EventTab} from './detailNavigation';
import {mayReadImperialRoom,mayReadRetainerSummary} from '../domain/warRoomPresentation';
import {RetainerSummaryPanel} from './RetainerSummaryPanel';
import {PlayerChronicleBook} from './PlayerChronicleBook';
import {RelationshipSlide} from './WarRoomRelationships';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {startSeasonStandingsRefresh} from './seasonStandingsRefresh';
import type {ChronicleRoute} from './playersRoute';
import type {ViewProps} from './App';

const authorityError=(error:unknown)=>['functions/permission-denied','functions/unauthenticated','functions/not-found']
  .includes((error as {code?:string})?.code??'')||(error as {accessChanged?:boolean})?.accessChanged===true||
  ((error as {code?:string})?.code==='functions/failed-precondition'&&/membership|linked/i.test((error as Error)?.message??''));
type Loaded={type:'event';data:EventDetail}|{type:'match';data:MatchDetail}|{type:'player';data:PlayerProfile};
/** The Battles an open detail tells of, with what is known of their recordings. */
const battlesOf=(loaded:Loaded)=>loaded.type==='event'?loaded.data.matches:loaded.type==='player'?[]:
  [{...loaded.data.match,recordings:loaded.data.games.some(game=>game.recording===undefined)?undefined:loaded.data.games.flatMap(game=>game.recording?[game.recording]:[])}];
/** `inline` places a player's profile in the page instead of a floating window. Reads, access checks and errors are the same. */
export function DetailDialog(props:ViewProps&{inline?:boolean;/** On the Players page the open Chronicle stands in the address. */ chronicleRoute?:ChronicleRoute;actionError?:string;authUid:string|null|undefined;selection:DetailSelection;requests:DetailRequests;onClose:()=>void;openMatchFromEvent?:(id:string,tab:EventTab,audit?:boolean)=>void}){
  const {selection,repository,snapshot,requests}=props;
  const uid=props.authUid;
  const summaryAccess=useRef({snapshot,repository,uid});
  summaryAccess.current={snapshot,repository,uid};
  const [slide,setSlide]=useState(selection.room?.slide??'profile');
  const actionBusy=useRef(props.busy);
  actionBusy.current=props.busy;
  const choiceIdentity=JSON.stringify([uid,snapshot.viewer?.playerId,selection.type,selection.id]);
  const [choiceState,setChoice]=useState<{identity:string;gameId?:string;tab?:EventTab}>({identity:choiceIdentity,tab:selection.eventTab});
  const choice=choiceState.identity===choiceIdentity?choiceState:null;
  useEffect(()=>{setChoice(previous=>previous.identity===choiceIdentity?previous:{identity:choiceIdentity,tab:selection.eventTab});},[choiceIdentity,selection.eventTab]);
  const selectGame=useCallback((gameId:string|undefined)=>setChoice(previous=>({
    ...(previous.identity===choiceIdentity?previous:{identity:choiceIdentity}),gameId})),[choiceIdentity]);
  const selectTab=useCallback((tab:EventTab)=>setChoice(previous=>({
    ...(previous.identity===choiceIdentity?previous:{identity:choiceIdentity}),tab})),[choiceIdentity]);
  // Keep only the Council destination and receipt across rereads, never the proposed sides.
  const [handoff,setHandoff]=useState<{identity:string;message?:string;pairing?:boolean}>();
  const receipt=handoff?.identity===choiceIdentity?handoff:undefined;
  const [retry,setRetry]=useState(0);
  const [roundoffRetry,setRoundoffRetry]=useState(0);
  const [historyRetry,retryHistory]=useState(0);
  const [requestedRoundoff,setRequestedRoundoff]=useState('');
  const revision=detailRevision(snapshot,selection,uid),sourceKey=revision+'\n'+retry,key=sourceKey+'\n'+selection.request;
  const roundoffKey=key+'\n'+roundoffRetry;
  const [state,setState]=useState<{key:string;loaded?:Loaded;error?:string;denied?:boolean}>({key});
  const [roundoff,setRoundoff]=useState<{key:string;data?:EventRoundoff;checking?:boolean;error?:string;denied?:boolean}>({key:roundoffKey});
  const split=selection.type==='event'&&!!repository.eventEssential&&!!repository.eventRoundoff;
  // While the league catches up with this detail, the detail stays: it is the newer of the two, for the same reader.
  const reader=JSON.stringify([uid,snapshot.viewer?.playerId,snapshot.viewer?.role,snapshot.membership,snapshot.emperor?.playerId,snapshot.season?.seasonId,selection.type,selection.id,selection.request,retry]);
  const ahead=useRef<{reader:string;loaded:Loaded;behind:string}|null>(null);
  const kept=!(state.loaded?.type==='event'&&state.loaded.data.pairingPlan)&&ahead.current?.reader===reader&&state.loaded===ahead.current.loaded&&leagueAgrees(snapshot,battlesOf(ahead.current.loaded))?ahead.current.loaded:undefined;
  const loaded=state.key===key?state.loaded:kept;
  // A sealed Verdict is never read; EventDetails requests it when it unseals while open.
  // Until the Event is loaded the public summary decides, so the Verdict read stays parallel.
  const sealSource=loaded?.type==='event'?loaded.data.event:snapshot.events.find(item=>item.eventId===selection.id);
  // Remember the first authoritative destination. A live Event can conclude while a tab is open.
  const eventTab=choice?.tab??selection.eventTab??(sealSource?.status==='COMPLETED'?'roundoff':'briefing');
  useEffect(()=>{
    if(loaded?.type==='event'&&!choice?.tab)selectTab(eventTab);
  },[loaded?.type,choice?.tab,eventTab,selectTab]);
  const wantsRoundoff=(eventTab==='roundoff'||eventTab==='scouts'||eventTab==='main'&&loaded?.type==='event'&&loaded.data.matches.some(m=>m.status==='COMPLETED'&&m.participants.length>2))&&!!sealSource&&!verdictIsSealed(sealSource)||requestedRoundoff===key||(loaded?.type==='event'&&
    loaded.data.matches.filter(match=>isWarmupMatch(match)&&match.participants.some(p=>p.playerId===snapshot.viewer?.playerId)).length>1);
  const reviewOnly=!canBrowseLeague(snapshot)&&selection.type==='event'&&!!selection.controls&&canCheckDraw(snapshot,selection.id);
  const allowed=(reviewOnly||canBrowseLeague(snapshot))&&accessCurrent(repository,uid)&&(!repository.currentAuthUid||!!uid||repository.mode==='preview');
  // Private proposals expire even after ordinary Event polling has ended.
  // Never bring a background tab back with a remembered draw on screen.
  const proposal=state.key===key&&state.loaded?.type==='event'?state.loaded.data.pairingPlan:null;
  useEffect(()=>{
    if(!proposal||repository.mode!=='live')return;
    const discard=()=>setState(old=>old.key===key?{key,error:'Refresh to review the current draw.'}:old);
    const renew=()=>{discard();requests.clear();setRetry(n=>n+1);};
    const visibility=()=>{if(document.visibilityState==='hidden')discard();};
    if(props.actionError||document.visibilityState==='hidden'){discard();return;}
    document.addEventListener('visibilitychange',visibility);
    const expiry=setTimeout(renew,60000);
    return ()=>{clearTimeout(expiry);document.removeEventListener('visibilitychange',visibility);};
  },[key,proposal,repository,requests,props.actionError]);
  const activeEvent=loaded?.type==='event'&&['PUBLISHED','ACTIVE'].includes(loaded.data.event.status);
  useEffect(()=>{
    let active=true;setState(kept&&allowed?{key,loaded:kept}:{key});
    if(!allowed)return;
    const current=()=>active&&accessCurrent(repository,uid);
    const stop=repository.onAuthChange(()=>{if(!accessCurrent(repository,uid)){active=false;setState({key,denied:true});}});
    requests.read(sourceKey,async():Promise<Loaded>=>selection.type==='event'?
      {type:'event',data:await (split?repository.eventEssential!(selection.id):repository.event(selection.id))}:selection.type==='match'?
      {type:'match',data:await repository.match(selection.id)}:{type:'player',data:await repository.player(selection.id)})
      .then(loaded=>{
        if(!current()){if(active)setState({key,denied:true});return;}
        const id=loaded.type==='event'?loaded.data.event.eventId:loaded.type==='match'?loaded.data.match.matchId:loaded.data.player.playerId;
        if(id!==selection.id)throw Error('The selected detail changed. Retry.');
        if(loaded.type!=='player'&&loaded.data.viewer.playerId!==snapshot.viewer?.playerId){
          props.refreshStandings?.();
          throw Object.assign(new Error('Your league identity changed. Reopen the current selection.'),{accessChanged:true});
        }
        setState({key,loaded});
      }).catch(error=>{if(current())setState({key,error:error instanceof Error?error.message:'Please try again.',denied:authorityError(error)});});
    return()=>{active=false;stop();};
  },[repository,requests,key,allowed,split]);
  useEffect(()=>{
    let active=true;
    // Keep settled earnings during a comparison retry for the same reader and revision only.
    setRoundoff(old=>allowed&&split&&wantsRoundoff&&old.key===roundoffKey&&old.data&&!old.denied?
      {...old,checking:true}:{key:roundoffKey});
    if(!allowed||!split||!wantsRoundoff||reviewOnly)return;
    const current=()=>active&&accessCurrent(repository,uid);
    const stop=repository.onAuthChange(()=>{if(!accessCurrent(repository,uid)){active=false;setRoundoff({key:roundoffKey,denied:true});}});
    requests.read(sourceKey+'\nroundoff\n'+roundoffRetry+'\n'+historyRetry,()=>repository.eventRoundoff!(selection.id)).then(result=>{
      if(!current()){if(active)setRoundoff({key:roundoffKey,denied:true});return;}
      if(result.eventId!==selection.id)throw Error('The selected Event changed. Retry.');
      setRoundoff({key:roundoffKey,data:result.roundoff});
    }).catch(error=>{if(current())setRoundoff(old=>old.key===roundoffKey&&old.data&&!authorityError(error)?
      {...old,checking:false}:{key:roundoffKey,error:error instanceof Error?error.message:'Please try again.',denied:authorityError(error)});});
    return()=>{active=false;stop();};
  },[repository,requests,roundoffKey,allowed,split,wantsRoundoff,historyRetry,reviewOnly]);
  // A window that opens or closes is read again at that moment: a pairing or a place may have changed with it.
  const moments=loaded?.type==='event'?[loaded.data.event.signupOpensAt,loaded.data.event.signupDeadlineAt,loaded.data.event.warmupOpensAt,loaded.data.event.warmupClosesAt,loaded.data.event.checkInOpensAt,loaded.data.event.checkInClosesAt,loaded.data.event.startsAt]:[];
  const clock=useScheduleClock(moments),passed=moments.filter(value=>Date.parse(value??'')<=clock).length;
  const wakeEvent=useRef<(()=>void)|null>(null),passedBefore=useRef<{key:string;passed:number}|null>(null);
  useEffect(()=>{
    const before=passedBefore.current,identity=selection.id+moments.join();passedBefore.current={key:identity,passed};
    if(before?.key===identity&&before.passed<passed)wakeEvent.current?.();
  },[passed,moments.join()]);// eslint-disable-line react-hooks/exhaustive-deps
  // Keep the open Event current while other players act. The initial reads
  // still own loading, and follow-up reads never block navigation or controls.
  useEffect(()=>{
    if(!allowed||!activeEvent||!split||repository.mode!=='live')return;
    let active=true;
    const current=()=>active&&accessCurrent(repository,uid);
    const updates=startSeasonStandingsRefresh({
      visible:()=>document.visibilityState==='visible',available:()=>!actionBusy.current,
      refresh:async()=>{
        if(!current())return;
        try{
          const data=await requests.read(sourceKey+'\npeer-event',()=>repository.eventEssential!(selection.id));
          if(!current())return;
          if(data.event.eventId!==selection.id||data.viewer.playerId!==snapshot.viewer?.playerId){
            setState({key,denied:true});return;
          }
          setState(previous=>previous.key===key?{key,loaded:{type:'event',data}}:previous);
          if(!wantsRoundoff||reviewOnly)return;
          const result=await requests.read(sourceKey+'\npeer-roundoff',()=>repository.eventRoundoff!(selection.id));
          if(current()&&result.eventId===selection.id)
            setRoundoff(previous=>previous.key===roundoffKey?{key:roundoffKey,data:result.roundoff}:previous);
        }catch(error){
          if(current())setState(old=>authorityError(error)?{key,denied:true}:
            old.loaded?.type==='event'&&old.loaded.data.pairingPlan?{key,error:'Refresh to review the current draw.'}:old);
        }
      },
    });
    window.addEventListener('focus',updates.wake);
    document.addEventListener('visibilitychange',updates.wake);
    wakeEvent.current=updates.wake;
    return ()=>{
      active=false;updates.stop();wakeEvent.current=null;
      window.removeEventListener('focus',updates.wake);
      document.removeEventListener('visibilitychange',updates.wake);
    };
  },[activeEvent,allowed,key,repository,requests,roundoffKey,selection.id,snapshot.viewer?.playerId,sourceKey,split,uid,wantsRoundoff,reviewOnly]);
  // An open Battle waits for its points, or for its recording to be read. The dialog follows both without a reload.
  const settling=loaded?.type==='match'&&(loaded.data.match.scoringState==='PENDING'&&!!officialWinners(loaded.data.match)||
    loaded.data.games.some(game=>game.recording?.state==='PROCESSING'));
  useEffect(()=>{
    if(!allowed||!settling||repository.mode!=='live')return;
    let active=true;
    const current=()=>active&&accessCurrent(repository,uid);
    const updates=startSeasonStandingsRefresh({
      visible:()=>document.visibilityState==='visible',available:()=>!actionBusy.current,
      refresh:async()=>{
        if(!current())return;
        try{
          const data=await requests.read(sourceKey+'\npeer-match',()=>repository.match(selection.id));
          if(!current())return;
          if(data.match.matchId!==selection.id||data.viewer.playerId!==snapshot.viewer?.playerId){setState({key,denied:true});return;}
          setState(previous=>previous.key===key?{key,loaded:{type:'match',data}}:previous);
          if(data.match.scoringState!=='PENDING'&&officialWinners(data.match))props.refreshLeague?.();
        }catch(error){if(current()&&authorityError(error))setState({key,denied:true});}
      },
    });
    window.addEventListener('focus',updates.wake);
    document.addEventListener('visibilitychange',updates.wake);
    return ()=>{active=false;updates.stop();window.removeEventListener('focus',updates.wake);document.removeEventListener('visibilitychange',updates.wake);};
  },[allowed,key,repository,requests,selection.id,settling,snapshot.viewer?.playerId,sourceKey,uid]);// eslint-disable-line react-hooks/exhaustive-deps
  const current=state.key===key?state:null;
  const player=summaryPlayer(snapshot,selection.id);
  const event=snapshot.events.find(event=>event.eventId===selection.id);
  const match=snapshot.matches.find(match=>match.matchId===selection.id);
  const section=roundoff.key===roundoffKey?roundoff:null;
  const hidden=!allowed||current?.denied||section?.denied||
    (!!selection.room&&!mayReadImperialRoom(snapshot,repository,uid,import.meta.env));
  const title=hidden?'League details':selection.type==='event'?(loaded?.type==='event'?loaded.data.event.title:event?.title)??'Event details':
    selection.type==='player'?(loaded?.type==='player'?loaded.data.player.steamName:player?.steamName)??'Player profile':match&&snapshot.events.some(row=>row.eventId===match.eventId)?`${snapshot.events.find(row=>row.eventId===match.eventId)!.title} · ${isWarmupMatch(match)?'Warmup':'Main Battle'}`:'Field of Battle';
  const openMatch=(id:string,audit?:boolean)=>{
    if(selection.type==='event'&&props.openMatchFromEvent)props.openMatchFromEvent(id,eventTab,audit);
    else props.openMatch(id);
  };
  const retryRead=()=>setRetry(n=>n+1);
  // An answer that set out before the change never counts as the new one.
  const updated=()=>{requests.clear();setRetry(n=>n+1);};
  const behind=repository.mode==='live'&&loaded?leagueBehind(snapshot,battlesOf(loaded)):null;
  useEffect(()=>{
    if(!behind||!loaded||ahead.current?.behind===behind&&ahead.current.reader===reader)return;
    if(loaded.type!=='event'||!loaded.data.pairingPlan)ahead.current={reader,loaded,behind};
    props.refreshLeague?.();
  },[behind,reader]);// eslint-disable-line react-hooks/exhaustive-deps
  const room=!hidden&&selection.type==='player'?selection.room:undefined;
  const roomPlayer=loaded?.type==='player'?loaded.data.player:player;
  const relationship=room&&roomPlayer&&snapshot.viewer&&roomPlayer.playerId!==snapshot.viewer.playerId;
  const accent=room?.track??[...(room?.pair?.marks??[])].sort((a,b)=>
    Number(b.direction==='OUTGOING')-Number(a.direction==='OUTGOING')||b.stage-a.stage)[0]?.track;
  if(room&&slide==='chronicle'&&loaded?.type==='player')
    return <PlayerChronicleBook repository={repository} snapshot={snapshot} sourceProfile={loaded.data}
      authUid={uid} initialPagePlayerId={loaded.data.player.playerId} onClose={props.onClose}/>;
  const summaryOwner=snapshot.viewer?.playerId, summarySeason=snapshot.season?.seasonId;
  const canReadSummary=()=>{const access=summaryAccess.current;return access.repository===repository&&access.uid===uid&&
    access.snapshot.viewer?.playerId===summaryOwner&&access.snapshot.season?.seasonId===summarySeason&&
    mayReadRetainerSummary(access.snapshot,repository,uid,selection.id,import.meta.env);};
  const retainerSummary=!hidden&&selection.type==='player'&&repository.retainerSummary&&canReadSummary()?(part:'identity'|'nature')=>
    <RetainerSummaryPanel part={part} emperor={selection.id===snapshot.emperor?.playerId} playerId={selection.id}
      key={JSON.stringify([uid,summaryOwner,summarySeason,selection.id])}
      repository={{retainerSummary:async(id,kind)=>{
        if(id!==selection.id||!canReadSummary())throw Error('Access changed.');
        const value=await repository.retainerSummary!(id,kind);
        if(!canReadSummary()||value.version!=='AOF_RETAINER_SUMMARY_V1'||value.playerId!==id||value.summary!==kind)
          throw Error('Player summary changed.');
        return value;
      }}}/>:room&&relationship?(part:'identity'|'nature')=>part==='identity'?undefined:<p className="ico-source-state">Authorized Retainer summary pending.</p>:undefined;
  const modalClass=room?'ico-window ico-window-profile'+(accent?' ico-accent-'+accent:''):
    selection.type==='event'?'event-modal event-frame':selection.type==='match'?'battle-modal'+(selection.returnEvent?' event-frame':''):'';
  const content=<>
    {room&&<nav className="ico-switch ico-slide-switch" aria-label="Player portrait views">
      <button type="button" aria-pressed={slide==='profile'} onClick={()=>setSlide('profile')}>Profile</button>
      {relationship&&<button type="button" aria-pressed={slide==='relationship'} onClick={()=>setSlide('relationship')}>Relationship</button>}
      <button type="button" aria-pressed={slide==='chronicle'} onClick={()=>setSlide('chronicle')}>Chronicle</button>
    </nav>}
    {!hidden&&props.actionError&&<div className="alert" role="alert">{props.actionError}
      {props.refreshStandings&&<button type="button" disabled={props.busy} onClick={props.refreshStandings}>Refresh league state</button>}
    </div>}
    {hidden?<DetailLoadState label="League details" error={current?.error??'Access changed. Reopen the current selection.'} retry={retryRead}/>:
      room&&slide==='chronicle'?<DetailLoadState label="Chronicle profile details" error={current?.error} retry={retryRead}/>:
      room&&slide==='relationship'&&relationship?<RelationshipSlide left={snapshot.viewer!} right={roomPlayer!}
        pair={room.pair} initialTrack={room.track} viewerId={snapshot.viewer!.playerId} sharedAccounts={[]} accountsPending standingPending={room.standingPending}/>:
      selection.type==='player'&&(player||loaded?.type==='player')?<div className={room?'ico-player-profile':undefined}><ProfileDialogWithIdentity key={revision} {...props} managedChronicle={!!room}
        data={loaded?.type==='player'?loaded.data:undefined} summaryPlayer={player??undefined}
        recordsState={{status:loaded?'ready':current?.error?'error':'loading',error:current?.error,retry:retryRead}}
        openChronicleOnLoad={selection.openChronicle} retainerSummary={retainerSummary}/></div>:
      loaded?.type==='event'&&reviewOnly?loaded.data.pairingPlan&&loaded.data.viewer.role==='PLAYER'?
        <MainPairingControls {...props} data={loaded.data} onUpdated={updated}/>:<p>No current draw to review.</p>:
      loaded?.type==='event'?<EventDetails {...props} controls={selection.controls&&!receipt} adminReceipt={receipt}
        onAdminReceipt={(message,pairing)=>setHandoff({identity:choiceIdentity,message,pairing})} openMatch={openMatch} data={split?{...loaded.data,roundoff:section?.data}:loaded.data} onUpdated={updated}
        selectedTab={eventTab} onSelectTab={selectTab}
        roundoffState={split?{checking:section?.checking,retryStanding:()=>retryHistory(n=>n+1),status:section?.data?'ready':section?.error?'error':'loading',error:section?.error,
          request:()=>{setRequestedRoundoff(key);if(section?.data?.sealed)setRoundoffRetry(n=>n+1);},retry:()=>setRoundoffRetry(n=>n+1)}:undefined}/>:
      loaded?.type==='match'?<MatchDialogWithStatistics controls={selection.controls} openLedger={selection.returnEvent?.audit||selection.returnEvent?.tab==='roundoff'} key={selection.id} {...props} data={loaded.data} onUpdated={updated}
        selectedGameId={choice?.gameId} onSelectGame={selectGame}/>:
      <div className="detail-selection-summary" data-detail-shell={selection.type}>
        {selection.type==='event'&&event&&<header><h3>{event.title}</h3><p><DateLabel value={event.startsAt}/></p><span>{event.status.replaceAll('_',' ')}</span></header>}
        {selection.type==='event'&&snapshot.matches.filter(match=>match.eventId===selection.id).slice(0,8).map(match=>
          <button key={match.matchId} onClick={()=>openMatch(match.matchId)}>Open {formatName(match.format)} Battle · {match.participants.map(player=>player.steamName).join(' vs ')}</button>)}
        {selection.type==='match'&&match&&<header><h3>{formatName(match.format)}</h3><p>{match.status.replaceAll('_',' ')}</p>
          {match.participants.map(player=><button key={player.playerId} onClick={()=>props.openPlayer(player.playerId)}>{player.steamName}</button>)}</header>}
        {selection.type==='player'&&player&&<header><Avatar player={player} large/><h3>{player.steamName}</h3></header>}
        <DetailLoadState label={selection.type==='event'?'Event participation and Battles':selection.type==='match'?'Battle controls':'Player records'} error={current?.error} retry={retryRead}/>
      </div>}
  </>;
  return props.inline?<section className="inline-profile" aria-label={title}>{content}</section>:
    <Modal title={title} wide className={modalClass} onClose={props.onClose}>{content}</Modal>;
}

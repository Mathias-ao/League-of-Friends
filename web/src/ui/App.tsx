import {useCallback,useEffect,useMemo,useRef,useState,type Ref} from 'react';
import {ArrowRight,ChevronLeft,ChevronRight,Pause,Play,Shield,Swords,Users,ChartNoAxesCombined,Flag,LogOut,Check,LoaderCircle} from 'lucide-react';
import {canBrowseLeague,canCheckDraw,currentLeagueEvent,emptySnapshot,eventBanner,eventMoments,type LeagueRepository,type LeagueSnapshot,type Page,type EmperorsFavorBatch} from '../domain/league';
import {brand,season} from '../data/content';
import {awaitingEmperor} from '../domain/outlook';
import {publishedEventTime} from '../domain/eventPlaque';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {Avatar,Modal,Sigil} from './Primitives';
import {AofSeal} from './AofSeal';
import {FrontPageNotifications} from './FrontPageNotifications';
import {Announcements} from './Announcements';
import {SeasonView,EventsView,BattlesView,PlayersView} from './Views';
import {ImperialOpeningControls,ImperialWarRoom} from './ImperialWarRoom';
import {mayReadImperialRoom} from '../domain/warRoomPresentation';
import {grandOpened} from '../domain/retainerStanding';
import {SeasonStatisticsView} from './StatisticsExperience';
import {DetailDialog} from './DetailDialog';
import {numeral} from '../domain/pastSeasons';
import {accessCurrent,detailRequests,detailRevision,type DetailSelection,type EventReturnContext,type EventTab} from './detailNavigation';
import {startSeasonStandingsRefresh} from './seasonStandingsRefresh';
import {SeasonAdministration} from './SeasonAdministration';
const pages:{id:Page;label:string;icon:typeof Shield}[]=[
  {id:'season',label:'Season',icon:Shield},
  {id:'events',label:'Events',icon:Flag},
  {id:'battles',label:'Battles',icon:Swords},
  {id:'players',label:'Players',icon:Users},
  {id:'war-room',label:'War Room',icon:Shield},
  {id:'statistics',label:'Statistics',icon:ChartNoAxesCombined}
];
import {FirstInscriptionCeremony} from './FirstInscription';
import {ceremonyRequired,inscriptionApplies,type FirstInscriptionState} from '../domain/firstInscription';
export interface ViewProps {
  snapshot:LeagueSnapshot;preview:boolean;busy:boolean;repository:LeagueRepository;
  openEvent:(id:string,tab?:EventTab)=>void;openMatch:(id:string,audit?:boolean)=>void;openPlayer:(id:string)=>void;
  act:(action:()=>Promise<void>,message:string)=>Promise<boolean>;enter:()=>void;navigate:(page:Page)=>void;
  refreshStandings?:()=>void;
  /** Read the whole league again now, whatever is already on its way. */ refreshLeague?:()=>void;
}
type DialogState={type:'rules'}|{type:'story'}|{type:'account'}|{type:'favor-admin'}|{type:'season-admin'}|{type:'favors';data:EmperorsFavorBatch}|DetailSelection|null;
/** The written opening belongs to the first Season alone. */
const storyTold=(snapshot:LeagueSnapshot)=>!snapshot.season||snapshot.season.name===season.display.title||snapshot.season.seasonId===season.seasonId;
function pageFromHash():Page|null{return pages.find(p=>'#'+p.id===location.hash.split('/')[0])?.id??null;}
function clearHash(){history.replaceState(null,'',location.pathname+location.search);}
export const BOOTSTRAP_ABORT_RETRY_DELAYS_MS=[1000,2000] as const;
export function App({repository,env=import.meta.env}:{repository:LeagueRepository;env?:ImportMetaEnv}){
  const [snapshot,setSnapshot]=useState(emptySnapshot),[page,setPage]=useState<Page>('season'),[sectionOpen,setSectionOpen]=useState(false),[dialog,setDialog]=useState<DialogState>(null);
  const [actionBusy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const generation=useRef(0),authEpoch=useRef(0),detailRequest=useRef(0),working=useRef(false),navRef=useRef<HTMLDivElement>(null),gateRef=useRef<HTMLElement>(null);
  const snapshotUid=useRef(repository.currentAuthUid?.());
  const currentDialog=useRef(dialog),currentSnapshot=useRef(snapshot);
  currentDialog.current=dialog;currentSnapshot.current=snapshot;
  const [detailActionError,setDetailActionError]=useState<{request:number;revision:string;epoch:number;uid:string|null|undefined;message:string}|null>(null);
  const detailReads=useRef(detailRequests());
  const refreshTask=useRef<{epoch:number;task:Promise<boolean>;cancel:()=>void}|null>(null);
  const [bootstrapAborted,setBootstrapAborted]=useState(false);
  const [standingsRefreshRevision,setStandingsRefreshRevision]=useState(0);
  const accessResolved=useRef(false),previousCanBrowse=useRef(false);
  // The War Room has windows of its own, the Grand Opening first of all.
  const [roomClear,setRoomClear]=useState(false);
  const preview=repository.mode==='preview',busy=actionBusy,canBrowse=canBrowseLeague(snapshot);
  const leagueEntryVisible=loading||snapshot.membership!=='ACTIVE';
  // First Inscription (design 11 section 3.1): inert and absent unless the repository reports an incomplete inscription.
  const [inscription,setInscription]=useState<FirstInscriptionState|null>(null),[inscriptionChecked,setInscriptionChecked]=useState(false),[inscriptionRetry,setInscriptionRetry]=useState(0),[inscriptionError,setInscriptionError]=useState('');
  const applies=inscriptionApplies(repository,snapshot.membership,loading);
  useEffect(()=>{
    setInscription(null);setInscriptionError('');
    if(!applies){setInscriptionChecked(true);return;}
    let live=true;setInscriptionChecked(false);
    repository.firstInscription!().then(state=>{if(live){setInscription(state);setInscriptionChecked(true);}})
      .catch(()=>{if(live){setInscriptionError('The Chronicle could not be reached. Your league access and history are safe.');setInscriptionChecked(true);}});
    return ()=>{live=false;};
  },[applies,snapshot.viewer?.playerId,repository,inscriptionRetry]);
  const ceremonyVisible=!leagueEntryVisible&&(applies&&(!inscriptionChecked||!!inscriptionError||ceremonyRequired(inscription)));
  const blocking=leagueEntryVisible||ceremonyVisible;
  const showSeasonGate=!loading&&snapshot.membership==='ACTIVE'&&!canBrowse;
  const reportError=useCallback((message:string)=>{
    setError(message);
    const selection=currentDialog.current&&'id' in currentDialog.current?currentDialog.current:null;
    setDetailActionError(selection?{request:selection.request,
      revision:detailRevision(currentSnapshot.current,selection,snapshotUid.current),
      epoch:authEpoch.current,uid:repository.currentAuthUid?.(),message}:null);
  },[repository]);
  const refresh=useCallback((force=false)=>{
    const epoch=authEpoch.current;
    const uid=repository.currentAuthUid?.();
    if(!force&&refreshTask.current?.epoch===epoch)return refreshTask.current.task;
    const id=++generation.current;
    refreshTask.current?.cancel();
    const current=()=>id===generation.current&&epoch===authEpoch.current&&repository.currentAuthUid?.()===uid;
    let cancelRetry=()=>{};
    const waitForRetry=(ms:number)=>new Promise<void>(resolve=>{
      const timer=setTimeout(()=>{cancelRetry=()=>{};resolve();},ms);
      cancelRetry=()=>{clearTimeout(timer);resolve();};
    });
    const task=(async()=>{
      try{
        for(let attempt=0;current();attempt++){
          try{
            const data=await repository.load();if(!current())return false;
            setDialog(previous=>previous?.type==='season-admin'&&
              (snapshotUid.current!==uid||currentSnapshot.current.viewer?.playerId!==data.viewer?.playerId||
               data.membership!=='ACTIVE'||data.viewer?.role!=='ADMIN')?null:previous);
            if(!canBrowseLeague(data)){
              detailRequest.current++;detailReads.current.clear();
              // Administration is available before a Season exists or the
              // administrator enrolls. A designated player can reopen just the draw
              // after a redraw, with a new detail read and no wider browsing rights.
              setDialog(previous=>previous?.type==='event'&&previous.controls&&snapshotUid.current===uid&&
                currentSnapshot.current.viewer?.playerId===data.viewer?.playerId&&canCheckDraw(data,previous.id)?
                previous:previous?.type==='season-admin'&&snapshotUid.current===uid&&
                currentSnapshot.current.viewer?.playerId===data.viewer?.playerId&&
                data.membership==='ACTIVE'&&data.viewer?.role==='ADMIN'?
                previous:null);
            }
            snapshotUid.current=uid;
            setSnapshot(data);setBootstrapAborted(false);setError('');setDetailActionError(null);return true;
          }catch(e){
            if(!current())return false;
            if((e as {code?:string}|null)?.code==='functions/aborted'){
              // A revision race invalidates this read, not the authenticated member.
              // Retry the whole load (including membership), never combine partial reads.
              if(attempt<BOOTSTRAP_ABORT_RETRY_DELAYS_MS.length){
                await waitForRetry(BOOTSTRAP_ABORT_RETRY_DELAYS_MS[attempt]);continue;
              }
              setDialog(previous=>previous?.type==='season-admin'||previous?.type==='event'?null:previous);
              setBootstrapAborted(true);reportError('The league changed while loading. Retry to load the latest standings.');
            }else{
              detailRequest.current++;setSnapshot(emptySnapshot());setDialog(null);
              setBootstrapAborted(false);reportError(errorMessage(e));
            }
            return false;
          }
        }
        return false;
      }finally{if(current())setLoading(false);}
    })();
    refreshTask.current={epoch,task,cancel:()=>cancelRetry()};
    void task.finally(()=>{if(refreshTask.current?.task===task)refreshTask.current=null;});
    return task;
  },[repository,reportError]);
  useEffect(()=>{
    void refresh();
    const unsubscribe=repository.onAuthChange(()=>{
      authEpoch.current++;detailReads.current.clear();detailRequest.current++;accessResolved.current=false;previousCanBrowse.current=false;
      setSnapshot(emptySnapshot());setDialog(null);setBootstrapAborted(false);setError('');setLoading(true);void refresh();
    });
    return ()=>{generation.current++;authEpoch.current++;detailRequest.current++;refreshTask.current?.cancel();unsubscribe();};
  },[repository,refresh]);
  useEffect(()=>{
    if(preview||!canBrowse||!sectionOpen||page!=='season'||!snapshot.season)return;
    const updates=startSeasonStandingsRefresh({refresh,
      visible:()=>document.visibilityState==='visible',available:()=>!working.current});
    window.addEventListener('focus',updates.wake);
    document.addEventListener('visibilitychange',updates.wake);
    return()=>{updates.stop();window.removeEventListener('focus',updates.wake);
      document.removeEventListener('visibilitychange',updates.wake);};
  },[preview,canBrowse,sectionOpen,page,snapshot.viewer?.playerId,snapshot.season?.seasonId,standingsRefreshRevision,refresh]);
  // When a window of an Event opens or closes, the league is read again: a pairing or a place may have changed with it.
  const moments=canBrowse?eventMoments(snapshot):[],clock=useScheduleClock(moments),passed=moments.filter(value=>Date.parse(value??'')<=clock).length;
  const passedBefore=useRef<{moments:string;passed:number}|null>(null);
  useEffect(()=>{
    const before=passedBefore.current,own=moments.join();passedBefore.current={moments:own,passed};
    if(!preview&&before?.moments===own&&before.passed<passed&&document.visibilityState==='visible'&&!working.current)void refresh();
  },[passed,moments.join()]);// eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{
    const syncLocation=()=>{
      detailRequest.current++;setDialog(null);
      const next=pageFromHash();
      if(loading)return;
      if(!canBrowse){
        setPage('season');setSectionOpen(false);
        if(next)clearHash();
        if(snapshot.membership==='ACTIVE')requestAnimationFrame(()=>gateRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
        return;
      }
      setPage(next??'season');setSectionOpen(next!==null);
      // A step within the same page, such as closing the Chronicle, stays where it is.
      if(next&&!(sectionOpen&&next===page))requestAnimationFrame(()=>navRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
    };
    addEventListener('hashchange',syncLocation);addEventListener('popstate',syncLocation);
    return ()=>{removeEventListener('hashchange',syncLocation);removeEventListener('popstate',syncLocation);};
  },[canBrowse,loading,snapshot.membership,page,sectionOpen]);
  useEffect(()=>{
    if(loading)return;
    if(!canBrowse){
      const requested=pageFromHash();
      previousCanBrowse.current=false;accessResolved.current=true;setPage('season');setSectionOpen(false);
      if(requested){clearHash();if(snapshot.membership==='ACTIVE')requestAnimationFrame(()=>gateRef.current?.scrollIntoView({block:'start'}));}
      return;
    }
    if(!accessResolved.current||!previousCanBrowse.current){
      const requested=pageFromHash();
      setPage(requested??'season');setSectionOpen(true);
      requestAnimationFrame(()=>navRef.current?.scrollIntoView({block:'start'}));
    }
    previousCanBrowse.current=true;accessResolved.current=true;
  },[canBrowse,loading,snapshot.membership]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),6000);return ()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{
    if(snapshot.membership!=='ACTIVE'||snapshot.viewer?.role!=='ADMIN')
      setDialog(previous=>previous?.type==='season-admin'?null:previous);
  },[snapshot.membership,snapshot.viewer?.role]);
  const openSection=(next:Page)=>{
    if(!canBrowse){
      detailRequest.current++;setPage('season');setSectionOpen(false);setDialog(null);clearHash();
      if(snapshot.membership==='ACTIVE')requestAnimationFrame(()=>gateRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
      return;
    }
    detailRequest.current++;setPage(next);setSectionOpen(true);setDialog(null);
    if(location.hash!=='#'+next)location.hash=next;
    requestAnimationFrame(()=>navRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
  };
  const returnHome=()=>{
    detailRequest.current++;setSectionOpen(false);setPage('season');setDialog(null);clearHash();
    scrollTo({top:0,behavior:'smooth'});
  };
  const navigate=(next:Page)=>openSection(next);
  const act=async(action:()=>Promise<void>,message:string)=>{
    if(working.current)return false;working.current=true;setBusy(true);setError('');setDetailActionError(null);
    const epoch=authEpoch.current,uid=repository.currentAuthUid?.();
    const selection=currentDialog.current&&'id' in currentDialog.current?currentDialog.current:null;
    const revision=selection?detailRevision(currentSnapshot.current,selection,snapshotUid.current):'';
    try{
      if(selection&&!accessCurrent(repository,snapshotUid.current))throw Error('Your account changed. Reopen the current selection.');
      await action();const loaded=await refresh(true);if(loaded&&epoch===authEpoch.current&&accessCurrent(repository,uid)){
      setNotice(message+(preview?' (Preview only.)':''));setStandingsRefreshRevision(revision=>revision+1);
    }return loaded;}
    catch(e){
      if(epoch!==authEpoch.current||!accessCurrent(repository,uid))return false;
      if(selection&&(selection.request!==detailRequest.current||
        revision!==detailRevision(currentSnapshot.current,selection,snapshotUid.current)))return false;
      if(selection)reportError(errorMessage(e));else setError(errorMessage(e));
      return false;
    }
    finally{working.current=false;setBusy(false);}
  };
  const generateFavors=async(batchName:string,count:number)=>{
    if(working.current)return;
    working.current=true;setBusy(true);setError('');
    try{
      const batch=await repository.generateEmperorsFavors(batchName,count);
      setDialog({type:'favors',data:batch});
      setNotice(`${batch.count} Emperor's Favors created. Print them now; the codes are not stored in readable form.`);
    }catch(e){setError(errorMessage(e));}
    finally{working.current=false;setBusy(false);}
  };
  const detail=async(type:'event'|'match'|'player',id:string,openChronicle=false,returnEvent?:EventReturnContext,eventTab?:EventTab,room?:DetailSelection['room'],controls=false)=>{
    if(!(canBrowse||type==='event'&&controls&&canCheckDraw(snapshot,id))||repository.currentAuthUid?.()!==snapshotUid.current){
      if(snapshot.membership==='ACTIVE')requestAnimationFrame(()=>gateRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
      return;
    }
    setError('');setDialog({type,id,request:++detailRequest.current,openChronicle,returnEvent,eventTab,room,controls});
  };
  // Only an explicit Event-dialog link carries return context. Front-page and
  // Ledger entry points remain ordinary, independent Battle selections.
  const openMatchFromEvent=(origin:DetailSelection,id:string,tab:EventTab,audit?:boolean)=>{
    if(currentDialog.current!==origin||origin.type!=='event')return;
    void detail('match',id,false,{id:origin.id,tab,audit,uid:snapshotUid.current,
      playerId:snapshot.viewer?.playerId,seasonId:snapshot.season?.seasonId,epoch:authEpoch.current});
  };
  const closeDetail=(selection:DetailSelection)=>{
    if(currentDialog.current!==selection)return;
    const origin=selection.type==='match'?selection.returnEvent:undefined;
    const request=++detailRequest.current;
    const current=currentSnapshot.current;
    const valid=origin&&origin.epoch===authEpoch.current&&origin.uid===snapshotUid.current&&
      accessCurrent(repository,origin.uid)&&canBrowseLeague(current)&&origin.playerId===current.viewer?.playerId&&
      origin.seasonId===current.season?.seasonId&&current.events.some(event=>event.eventId===origin.id);
    setDialog(valid&&origin?{type:'event',id:origin.id,request,eventTab:origin.tab}:null);
    setError('');setDetailActionError(null);
  };
  const enter=()=>{
    if(snapshot.membership!=='ACTIVE')return;
    if(snapshot.season)void act(()=>repository.enterSeason(snapshot.season!.seasonId),'You have entered the season.');
  };
  const openEvent=(id:string,tab?:EventTab)=>{void detail('event',id,false,undefined,tab);},openMatch=(id:string)=>{void detail('match',id);},openPlayer=(id:string)=>{void detail('player',id);};
  const openHonours=()=>{if(snapshot.viewer)void detail('player',snapshot.viewer.playerId,true);};
  const props:ViewProps={snapshot,preview,busy,repository,openEvent,openMatch,openPlayer,act,enter,navigate,
    refreshStandings:()=>{if(!working.current)void refresh();},
    refreshLeague:()=>{if(!working.current)void refresh(true);}};
  // Dialog state must not rebuild a hundreds-row archive beneath the modal.
  // Captured handlers depend on these same public/auth inputs and mutable refs.
  // One destination: Players, and from the Grand Opening on the Living War Room (design 12 §15.1). Either address leads to the one that is
  // there. Before the opening nothing here speaks of the other.
  const opened=grandOpened(snapshot,env),shownPage:Page=page==='players'||page==='war-room'?opened?'war-room':'players':page;
  useEffect(()=>{
    // The other address of the same destination is corrected in place: no step in the history.
    if(!loading&&canBrowse&&sectionOpen&&['#players','#war-room'].includes(location.hash.split('/')[0])&&location.hash.split('/')[0]!=='#'+shownPage&&page!==shownPage)
      history.replaceState(history.state,'',location.pathname+location.search+'#'+shownPage);
  },[loading,canBrowse,sectionOpen,page,shownPage]);
  const pageContent=useMemo(()=>shownPage==='events'?<EventsView {...props}/>:shownPage==='battles'?<BattlesView {...props}/>:shownPage==='players'?<PlayersView snapshot={snapshot} profile={(id,choose,chronicle)=><DetailDialog key={id} {...props} inline chronicleRoute={chronicle} openPlayer={choose}
    authUid={snapshotUid.current} selection={{type:'player',id,request:0}} requests={detailReads.current} onClose={()=>{}}/>}/>:shownPage==='statistics'?<SeasonStatisticsView snapshot={snapshot} preview={preview} repository={repository} openPlayer={openPlayer} openMatch={openMatch}/>:shownPage==='war-room'?(mayReadImperialRoom(snapshot,repository,snapshotUid.current,env)?<ImperialWarRoom
    key={JSON.stringify([snapshotUid.current,snapshot.viewer?.playerId,snapshot.season?.seasonId])} {...props} onClear={setRoomClear} authUid={snapshotUid.current}
    openProfile={(id,context,pair)=>void detail('player',id,false,undefined,undefined,{...context,pair})}/>:
    <p role="status">The War Room could not be verified for this account. Reload to try again.</p>):<SeasonView {...props} onRules={()=>setDialog({type:'rules'})} onAdminister={()=>setDialog({type:'season-admin'})}/>,[snapshot,page,preview,busy,repository]);
  // On the menu under the name, which every page has, as well as behind the crown of the Season.
  const waiting=canBrowse&&snapshot.membership==='ACTIVE'&&snapshot.viewer?.role==='ADMIN'?awaitingEmperor(snapshot,clock):[];
  const agenda=<EmperorsAgenda items={waiting} open={item=>void detail(item.eventId?'event':'match',(item.eventId??item.matchId)!,false,undefined,undefined,undefined,true)}/>;
  const title=dialog?.type==='rules'?'The rules of the campaign':dialog?.type==='story'?season.display.title:dialog?.type==='account'?'Your league identity':dialog?.type==='favor-admin'?"Issue Emperor's Favors":dialog?.type==='season-admin'?'Season administration':dialog?.type==='favors'?dialog.data.batchName:'';
  const showContent=sectionOpen||showSeasonGate||(!leagueEntryVisible&&!!error);
  const visibleDetailActionError=dialog&&'id' in dialog&&detailActionError?.request===dialog.request&&
    detailActionError.epoch===authEpoch.current&&accessCurrent(repository,detailActionError.uid)&&
    detailActionError.revision===detailRevision(snapshot,dialog,snapshotUid.current)?detailActionError.message:undefined;
  return <>
    <div className={leagueEntryVisible?'league-entry-underlay':''} inert={leagueEntryVisible}>
      {showContent&&<a className="skip" href="#main-content">Skip to content</a>}
      {preview&&<div className="preview-bar"><span>DESIGN PREVIEW</span> Sample standings, battles and statistics · Changes last only for this visit.</div>}
      <div className="landing-stage">
        <header className="site-header"><div className="header-inner">
          <div className="header-action"><FrontPageNotifications key={`${snapshot.membership}:${snapshot.viewer?.playerId??'anonymous'}`} {...props} openHonours={openHonours}/></div>
          <a className="brand" href="/" onClick={e=>{e.preventDefault();returnHome();}}><span className="brand-top">{brand.name}</span><span className="brand-bottom">AN AGE OF EMPIRES II LEAGUE</span></a>
          <div className="header-account">{snapshot.viewer?<button className="profile-button" title={waiting.length?`${waiting.length} waiting for you`:undefined} onClick={()=>setDialog({type:'account'})}><Avatar player={snapshot.viewer}/>{waiting.length>0&&<b className="profile-waiting"><span aria-hidden="true">{waiting.length}</span><span className="visually-hidden">{waiting.length} waiting for you: </span></b>}<span>{snapshot.viewer.steamName}</span></button>:<span className="sign-in"><Shield size={16}/>League gate</span>}</div>
        </div></header>
        <Hero snapshot={snapshot} canBrowse={canBrowse} onStory={()=>setDialog({type:'story'})} openEvent={openEvent}/>
      </div>
      {/* The navigation itself stays in sight, so the place where it begins is what a chosen section scrolls to. */}
      <div ref={navRef}/>
      <nav className="main-nav stone-nav" aria-label="League navigation">
        {pages.filter(p=>p.id!==(opened?'players':'war-room')).map(({id,label})=>
          <a key={id} className={'nav-item '+(!canBrowse?'nav-gated ':'')+(sectionOpen&&shownPage===id?'active':'')} href={'#'+id} aria-current={sectionOpen&&shownPage===id?'page':undefined} aria-disabled={!canBrowse||undefined} title={!canBrowse?'Enter the current season to unlock the league':undefined} onClick={e=>{e.preventDefault();openSection(id);}}><span>{label}</span></a>)}
      </nav>
      {showContent&&<div className="content-region"><div className="content-shell">
        <main id="main-content" tabIndex={-1}>
          {error&&!leagueEntryVisible&&<div className="alert" role="alert"><span>{error}</span><button onClick={()=>void refresh()}>Retry</button><button aria-label="Dismiss error" onClick={()=>setError('')}>×</button></div>}
          {loading?<div className="loading" role="status"><LoaderCircle className="spin"/>Gathering the banners…</div>:showSeasonGate?
            <><SeasonAccessGate gateRef={gateRef} snapshot={snapshot} busy={busy} enter={enter}/>
            {!preview&&snapshot.events.filter(event=>canCheckDraw(snapshot,event.eventId)).map(event=>
              <button type="button" key={event.eventId} onClick={()=>void detail('event',event.eventId,false,undefined,undefined,undefined,true)}>
                Check draw · {event.title}</button>)}</>:
            pageContent}
        </main>
        <footer className="site-footer"><span>AGE OF FRIENDS{snapshot.season?' · SEASON '+numeral(snapshot.seasonPlan?.number??1):''}</span><span>A private Age of Empires II: DE league</span></footer>
      </div></div>}
    </div>
    {leagueEntryVisible&&<LeagueEntryGate snapshot={snapshot} loading={loading} preview={preview} busy={busy} repository={repository} act={act} error={error} bootstrapAborted={bootstrapAborted} retry={()=>void refresh()}/>}
    {ceremonyVisible&&(inscription&&ceremonyRequired(inscription)&&snapshot.viewer?
      <FirstInscriptionCeremony key={snapshot.viewer.playerId} repository={repository} initial={inscription} viewerName={snapshot.viewer.steamName} hasHistory={snapshot.hasLeagueHistory} canOpenChronicle={canBrowse}
        signOut={()=>void act(()=>repository.signOut(),'Signed out.')}
        onFinished={(done,openChronicle)=>{setInscription(done);if(openChronicle&&snapshot.viewer)void detail('player',snapshot.viewer.playerId,true);}}/>:
      <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="inscription-wait-title">
        <AofSeal variant="full" tone="ceremonial" size={72}/>
        <h1 id="inscription-wait-title">{inscriptionError?'The book will not open':'Opening the Chronicle…'}</h1>
        {inscriptionError&&<p className="league-entry-lead" role="alert">{inscriptionError}</p>}
        <div className="league-entry-actions">
          {inscriptionError&&<button className="league-entry-primary" onClick={()=>setInscriptionRetry(n=>n+1)}>Try again</button>}
          <button className="league-entry-secondary" onClick={()=>void act(()=>repository.signOut(),'Signed out.')}>Sign out</button></div>
      </section></div>)}
    {snapshot.viewer&&<Announcements key={'announcements:'+snapshot.viewer.playerId+':'+shownPage+':'+sectionOpen} rows={(snapshot.announcements??[]).filter(row=>row.surface===shownPage)} playerId={snapshot.viewer.playerId}
      open={canBrowse&&sectionOpen&&!loading&&!blocking&&!dialog&&(shownPage!=='war-room'||roomClear)} openEvent={openEvent} openMatch={openMatch}/>}
    {notice&&<div className="toast" role="status"><Check size={17}/>{notice}</div>}
    {busy&&<div className="working" role="status"><LoaderCircle size={16} className="spin"/>Working…</div>}
    {dialog&&'id' in dialog?<DetailDialog key={dialog.type+':'+dialog.id+(dialog.room?':'+dialog.request:'')} {...props} actionError={visibleDetailActionError} authUid={snapshotUid.current} selection={dialog} requests={detailReads.current} openMatchFromEvent={dialog.type==='event'?(id,tab,audit)=>openMatchFromEvent(dialog,id,tab,audit):undefined} onClose={()=>closeDetail(dialog)}/>:dialog&&<Modal key={dialog.type} title={title} wide={['favor-admin','favors','season-admin'].includes(dialog.type)} onClose={()=>{detailRequest.current++;setDialog(null);setError('');}}>
      {error&&<div className="alert" role="alert">{error}</div>}
      {dialog.type==='rules'?<Rules/>:dialog.type==='story'?<article className="story"><span className="eyebrow">SEASON I</span>{season.story.brief.map(p=><p key={p}>{p}</p>)}</article>:
       dialog.type==='account'?<><div className="account-heading">{snapshot.viewer&&<Avatar player={snapshot.viewer} large/>}<div><h3>{snapshot.viewer?.steamName}</h3><dl className="account-facts"><div><dt>League role</dt><dd>{snapshot.membership!=='ACTIVE'?snapshot.membership.toLowerCase():snapshot.viewer?.role==='ADMIN'?'Administrator':'Member'}</dd></div>
         {snapshot.membership==='ACTIVE'&&<div><dt>Title</dt><dd>{snapshot.viewer&&snapshot.viewer.playerId===snapshot.emperor?.playerId?'Emperor':'Retainer'}</dd></div>}</dl></div></div>{agenda}<p>Your league identity persists between seasons.</p><div className="stack">{snapshot.membership==='ACTIVE'&&<button className="primary" onClick={()=>snapshot.viewer&&openPlayer(snapshot.viewer.playerId)}>View profile</button>}{snapshot.viewer?.role==='ADMIN'&&<button className="primary" onClick={()=>setDialog({type:'favor-admin'})}>Issue Emperor's Favors</button>}{snapshot.membership==='ACTIVE'&&snapshot.viewer?.role==='ADMIN'&&!preview&&<button className="primary" onClick={()=>setDialog({type:'season-admin'})}>Season administration</button>}<button className="text-button" onClick={()=>void act(()=>repository.signOut(),'Signed out.')}><LogOut size={16}/>Sign out</button></div></>:
       dialog.type==='favor-admin'?<FavorGeneratorForm busy={busy} onGenerate={generateFavors}/>:
       dialog.type==='season-admin'?<>{agenda}<SeasonAdministration {...props} authUid={snapshotUid.current}/>
         {/* The Emperor opens the War Room here, and the opening leads into the room. */}
         {canBrowse&&!opened&&<ImperialOpeningControls {...props} env={env} authUid={snapshotUid.current} onOpened={()=>void refresh().then(()=>openSection('war-room'))}/>}</>:
       dialog.type==='favors'?<FavorBatchSheet batch={dialog.data}/>:
       null}
    </Modal>}
  </>;
}
/** What waits for the Emperor, named and one click away. */
function EmperorsAgenda({items,open}:{items:ReturnType<typeof awaitingEmperor>;open:(item:ReturnType<typeof awaitingEmperor>[number])=>void}){
  return items.length?<section className="emperors-agenda" aria-label="Waiting for you"><h3>Waiting for you</h3><ul>{items.map(item=>
    <li key={item.key}><button type="button" onClick={()=>open(item)}>{item.text}<ArrowRight size={16} aria-hidden="true"/></button></li>)}</ul></section>:null;
}
function LeagueEntryGate({snapshot,loading,preview,busy,repository,act,error,bootstrapAborted,retry}:{snapshot:LeagueSnapshot;loading:boolean;preview:boolean;busy:boolean;repository:LeagueRepository;act:ViewProps['act'];error:string;bootstrapAborted:boolean;retry:()=>void}){
  const [name,setName]=useState(''),[discord,setDiscord]=useState(''),[favor,setFavor]=useState('');
  const favorReady=/^[A-HJ-NP-Z2-9]{6}$/.test(favor);
  const steam=()=>{void act(()=>repository.signIn(),preview?'Preview Steam identity selected.':'Signed in with Steam.');};
  const signOut=()=>{void act(()=>repository.signOut(),'Signed out.');};
  if(loading)return <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="league-entry-title"><AofSeal variant="full" tone="ceremonial" size={104} className="league-entry-seal"/><h1 id="league-entry-title">Age of Friends</h1><div className="league-entry-loading" role="status">Opening the league…</div></section></div>;
  if(bootstrapAborted)return <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="league-entry-title"><Shield className="league-entry-mark" strokeWidth={1}/><h1 id="league-entry-title">The league is updating</h1><p className="league-entry-lead" role="alert">{error}</p><button className="league-entry-primary" disabled={busy} onClick={retry}>Retry</button></section></div>;
  if(snapshot.membership==='SIGNED_OUT')return <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="league-entry-title"><Shield className="league-entry-mark" strokeWidth={1}/><span className="eyebrow">AGE OF FRIENDS · PRIVATE LEAGUE</span><h1 id="league-entry-title">Enter the league</h1><p className="league-entry-lead">New here? Ask an administrator for an Emperor’s Favor, your invitation code. You enter it once, after signing in with Steam.</p><div className="league-entry-rule"/><div className="league-entry-actions"><button className="league-entry-primary" disabled={busy} onClick={steam}>Sign in with Steam<ArrowRight size={18}/></button></div>{error&&<div className="league-entry-error" role="alert">{error}</div>}</section></div>;
  if(snapshot.membership==='UNLINKED')return <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="league-entry-title"><AofSeal variant="full" tone="ceremonial" size={104} className="league-entry-seal"/><span className="eyebrow">THE EMPEROR'S FAVOR</span><h1 id="league-entry-title">Present your Favor</h1><p className="league-entry-lead">Steam has identified your account. Admission to Age of Friends now requires a one-use Favor issued by an administrator.</p><form className="league-entry-form" onSubmit={e=>{e.preventDefault();void act(()=>repository.requestMembership(name.trim(),discord.trim(),favor),'Your Favor has been accepted.');}}><label className="favor-field">Emperor's Favor<input className="favor-code-input" required maxLength={6} value={favor} onChange={e=>setFavor(e.target.value.toUpperCase().replace(/[\s-]+/g,'').slice(0,6))} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} placeholder="K7M4Q9"/></label><p className="favor-help">Six characters · I, O, 0 and 1 are never used.{preview&&<> · Preview Favor: <strong>K7M4Q9</strong></>}</p><div className="league-entry-rule"/><span className="eyebrow">YOUR LEAGUE IDENTITY</span><label>League alias<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} autoComplete="nickname" placeholder="Your league alias"/></label><p className="favor-help">Your verified Steam name is appended to your league alias. Earlier Steam names are retained for recording identification.</p><label>Discord name · optional<input maxLength={100} value={discord} onChange={e=>setDiscord(e.target.value)} placeholder="Your Discord name"/></label><button className="league-entry-primary" disabled={busy||!name.trim()||!favorReady}>Invoke the Favor<ArrowRight size={18}/></button></form>{error&&<div className="league-entry-error" role="alert">{error}</div>}<button className="league-entry-secondary" disabled={busy} onClick={signOut}>Use another Steam account</button></section></div>;
  if(snapshot.membership==='PENDING')return <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="league-entry-title"><Shield className="league-entry-mark" strokeWidth={1}/><span className="eyebrow">LEAGUE MEMBERSHIP</span><h1 id="league-entry-title">Banner awaiting approval</h1><p className="league-entry-lead">This older membership request still requires administrator approval before the league can be entered.</p><div className="league-entry-status">Membership request pending</div>{error&&<div className="league-entry-error" role="alert">{error}</div>}<button className="league-entry-secondary" disabled={busy} onClick={signOut}>Sign out</button></section></div>;
  return <div className="league-entry-overlay"><section className="league-entry-slab" role="dialog" aria-modal="true" aria-labelledby="league-entry-title"><Shield className="league-entry-mark" strokeWidth={1}/><span className="eyebrow">LEAGUE MEMBERSHIP</span><h1 id="league-entry-title">The gate is closed</h1><p className="league-entry-lead">Your league membership is not currently active. Contact the league administrator to restore access.</p><div className="league-entry-status">{snapshot.membership.replaceAll('_',' ')}</div>{error&&<div className="league-entry-error" role="alert">{error}</div>}<button className="league-entry-secondary" disabled={busy} onClick={signOut}>Sign out</button></section></div>;
}
function FavorGeneratorForm({busy,onGenerate}:{busy:boolean;onGenerate:(batchName:string,count:number)=>void}){
  const [batchName,setBatchName]=useState('Founding Fifteen'),[count,setCount]=useState(15);
  return <form className="favor-generator" onSubmit={e=>{e.preventDefault();onGenerate(batchName.trim(),count);}}>
    <p>Create one-use six-character Favors. The readable codes are returned only once, immediately after generation.</p>
    <label>Batch name<input required maxLength={80} value={batchName} onChange={e=>setBatchName(e.target.value)} /></label>
    <label>Number of Favors<input required type="number" min={1} max={50} value={count} onChange={e=>setCount(Number(e.target.value))}/></label>
    <div className="subtle-box">The first batch defaults to 15. Later batches can contain 1–50 Favors each.</div>
    <button className="primary" disabled={busy||!batchName.trim()||!Number.isInteger(count)||count<1||count>50}>Create Favors</button>
  </form>;
}
function FavorBatchSheet({batch}:{batch:EmperorsFavorBatch}){
  return <div className="favor-batch">
    <div className="favor-batch-actions"><p><strong>{batch.count} Favors created.</strong> Print or securely record them now. The six-character codes cannot be recovered from the database later.</p><button className="primary" onClick={()=>window.print()}>Print Favors</button></div>
    <div className="favor-print-sheet">{batch.favors.map(favor=><article className="favor-card" key={favor.serialNumber}>
      <span className="favor-card-brand">AGE OF FRIENDS</span>
      <span className="favor-card-kicker">THE EMPEROR'S FAVOR</span>
      <h3>{favor.emperor}</h3>
      <p>By decree, the bearer of this Favor may raise a banner within the League.</p>
      <strong className="favor-card-code">{favor.code}</strong>
      <span className="favor-card-number">{favor.printLabel}</span>
      <small>{batch.batchName} · This Favor may be invoked once.</small>
    </article>)}</div>
  </div>;
}
function SeasonAccessGate({gateRef,snapshot,busy,enter}:{gateRef:Ref<HTMLElement>;snapshot:LeagueSnapshot;busy:boolean;enter:()=>void}){
  if(!snapshot.season)return <section ref={gateRef} className="season-access-gate" aria-labelledby="season-access-title"><div className="season-access-card"><Sigil kind="flag" size={42}/><span className="eyebrow">BETWEEN CAMPAIGNS</span><h1 id="season-access-title">The next season is being prepared</h1><p>Your league identity is ready. Season entry will open when the next campaign is announced.</p><div className="season-access-actions"><p className="season-access-note">Return when the next campaign is called.</p></div></div></section>;
  return <section ref={gateRef} className="season-access-gate" aria-labelledby="season-access-title"><div className="season-access-card"><Sigil kind="flag" size={42}/><span className="eyebrow">THE CURRENT CAMPAIGN</span><h1 id="season-access-title">Enter {snapshot.season.name}</h1><p>Your league banner is raised. Enter the current season to unlock its standings, events, battles, players and statistics.</p><div className="season-access-actions"><button className="season-access-primary" disabled={busy} onClick={enter}>Enter Season {numeral(snapshot.seasonPlan?.number??1)}<ArrowRight size={18}/></button><p className="season-access-note">One league identity. A fresh entry for every season.</p></div></div></section>;
}
/** The Season's own story, and the next Event once there is one. Nothing stands here that does not exist. */
function Hero({snapshot,canBrowse,onStory,openEvent}:{snapshot:LeagueSnapshot;canBrowse:boolean;onStory:()=>void;openEvent:(id:string)=>void}){
  const now=useScheduleClock(eventMoments(snapshot)),next=canBrowse?currentLeagueEvent(snapshot,now):undefined;
  const [at,setSlide]=useState(0),[paused,setPaused]=useState(false),[interacting,setInteracting]=useState(false),[failedArtwork,setFailedArtwork]=useState<string|null>(null);
  const seasonArt=(import.meta.env?.BASE_URL??'/')+'artwork/season-fiefdom.png',told=storyTold(snapshot);
  const slide=next?at:0,artwork=slide?eventBanner(next!)??seasonArt:seasonArt;
  useEffect(()=>{if(!next||paused||interacting||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const timer=setInterval(()=>setSlide(s=>1-s),12000);return ()=>clearInterval(timer);},[!next,paused,interacting]);
  const change=()=>{setSlide(1-slide);setPaused(true);};
  return <section className="hero" aria-label="League news" aria-roledescription={next?'carousel':undefined} onMouseEnter={()=>setInteracting(true)} onMouseLeave={()=>setInteracting(false)} onFocus={()=>setInteracting(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setInteracting(false);}}>
    {failedArtwork!==artwork&&<img key={artwork} src={artwork} alt="" fetchPriority="high" onError={()=>setFailedArtwork(artwork)}/>}
    <div className="hero-shade"/><div className="hero-content" key={slide}>{slide?<><span className="eyebrow">THE NEXT EVENT · {publishedEventTime(next!.startsAt,next!.timezone)}</span><h2>{next!.title}</h2>{next!.motto&&<p>{next!.motto}</p>}
        <button className="hero-link" onClick={()=>openEvent(next!.eventId)}>View the Event<ArrowRight size={17}/></button></>:
      <><span className="eyebrow">{told?'SEASON I · THE FIRST CAMPAIGN':`SEASON ${numeral(snapshot.seasonPlan?.number??1)}`}</span><h2>{told?<>THE FIEFDOM<br/>OF BAD NEIGHBORS</>:snapshot.season!.name}</h2>
        {told&&<><p>{season.display.tagline}</p><button className="hero-link" onClick={onStory}>Read the opening story<ArrowRight size={17}/></button></>}</>}</div>
    {next&&<div className="hero-bottom"><div className="carousel-controls"><button aria-label="Previous story" onClick={change}><ChevronLeft size={17}/></button>{[0,1].map(i=><button key={i} className={'slide-dot '+(slide===i?'active':'')} aria-label={i?'Show the next Event':'Show the Season'} aria-pressed={slide===i} onClick={()=>{setSlide(i);setPaused(true);}}/>)}<button aria-label="Next story" onClick={change}><ChevronRight size={17}/></button><button aria-label={paused?'Play stories':'Pause stories'} onClick={()=>setPaused(!paused)}>{paused?<Play size={13}/>:<Pause size={13}/>}</button></div></div>}
  </section>;
}
function Rules(){
  const rows=[
    ['The campaign','League → Season → Event → Battle → Game. A Battle is one meeting, a Warmup or a Main Battle, and can hold several Games; each recording is one Game. The Battles page shows the Battles still to be played and those already fought.'],
    ['Raise your banner','Join the league once, enter each season separately, then answer each event invitation. Check in on event day.'],
    ['The two acts','Act I is a 1v1 warm-up of approximately 30 minutes. Act II is the main event. The approved Game plan determines opponents and teams.'],
    ['Civilizations','Civilization drafting happens inside Age of Friends. Event rules decide the pool, turn order, uniqueness within a Game, and whether a civilization may be reused later in the same Battle.'],
    ['After the battle','Keep your .aoe2record locally. Upload it when replay submission is available. There are no manual post-match statistics forms.'],
    ['Results and corrections','Qualified results become final directly. Use the small dispute option on a completed Game to request a correction.'],
    ['Points and legacy','Season Points and Gold are separate. Season Points reset; your player identity persists.']
  ];
  return <div className="rules">{rows.map(([heading,body])=><section key={heading}><h3>{heading}</h3><p>{body}</p></section>)}</div>;
}
function errorMessage(error:unknown){
  if(error instanceof Error){if(error.message.includes('popup-closed'))return 'Sign-in was closed. Try again when you’re ready.';if(error.message.includes('popup-blocked'))return 'Allow the sign-in window in your browser, then try again.';return error.message;}
  return 'Something went wrong. Please try again.';
}

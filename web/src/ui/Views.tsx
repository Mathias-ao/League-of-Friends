import {BattleFront} from './BattleFront';
import {PublishDialog} from './EventSummary';
import {reasonText,recordingLabel} from '../domain/recordingState';
import {PrivateProgression} from './PrivateProgression';
import {privateProgressionEnabled} from '../domain/privateProgression';
import {PrivatePersonalityHistory} from './PrivatePersonalityHistory';
import {PlayerLivingHistory} from './PlayerLivingHistory';
import {RetainerGallery} from './RetainerGallery';
import {SeasonArchive,SeasonBreak} from './SeasonArchive';
import {SEASON_ARCHIVE_SHOWN} from '../domain/pastSeasons';
import {SeasonCampaign} from './SeasonCampaign';
import {livingHistoryEnabled} from '../domain/livingHistory';
import {PrivateGameplayPreview} from './PrivateGameplayPreview';
import {gameplayCandidatesEnabled,gameplayPreviewEnabled} from '../domain/gameplayPreview';
import {privateHistoryEnabled} from '../domain/privateHistory';
import {EmperorCampaignControls} from './EmperorCampaignControls';
import {EventPanoramas} from './EventPanoramas';
import {battleControls,EmperorBattleControls} from './EmperorControls';
import {BattleOverlay} from './BattleOverlay';
import {BattleRegister} from './BattleRegister';
import type {GameStatistics} from '../domain/statistics';
import {LateWarmupReview} from './EventLifecycle';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {formatLeaguePoints,mainVictoryPoints,seasonPointsFor} from "../domain/seasonPoints";
import {chooseRecording,fingerprint,readRecordingUpload,receiptActive,receiptText,trackRecordingUpload} from '../domain/recordingSubmission';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Crown,Check,Shield,Upload} from 'lucide-react';
import {formatName,type MatchDetail,type PlayerProfile,type RecordingUploadReceipt,type EventRecord} from '../domain/league';
import {civilizationById,civilizationName} from '../data/civilizations';
import {Avatar,DateLabel,Empty,Sigil} from './Primitives';
import type {ViewProps} from './App';

export function SeasonView({archiveShown=SEASON_ARCHIVE_SHOWN,...props}:ViewProps&{onRules:()=>void;onAdminister?:()=>void;archiveShown?:boolean}){
  const {snapshot,repository,openPlayer,openMatch}=props,seasons=archiveShown?snapshot.pastSeasons??[]:[];
  const archive={seasons,repository,openPlayer,openMatch,viewerId:snapshot.viewer?.playerId};
  if(!snapshot.season)return <SeasonBreak {...archive} onAdminister={snapshot.viewer?.role==='ADMIN'?props.onAdminister:undefined}/>;
  return <><SeasonCampaign {...props}/>{seasons.length>0&&<SeasonArchive {...archive} below title={<h2>Past Seasons</h2>}/>}</>;
}
export function EventsView(props:ViewProps){
  const {snapshot,openEvent,repository,act,busy}=props,[draft,setDraft]=useState<EventRecord|null>(null);
  const mayPublish=snapshot.viewer?.role==='ADMIN'&&!props.preview&&!!repository.publishEvent;
  return <section className="event-hall">
    {draft&&mayPublish&&<PublishDialog eventId={draft.eventId} title={draft.title} season={snapshot.season?.name} repository={repository} act={act} busy={busy} onClose={()=>setDraft(null)} onPublished={()=>setDraft(null)}/>}
    <h1 className="visually-hidden">Events</h1>
    {snapshot.viewer?.role==='ADMIN'&&<EmperorCampaignControls {...props}/>}
    <EventPanoramas publish={mayPublish?setDraft:undefined} snapshot={snapshot} openEvent={openEvent} empty={snapshot.season?<Empty title="No Event has been announced" icon="flag">Announced Events appear here.</Empty>:
      <Empty title="Between two Seasons" icon="flag">Events return when the Emperor opens the next Season.</Empty>}/>
  </section>;
}
export function BattlesView({snapshot,openMatch,openEvent,navigate}:ViewProps){
  return <BattleRegister snapshot={snapshot} openMatch={openMatch} openEvent={openEvent} navigate={navigate}/>;
}
export function PlayersView({snapshot,profile}:Pick<ViewProps,'snapshot'>&Pick<Parameters<typeof RetainerGallery>[0],'profile'>){
  return <RetainerGallery snapshot={snapshot} profile={profile}/>;
}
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
  const playerName=(playerId:string)=>data.match.participants.find(player=>player.playerId===playerId)?.steamName??'Unknown player';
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

function ReplayConclusion({data,game,repository,onUpdated,onViewStatistics,compact=false,droppedFile,processed=false,admin=false}:{admin?:boolean;processed?:boolean;compact?:boolean;droppedFile?:{gameId:string;file:File}|null;onViewStatistics?:()=>void;data:MatchDetail;game:MatchDetail['games'][number];repository:ViewProps['repository'];onUpdated:()=>void}){
  const inputRef=useRef<HTMLInputElement>(null),uploading=useRef(false),lastReady=useRef<string|null>(null);
  const actionRevision=useRef(0),submittedId=useRef<string|null>(null);
  const unknownSince=useRef<number|null>(null),earlier=useRef<string|null>(null),read=useRef(false),sentFile=useRef<{file:{gameId:string;sourceHash:string};before:string|null|undefined}|null>(null);
  /** An answer was lost on the way: nobody knows yet whether the league has the file. After a check it either has it or has no record of it. */
  const [doubt,setDoubt]=useState<'unconfirmed'|'absent'|null>(null);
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
  const processing=!ready&&['PROCESSING','QUEUED','PENDING'].includes(game.replay?.statisticsState??'');
  const waiting=sending||checking||active||cancelling||processing||doubt==='unconfirmed';
  // Told apart by the receipt itself, never by two clocks that may differ.
  const isNew=(status:RecordingUploadReceipt|null)=>!!status&&(receiptActive(status)||status.uploadId!==earlier.current&&(read.current||status.state==='READY'))&&status.gameId===game.gameId;
  /** The receipt of the file just sent, if the league has it. It is asked for by its own fingerprint; the newest upload of the
   * Battle also counts, because the other player may have sent the very same file. */
  const arrived=async()=>{
    const sent=sentFile.current;
    if(sent){
      const own=await repository.recordingUploadStatus!(matchId,sent.file);
      if(own&&own.gameId===game.gameId&&(receiptActive(own)||own.state==='READY'||sent.before!==undefined&&own.uploadId!==sent.before))return own;
    }
    const newest=await readRecordingUpload(repository,matchId);
    return isNew(newest)?newest:null;
  };
  /** Asked by the player: only a clear answer that nothing arrived allows sending again. */
  const checkStatus=async()=>{
    if(checking)return;
    actionRevision.current++;setChecking(true);setError('');
    try{
      const status=await arrived();
      if(status){unknownSince.current=null;setDoubt(null);setReceipt(status);}else setDoubt('absent');
    }catch{setDoubt('unconfirmed');setError('The league could not be reached. Check again in a moment.');}
    finally{actionRevision.current++;setChecking(false);}
  };
  useEffect(()=>{
    if(!mayRead||!repository.recordingUploadStatus)return;
    let mounted=true;
    const check=()=>{
      const revision=actionRevision.current;
      void (unknownSince.current!==null?arrived():readRecordingUpload(repository,matchId)).then(status=>{
        if(!mounted||revision!==actionRevision.current)return;
        if(unknownSince.current!==null){
          const started=unknownSince.current;
          if(!status){
            if(Date.now()-started>=10_000){setChecking(false);setDoubt(known=>known??'unconfirmed');}
            return;
          }
          unknownSince.current=null;setDoubt(null);setError('');
        }
        read.current=true;setReceipt(status);setChecking(false);
      }).catch(()=>{
        if(mounted&&revision===actionRevision.current&&unknownSince.current!==null&&Date.now()-unknownSince.current>=10_000){setChecking(false);setDoubt(known=>known??'unconfirmed');}
      });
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
    actionRevision.current++;uploading.current=true;setSending(true);setError('');setDoubt(null);unknownSince.current=null;earlier.current=receipt?.uploadId??null;setSelectedRecording(recording);
    trackRecordingUpload(repository,playerId,matchId);
    try{
      // Before sending, what the league already has of this very file, so that an answer lost on the way can be made up for.
      sentFile.current=null;
      const sourceHash=repository.recordingUploadStatus?await fingerprint(recording):null;
      if(sourceHash){
        const file={gameId:game.gameId,sourceHash};
        sentFile.current={file,before:await repository.recordingUploadStatus!(matchId,file).then(known=>known?.uploadId??null,()=>undefined)};
      }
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
        const message=code==='functions/unauthenticated'?'Your session has ended, so the recording was not sent. Sign in again, then send the same recording.':cause instanceof Error?cause.message:'Recording upload failed.';
        const known=(cause as {details?:{recordingFailure?:string}})?.details?.recordingFailure;
        setError(known&&known!=='NAMES_UNRESOLVED'?reasonText({code:known},true):known||/Replay identity .*cannot be bound uniquely to this Game/.test(message)
          ?(known?reasonText({code:known},true):message)+' Ask an administrator to verify the recording names, then upload the same original recording again.':message);
      }
    }finally{actionRevision.current++;uploading.current=false;setSending(false);}
  };
  useEffect(()=>{if(droppedFile){if(kept&&!waiting)setReplacing(droppedFile.file);else void analyze(droppedFile.file);}},[droppedFile]);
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
  // A recording that counts today is replaced only after one look at what would be replaced.
  const kept=!game.result&&!!game.recording&&game.recording.state!=='FAILED'&&game.recording.state!=='PROCESSING';
  const [replacing,setReplacing]=useState<File|true|null>(null);
  const title=ready&&game.recording?.state!=='FAILED'||kept?game.resultDisputeOpen?'Replace disputed recording':'Replace recording':'Upload recording';
  const choose=()=>{
    const uid=repository.currentAuthUid?.();
    void chooseRecording(window,()=>inputRef.current?.click()).then(file=>{
      if(file&&uid===repository.currentAuthUid?.())void analyze(file);
    });
  };
  const buttonProgress=canUpload&&waiting?progress??(processing?'Processing…':null):null;
  const fileName=(sending||checking||error||doubt?selectedRecording?.name:null)??receipt?.fileName??selectedRecording?.name;
  const controls=<div className={compact?'battle-recording-action':'replay-upload-form'}>
    {ready&&!kept&&(!progress||progress==='Recording processed')&&<span className="battle-recording-ready"><Check size={14}/>Recording processed</span>}
    {canUpload&&<><button className={compact?'battle-upload-button':'primary'} disabled={waiting||playLocked||recordingClosed}
      onClick={()=>kept?setReplacing(true):choose()}>
      <Upload size={15}/><span role={buttonProgress?'status':undefined}>{buttonProgress??title}</span></button>
      <input ref={inputRef} type="file" aria-label="Choose Battle recording" hidden accept=".aoe2record,.mgz"
        disabled={waiting||playLocked||recordingClosed} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void analyze(file);}}/>
    </>}
    {progress&&!buttonProgress&&(!ready||progress!=='Recording processed')&&<small role="status">{progress}</small>}
    {doubt&&<p role="status" className="recording-doubt"><strong>{doubt==='unconfirmed'?'Receipt unconfirmed':'Nothing has arrived'}</strong><span>{doubt==='unconfirmed'?'The answer was lost. The league may already have the recording.':'The league has no new recording for this Battle. You can send the same one again.'}</span>
      {doubt==='unconfirmed'&&<button type="button" className="primary" disabled={checking} onClick={()=>void checkStatus()}>{checking?'Checking…':'Check status'}</button>}</p>}
    {fileName&&(waiting||error||doubt||receipt?.state==='FAILED')&&<small>{fileName}</small>}
    {active&&receipt?.canCancel&&repository.cancelRecordingUpload&&<button type="button" className="text-button recording-cancel-button" disabled={cancelling} onClick={()=>void cancel()}>Cancel upload</button>}
    {selectedRecording&&canUpload&&!waiting&&!recordingClosed&&(error||doubt==='absent'||receipt?.state==='FAILED')&&
      <button type="button" className="text-button" onClick={()=>void analyze(selectedRecording)}>Retry same recording</button>}
    {(error||receipt?.state==='FAILED'&&receipt.gameId===game.gameId)&&<p role="alert">{error||receipt?.message}</p>}
    {replacing&&kept&&<BattleOverlay title="Replace the recording?" onClose={()=>setReplacing(null)}>
      <p>{recordingLabel(game.recording!.state)}. {reasonText(game.recording!.reason)}</p>
      {receipt?.gameId===game.gameId&&receipt.state==='READY'&&receipt.fileName&&<p>Current file: {receipt.fileName}</p>}
      {replacing!==true&&<p>New file: {replacing.name}</p>}
      <p>The current recording stays until the new one has been received and read.</p>
      <div className="actions"><button type="button" className="primary" onClick={()=>{const file=replacing;setReplacing(null);if(file===true)choose();else void analyze(file);}}>{replacing===true?'Choose the new recording':'Replace it'}</button>
        <button type="button" className="text-button" onClick={()=>setReplacing(null)}>Keep the current one</button></div></BattleOverlay>}
  </div>;
  if(compact)return controls;
  return <section className={'replay-conclusion '+(ready?'ready':'')}>
    <div className="replay-conclusion-heading"><Upload size={22}/><div><strong>Battle recording</strong>
      {playLocked&&<p>This Battle opens <DateLabel value={data.match.playOpensAt}/>.</p>}
    </div></div>
    {controls}
    <RecordingNote game={game}/>
    {ready&&<button className="primary" onClick={()=>onViewStatistics?onViewStatistics():document.getElementById('battle-statistics')?.scrollIntoView({behavior:'smooth'})}>View Battle statistics<ArrowRight size={16}/></button>}
  </section>;
}

/** What the recording of an open Game is waiting for. */
function RecordingNote({game}:{game:MatchDetail['games'][number]}){
  const recording=game.result?null:game.recording;
  if(!recording)return null;
  return <p role="status"><strong>{recordingLabel(recording.state)}</strong>{recording.reason&&<> · {reasonText(recording.reason,recording.state==='FAILED')}</>}
    {recording.failedReplacement&&<><br/>The newer recording could not be used: {reasonText(recording.failedReplacement,true)}</>}</p>;
}
export function MatchDialog({data,openPlayer,preview,snapshot,busy,repository,act,onUpdated,gameId,compact=true,onViewStatistics,recordedGame,evidence,controls}:ViewProps&{/** The Emperor came for the controls. */ controls?:boolean;evidence?:import('./TeamStandard').SurvivalEvidence;data:MatchDetail;onUpdated:()=>void;gameId?:string;compact?:boolean;onViewStatistics?:()=>void;recordedGame?:GameStatistics}){
  const now=useScheduleClock([data.match.playOpensAt]);
  const playLocked=!!data.match.playOpensAt&&Date.parse(data.match.playOpensAt)>now;
  const [drop,setDrop]=useState<{gameId:string;file:File}|null>(null),[dragging,setDragging]=useState<string|null>(null),[disputeError,setDisputeError]=useState('');
  const [council,setCouncil]=useState(!!controls&&snapshot.viewer?.role==='ADMIN');
  const [dispute,setDispute]=useState<string|null>(null),[reason,setReason]=useState(''),[category,setCategory]=useState('WRONG_RESULT');
  const [resetDraft,setResetDraft]=useState<string|null>(null),[resetReason,setResetReason]=useState(''),[rerollDraft,setRerollDraft]=useState(false);
  const points=seasonPointsFor(data.match.scoringRules),diplomacyEnabled=data.match.scoringRules?.diplomacyEnabled;
  const playerName=(playerId:string)=>data.match.participants.find(player=>player.playerId===playerId)?.steamName??'Unknown player';
  const reuseLabel=(value:string)=>({
    RESET_EACH_GAME:'Pool resets each Game',
    PLAYER_UNIQUE_IN_MATCH:'Players cannot repeat a civilization in this Match',
    TEAM_UNIQUE_IN_MATCH:'Teams cannot reuse a civilization in this Match',
    MATCH_UNIQUE:'A civilization can appear only once in this Match'
  } as Record<string,string>)[value]??value.replaceAll('_',' ');
  const liveDraftIds=data.viewer.isParticipant?data.games.filter(game=>(gameId===undefined||game.gameId===gameId)&&game.draft?.status==='ACTIVE').map(game=>game.gameId):[];
  const liveDraftKey=liveDraftIds.join('|');
  useEffect(()=>{
    if(!liveDraftKey)return;
    const stops=liveDraftIds.map(gameId=>repository.watchCivilizationDraft(data.match.matchId,gameId,onUpdated));
    return ()=>stops.forEach(stop=>stop());
  },[repository,data.match.matchId,liveDraftKey]);
  return <>{!compact&&<div className="detail-meta"><span className="eyebrow">{formatName(data.match.format)} · {data.match.matchId}</span><span className="quiet-badge">{data.match.status.replaceAll('_',' ')}</span></div>}
    {points&&<section className={compact?"battle-points":"panel"} aria-label="Season points">
      <details open={compact?undefined:true}><summary>Season Points · {data.match.scoringAct==='WARMUP'?'Warm-up':'Main Battle'}</summary>
      <span className="eyebrow">{data.match.scoringAct==='WARMUP'?'ACT I · WARM-UP':'ACT II · MAIN BATTLE'} · SEASON POINTS</span>
      <p>{data.match.opponentKind==='AI'?`${points.warmup.participation} for participation; no victory bonus`:data.match.scoringAct==='WARMUP'?`${points.warmup.participation} for participation · +${points.warmup.victory} for victory`:data.match.format==='FFA'&&diplomacyEnabled?`${points.mainEvent.participation} for participation · ${mainVictoryPoints(points,data.match.format,diplomacyEnabled)} victory points shared equally by the official winners`:`${points.mainEvent.participation} for participation · +${mainVictoryPoints(points,data.match.format,diplomacyEnabled)} for victory`}{data.match.scoringAct==='MAIN'&&` · +${points.mainEvent.againstEmperor} for eligible winners against the Emperor`}</p>
      {data.match.format==='FFA'&&diplomacyEnabled===false&&<p>Second: +{points.placement.second.points} with at least {points.placement.second.minimumStarters} starters. Third: +{points.placement.third.points} with at least {points.placement.third.minimumStarters} starters. Placements require verified results.</p>}
      </details>
      {data.match.scoringState==='PLACEMENTS_PENDING'&&<p role="status">Victory and participation points are awarded. Placement points await a verified finishing order.</p>}
      {data.match.scoringState==='DISPUTED'&&<p role="status">These points are excluded from the standings while the result is disputed.</p>}
      {!compact&&<div className="battle-point-totals">{(data.match.scoringBreakdown??[]).map(row=><div key={row.playerId}><strong>{playerName(row.playerId)}</strong>: <span>{formatLeaguePoints(row.matchCompletion+row.matchWin+row.placement+row.emperor)} points</span><small>Participation {formatLeaguePoints(row.matchCompletion)} · victory {formatLeaguePoints(row.matchWin)}{row.placement>0&&<> · placement {formatLeaguePoints(row.placement)}</>}{row.emperor>0&&<> · Emperor {row.emperor}</>}</small></div>)}</div>}
    </section>}
    {data.games.filter(game=>gameId===undefined||game.gameId===gameId).map(game=>{
      const draft=game.draft??null;
      const recording=game.result?null:game.recording??null,held=!!recording&&recording.state!=='FAILED';
      // A live answer without this field could not read it: then nobody is asked to play or to send.
      const unread=repository.mode==='live'&&!game.result&&game.recording===undefined&&snapshot.matches.some(row=>row.matchId===data.match.matchId&&row.recordings===null);
      const processing=recording?recording.state==='PROCESSING':['PENDING','PROCESSING','QUEUED'].includes(game.replay?.statisticsState??'');
      const finished=['COMPLETED','CANCELLED','VOID','SKIPPED'].includes(game.status)||['COMPLETED','CANCELLED','VOID','SUPERSEDED'].includes(data.match.status);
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
        </>}
      </section>:null;
      return <article className={'game-panel '+(dragging===game.gameId?'is-dragging':'')} key={game.gameId} onDragOver={event=>{if(!(event.target as Element).closest('dialog')&&compact&&(data.viewer.isParticipant||snapshot.viewer?.role==='ADMIN')&&(!game.result||snapshot.viewer?.role==='ADMIN'&&game.resultDisputeOpen)&&!playLocked&&event.dataTransfer.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';setDragging(game.gameId);}}} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setDragging(null);}} onDrop={event=>{if((event.target as Element).closest('dialog'))return;event.preventDefault();setDragging(null);if(event.dataTransfer.files.length===1)setDrop({gameId:game.gameId,file:event.dataTransfer.files[0]});else setDrop({gameId:game.gameId,file:new File([],'invalid-drop')});}}><div className="section-heading">{!finished&&<h3>Game {game.gameNumber}</h3>}<div className="battle-result-actions">{(data.viewer.isParticipant||snapshot.viewer?.role==='ADMIN')&&data.match.opponentKind!=='AI'&&game.result&&!game.resultDisputeOpen&&game.status==='COMPLETED'&&<button className="text-button small" onClick={()=>{setDispute(game.gameId);setDisputeError('');setReason('');}}>{data.viewer.isParticipant?'Dispute result':'Open correction review'}</button>}</div></div>
        <BattleFront players={snapshot.players} data={data} game={game} preview={preview} openPlayer={openPlayer} record={recordedGame} evidence={evidence}/>
        {compact&&<div className="battle-command-bar"><div><span className="eyebrow">{processing?'RECORDING PROCESSING':recording?'RECORDING':finished?'RECORDING':playLocked?'AWAITING THE PLAY WINDOW':draft?.status==='ACTIVE'?'CIVILIZATION DRAFT':'BATTLE ORDERS'}</span><strong>{processing?'Statistics pending':recording?recordingLabel(recording.state):unread?'The recording’s status could not be read':finished?'':playLocked?'The battlefield opens soon':draft?.status==='ACTIVE'?'Gather the civilizations':'Take the field'}</strong><p>{recording?.reason?<>{reasonText(recording.reason,recording.state==='FAILED')}{recording.state!=='FAILED'&&<><br/>No result counts yet.</>}{recording.failedReplacement&&<> The newer recording could not be used: {reasonText(recording.failedReplacement,true)}</>}</>:unread?'Open this Battle again in a moment.':finished||processing?'':playLocked?<>Opens <DateLabel value={data.match.playOpensAt}/>.</>:game.draftRequired?'Use the approved teams and drafted civilizations.':'Choose civilizations in AoE2:DE, then return with the recording.'}</p></div><div className="battle-command-actions">{snapshot.viewer?.role==='ADMIN'&&(!!game.timingReviewRequests?.length||game.status!=='COMPLETED'&&draft&&draft.status!=='COMPLETED'||data.match.opponentKind!=='AI'&&battleControls(data,game,repository).visible)&&<><button className="battle-crown" aria-label="Battle controls" aria-haspopup="dialog" onClick={()=>setCouncil(true)}><Crown size={19}/></button>
          {council&&<BattleOverlay title="Battle controls" onClose={()=>setCouncil(false)}>
          {snapshot.viewer?.role==='ADMIN'&&game.status!=='COMPLETED'&&draft&&draft.status!=='COMPLETED'&&<div className="draft-admin">
            <button className="text-button small" onClick={()=>{setResetDraft(resetDraft===game.gameId?null:game.gameId);setResetReason('');setRerollDraft(false);}}>{resetDraft===game.gameId?'Cancel reset':'Reset draft'}</button>
            {resetDraft===game.gameId&&<form className="form draft-reset-form" onSubmit={async e=>{e.preventDefault();if(await act(()=>repository.resetCivilizationDraft(data.match.matchId,game.gameId,resetReason.trim(),rerollDraft),'The civilization muster has been reset.')){setResetDraft(null);setResetReason('');setRerollDraft(false);onUpdated();}}}>
              <label>Reason<textarea required maxLength={1000} value={resetReason} onChange={e=>setResetReason(e.target.value)} placeholder="Why is this draft being reset?"/></label>
              <label className="draft-reset-check"><input type="checkbox" checked={rerollDraft} onChange={e=>setRerollDraft(e.target.checked)}/>Reroll the draft order</label>
              <button className="primary" disabled={busy||!resetReason.trim()}>Confirm reset</button>
            </form>}
          </div>}
        {compact&&draft?.status==='COMPLETED'&&!finished&&snapshot.viewer?.role==='ADMIN'&&<details className="battle-draft-recovery"><summary>Draft recovery</summary><form className="form" onSubmit={async event=>{event.preventDefault();if(await act(()=>repository.resetCivilizationDraft(data.match.matchId,game.gameId,resetReason.trim(),rerollDraft),'The civilization muster has been reset.')){setResetReason('');setRerollDraft(false);onUpdated();}}}><label>Reason<textarea required maxLength={1000} value={resetReason} onChange={event=>setResetReason(event.target.value)}/></label><label><input type="checkbox" checked={rerollDraft} onChange={event=>setRerollDraft(event.target.checked)}/>Reroll the draft order</label><button disabled={busy||!resetReason.trim()}>Reset / reroll draft</button></form></details>}
        {snapshot.viewer?.role==='ADMIN'&&data.match.opponentKind!=='AI'&&<EmperorBattleControls data={data} gameId={game.gameId} repository={repository} onUpdated={onUpdated} onReplace={()=>{setCouncil(false);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.battle-upload-button')?.click());}}/>}
            <LateWarmupReview data={data} gameId={game.gameId} repository={repository} onUpdated={onUpdated}/>
          </BattleOverlay>}</>}<ReplayConclusion admin={snapshot.viewer?.role==='ADMIN'} data={data} game={game} repository={repository} onUpdated={onUpdated} compact processed={!!recordedGame&&recordedGame.gameId===game.gameId} droppedFile={drop?.gameId===game.gameId?drop:null}/></div></div>}
        {draft?.status==='COMPLETED'?<details className="draft-record-details"><summary><span><strong>View draft record</strong><small>Pick order and draft rules</small></span><span className="quiet-badge">{draft.selections.length} / {draft.turns.length} CHOSEN</span></summary>{draftPanel}</details>:draftPanel}

        {dispute===game.gameId&&<BattleOverlay title="Dispute result" onClose={()=>setDispute(null)}>{disputeError&&<p className="alert" role="alert">{disputeError}</p>}<form className="form dispute-form" onSubmit={async e=>{e.preventDefault();setDisputeError('');try{if(await act(()=>repository.dispute(data.match.matchId,game.gameId,category,reason.trim()),'Dispute submitted for review.')){setDispute(null);onUpdated();}else setDisputeError('The dispute could not be submitted. Try again.');}catch(error){setDisputeError(error instanceof Error?error.message:'The dispute could not be submitted.');}}}><label>What needs correcting?<select value={category} onChange={e=>setCategory(e.target.value)}><option value="WRONG_RESULT">Wrong result</option><option value="WRONG_REPLAY">Wrong replay</option><option value="PLAYER_MISMATCH">Player mismatch</option><option value="OTHER">Other</option></select></label><label>Reason<textarea required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button className="primary" disabled={busy||!reason.trim()}>Submit dispute</button></form></BattleOverlay>}

        {data.match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1'&&<p>Only each player’s best warm-up counts in this Event. {data.match.warmupCountedPlayerIds?.length?`This Battle currently counts for ${data.match.participants.filter(player=>data.match.warmupCountedPlayerIds!.includes(player.playerId)).map(player=>player.steamName).join(', ')}.`:'No Event warm-up award currently selects this Battle.'}</p>}

        {game.result&&game.mapException&&<p>Accepted by an administrator although played on {game.mapException.recordedMap} instead of {game.mapException.announcedMaps.join(' or ')}.</p>}
        {game.replay?.placementReason&&<p role="status">Finishing order pending: {game.replay.placementReason}</p>}
        {!compact&&<ReplayConclusion admin={snapshot.viewer?.role==='ADMIN'} data={data} game={game} repository={repository} onUpdated={onUpdated} onViewStatistics={onViewStatistics}/>}
        {compact&&!finished&&!processing&&!held&&!unread&&!game.result&&data.viewer.isParticipant&&!recordedGame&&game.replay?.statisticsState!=='READY'&&<p className="battle-drop-hint">{playLocked?'Recording upload opens with the play window.':'Drop one .aoe2record anywhere on this battlefield, or use Upload recording.'}</p>}
      </article>;
    })}
    {!data.games.length&&<Empty title="The Game plan is not ready">Your Games will appear after the match plan is approved.</Empty>}
  </>;
}
export function ProfileDialog({data,snapshot,preview,repository}:ViewProps&{data:PlayerProfile}){
  const [scope,setScope]=useState('season'),own=data.player.playerId===snapshot.viewer?.playerId;
  const living=own&&!preview&&livingHistoryEnabled(import.meta.env);
  const stats=scope==='season'?data.activeSeason?.competition:data.lifetime.competition;
  const values:[string,string|number|null|undefined][]=[['Played',stats?.matchesPlayed],['Won',stats?.matchesWon],['Lost',stats?.matchesLost],['Win rate',stats&&stats.matchesPlayed>0?Math.round(stats.matchesWon/stats.matchesPlayed*100)+'%':null]];
  return <><div className="profile-overview"><div className="profile-portrait"><Avatar player={data.player} large/>{!living&&<span className="eyebrow">NEWCOMER</span>}</div><div><span className="eyebrow">PERSISTENT LEAGUE IDENTITY</span><h3>{data.player.steamName}</h3>{living?
    <PlayerLivingHistory emperor={data.player.playerId===snapshot.emperor?.playerId} repository={repository} ownerId={data.player.playerId}/>:
    <><p>Your banner outlives a single season.</p><span className="quiet-badge">Military identity awaiting qualified evidence</span></>}</div></div>
    <div className="section-heading"><h3>Battle record{preview?' · Sample':''}</h3><select aria-label="Player record scope" value={scope} onChange={e=>setScope(e.target.value)}><option value="season">This season</option><option value="lifetime">Lifetime</option></select></div><div className="profile-record">{values.map(([label,value])=><div key={label}><strong>{value??'—'}</strong><span>{label}</span></div>)}</div>
    {own&&!preview&&!living&&snapshot.viewer&&privateHistoryEnabled(import.meta.env)&&
      <PrivatePersonalityHistory repository={repository} ownerId={snapshot.viewer.playerId}/>}
    {own&&!preview&&privateProgressionEnabled(import.meta.env)&&snapshot.viewer&&<PrivateProgression repository={repository} ownerId={snapshot.viewer.playerId}/>}
    {own&&!preview&&(gameplayCandidatesEnabled(import.meta.env)||gameplayPreviewEnabled(import.meta.env))&&snapshot.viewer&&<PrivateGameplayPreview repository={repository} sourceCandidates={gameplayCandidatesEnabled(import.meta.env)} ownerId={snapshot.viewer.playerId}/>}
    <h3>Selected Distinctions</h3>{data.achievements.length?<div className="achievements">{data.achievements.slice(0,3).map(a=><div key={a.awardId}><Shield size={22}/><strong>{a.name}</strong><p>{a.description}</p></div>)}</div>:<p className="muted">No Distinctions are showcased.</p>}{own&&<p className="footnote">Your full collection and personal progression belong only to you.</p>}<hr/><h3>Shared history</h3><div className="history-columns"><section><span className="eyebrow">ACROSS THE BATTLEFIELD</span>{data.opponents.length?data.opponents.map(r=><p key={r.player.playerId}>{r.player.steamName}<span>{r.matchesTogether} encounters</span></p>):<p className="muted">No recorded opponents yet.</p>}</section><section><span className="eyebrow">UNDER ONE BANNER</span>{data.teammates.length?data.teammates.map(r=><p key={r.player.playerId}>{r.player.steamName}<span>{r.matchesTogether} together</span></p>):<p className="muted">No recorded teammates yet.</p>}</section></div><p className="footnote">Rivalry, Enemy and Friend progression will be drawn from validated battle evidence.</p>
  </>;
}

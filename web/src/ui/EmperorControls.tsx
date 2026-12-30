import {useEffect,useRef,useState,type ReactNode} from 'react';
import {formatLeaguePoints,mainVictoryPoints,seasonPointsFor} from '../domain/seasonPoints';
import {mapExceptionOf} from '../domain/recordingNames';
import {RecordingNames} from './RecordingNames';
import {reasonText} from '../domain/recordingState';
import '../admin-release.css';
import {formatName,type EventDetail,type LeagueRepository,type MatchDetail} from '../domain/league';
import type {ViewProps} from './App';

const MapComparison=({announced,recorded}:{announced:string[];recorded:string})=><table className="map-comparison"><tbody><tr><th scope="row">Announced</th><td>{announced.join(' or ')||'Any map'}</td></tr><tr><th scope="row">Recorded</th><td>{recorded}</td></tr></tbody></table>;
export const PAIRING_ID='main-battle-pairing';
/** What the Emperor can do now, in one sentence: nobody, one or several players came, and some are still unaccounted for. */
export function pairingAdvice(present:string[],missing:number,checkInOver:boolean){
  if(!checkInOver&&missing)return 'Check-in is not over yet. Players who have not checked in can still do it themselves.';
  if(!present.length)return missing?'Nobody checked in. Move the kickoff, or add those who are there.':'Every player is recorded as a no-show, so there is nobody to pair.';
  if(present.length===1)return missing?`Only ${present[0]} is there. Add the others who came, or record them as no-shows. A Battle needs two.`:`Only ${present[0]} is there. A Battle needs two players.`;
  return missing?`${missing} ${missing===1?'player has':'players have'} not checked in. Add each one who came, or record a no-show. Then draw.`:'Everyone is accounted for. Draw the Main Battles.';
}
/** Closing an Event nobody can play a main Battle in. Quiet, never the main button, and its consequences stand before the last click. */
function CloseWithoutMain({data,repository,busy,act,onUpdated}:Pick<ViewProps,'repository'|'busy'|'act'>&{data:EventDetail;onUpdated:()=>void}){
  const [asking,setAsking]=useState(false),[reason,setReason]=useState(''),way=data.finalisation?.withoutMain;
  if(!repository.concludeEventWithoutMain||!way||way.closed||way.present>=2)return null;
  if(!way.allowed)return <p className="close-without-main">Closing without a main Battle becomes possible once this is settled: {way.blockers.map(blocker=>blocker.message).join(' ')}</p>;
  if(!asking)return <div className="close-without-main"><label>Reason for closing without a main Battle<textarea minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button type="button" className="text-button" disabled={busy||reason.trim().length<8} onClick={()=>setAsking(true)}>Close without a main Battle</button></div>;
  const close=async()=>{if(await act(()=>repository.concludeEventWithoutMain!(data.event.eventId,data.finalisation!.revision,reason.trim()),'The Event is closed without a main Battle.')){setReason('');onUpdated();}setAsking(false);};
  return <section className="admin-confirmation admin-consequential" aria-label="Close without a main Battle"><h4>Close {data.event.title} without a main Battle?</h4>
    <ul><li>Warmup results and their points stay.</li><li>Nobody wins the main Battle, and nobody gets points for it.</li><li>This cannot be undone.</li></ul><p>Reason: {reason.trim()}</p>
    <div className="admin-actions"><button type="button" className="primary" disabled={busy} onClick={()=>setAsking(false)}>Keep the Event open</button><button type="button" className="text-button" disabled={busy} onClick={()=>void close()}>Close the Event</button></div></section>;
}
type Attendance='LATE_ADDED'|'NO_SHOW';
export function MainPairingControls({data,repository,busy,act,onUpdated,now=Date.now(),onReschedule,receipt}:Pick<ViewProps,'repository'|'busy'|'act'>&{
  data:EventDetail;onUpdated:(message?:string)=>void;now?:number;onReschedule?:()=>void;receipt?:string
}) {
  const [mode,setMode]=useState<'RANDOM'|'ELO_BALANCED'>('RANDOM'),[changed,setChanged]=useState('');
  const [attendance,setAttendance]=useState<{playerId:string;status:Attendance;reason:string}|null>(null);
  const [forceReason,setForceReason]=useState(''),[saving,setSaving]=useState(''),working=useRef(false);
  const admin=data.viewer.role==='ADMIN',recovery=data.formationRecovery;
  const plan=data.pairingPlan?.status==='PROPOSED'&&data.pairingPlan.reviewRevision?data.pairingPlan:null;
  const recoveryOnly=admin&&!plan&&!recovery?.reviewer;
  const roster=JSON.stringify(data.signup.confirmed?.map(p=>[p.playerId,p.attendanceStatus]));
  useEffect(()=>{setAttendance(null);setForceReason('');setChanged('');},[roster]);
  const proposal=useRef<HTMLElement>(null),feedback=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{
    const target=plan?proposal.current:receipt?feedback.current:null;
    if(target){
      const frame=window.requestAnimationFrame?.(()=>{target.focus();target.scrollIntoView?.({block:'center'});});
      return ()=>window.cancelAnimationFrame?.(frame);
    }
  },[plan?.planId,receipt]);
  if(!admin&&!plan)return null;
  const confirmed=data.signup.confirmed??[],present=confirmed.filter(p=>['CHECKED_IN','LATE_ADDED'].includes(p.attendanceStatus??''));
  const open=confirmed.filter(p=>!['CHECKED_IN','LATE_ADDED','NO_SHOW'].includes(p.attendanceStatus??''));
  const unresolved=open.length+Math.max(0,data.signup.confirmedCount-confirmed.length),complete=unresolved===0,over=!(Date.parse(data.event.checkInClosesAt??'')>now);
  const recorded=confirmed.filter(p=>!open.includes(p)),chosen=recorded.find(p=>p.playerId===changed);
  const target=confirmed.find(p=>p.playerId===attendance?.playerId),late=attendance?.status==='LATE_ADDED';
  const disabled=busy||!!saving;
  const save=async(action:()=>Promise<void>,message:string,keepOpen=true)=>{
    if(working.current)return;
    working.current=true;setSaving('Saving…');
    try{
      if(await act(action,message)){
        setChanged('');setAttendance(null);setForceReason('');
        onUpdated(keepOpen?message:undefined);
      }else if(plan)onUpdated();
    }finally{working.current=false;setSaving('');}
  };
  const draw=(force:boolean)=>save(()=>repository.formEventMatches(data.event.eventId,{pairingMode:mode,force,reason:force?forceReason.trim():'',
    ...(plan?{planId:plan.planId,reviewRevision:plan.reviewRevision}:recovery?.planId?{planId:recovery.planId}:{})}),'Main Battle draw prepared for review.');
  const settle=(player:{playerId:string;steamName:string})=>(['LATE_ADDED','NO_SHOW'] as const).map(status=>
    <button key={status} type="button" disabled={disabled} aria-label={(status==='LATE_ADDED'?'Added late: ':'No-show: ')+player.steamName}
      aria-pressed={attendance?.playerId===player.playerId&&attendance.status===status}
      onClick={()=>setAttendance(previous=>previous?.playerId===player.playerId&&previous.status===status?previous:{playerId:player.playerId,status,reason:''})}>{status==='LATE_ADDED'?'Added late':'No-show'}</button>);
  return <details className="draft-admin admin-workspace" id={PAIRING_ID} open={over||!!plan||!!receipt||undefined}><summary>Main Battle pairing</summary>
    {plan&&<section className="admin-confirmation proposed-draw" ref={proposal} tabIndex={-1} aria-label="Review draw">
      {plan.stale?<p>Attendance changed. Draw again before approval.</p>:<>
      <h4>Proposed draw · {plan.pairingMode==='RANDOM'?'Random':'League Elo'}</h4>
      {plan.matches.map((match,i)=><p key={i}>{formatName(match.format)} ·  {match.participants.map(p=>`${p.steamName}${p.team?` · side ${p.team}`:''}`).join(' / ')}</p>)}
      {!!plan.sittingOutPlayerIds.length&&<p>Sitting out: {plan.sittingOutPlayerIds.map(id=>(plan.sittingOut??confirmed).find(p=>p.playerId===id)?.steamName??'Unknown player').join(', ')}</p>}
      <button className="primary" disabled={disabled||!repository.approveEventPairing} onClick={()=>void save(()=>repository.approveEventPairing!(data.event.eventId,plan.planId,plan.reviewRevision),'Main Battle pairings approved.',false)}>Approve this draw</button></>}
      <button disabled={disabled} onClick={()=>void draw(false)}>Draw again</button>
    </section>}
    {(saving||receipt&&!plan)&&<p role="status" tabIndex={-1} ref={feedback} className="admin-success">{saving||receipt}</p>}
    {admin&&<>
    {recovery?.problem&&<p role="alert">{recovery.problem}</p>}
    {recoveryOnly&&recovery?.planId&&<p>Awaiting the Emperor’s private review.</p>}
    <p><strong>{present.length} of {data.signup.confirmedCount} there.</strong> {!plan&&!recoveryOnly&&pairingAdvice(present.map(player=>player.steamName),unresolved,over)}</p>
    {over&&!present.length&&unresolved>0&&onReschedule&&<button type="button" onClick={onReschedule}>Move the kickoff</button>}
    {over&&repository.markEventAttendance&&<>
      {open.length>0&&<ul className="attendance-open" aria-label="Not checked in">{open.map(player=><li key={player.playerId}><span>{player.steamName}</span>{settle(player)}</li>)}</ul>}
      {recorded.length>0&&<details><summary>Correct a recorded attendance</summary><label>Player<select disabled={disabled} value={changed} onChange={e=>{setChanged(e.target.value);setAttendance(null);}}><option value="">Choose a player</option>{recorded.map(p=><option key={p.playerId} value={p.playerId}>{p.steamName} · {p.attendanceStatus==='NO_SHOW'?'no-show':p.attendanceStatus==='LATE_ADDED'?'added late':'checked in'}</option>)}</select></label>{chosen&&settle(chosen)}</details>}
      {attendance&&target&&(open.includes(target)||chosen===target)&&<div className="attendance-action">
        <label>{late?'Late arrival':'No-show'} reason for {target.steamName}<textarea disabled={disabled} minLength={8} maxLength={1000} value={attendance.reason} onChange={e=>setAttendance({...attendance,reason:e.target.value})}/></label>
        <button disabled={disabled||attendance.reason.trim().length<8} onClick={()=>void save(()=>repository.markEventAttendance!(data.event.eventId,target.playerId,attendance.status,attendance.reason.trim()),target.steamName+(late?' added late.':' recorded as a no-show.'))}>{saving|| (late?'Confirm late arrival':'Confirm no-show')}</button>
      </div>}
    </>}
    {over&&confirmed.length>0&&<CloseWithoutMain data={data} repository={repository} busy={disabled} act={act} onUpdated={()=>onUpdated()}/>}
    </>}
    <label>Draw method<select disabled={disabled} value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="RANDOM">Random teams</option><option value="ELO_BALANCED">Balance by League Elo</option></select></label><p>Uneven teams follow Season standings.</p>
    {admin&&!plan&&!recoveryOnly&&<button disabled={disabled||present.length<2||!complete} onClick={()=>void draw(false)}>Draw main Battles</button>}
    {admin&&!recovery?.problem&&(recoveryOnly||unresolved>0)&&present.length>=2&&<><label>Force draw reason<textarea disabled={disabled} minLength={8} maxLength={1000} value={forceReason} onChange={e=>setForceReason(e.target.value)}/></label>
      <button disabled={disabled||forceReason.trim().length<8} onClick={()=>void draw(true)}>{recoveryOnly?(recovery?.planId?'Force a replacement draw':'Force a draw'):'Draw only those who are there'}</button></>}
  </details>;
}

// The crown and its reason field follow the same available operations as the panel.
export function battleControls(data:MatchDetail,game:MatchDetail['games'][number],repository:LeagueRepository){
  const {match,games}=data,source=!!game.replay?.statisticsId;
  const review=source&&(!game.result||game.resultDisputeOpen);
  const reject=match.eventId&&source&&!game.result&&games.every(g=>!g.result);
  const series=match.seriesRule&&match.seriesRule.maxGames>1;
  const retry=match.status==='COMPLETED'&&match.processingState!=='COMPLETE';
  const starters=match.status==='READY'&&!match.warmupMode&&!source&&!game.result;
  const names=!!(match.opponentKind!=='AI'&&!game.result&&!['CANCELLED','VOID','SUPERSEDED'].includes(match.status)&&repository.recordingNames&&repository.bindReplayParticipants);
  const reason=!!(review&&(!game.result&&repository.reviewRecordingResult||game.activeResultDisputeId&&repository.resolveResultDispute)||
    reject&&repository.rejectUnresolvedEventMatch||series&&repository.finalizeSeries||retry&&repository.retryResultProcessing||starters&&repository.confirmStarters);
  return {review,reject,series,retry,starters,names,reason,visible:!!(review||reject||series||retry&&repository.retryResultProcessing||starters||names)};
}

export function EmperorBattleControls({data,gameId,repository,onUpdated,onReplace}:{/** Leads to the upload of another recording. */ onReplace?:()=>void;data:MatchDetail;gameId:string;repository:LeagueRepository;onUpdated:()=>void}) {
  const game=data.games.find(g=>g.gameId===gameId)!;
  const controls=battleControls(data,game,repository);
  const [reason,setReason]=useState(''),[side,setSide]=useState(''),[winners,setWinners]=useState<string[]>([]),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[starters,setStarters]=useState(data.match.participants.map(p=>p.playerId));
  const [unplayed,setUnplayed]=useState(false);
  const [confirmation,setConfirmation]=useState<{action:()=>Promise<void>;label:string;consequence?:ReactNode}|null>(null),working=useRef(false),actionLabel=useRef('Battle administration');
  useEffect(()=>setConfirmation(null),[data.match.matchId,gameId,game.replay?.statisticsId,game.result?.revision,data.match.status,reason,side,winners,verified,starters,unplayed]);
  const sourceHash=game.replay?.statisticsId,canReason=reason.trim().length>=8;
  const outcome=data.match.format==='FFA'?{winnerPlayerIds:winners}:{winnerTeam:Number(side)};
  const hasWinner=data.match.format==='FFA'?winners.length>0&&winners.length<game.players.length:side!=='';
  // A recording proven to be from another map cannot be certified. It is replaced, or accepted as a named exception.
  const review=game.recordingReview?.sourceHash===sourceHash?game.recordingReview:undefined,exception=mapExceptionOf(review),proven=review?.provenWinnerTeam;
  // The Emperor names the winner. Nothing is chosen in advance, and other evidence asks for the choice again.
  useEffect(()=>{setSide('');setWinners([]);setVerified(false);},[sourceHash,review?.sourceHash,proven,game.result?.revision]);
  const execute=async(action:()=>Promise<void>)=>{if(working.current)return;working.current=true;setBusy(true);setError('');try{await action();onUpdated();}catch(e){setError(e instanceof Error?e.message:'The review could not be saved.');if(String((e as {code?:unknown})?.code??'').endsWith('aborted'))onUpdated();}finally{working.current=false;setBusy(false);setConfirmation(null);}};
  const perform=(action:()=>Promise<void>,consequence?:ReactNode)=>{setError('');setConfirmation({action,consequence,label:actionLabel.current+' — '+reason.trim()});};
  // Everything the Emperor is about to make official, taken from what is submitted.
  const won=game.players.filter(p=>data.match.format==='FFA'?winners.includes(p.playerId):side!==''&&p.team===Number(side)),lost=game.players.filter(p=>!won.includes(p)),named=(players:typeof won)=>players.map(p=>p.steamName).join(' & ');
  const points=seasonPointsFor(data.match.scoringRules),warm=data.match.scoringAct==='WARMUP',victory=points&&(warm?points.warmup.victory:mainVictoryPoints(points,data.match.format,data.match.scoringRules?.diplomacyEnabled));
  const recorded=review?.recordedMap??null,announced=review?.announcedMaps??[];
  const verdict=<><p><strong>{named(won)} {won.length===1?'wins':'win'} against {named(lost)}.</strong></p>
    {recorded&&<MapComparison announced={announced} recorded={recorded}/>}
    <p>{exception?`The result counts although it was played on ${recorded} instead of ${announced.join(' or ')}.`:'The result counts.'}{points&&<> Season points: {formatLeaguePoints((warm?points.warmup:points.mainEvent).participation)} for playing, {formatLeaguePoints(victory!)} more for {data.match.format==='FFA'&&data.match.scoringRules?.diplomacyEnabled?'the winners together':'winning'}.{warm&&data.match.warmupScoringPolicy==='AOF_BEST_WARMUP_V1'?' Only a player’s best Warmup counts.':''}</>}{recorded&&<> Statistics list the Game under {recorded}.</>}</p></>;
  const standing=game.players.filter(p=>game.result?.winningPlayerIds?.includes(p.playerId));
  const upheld=<><p><strong>The existing result stays{standing.length?`: ${named(standing)} won`:''}.</strong></p>{recorded&&<MapComparison announced={announced} recorded={recorded}/>}</>;
  if(!controls.visible)return null;
  return <details open className="draft-admin admin-workspace" onClickCapture={e=>{const button=(e.target as HTMLElement).closest('button');if(button)actionLabel.current=button.textContent??'Battle administration';}}><summary>Battle controls</summary>{error&&<p className="admin-error" role="alert">{error}</p>}{controls.reason&&<label>Review or exception reason<textarea maxLength={1000} minLength={8} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    {confirmation&&<section className="admin-confirmation admin-consequential" aria-label="Confirm Battle administration"><h4>Confirm this Battle operation</h4>{confirmation.consequence??<p>Review the selected operation, players, winner and source above.</p>}<p>Your recorded reason: {confirmation.label}</p><div className="admin-actions"><button disabled={busy} onClick={()=>setConfirmation(null)}>Back to review</button><button className="primary" disabled={busy} onClick={()=>void execute(confirmation.action)}>Confirm reviewed operation</button></div></section>}
    {sourceHash&&controls.review&&<div>{exception&&<><MapComparison announced={exception.announcedMaps} recorded={exception.recordedMap!}/>
        {onReplace&&!game.resultDisputeOpen&&<button type="button" className="primary" onClick={onReplace}>Replace recording</button>}<h4>Accept as an exception</h4></>}
      {review?review.reasons.filter(code=>code!=='MAP_MISMATCH').map(code=><p key={code}>{reasonText({code})}</p>):<p>{game.recording?.reason?reasonText(game.recording.reason):'Review the active recording and approved Battle settings.'}</p>}<label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>{exception?'I verified the winner, the starters and the time of play against the recording.':'I verified the winner, starter identities, announced settings and timely completion against the active recording.'}</label>{data.match.format==='FFA'?<fieldset><legend>Verified winner(s)</legend>{game.players.map(p=><label key={p.playerId}><input type="checkbox" checked={winners.includes(p.playerId)} onChange={e=>setWinners(e.target.checked?[...winners,p.playerId]:winners.filter(id=>id!==p.playerId))}/>{p.steamName}</label>)}</fieldset>:<label>Winning side<select value={side} onChange={e=>setSide(e.target.value)}><option value="">Choose the winner</option>{[...new Set(game.players.map(p=>p.team))].filter(t=>t!=null).map(t=><option key={t} value={t!} disabled={!!exception&&proven!=null&&t!==proven}>Side {t}: {game.players.filter(p=>p.team===t).map(p=>p.steamName).join(', ')}</option>)}</select></label>}
      {!game.result&&<button disabled={busy||!verified||!canReason||!hasWinner||!repository.reviewRecordingResult} onClick={()=>perform(()=>repository.reviewRecordingResult!(data.match.matchId,gameId,sourceHash,outcome,reason,verified,...(exception?[exception] as const:[])),verdict)}>{exception?'Accept as an exception':'Accept reviewed recording result'}</button>}
      {game.activeResultDisputeId&&<><button disabled={busy||!verified||!canReason||!hasWinner||!repository.resolveResultDispute} onClick={()=>perform(()=>repository.resolveResultDispute!(data.match.matchId,gameId,game.activeResultDisputeId!,'CORRECT',outcome,reason,sourceHash,...(exception?[exception] as const:[])),verdict)}>Correct disputed result</button><button disabled={busy||!verified||!canReason||!repository.resolveResultDispute} onClick={()=>perform(()=>repository.resolveResultDispute!(data.match.matchId,gameId,game.activeResultDisputeId!,'UPHOLD',{},reason,sourceHash,...(exception?[exception] as const:[])),upheld)}>Uphold existing result</button></>}
    </div>}
    {controls.reject&&<button disabled={busy||!canReason||!repository.rejectUnresolvedEventMatch} onClick={()=>perform(()=>repository.rejectUnresolvedEventMatch!(data.match.matchId,reason))}>Reject invalid Battle without an accepted result</button>}
    {controls.series&&<button disabled={busy||!canReason||!repository.finalizeSeries} onClick={()=>perform(()=>repository.finalizeSeries!(data.match.matchId,data.match.result?.revision??0,reason))}>Conclude series from accepted Games</button>}
    {controls.retry&&repository.retryResultProcessing&&<button disabled={busy||!canReason} onClick={()=>perform(()=>repository.retryResultProcessing!(data.match.matchId,reason))}>Retry pending result processing</button>}
    {controls.starters&&<><fieldset><legend>Actual starters · before play and civilisation picks</legend>{data.match.participants.map(p=><label key={p.playerId}><input type="checkbox" checked={starters.includes(p.playerId)} onChange={e=>setStarters(e.target.checked?[...starters,p.playerId]:starters.filter(id=>id!==p.playerId))}/>{p.steamName}</label>)}<label><input type="checkbox" checked={unplayed} onChange={e=>setUnplayed(e.target.checked)}/>I confirmed that this Battle has not started, including offline play.</label></fieldset><button disabled={busy||!canReason||!unplayed||starters.length<2||!repository.confirmStarters} onClick={()=>perform(()=>repository.confirmStarters!(data.match.matchId,starters,reason,unplayed))}>Confirm actual starters</button></>}
    {controls.names&&<RecordingNames matchId={data.match.matchId} gameId={gameId} repository={repository} onUpdated={onUpdated}/>}
  </details>;
}

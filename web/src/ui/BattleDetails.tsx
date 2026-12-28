import {useEffect,useState} from 'react';
import {isolatedStagingProject} from '../domain/stagingProject';
import {BarChart3,RefreshCw} from 'lucide-react';
import {formatName,type MatchDetail} from '../domain/league';
import {MatchDialog} from './Views';
import {useStatistics} from './StatisticsDashboardLegacy';
import {BattleStatistics} from './BattleStatistics';
import {PrivateSocialExperience} from './PrivateSocialExperience';
import {NativeBattleEvidence} from './NativeBattleEvidence';
import {NativeBattleRecordViewer} from './NativeBattleRecordViewer';
import {StagingE2eControls,stagingE2eUiEnabled} from './StagingE2eControls';
import {BattleReckoningPanel,BattleReckoningReview} from './BattleReckoning';
import {BattleOverlay} from './BattleOverlay';
import {BattleAccomplishments} from './BattleAccomplishments';
import {BattleOccurrenceConfirm} from './BattleOccurrenceConfirm';
import {BattleResultConfirmation} from './BattleResultConfirmation';
import type {ViewProps} from './App';

export function BattleResultHeading({data,selected,preview=false}:{data:MatchDetail;selected?:MatchDetail['games'][number];preview?:boolean}){
  const {match}=data;
  const disputed=match.status==='DISPUTED'||selected?.resultDisputeOpen;
  const battleWinners=match.officialWinningPlayerIds??(preview?match.result?.winningPlayerIds:null);
  const gameWinners=selected?.officialWinningPlayerIds??(preview?selected?.result?.winningPlayerIds:null);
  const ids=match.status==='COMPLETED'&&battleWinners?.length?battleWinners:selected?.status==='COMPLETED'?gameWinners:null;
  const winners=!['CANCELLED','SUPERSEDED','VOID'].includes(match.status)&&!disputed&&ids?.length?match.participants.filter(p=>ids.includes(p.playerId)).map(p=>p.steamName):[];
  const pendingPoints=match.scoringState==='PENDING'&&winners.length>0;
  return <header className={'battle-detail-header'+(winners.length?' has-official-result':'')}>
    <div aria-live="polite" aria-atomic="true">
      <span className="eyebrow">{winners.length?(match.status==='COMPLETED'&&battleWinners?.length?'OFFICIAL BATTLE RESULT':`OFFICIAL GAME ${selected?.gameNumber??1} RESULT`):
        match.mercenary?'MERCENARY MATCH':match.scoringAct==='WARMUP'?'WARMUP':match.scoringAct==='MAIN'?'MAIN BATTLE':'FIELD OF BATTLE'}</span>
      <h3>{winners.length?`${winners.join(' and ')} ${winners.length===1?'wins':'win'}`:formatName(match.format)}</h3>
      {pendingPoints&&<p className="battle-points-pending">Season points are being calculated.</p>}
    </div>
    {disputed?<span className="quiet-badge">Result under review</span>:!winners.length&&!selected?.recording&&<span className="quiet-badge">{match.status==='AWAITING_CONFIRMATION'?'Result pending':match.status==='COMPLETED'&&match.opponentKind!=='AI'?'Result unavailable':match.status.replaceAll('_',' ')}</span>}
  </header>;
}

export function BattleDetails(props:ViewProps&{data:MatchDetail;onUpdated:()=>void;openLedger?:boolean;selectedGameId?:string;onSelectGame?:(id:string|undefined)=>void}){
  const {data,repository,preview,snapshot,openPlayer}=props;
  const [gameId,setGameId]=useState(data.games[0]?.gameId??''),[statisticsOpen,setStatisticsOpen]=useState(false);
  const selected=data.games.find(game=>game.gameId===(props.selectedGameId??gameId))??data.games[0];
  useEffect(()=>{
    if(props.selectedGameId!==undefined&&props.selectedGameId!==selected?.gameId)props.onSelectGame?.(selected?.gameId);
  },[props.selectedGameId,selected?.gameId,props.onSelectGame]);
  const revision=JSON.stringify(data.games.map(game=>[game.gameId,game.status,game.result?.revision,game.resultDisputeOpen,game.replay?.statisticsRevision,game.replay?.statisticsId,game.replay?.statisticsDelivery,game.replay?.statisticsState,game.recording]));
  const state=useStatistics(repository,{matchId:data.match.matchId},revision);
  const candidate=state.dataset?.games.find(game=>game.gameId===selected?.gameId);
  // Legacy Statistics projects an absent persisted revision as 1. Native
  // recordings require the explicit revision from Match Detail.
  const replay=selected?.replay;
  const expectedRevision=replay?.statisticsDelivery==='LEGACY'&&replay.statisticsRevision===null
    ?1:replay?.statisticsRevision;
  const recorded=preview||(
    replay?.statisticsState==='READY'&&!!replay.statisticsId&&candidate?.sourceHash===replay.statisticsId&&
    expectedRevision!=null&&candidate?.revision===expectedRevision
  )?candidate:undefined;
  const auditMessage=state.error?'Statistics could not be read. Refresh to retry.':
    !state.dataset?'Reading the recording statistics…':
    recorded?(recorded.eligible&&!selected?.resultDisputeOpen&&selected?.result?
      'Compare the players and follow the Game clock.':'Under review. These measurements count nowhere until the result is official.'):
    selected?.replay?.statisticsState==='UNAVAILABLE'?'Recording statistics unavailable.':
    selected?.replay?.statisticsState==='FAILED'?'Recording processing failed.':
    selected?.replay?.statisticsState==='READY'?'Audit data unavailable. Refresh to retry.':
    'Statistics appear after the recording is processed.';
  const diagnostics=!preview&&snapshot.viewer?.role==='ADMIN'&&stagingE2eUiEnabled()&&
    typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('battleDiagnostics')==='1';
  useEffect(()=>{setGameId(data.games[0]?.gameId??'');setStatisticsOpen(!!props.openLedger);},[data.match.matchId,props.openLedger]);
  return <div className="battle-details" role="region" aria-label="Field of Battle">
    <BattleResultHeading data={data} selected={selected} preview={preview}/>
    {data.games.length>1&&<label className="battle-game-picker">Game<select value={selected?.gameId??''} onChange={event=>{setGameId(event.target.value);props.onSelectGame?.(event.target.value);setStatisticsOpen(false);}}>{data.games.map(game=><option key={game.gameId} value={game.gameId}>Game {game.gameNumber} · {game.status.replaceAll('_',' ')}</option>)}</select></label>}
    <MatchDialog key={data.match.matchId+'/'+selected?.gameId} {...props} compact gameId={selected?.gameId} recordedGame={recorded} evidence={state.dataset?.reckoning}/>
    {!preview&&selected&&selected.recording?.reason?.code!=='MAP_MISMATCH'&&<BattleResultConfirmation key={data.match.matchId+':'+selected.gameId}
      data={data} game={selected} repository={repository} onUpdated={props.onUpdated}/>}
    {!preview&&data.viewer.isParticipant&&data.match.status==='COMPLETED'&&
      repository.canConfirmBattleOccurrence?.()&&<BattleOccurrenceConfirm
        key={data.match.matchId} repository={repository} battleId={data.match.matchId}/>}

    {import.meta.env?.VITE_AOF_RECKONING_V1==='enabled'&&!preview&&data.viewer.isParticipant&&
      (data.match.finalReckoning||data.match.scoringAct==='MAIN'&&data.match.format==='FFA')&&
      data.games.length===1&&repository.battleReckoning&&
      <BattleReckoningPanel key={data.match.matchId+'//'+data.viewer.playerId} data={data} repository={repository}
        onVerdict={data.match.eventId?()=>props.openEvent(data.match.eventId!,'roundoff'):undefined}/> }
    {import.meta.env?.VITE_AOF_RECKONING_V1==='enabled'&&!preview&&data.match.finalReckoning&&!data.viewer.isParticipant&&
      snapshot.viewer?.role==='ADMIN'&&repository.battleReckoningReviews&&repository.resolveBattleReckoningReview&&
      <BattleReckoningReview key={data.match.matchId+'//'+data.viewer.playerId} data={data} repository={repository} onUpdated={props.onUpdated}/>}
    {diagnostics&&selected&&<StagingE2eControls data={data} game={selected}
      repository={repository} role={snapshot.viewer?.role} onUpdated={props.onUpdated}/>}
    {recorded&&<BattleAccomplishments key={recorded.gameId+'/'+recorded.revision+'/'+recorded.sourceHash} game={recorded} data={data} preview={preview}/>}
    <footer className="battle-statistics-entry">
      <div><span className="eyebrow">WAR AUDIT</span><p role="status">{auditMessage}</p></div>
      <div>
        <button className="battle-refresh" aria-label="Refresh Battle statistics" onClick={state.retry}><RefreshCw size={15}/></button>
        <button className="battle-audit-button" disabled={!recorded||!!state.error} onClick={()=>setStatisticsOpen(true)}>
          <BarChart3 size={16}/>Open War Audit
        </button>
      </div>
    </footer>
    {statisticsOpen&&recorded&&state.dataset&&!state.error&&<BattleOverlay title={`War Audit · Game ${selected?.gameNumber??1}`} wide onClose={()=>setStatisticsOpen(false)}><div className="battle-details battle-full-statistics">
        <BattleStatistics repository={repository} data={data} key={recorded.gameId+'/'+recorded.revision+'/'+recorded.sourceHash} game={recorded} preview={preview} provisional={!recorded.eligible||!!selected?.resultDisputeOpen||!selected?.result} viewerId={snapshot.viewer?.playerId} openPlayer={openPlayer} reckoning={state.dataset.reckoning}/>
        {import.meta.env?.VITE_AOF_INT_V1_PRIVATE_READS==='source-v1'&&
          isolatedStagingProject(import.meta.env)&&!preview&&data.viewer.isParticipant&&snapshot.viewer&&
          selected?.replay?.statisticsDelivery==='NATIVE_BOUNDED_V1'&&!selected.resultDisputeOpen&&
          selected.players.some(player=>player.playerId===snapshot.viewer!.playerId)&&<PrivateSocialExperience
            repository={repository} matchId={data.match.matchId} gameId={selected.gameId}
            viewerId={snapshot.viewer.playerId} sourceHash={recorded.sourceHash} revision={recorded.revision}/>}
        {diagnostics&&!selected?.resultDisputeOpen&&selected?.replay?.statisticsDelivery==='NATIVE_BOUNDED_V1'&&selected.replay.nativePlayerMapping?.length&&<NativeBattleEvidence
          key={data.match.matchId+':'+selected.gameId+':'+selected.replay.statisticsRevision}
          repository={repository} matchId={data.match.matchId} gameId={selected.gameId}
          mapping={selected.replay.nativePlayerMapping} players={selected.players}/> }
        {diagnostics&&recorded.eligible&&!selected?.resultDisputeOpen&&selected?.result&&selected?.replay?.nativeSocialRecordAvailable===true&&selected?.replay?.statisticsDelivery==='NATIVE_BOUNDED_V1'&&selected.replay.nativePlayerMapping?.length&&<NativeBattleRecordViewer
          key={'record:'+data.match.matchId+':'+selected.gameId+':'+selected.replay.statisticsRevision}
          repository={repository} matchId={data.match.matchId} gameId={selected.gameId}
          mapping={selected.replay.nativePlayerMapping} players={selected.players}/> }
    </div></BattleOverlay>}
  </div>;
}

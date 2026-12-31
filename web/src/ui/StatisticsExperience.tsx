import {battleState} from '../domain/battleRegister';
import {PlayerLivingHistory} from './PlayerLivingHistory';
import {livingHistoryEnabled} from '../domain/livingHistory';
import {retainerRevelationEnabled} from '../domain/retainerStanding';
import {RevealedRetainer} from './RevealedRetainer';
import {ReputationRelief,type ReliefTrack} from './ReputationRelief';
import {HeraldicShield} from './RetainerPortrait';
import '../retainer-profile.css';
import {PlayerChronicleBook} from './PlayerChronicleBook';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,BookOpen,ChevronLeft,ChevronRight,Info,Sparkles,Swords} from 'lucide-react';
import {Player,formatName,officialWinners,type LeagueRepository,type PlayerProfile,type PlayerRecord} from '../domain/league';
import {
  FREEHOLDER_TOOLTIP,PERSONALITY_MINIMUM_ELIGIBLE_BATTLES,PLAYER_PERSONALITY_SLIDERS,REPUTATION_ESSENCES,
  type PlayerIdentityPresentation,type ReputationEssenceId
} from '../domain/statisticsExperience';
import {previewPlayerIdentity} from '../data/statisticsPreview';
import type {LivePersonalityEvidence} from '../domain/privateHistory';
import {parseHostedSocialProgression,REPUTATION_TRACKS,RELATIONSHIP_TRACKS,
  type HostedSocialProgression,type PrivateSocialTrack} from '../domain/hostedSocialProgression';
import {ReadingMark,DetailLoadState,type DetailSectionState} from './DetailSection';
import {useStatistics} from './StatisticsDashboardLegacy';
import {ReckoningStatistics} from './ReckoningStatistics';
import {ProfileHonours} from './ProfileHonours';
import {WornControl} from './WornControl';
import type {ViewProps} from './App';

const sliderTermTooltips:Record<string,[string,string]>={
  'boomer-aggressor':['Lower recorded military request share.','Higher recorded military request share; not a measure of early aggression.'],
  'cautious-bold':['More qualified strategic placements at home.','More qualified forward strategic placements; not a measure of courage.'],
  'guerrilla-frontline':['More attributable economy-directed raid orders.','More attributable contested military orders; not confirmed combat outcomes.'],
  'specialist-improviser':['Narrower recorded military queue choices.','Broader choices among verified available families; not adaptation skill.'],
  'compact-expansive':['More home-radius economic placements.','More distinct remote economic placement clusters; not confirmed territorial control.']
};

export {BattleStatisticsExperience,MatchDialogWithStatistics,EventDialogWithStatistics,SeasonStatisticsView} from './StatisticsDashboard';

const personalityReasonText:Record<string,string>={
  THREE_SOURCE_QUALIFIED_GAMES_REQUIRED:'Three distinct accepted Games are needed before Personality becomes visible.',
  THREE_QUALIFIED_BATTLES_REQUIRED:'At least three complete, source-accepted Battles are needed for the player profile.',
  AXIS_REQUIRES_TWO_INDEPENDENT_MEASURED_BATTLES:'This axis needs measurements in at least two independent Battles.',
  APPROVED_HOSTED_CALIBRATION_REQUIRED:'Private numerical serving is not yet authorized.',
  AXIS_REQUIRES_THREE_COMPARABLE_BATTLES:'At least three independently qualified comparable Battles are needed for this axis.',
  EXACT_SOURCE_COST_CATALOG_UNVERIFIED:'The cost catalogue is not verified for this recording and build.',
  UNPRICED_RECORDED_REQUESTS:'Some recorded commands lack verified prices for this game build.',
  CURRENT_SOURCE_REVIEW_UNAVAILABLE:'The current recording revision has no applicable source-quality review.',
  AUTOMATIC_SOURCE_PROVENANCE_UNAVAILABLE:'The current recording and its analysis could not be verified together.',
  RECORDING_BUILD_NOT_SUPPORTED:'This recording’s game build is outside the verified Personality methods.',
  EXACT_SOURCE_BUILD_UNVERIFIED:'The source build does not match its reviewed opportunity.',
  COMPLETE_SOURCE_INTERVAL_UNVERIFIED:'Complete coverage of the observed recording interval is unverified.',
  UNSUPPORTED_PERSONALITY_CONTEXT:'This source context is outside the qualified private 1v1 scope.',
  STRATEGIC_PLACEMENT_EVIDENCE_INCOMPLETE:'Strategic placement identities, coordinates or observation times are incomplete or conflicting.',
  COMMAND_EPISODE_GROUP_AMBIGUOUS:'Repeated or overlapping command groups cannot count as independent episodes.',
  MILITARY_QUEUE_QUANTITIES_UNRECONCILED:'Positive military queue quantities do not reconcile with verified available families.',
  DISTINCT_REMOTE_SITE_EVIDENCE_UNVERIFIED:'Distinct remote site and placement identities are not verified.',
  EXPANSION_SITE_OPPORTUNITY_UNREVIEWED:'The economic placement opportunity is not reviewed for this exact source.',
  INSUFFICIENT_STRATEGIC_PLACEMENT_OBSERVATIONS:'Fewer than four qualified strategic placements were observed in a required Game.',
  INSUFFICIENT_EXPANSION_PLACEMENT_UNITS:'Fewer than six qualified cluster and home-placement units were observed in a required Game.',
  INCOMPATIBLE_CONTEXT_COMPARISON_GROUPS:'The measurements do not yet form a sufficient comparable source-context group.',
  FULL_GAME_COST_COVERAGE_UNAVAILABLE:'Complete original resource-commitment coverage is unavailable.',
  STRATEGIC_PLACEMENT_TAXONOMY_OR_ANCHOR_UNAVAILABLE:'Reviewed strategic-building opportunities or placement anchors are unavailable.',
  INSUFFICIENT_ATTRIBUTABLE_COMMAND_EPISODES:'There are not enough independently attributable military-command episodes.',
  CLASSIFIED_FAMILY_OPPORTUNITY_UNAVAILABLE:'The source build and civilization military-family opportunity taxonomy is incomplete.',
  EXPANSION_ZONES_OR_HOME_ANCHOR_UNAVAILABLE:'Source-qualified expansion zones or the starting home anchor are incomplete.',
  CONTEXT_ADMISSION_PENDING:'Exact source context is not yet admitted.',
  APPROVED_SCHEDULE_OR_SOURCE_COMPLETION_ORDER_UNAVAILABLE:'Approved chronological source or Event ordering is unavailable.',
  INCOMPLETE_OR_UNORDERED_BATTLE_INPUT:'A required Game in this Battle is absent or unqualified.',
};
function readablePersonalityReason(reason:string):string{
  return personalityReasonText[reason]??reason.replaceAll('_',' ').toLowerCase();
}
function PersonalityPanel({identity}:{identity:PlayerIdentityPresentation}){
  const count=identity.eligibleBattles;
  const available=typeof count==='number'&&Number.isSafeInteger(count)&&count>=0;
  const unlocked=available&&count>=PERSONALITY_MINIMUM_ELIGIBLE_BATTLES&&
    (identity.evidenceStatus==='PREVIEW'||
      typeof identity.eligibleGames==='number'&&identity.eligibleGames>=3);
  const remaining=available?Math.max(0,PERSONALITY_MINIMUM_ELIGIBLE_BATTLES-count):null;
  const waiting=!available;
  return <section className="identity-panel personality-panel">
    <div className="identity-heading"><div><span className="eyebrow">PLAYER PERSONALITY</span><h3>Patterns of play</h3></div>
      {!waiting&&!unlocked&&<span className="quiet-badge tooltip-target tooltip-below" tabIndex={0}
        data-tooltip={`${count} of ${PERSONALITY_MINIMUM_ELIGIBLE_BATTLES} source-qualified Battles recorded.`}>{remaining} TO GO</span>}
    </div>
    {waiting?<div className="personality-locked"><strong>{identity.evidenceStatus==='LOADING'?'Reading current recordings…':'Source-qualified Personality pending'}</strong><small>{identity.evidenceStatus==='NOT_OWNER'
      ?'The private Personality of another player is not available here.'
      :'Your current accepted Battle and Game evidence must be read securely before eligible counts can be shown.'}</small></div>
    :!unlocked?<div className="personality-locked"><strong>Patterns developing</strong>
      <span>{count} / {PERSONALITY_MINIMUM_ELIGIBLE_BATTLES} qualified Battles</span>
      <small>{identity.eligibleGames??0} / 3 current accepted Games. Games within one Battle count individually toward the Game unlock, but only one Battle toward the historical profile.</small>
    </div>
    :<div className="personality-sliders">{PLAYER_PERSONALITY_SLIDERS.map(definition=>{
      const result=identity.sliders.find(slider=>slider.id===definition.id);
      const numeric=(identity.evidenceStatus==='PREVIEW'||result?.status==='READY')&&
        typeof result?.value==='number'&&
        Number.isFinite(result.value)&&result.value>=0&&result.value<=100;
      const value=numeric?Math.round(result!.value!):null;
      const termHelp=sliderTermTooltips[definition.id];
      const label=numeric?value+' / 100':'Developing';
      const reason=result?.reasons?.map(readablePersonalityReason).join(' ')||
        'Source context or opportunity remains unqualified.';
      return <div className="personality-slider" key={definition.id}
        aria-label={`${definition.left} to ${definition.right}: ${numeric?value+' out of 100':label}`}>
        <div className="personality-labels">
          <strong className="slider-term tooltip-target tooltip-below" tabIndex={0} data-tooltip={termHelp[0]}>{definition.left}</strong>
          <span>{label}</span>
          <strong className="slider-term tooltip-target tooltip-below" tabIndex={0} data-tooltip={termHelp[1]}>{definition.right}</strong>
        </div>
        {numeric?<><div className="personality-track" aria-hidden="true"><span className="personality-mid"/><i style={{left:`${value}%`}}/></div>
          <small>{definition.question} {identity.evidenceStatus==='PREVIEW'?'Illustrative preview.':`Early tendency / based on ${result?.comparableBattles??0} comparable Battles.`}</small></>
          :<small>{result?.measuredBattles??0} independently measured Battles. {reason}</small>}
      </div>;
    })}</div>}
  </section>;
}

function reputationRankStage(intensity:number|null,preview:boolean){
  if(!preview||intensity==null||intensity<=0)return 0;
  if(intensity>=75)return 4;
  if(intensity>=50)return 3;
  if(intensity>=25)return 2;
  return 1;
}

type SharedHistorySummary={playerName:string;allied:number|null;opposed:number|null};

function SharedHistory({summary}:{summary:SharedHistorySummary}){
  return <div className="profile-shared-history"><span className="eyebrow">Shared history</span><div className="shared-history-numbers"><div className="tooltip-target tooltip-above" tabIndex={0} data-tooltip={`Battles where you and ${summary.playerName} fought on the same side.`}><strong>{summary.allied??'—'}</strong><span>Together</span></div><div className="tooltip-target tooltip-above" tabIndex={0} data-tooltip={`Battles where you and ${summary.playerName} fought on opposing sides.`}><strong>{summary.opposed??'—'}</strong><span>Opposed</span></div></div></div>;
}

function ReputationPanel({identity,preview,sharedHistory}:{identity:PlayerIdentityPresentation;preview:boolean;sharedHistory:SharedHistorySummary}){
  return <section className="identity-panel reputation-panel"><div className="identity-heading"><span className="eyebrow">REPUTATION</span><span className="reputation-info tooltip-target tooltip-below" tabIndex={0} data-tooltip="Gallantry, Cruelty and Chivalry are independent reputations earned through league deeds." aria-label="About reputation"><Info size={15}/></span></div><div className="reputation-crests">{REPUTATION_ESSENCES.map(definition=>{
    const value=identity.reputation.essences.find(item=>item.id===definition.id);
    const intensity=value?.intensity??null;
    const stage=reputationRankStage(intensity,preview);
    const points=value?.careerPoints==null?'Points pending':`${value.careerPoints} career points${value.seasonPoints==null?'':` · +${value.seasonPoints} this season`}`;
    const stageText=stage===0?'Unformed insignia':`Illustrative insignia stage ${stage}`;
    return <article className={`reputation-crest reputation-${definition.id} rank-${stage}`} key={definition.id}><div className="crest-frame tooltip-target tooltip-below" tabIndex={0} data-tooltip={`${stageText}. ${points}.`}><ReputationRelief track={definition.id as ReliefTrack} stage={stage} label={`${definition.label}: ${stageText}. ${points}`}/></div><strong>{definition.label}</strong></article>;
  })}</div><SharedHistory summary={sharedHistory}/></section>;
}

const axisBySlider={
  'boomer-aggressor':'BOOMER_AGGRESSOR',
  'cautious-bold':'CAUTIOUS_BOLD',
  'guerrilla-frontline':'GUERRILLA_FRONTLINE',
  'specialist-improviser':'SPECIALIST_IMPROVISER',
  'compact-expansive':'COMPACT_EXPANSIVE',
} as const;
export function playerIdentity(data:Pick<PlayerProfile,'player'>,preview:boolean,
  live:LivePersonalityEvidence|null=null,
  readStatus:'LOADING'|'UNAVAILABLE'|'NOT_OWNER'|'CURRENT'='UNAVAILABLE'):PlayerIdentityPresentation{
  if(preview)return {...previewPlayerIdentity(data.player.playerId),evidenceStatus:'PREVIEW'};
  const valid=live?.version==='AOF_PERSONALITY_LIVE_EVIDENCE_V1'&&
    live.requiredGames===3&&live.requiredQualifiedBattles===3&&
    Number.isSafeInteger(live.eligibleGames)&&Number.isSafeInteger(live.qualifiedBattles)&&
    live.axes.length===PLAYER_PERSONALITY_SLIDERS.length&&
    new Set(live.axes.map(axis=>axis.axis)).size===PLAYER_PERSONALITY_SLIDERS.length&&
    live.qualifiedBattles>=0&&live.qualifiedBattles<=live.eligibleGames&&
    live.gameUnlock===(live.eligibleGames>=3?'UNLOCKED':'LOCKED');
  return {
    eligibleBattles:valid?live.qualifiedBattles:null,
    eligibleGames:valid?live.eligibleGames:null,
    evidenceStatus:valid?'CURRENT':readStatus,
    sliders:PLAYER_PERSONALITY_SLIDERS.map(slider=>{
      const data=valid?live.axes.find(axis=>axis.axis===axisBySlider[slider.id]):null;
      const permitted=valid&&live.calibration==='APPROVED'&&
        live.qualifiedBattles>=3&&live.eligibleGames>=3&&
        data?.status==='READY'&&Number.isSafeInteger(data.measuredBattles)&&data.measuredBattles<=live.qualifiedBattles&&Number.isSafeInteger(data.comparableBattles)&&data.comparableBattles!>=3&&
        data.comparableBattles!<=data.measuredBattles&&data.measuredBattles>=3&&typeof data.value==='number'&&
        Number.isFinite(data.value)&&data.value>=0&&data.value<=100;
      return {id:slider.id,value:permitted?data!.value:null,
        eligibleBattles:valid?live.qualifiedBattles:null,
        status:permitted?'READY' as const:data?.status==='CALIBRATION_PENDING'?'CALIBRATION_PENDING' as const:'DEVELOPING' as const,
        measuredBattles:data?.measuredBattles??0,comparableBattles:data?.comparableBattles??0,reasons:data?.reasons??[]};
    }),
    reputation:{archetype:'Freeholder' as const,tooltip:FREEHOLDER_TOOLTIP,
      essences:REPUTATION_ESSENCES.map(essence=>({id:essence.id,intensity:null,careerPoints:null,seasonPoints:null}))}
  };
}

export function PlayerIdentityExperience({data,preview,sharedHistory,identityOverride}:{data:Pick<PlayerProfile,'player'>;preview:boolean;sharedHistory?:SharedHistorySummary;identityOverride?:PlayerIdentityPresentation}){
  const identity=identityOverride??playerIdentity(data,preview);
  const history=sharedHistory??{playerName:data.player.steamName,allied:null,opposed:null};
  return <section className="player-identity-experience"><div className="identity-layout"><PersonalityPanel identity={identity}/><ReputationPanel identity={identity} preview={preview} sharedHistory={history}/></div></section>;
}

function compactDate(value:string|null|undefined){
  if(!value||!Number.isFinite(Date.parse(value)))return 'Date pending';
  const day=new Date(value);
  return new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',year:day.getFullYear()===new Date().getFullYear()?undefined:'numeric'}).format(day);
}

function PrivateSocialValue({value,ally=false}:{value:PrivateSocialTrack;ally?:boolean}){
  if(value.progression==='PRIVATE_PREVIEW')return <>
    <span>Preview stage {value.stage} · Bank {value.upBank}</span>
    {value.reasonCodes.includes('INDEPENDENT_ACTIVITY_REQUIRED')&&<small>Awaiting independent activity from both players</small>}
    <small>{value.sourceQualifiedBattles} source-qualified Battles · {value.sourceQualifiedGames} Games</small>
  </>;
  return <span>{value.reasonCodes.includes('NOT_YET_MEASURED')?'Not yet measured':
    value.reasonCodes.includes('WORKER_TRANSPORT_UNAVAILABLE')?'Unavailable — recording analysis could not be read. Retry.':
    value.reasonCodes.includes('RECORDING_TOO_LARGE')?'Unavailable — this Game holds more data than can be read yet.':
    value.reasonCodes.includes('SOURCE_PRODUCER_ATTESTATION_UNAVAILABLE')?'Unavailable — the recording and its analysis could not be verified together.':
    value.reasonCodes.includes('HISTORICAL_ORDER_PENDING')?'Pending — the order of the qualifying Battles is unverified.':
    value.reasonCodes.includes('NO_QUALIFYING_RECORDED_ACTIVITY')?(ally?'Developing — no qualifying allied activity recorded.':'Developing — no qualifying recorded activity.'):
    'Pending — source evidence incomplete'}</span>;
}

/** Separate owner-private preview: never fills public career points or titles. */
function HostedSocialProfile(props:ViewProps&{data:Pick<PlayerProfile,'player'>}){
  const {repository,snapshot,preview,data}=props,owner=data.player.playerId,viewer=snapshot.viewer?.playerId;
  const [read,setRead]=useState<{uid:string;owner:string;data:HostedSocialProgression}|null>(null);
  const [status,setStatus]=useState<'LOADING'|'CURRENT'|'UNAVAILABLE'>('LOADING');
  const reload=useRef<()=>void>(()=>{});
  const enabled=!preview&&repository.mode==='live'&&snapshot.membership==='ACTIVE'&&owner===viewer&&
    repository.canReadMyHostedSocialProgression?.()===true&&!!repository.myHostedSocialProgression;
  // Bootstrap returns new arrays even when nothing changed. Do not continually
  // cancel an owner read during the existing bounded standings refresh window.
  const sourceSignal=JSON.stringify(snapshot.matches.filter(m=>m.participants.some(p=>p.playerId===owner)));
  useEffect(()=>{
    setRead(null);setStatus('UNAVAILABLE');
    const uid=repository.currentAuthUid?.();
    if(!enabled||!uid)return;
    let alive=true,inFlight=false,generation=0,cancelWait=()=>{};
    const current=(id:number)=>alive&&id===generation&&repository.currentAuthUid?.()===uid;
    const invalidate=()=>{alive=false;generation++;cancelWait();setRead(null);setStatus('UNAVAILABLE');};
    const load=async()=>{
      if(!alive||inFlight)return;
      if(repository.currentAuthUid?.()!==uid){invalidate();return;}
      inFlight=true;const id=++generation;setRead(null);setStatus('LOADING');
      try{
        for(let attempt=0;current(id);attempt++){
          try{
            const result=await repository.myHostedSocialProgression!();
            if(!current(id))return;
            const valid=parseHostedSocialProgression(result,owner);
            setRead({uid,owner,data:valid});setStatus('CURRENT');return;
          }catch(error){
            if(!current(id))return;
            if((error as {code?:string}|null)?.code==='functions/aborted'&&attempt<2){
              await new Promise<void>(resolve=>{const timer=setTimeout(resolve,1000*(attempt+1));
                cancelWait=()=>{clearTimeout(timer);resolve();};});
              continue;
            }
            setRead(null);setStatus('UNAVAILABLE');return;
          }
        }
      }finally{inFlight=false;}
    };
    reload.current=()=>void load();
    const stop=repository.onAuthChange(()=>{if(repository.currentAuthUid?.()!==uid)invalidate();});
    const wake=()=>{if(document.visibilityState==='visible')void load();};
    window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
    void load();
    return()=>{alive=false;generation++;cancelWait();stop();reload.current=()=>{};
      window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);};
  },[repository,enabled,owner,viewer,sourceSignal]);
  if(!enabled)return null;
  const value=read?.owner===owner&&read.uid===repository.currentAuthUid?.()?read.data:null;
  const meanings={GALLANTRY:'Response to pressure',CHIVALRY:'Protective participation',CRUELTY:'Cruelty',
    RIVALRY:'Competitive engagement',HOSTILITY:'Hostility',BOND:'Directed help'};
  return <section className="identity-panel private-social-progression" aria-label="Private social progression">
    <h3>Private Reputation and Relationships</h3><p>Private pilot · source-supported conduct</p>
    <button type="button" disabled={status==='LOADING'} onClick={()=>reload.current()}>Refresh private progression</button>
    {!value?<p role="status">{status==='LOADING'?'Reading current social sources…':'Unavailable — refresh'}</p>:<>
      <h4>Reputation · Career</h4>
      {REPUTATION_TRACKS.map(track=><article key={track}><strong>{meanings[track]}</strong>
        <PrivateSocialValue value={value.reputation[track].career} ally={track==='CHIVALRY'}/>
        {snapshot.season&&value.reputation[track].bySeason[snapshot.season.seasonId]&&<div>
          <span>{snapshot.season.name}</span><PrivateSocialValue value={value.reputation[track].bySeason[snapshot.season.seasonId]} ally={track==='CHIVALRY'}/>
        </div>}
      </article>)}
      <h4>Relationships · Shared recorded history</h4>
      {!value.coverage.complete&&<p>Shared history is incomplete — some recorded sources are unavailable. Refresh to try again.</p>}
      {!value.relationships.length&&value.coverage.complete&&<p>No current shared recorded Battles.</p>}
      {value.relationships.map(pair=><article key={pair.otherPlayerId}>
        <button type="button" onClick={()=>props.openPlayer(pair.otherPlayerId)}>
          {snapshot.players.find(p=>p.playerId===pair.otherPlayerId)?.steamName??'League player'}</button>
        <p>{pair.factualCurrentSourceBattles} factual Battles · {pair.factualCurrentSourceGames} Games</p>
        {RELATIONSHIP_TRACKS.map(track=><div key={track}><strong>{meanings[track]}</strong>
          <div><span>Your activity → this player</span><PrivateSocialValue value={pair.tracks[track].outgoing} ally={track==='BOND'}/></div>
          <div><span>This player’s activity → you</span><PrivateSocialValue value={pair.tracks[track].incoming} ally={track==='BOND'}/></div>
        </div>)}
      </article>)}
    </>}
  </section>;
}

type ProfileLoadingProps={data?:PlayerProfile;summaryPlayer?:PlayerRecord;recordsState?:DetailSectionState;openChronicleOnLoad?:boolean;chronicleRoute?:import('./playersRoute').ChronicleRoute;managedChronicle?:boolean;authUid?:string|null;retainerSummary?:(part:'identity'|'nature')=>React.ReactNode};
function PlayerMilitaryStatistics({repository,seasonId,playerId,players,openMatch}:{
  repository:LeagueRepository;seasonId:string;playerId:string;players:PlayerRecord[];openMatch:(id:string)=>void;
}) {
  const {dataset,error,retry}=useStatistics(repository,{seasonId});
  if(!dataset)return <DetailLoadState label="Military Statistics" error={error} retry={retry}/>;
  const battles=dataset.reckoning?.filter(battle=>battle.participants.some(player=>player.playerId===playerId))??[];
  return battles.length?<ReckoningStatistics battles={battles} playerId={playerId} openBattle={openMatch}
    names={new Map(players.map(player=>[player.playerId,player.steamName]))}/>:<p>No eligible FFA Battles this Season.</p>;
}
const calm=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function PlayerProfileExperience(props:ViewProps&ProfileLoadingProps&{summaryPlayer:PlayerRecord}){
  const {data,snapshot,preview,openMatch}=props;
  const profilePlayer=data?.player??props.summaryPlayer;
  const [ownOpen,setOwnOpen]=useState(!!props.openChronicleOnLoad),route=props.chronicleRoute;
  const chronicleOpen=route?!!route.leaf:ownOpen,setChronicleOpen=(open:boolean)=>route?open?route.open():route.close():setOwnOpen(open);
  useEffect(()=>{if(props.openChronicleOnLoad)setOwnOpen(true);},[props.openChronicleOnLoad]);
  const battleRail=useRef<HTMLDivElement>(null),record=useRef<HTMLElement>(null);
  const [visibleBattles,setVisibleBattles]=useState(12);
  const [militaryOpen,setMilitaryOpen]=useState(false);
  const [ownerRead,setOwnerRead]=useState<{owner:string;data:LivePersonalityEvidence}|null>(null);
  const [readStatus,setReadStatus]=useState<'LOADING'|'UNAVAILABLE'|'NOT_OWNER'|'CURRENT'>('UNAVAILABLE');
  const [personalityRetry,setPersonalityRetry]=useState(0);
  const viewerId=snapshot.viewer?.playerId;
  const ownerId=profilePlayer.playerId;
  useEffect(()=>{
    let active=true;
    setOwnerRead(null);
    const mine=viewerId===ownerId;
    // The concrete Firebase repository checks the existing staging-only
    // feature gate. Tests can mount the real profile with an enabled mock,
    // without substituting the build-time import.meta.env bundle.
    const authUid=props.repository.currentAuthUid?.()??null;
    const enabled=!preview&&mine&&props.repository.mode==='live'&&
      props.repository.canReadMyPersonalityHistory?.()===true&&
      !!props.repository.myPersonalityHistory&&!!authUid;
    setReadStatus(mine?'UNAVAILABLE':'NOT_OWNER');
    if(!enabled)return ()=>{active=false;};
    setReadStatus('LOADING');
    const invalidate=()=>{
      if(!active)return;
      active=false;
      setOwnerRead(null);
      setReadStatus('UNAVAILABLE');
    };
    // Firebase onAuthStateChanged *always* delivers the initial currentUser
    // asynchronously. Do not cancel the live read unless the UID actually
    // changed. Compare the initial callback too: it might already be a logout
    // or a different account, and must never be skipped blindly.
    const stop=props.repository.onAuthChange(()=>{
      if(props.repository.currentAuthUid?.()!==authUid)invalidate();
    });
    if(props.repository.currentAuthUid?.()!==authUid){
      invalidate();
      return ()=>{active=false;stop();};
    }
    props.repository.myPersonalityHistory!().then(response=>{
      if(!active)return;
      // Also check at resolution, in case an account switch preceded observer
      // delivery. The linked playerId is not interchangeable with Firebase UID.
      if(props.repository.currentAuthUid?.()!==authUid){invalidate();return;}
      if(response.ownerPlayerId!==ownerId||response.visibility!=='OWNER_ONLY'||
        response.personality.personalityProfile.playerId!==ownerId||
        response.livePersonality?.version!=='AOF_PERSONALITY_LIVE_EVIDENCE_V1')
        throw Error('Personality owner or source revision changed.');
      setOwnerRead({owner:ownerId,data:response.livePersonality});
      setReadStatus('CURRENT');
    }).catch(()=>{if(active){setOwnerRead(null);setReadStatus('UNAVAILABLE');}});
    return ()=>{active=false;stop();};
  },[props.repository,preview,viewerId,ownerId,personalityRetry]);
  const identity=playerIdentity({player:profilePlayer},preview,
    ownerRead?.owner===ownerId&&viewerId===ownerId?ownerRead.data:null,readStatus);
  const living=!preview&&viewerId===ownerId&&livingHistoryEnabled(import.meta.env);
  // The explicitly flagged owner-only pilot read used for private verification, where the composition is off.
  const privatePilot=!preview&&viewerId===ownerId&&snapshot.membership==='ACTIVE'&&
    props.repository.canReadMyPersonalityHistory?.()===true&&!!props.repository.currentAuthUid?.();
  // The owner's own profile carries Personality and Reputation from the start; Relationships join it only
  // when the server has opened them at the Grand Opening (design 00 §4).
  const revealed=living&&retainerRevelationEnabled(import.meta.env);
  const seasonStats=data?.activeSeason?.competition??null;
  const winRate=seasonStats&&seasonStats.matchesPlayed>0?Math.round(seasonStats.matchesWon/seasonStats.matchesPlayed*100)+'%':'—';
  const sharedWithViewer=!!viewerId&&viewerId!==profilePlayer.playerId;
  const alliedCount=data&&sharedWithViewer?(data.teammates.find(item=>item.player.playerId===viewerId)?.matchesTogether??0):null;
  const opposedCount=data&&sharedWithViewer?(data.opponents.find(item=>item.player.playerId===viewerId)?.matchesTogether??0):null;
  const sharedHistory:SharedHistorySummary={playerName:profilePlayer.steamName,allied:alliedCount,opposed:opposedCount};
  const battles=snapshot.matches.filter(match=>match.participants.some(participant=>participant.playerId===profilePlayer.playerId)).sort((left,right)=>{
    const leftEvent=snapshot.events.find(event=>event.eventId===left.eventId),rightEvent=snapshot.events.find(event=>event.eventId===right.eventId);
    return (right.completedAt??rightEvent?.startsAt??'').localeCompare(left.completedAt??leftEvent?.startsAt??'');
  });
  // Nothing fought and nothing earned, once that is known: one beginning instead of an empty shelf and an empty record.
  const fresh=!!data&&!battles.length&&!data.achievements.some(honour=>honour.kind)&&!(seasonStats?.matchesPlayed);
  const scrollBattles=(direction:-1|1)=>battleRail.current?.scrollBy({left:direction*battleRail.current.clientWidth*.7,behavior:calm()?'auto':'smooth'});
  return <section className="retainer-page">
    <header className="profile-plate">
      <dl className="profile-tally" aria-label="Current season record">{([['Won',seasonStats?.matchesWon??'—'],['Lost',seasonStats?.matchesLost??'—'],['Win rate',winRate]] as const).map(([label,value])=>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="profile-name"><HeraldicShield player={profilePlayer}/><div>
        <h2>{new Player(profilePlayer).name}</h2>
        {ownerId===snapshot.emperor?.playerId&&<strong>Emperor</strong>}
        <div className="retainer-identity">{living?<PlayerLivingHistory repository={props.repository} ownerId={ownerId} emperor={ownerId===snapshot.emperor?.playerId} identityOnly={revealed}/>:props.retainerSummary?.('identity')??(ownerId===snapshot.emperor?.playerId?null:<h3>Retainer</h3>)}</div></div></div>
      <nav className="profile-ways" aria-label="More about this player">
        {!props.managedChronicle&&<button type="button" className="profile-chronicle-trigger" onClick={()=>setChronicleOpen(true)}><BookOpen size={18} aria-hidden="true"/>Chronicle</button>}
        {!fresh&&<button type="button" onClick={()=>record.current?.scrollIntoView({block:'start',behavior:calm()?'auto':'smooth'})}><Swords size={18} aria-hidden="true"/>Personal Battle Record</button>}</nav>
      {/* The one announcement of a profile being read; its parts show quiet marks until they arrive. */}
      <p className="visually-hidden" role="status">{!data&&!props.recordsState?.error?`Reading the profile of ${new Player(profilePlayer).name}…`:''}</p>
    </header>

    {props.retainerSummary?.('nature')}

      {revealed&&<RevealedRetainer repository={props.repository} ownerId={ownerId} players={snapshot.players}/>}
      {!revealed&&privatePilot&&<PlayerIdentityExperience data={{player:profilePlayer}} preview={preview} sharedHistory={sharedHistory} identityOverride={identity}/>}
      {!revealed&&!privatePilot&&sharedWithViewer&&<SharedHistory summary={sharedHistory}/>}
      {readStatus==='UNAVAILABLE'&&!preview&&viewerId===ownerId&&snapshot.membership==='ACTIVE'&&
        props.repository.canReadMyPersonalityHistory?.()===true&&props.repository.currentAuthUid?.()&&
        <button type="button" onClick={()=>setPersonalityRetry(n=>n+1)}>Retry private Personality</button>}
      <HostedSocialProfile {...props} data={{player:profilePlayer}}/>

    {fresh&&<section className="profile-beginning" aria-label="First steps">{viewerId===ownerId
      ?<><h3>Your legacy begins here</h3><p>Your first recorded Battle can write the first line: in your Battle Record, your style of play and your honours.</p><button type="button" className="profile-link" onClick={()=>props.navigate('events')}>See the Events<ChevronRight size={16} aria-hidden="true"/></button></>
      :<><h3>A legacy not yet begun</h3><p>{new Player(profilePlayer).name} has not fought a recorded Battle here yet.</p></>}</section>}
    {!fresh&&<section className="profile-records" aria-label="Player records">{data?<ProfileHonours honours={data.achievements} control={viewerId===ownerId&&data.wornChoice&&props.repository.setMyWornHonours&&
      <WornControl key={ownerId} player={profilePlayer} honours={data.achievements} choice={data.wornChoice} save={choice=>props.repository.setMyWornHonours!(choice)} onSaved={()=>void props.refreshStandings?.()}/>}/>:<DetailLoadState label="Player records" error={props.recordsState?.error} retry={props.recordsState?.retry??(()=>{})} quiet/>}</section>}
      {!fresh&&<section className="profile-battle-record" ref={record}>
        <header className="profile-rule"><h3>Battle Record</h3>{battles.length>0&&<span className="battle-turns">
          <button type="button" aria-label="Scroll earlier Battles" onClick={()=>scrollBattles(-1)}><ChevronLeft size={20}/></button>
          <button type="button" aria-label="Scroll later Battles" onClick={()=>scrollBattles(1)}><ChevronRight size={20}/></button></span>}</header>
          <div className="battle-rail" ref={battleRail}>
            {battles.length?battles.slice(0,visibleBattles).map(match=>{
              const event=snapshot.events.find(candidate=>candidate.eventId===match.eventId);
              const subject=match.participants.find(participant=>participant.playerId===profilePlayer.playerId);
              const others=match.participants.filter(participant=>participant.playerId!==profilePlayer.playerId);
              const opponents=subject?.team!=null?others.filter(player=>player.team==null||player.team!==subject.team):others;
              const winners=officialWinners(match),resultKnown=!!winners;
              const won=resultKnown&&winners.includes(profilePlayer.playerId);
              const lost=resultKnown&&!won;
              const result=won?'Victory':lost?'Defeat':battleState(match,Date.now()).label;
              const opponentsLabel=opponents.length?'vs '+opponents.slice(0,2).map(participant=>participant.steamName).join(' · ')+(opponents.length>2?` +${opponents.length-2}`:''):formatName(match.format);
              return <button type="button" className={'battle-line '+(won?'won':lost?'lost':'pending')} key={match.matchId} onClick={()=>openMatch(match.matchId)}>
                <time>{compactDate(match.completedAt??event?.startsAt)}</time><span><strong>{event?.title??'Beyond the Events'}</strong><small>{opponentsLabel} · {formatName(match.format)}</small></span>
                <em>{result}</em><ChevronRight size={15} aria-hidden="true"/>
              </button>;
            }):data?<div className="profile-battle-empty"><strong>No Battles yet.</strong></div>:!props.recordsState?.error&&<ReadingMark/>}
          </div>
        {battles.length>visibleBattles&&<button type="button" onClick={()=>setVisibleBattles(n=>n+12)}>Show more Battles ({visibleBattles} of {battles.length} shown)</button>}
      </section>}
    {!preview&&import.meta.env?.VITE_AOF_RECKONING_V1==='enabled'&&snapshot.season?.seasonId&&
      <details onToggle={event=>setMilitaryOpen(event.currentTarget.open)}>
        <summary>Military Statistics</summary>
        {militaryOpen&&<PlayerMilitaryStatistics repository={props.repository} seasonId={snapshot.season.seasonId}
          playerId={ownerId} players={snapshot.players} openMatch={openMatch}/>}
      </details>}
    {chronicleOpen&&!data&&<section aria-label="Chronicle profile"><DetailLoadState label="Chronicle profile details" error={props.recordsState?.error} retry={props.recordsState?.retry??(()=>{})}/><button onClick={()=>setChronicleOpen(false)}>Close Chronicle</button></section>}
    {chronicleOpen&&data&&<PlayerChronicleBook repository={props.repository} snapshot={snapshot} sourceProfile={data} authUid={props.authUid} initialPagePlayerId={route?.leaf??profilePlayer.playerId} onTurn={route?.turn} onClose={()=>setChronicleOpen(false)}/>}
  </section>;
}

export function ProfileDialogWithIdentity(props:ViewProps&ProfileLoadingProps){
  const player=props.data?.player??props.summaryPlayer;
  return player?<div className="retainer-page-frame"><PlayerProfileExperience {...props} summaryPlayer={player}/></div>:null;
}

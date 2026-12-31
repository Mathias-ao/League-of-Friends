import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ChevronRight,ScrollText,Volume2,VolumeX} from 'lucide-react';
import type {LeagueRepository,LeagueSnapshot} from '../domain/league';
import {mayAnswerWarChallenge,mayIssueWarChallenge,type WarRoomChallenge} from '../domain/warRoom';
import warRoom from '../../../functions/config/war-room.json';
import {duelIsOpen,duelTurn,type DuelRow} from '../domain/warRoomDuel';
import {disclosedPairs,mayManageGrandOpening,mayReadImperialRoom,mayUseFormalDuels,type RetainerProfileContext,type VisiblePair} from '../domain/warRoomPresentation';
import {ChallengeInsignia} from './ChallengeInsignia';
import {ChallengeStage} from './ChallengeStage';
import {GrandOpening} from './GrandOpening';
import {GrandOpeningAdmin} from './GrandOpeningAdmin';
import {Modal} from './Primitives';
import {InvitationGlove} from './CourtArt';
import {useOwnerRead} from './RevealedRetainer';
import {WarRoomDuels,warTime} from './WarRoomDuels';
import {ImperialIconostasis} from './WarRoomIconostasis';
import {Duo,playerName,rankPairs,RelationshipList,RelationshipRegister} from './WarRoomRelationships';
import {useServerRead} from './useServerRead';
import {keepSound,playEntrance,silence,soundOn} from '../warRoomSound';

// Whether the player has turned a page here at all: after a reload the browser still counts their last click.
let walked=false;
if(typeof window!=='undefined')window.addEventListener('hashchange',()=>{walked=true;},{once:true});
let entered=false;
/** Iron resounds once per visit, when a player goes into the room by their own hand: not on a reload, not at the Grand Opening, and never before
 * the room is painted. */
function useEntranceSound(quiet:boolean){
  const [on,setOn]=useState(soundOn),here=useRef(true);
  useEffect(()=>{
    if(entered)return;
    entered=true;
    if(quiet||!on||!navigator.userActivation?.isActive)return;
    requestAnimationFrame(()=>setTimeout(()=>{if(here.current&&walked)void playEntrance();},60));
  },[]);
  useEffect(()=>{here.current=true;return ()=>{here.current=false;silence();};},[]);
  const turn=()=>{const next=!on;setOn(next);keepSound(next);if(next)void playEntrance();else silence();};
  return {on,turn};
}

type RoomAccess={snapshot:LeagueSnapshot;repository:LeagueRepository;authUid:string|null|undefined};
type Correspondence={source:'formal';row:DuelRow}|{source:'season';row:WarRoomChallenge};
type RoomWindow={kind:'opening'|'register'}|{kind:'challenge';playerId:string;entry?:Correspondence};

const supportedTracks=['bond','rivalry'] as const;
const entryKey=(entry:Correspondence)=>entry.source==='formal'?'formal:'+entry.row.contractId:
  'season:'+(entry.row.challengeEntryId??entry.row.challengeId+':'+entry.row.challengeRevision);
const currentInvitation=(row:WarRoomChallenge)=>row.status==='PENDING'&&row.historyState!=='ARCHIVED'&&
  (row.currentChallengeRevision??row.challengeRevision)===row.challengeRevision&&
  (row.currentChallengeStatus??row.status)==='PENDING';
const seasonOpen=(row:WarRoomChallenge)=>currentInvitation(row)||(row.status==='ACCEPTED'&&row.historyState!=='ARCHIVED');
const isOpen=(entry:Correspondence)=>entry.source==='formal'?duelIsOpen(entry.row):seasonOpen(entry.row);
const opponentId=(entry:Correspondence,viewerId:string)=>entry.source==='formal'
  ?entry.row.issuerPlayerId===viewerId?entry.row.opponentPlayerId:entry.row.issuerPlayerId
  :entry.row.challenger.playerId===viewerId?entry.row.challenged.playerId:entry.row.challenger.playerId;

export function ImperialOpeningControls({snapshot,repository,authUid,onOpened,env=import.meta.env}:RoomAccess&{onOpened:()=>void;env?:ImportMetaEnv}){
  const current=useRef({snapshot,repository,authUid});
  current.current={snapshot,repository,authUid};
  const allowed=()=>{const access=current.current;return access.authUid===authUid&&access.repository===repository&&
    mayManageGrandOpening(access.snapshot,repository,authUid,env);};
  if(!allowed()||!repository.adminGrandOpeningReadiness||!repository.adminOpenWarRoom)return null;
  return <GrandOpeningAdmin key={JSON.stringify([authUid,snapshot.season?.seasonId])} repository={{
    adminGrandOpeningReadiness:async()=>{
      if(!allowed())throw Error('Access changed.');
      const result=await repository.adminGrandOpeningReadiness!();
      if(!allowed())throw Error('Access changed.');
      return result;
    },
    adminOpenWarRoom:async(revision,events)=>{
      if(!allowed())throw Error('Access changed.');
      const result=await repository.adminOpenWarRoom!(revision,events);
      if(allowed())onOpened();
      return result;
    },
  }}/>;
}

/** All live data in this room are viewer-scoped reads. The Silver March review supplies its own data. */
export function ImperialWarRoom({snapshot,repository,authUid,openProfile,openMatch,onClear}:RoomAccess&{
  /** Whether no window of the room itself is open. */
  onClear?:(clear:boolean)=>void;
  openProfile:(playerId:string,context:RetainerProfileContext,pair?:VisiblePair)=>void;openMatch:(id:string)=>void;
}){
  const viewerId=snapshot.viewer!.playerId,seasonId=snapshot.season?.seasonId??null;
  const current=useRef(snapshot);
  current.current=snapshot;
  const allowed=()=>mayReadImperialRoom(current.current,repository,authUid,import.meta.env)&&
    current.current.viewer?.playerId===viewerId&&(current.current.season?.seasonId??null)===seasonId;
  const formalAllowed=()=>allowed()&&mayUseFormalDuels(current.current,repository,authUid,import.meta.env);
  const standing=useOwnerRead(repository,viewerId,repository.myRetainerStanding?async()=>{
    if(!allowed())throw Error('Access changed.');
    return repository.myRetainerStanding!();
  }:undefined);
  const duo=useServerRead(repository.myWarRoomDuels?async()=>{
    if(!formalAllowed())throw Error('Access changed.');
    const data=await repository.myWarRoomDuels!();
    if(!formalAllowed()||data.version!=='AOF_FORMAL_DUEL_V1')throw Error('Access changed.');
    return {...data,duels:data.duels.filter(row=>[row.issuerPlayerId,row.opponentPlayerId].includes(viewerId))};
  }:undefined,formalAllowed());
  const season=useServerRead(repository.warRoom?async()=>{
    if(!allowed())throw Error('Access changed.');
    const data=await repository.warRoom!();
    if(!allowed()||data.schemaVersion!=='WAR_ROOM_V1'||data.viewer.playerId!==viewerId||
      (data.activeSeason?.seasonId??null)!==seasonId)throw Error('Access changed.');
    return data;
  }:undefined);
  const [selected,setSelected]=useState<string|null>(null);
  const [boardView,setBoardView]=useState<'upcoming'|'past'>('upcoming');
  const trigger=useRef<HTMLElement|null>(null);
  const seenKey='aof-grand-opening-seen:'+viewerId;
  const [active,setActive]=useState<RoomWindow|null>(()=>{
    try{if(localStorage.getItem(seenKey)==='1')return null;}catch{/* Ceremony can still be revisited. */}
    return {kind:'opening'};
  });
  const sound=useEntranceSound(active?.kind==='opening');
  useEffect(()=>{onClear?.(!active);return ()=>onClear?.(false);},[!active,onClear]);
  const [seasonNote,setSeasonNote]=useState('');
  const [working,setWorking]=useState(false);
  const workingRef=useRef(false);
  const board=useRef<HTMLElement>(null);
  const activeAccess=allowed();
  const seasonData=activeAccess&&!season.error?season.value:null;
  const formalEnabled=formalAllowed();
  const formalData=formalEnabled&&!duo.error?duo.value:null;
  const players=snapshot.players.some(player=>player.playerId===viewerId)?snapshot.players:[...snapshot.players,snapshot.viewer!];
  const playerById=new Map(players.map(player=>[player.playerId,player]));
  const name=(id:string)=>{const player=playerById.get(id);return player?playerName(player):'Player';};
  const pairs=activeAccess?disclosedPairs(standing.value,viewerId,new Set(playerById.keys())):[];
  const entries:Correspondence[]=[
    ...(formalData?.duels??[]).map(row=>({source:'formal' as const,row})),
    ...(seasonData?.viewerChallenges??[]).filter(row=>[row.challenger.playerId,row.challenged.playerId].includes(viewerId))
      .map(row=>({source:'season' as const,row})),
  ];
  // A Formal Duel needs the viewer's own Rivalry. While their standing is not fully read, nothing is hidden and the server decides.
  const duelOpenWith=(id:string)=>!standing.value?.complete||pairs.some(pair=>pair.ids.includes(id)&&
    pair.marks.some(mark=>mark.track==='rivalry'&&mark.direction==='OUTGOING'&&mark.stage>=warRoom.formalDuel.minimumRivalryStage));
  const mayChallenge=(id:string)=>duelOpenWith(id)||entries.some(entry=>isOpen(entry)&&opponentId(entry,viewerId)===id)||
    !!seasonData?.viewer.qualifiedRivals.some(rival=>rival.playerId===id);
  const pending=entries.filter(entry=>entry.source==='formal'?duelTurn(entry.row,viewerId)==='ANSWER':
    entry.row.challenged.playerId===viewerId&&currentInvitation(entry.row));
  const pendingKeys=pending.map(entryKey).join('\n');
  const seenInvitations=useRef(new Set<string>());
  const inboxReady=useRef(new Set<Correspondence['source']>());
  const fresh=new Set(pending.filter(entry=>inboxReady.current.has(entry.source)&&!seenInvitations.current.has(entryKey(entry))).map(entryKey));
  useEffect(()=>{
    for(const key of pendingKeys.split('\n').filter(Boolean))seenInvitations.current.add(key);
    if(formalData)inboxReady.current.add('formal');
    if(seasonData)inboxReady.current.add('season');
  },[pendingKeys,!!formalData,!!seasonData]);
  // Use the accepted reads on return to the tab, including incoming changes from another participant.
  const reread=useRef(()=>{});
  reread.current=()=>{if(allowed())void season.retry();if(formalAllowed())void duo.retry();};
  useEffect(()=>{
    const refresh=()=>reread.current();
    window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[]);

  const close=()=>{
    setActive(null);
    const origin=trigger.current;
    trigger.current=null;
    if(origin&&!origin.isConnected)requestAnimationFrame(()=>board.current?.focus({preventScroll:true}));
  };
  const closeOpening=()=>{
    close();
    try{localStorage.setItem(seenKey,'1');}catch{/* Ceremony can still be revisited. */}
  };
  const showProfile=(id:string,context:RetainerProfileContext,pair=pairs.find(item=>item.ids.includes(id)&&id!==viewerId))=>{
    if(!allowed())return;
    setSelected(id);close();openProfile(id,{...context,standingPending:!standing.value?.complete},pair);
  };
  const showPair=(pair:VisiblePair)=>{
    const id=pair.ids.find(id=>id!==viewerId);
    if(id)showProfile(id,{slide:'relationship'},pair);
  };
  const showChallenge=(id:string,entry?:Correspondence)=>{
    if(!allowed()||id===viewerId)return;
    if(!active&&document.activeElement instanceof HTMLElement)trigger.current=document.activeElement;
    setSeasonNote('');setSelected(id);setActive({kind:'challenge',playerId:id,entry});
  };
  const showEntry=(entry:Correspondence)=>showChallenge(opponentId(entry,viewerId),entry);
  const battle=(id:string)=>{close();openMatch(id);};
  const perform=async(action:()=>Promise<void>,message:string)=>{
    if(!allowed()||workingRef.current)return;
    workingRef.current=true;setWorking(true);setSeasonNote('');
    try{await action();if(allowed())setSeasonNote(message);}
    catch{if(allowed())setSeasonNote('This correspondence could not be updated. Check War Room access and try again.');}
    finally{if(allowed())void season.retry();workingRef.current=false;setWorking(false);}
  };
  const challenge=active?.kind==='challenge'?active:null;
  const exact=challenge?.entry&&entries.find(entry=>entryKey(entry)===entryKey(challenge.entry!));
  const formalEntry=exact?.source==='formal'?exact.row:undefined;
  const seasonEntry=exact?.source==='season'?exact.row:undefined;
  const seasonRelated=challenge?entries.flatMap(entry=>entry.source==='season'&&opponentId(entry,viewerId)===challenge.playerId?
    [entry.row]:[]):[];
  const canIssueSeason=seasonData&&challenge&&mayIssueWarChallenge(seasonData)&&repository.createWarRoomChallenge&&
    seasonData.viewer.qualifiedRivals.some(rival=>rival.playerId===challenge.playerId);
  const showFormal=!!challenge&&formalEnabled&&(!!formalEntry||!challenge.entry);
  const statusText=(entry:Correspondence)=>{
    if(entry.source==='season')return entry.row.status.toLowerCase().replaceAll('_',' ');
    const {row}=entry,turn=duelTurn(row,viewerId);
    return row.agreedAtMs&&duelIsOpen(row)?warTime(row.agreedAtMs):turn==='ANSWER'?'awaiting your reply':turn==='WAIT'?'awaiting their reply':row.status.toLowerCase().replaceAll('_',' ');
  };
  const recordItems=(items:Correspondence[]):ReactNode=>items.length?<ul className="ico-records">
    {items.map(entry=><li key={entryKey(entry)}><button type="button" aria-haspopup="dialog" onClick={()=>showEntry(entry)}>
      <Duo left={playerById.get(viewerId)!} right={playerById.get(opponentId(entry,viewerId))??playerById.get(viewerId)!}/>
      <span><strong>{name(opponentId(entry,viewerId))}</strong><small>{entry.source==='formal'?'Formal Duel':'Season challenge'} · {statusText(entry)}</small></span>
      {entry.source==='formal'&&<ChallengeInsignia id="FORMAL_DUEL" form="register" height={42}/>}
    </button></li>)}
  </ul>:<p>{season.loading||formalEnabled&&duo.loading?'Reading correspondence…':'No challenges in this section.'}</p>;
  if(!activeAccess)return null;
  return <>
    <ImperialIconostasis players={players} emperorId={snapshot.emperor?.playerId} viewerId={viewerId}
      selected={selected} pairs={pairs} supportedTracks={supportedTracks} sourcesPending
      ceremonial={{trophies:seasonData?.trophies}}
      leadingControl={<><button type="button" className="ico-explore" onClick={()=>setActive({kind:'opening'})}>Revisit the Grand Opening</button>
        <button type="button" className="ico-sound" aria-pressed={sound.on} aria-label="Entrance sound" title={sound.on?'Entrance sound is on':'Entrance sound is off'} onClick={sound.turn}>{sound.on?<Volume2 size={18} aria-hidden="true"/>:<VolumeX size={18} aria-hidden="true"/>}</button></>}
      invitationGauntlets={<div className="ico-gauntlets" aria-label="Incoming challenge invitations">
        {pending.map(entry=><button type="button" className="ico-gauntlet" key={entryKey(entry)}
          data-fresh={fresh.has(entryKey(entry))?'true':undefined} aria-haspopup="dialog"
          aria-label={'Invitation from '+name(opponentId(entry,viewerId))} onClick={()=>showEntry(entry)}>
          <InvitationGlove/><span>{name(opponentId(entry,viewerId))}</span>
        </button>)}
      </div>}
      openProfile={(id,track)=>showProfile(id,{slide:track?'relationship':'profile',track})}
      mayChallenge={mayChallenge} openChallenge={id=>showChallenge(id)} openDeeds={()=>showProfile(viewerId,{slide:'chronicle'})}>
      <section ref={board} className="ico-board" aria-label="Challenge Board" tabIndex={-1}>
        <h2>Challenge Board</h2>
        {(season.error||formalEnabled&&duo.error)&&<p role="status">Some correspondence is unavailable. <button type="button" onClick={()=>reread.current()}>Retry</button></p>}
        <div className="ico-switch" role="group" aria-label="Challenge Board period">
          <button type="button" aria-pressed={boardView==='upcoming'} onClick={()=>setBoardView('upcoming')}>Upcoming</button>
          <button type="button" aria-pressed={boardView==='past'} onClick={()=>setBoardView('past')}>Past</button>
        </div>
        {recordItems(entries.filter(entry=>isOpen(entry)===(boardView==='upcoming')))}
      </section>
      <section aria-label="Forged Relationships">
        <h2>Forged Relationships</h2>
        {pairs.length?<RelationshipList players={players} pairs={rankPairs(pairs).slice(0,5)} open={showPair}/>:
          <p>{standing.error?'Relationship standing is unavailable.':standing.value?.complete?'No established relationships are disclosed to you.':'Relationship standing is pending.'}</p>}
        <p className="ico-source-state">League-wide standings and recent developments are pending.</p>
        <button type="button" className="ico-explore" aria-haspopup="dialog" aria-label="Explore all relationships" onClick={()=>setActive({kind:'register'})}>Explore all<ChevronRight size={16} aria-hidden="true"/></button>
      </section>
    </ImperialIconostasis>
    {active?.kind==='opening'&&<GrandOpening emperor={viewerId===snapshot.emperor?.playerId} repository={repository} ownerId={viewerId} players={players}
      standing={standing} onClose={closeOpening} onChallenges={()=>{closeOpening();requestAnimationFrame(()=>{
        board.current?.scrollIntoView({block:'start'});board.current?.focus({preventScroll:true});
      });}}/>}
    {active?.kind==='register'&&<Modal title="Relationship register" className="ico-window" wide onClose={close}>
      <p>Showing established relationships disclosed to you. The league-wide register is pending.</p>
      <RelationshipRegister players={players} pairs={pairs} viewerId={viewerId} supportedTracks={supportedTracks} open={showPair}/>
    </Modal>}
    {challenge&&<Modal title={showFormal?'Formal Duel':(challenge.entry?'Correspondence with ':'Challenge ')+name(challenge.playerId)}
      className="ico-window ico-window-challenge" wide onClose={close}>
      {showFormal&&playerById.get(challenge.playerId)&&<ChallengeStage left={playerById.get(viewerId)!} right={playerById.get(challenge.playerId)!} id="FORMAL_DUEL"/>}
      {showFormal&&<WarRoomDuels key={challenge.playerId+':'+(formalEntry?.contractId??'new')}
        contextual issuable={duelOpenWith(challenge.playerId)} repository={repository} viewerId={viewerId} players={players} sharedRead={duo}
        opponentId={formalEntry?undefined:challenge.playerId} contractId={formalEntry?.contractId} openMatch={battle} authorized={formalAllowed}
        openContract={id=>{const entry=entries.find(item=>entryKey(item)==='formal:'+id);if(entry)showEntry(entry);}}/>}
      {challenge.entry?.source==='formal'&&!formalEntry&&<p role="status">Formal correspondence is unavailable. <button type="button" onClick={()=>reread.current()}>Retry</button></p>}
      {seasonEntry&&<div className={currentInvitation(seasonEntry)?'ico-challenge-sheet ico-invitation-paper':'ico-challenge-sheet'}>
        <ScrollText size={32} aria-hidden="true"/>
        <h3>Season challenge</h3>
        <p>1v1 · {seasonEntry.status.toLowerCase().replaceAll('_',' ')}</p>
        {seasonData&&repository.respondWarRoomChallenge&&mayAnswerWarChallenge(seasonData,seasonEntry)?<div className="ico-actions">
          <button type="button" className="ico-primary" disabled={working} onClick={()=>void perform(
            ()=>repository.respondWarRoomChallenge!(seasonEntry.challengeId,'ACCEPT'),'Invitation accepted.')}>Accept</button>
          <button type="button" disabled={working} onClick={()=>void perform(
            ()=>repository.respondWarRoomChallenge!(seasonEntry.challengeId,'DECLINE'),'Invitation declined.')}>Decline</button>
        </div>:currentInvitation(seasonEntry)&&seasonEntry.challenged.playerId===viewerId&&
          <p>Responses are paused until current qualification is verified.</p>}
        {seasonEntry.matchId&&<button type="button" onClick={()=>battle(seasonEntry.matchId!)}>View Battle</button>}
      </div>}
      {!showFormal&&!challenge.entry&&<div className="ico-challenge-sheet">
        <h3>Season challenge</h3><p>1v1 · Availability follows current Season qualification.</p>
        {canIssueSeason?<button type="button" className="ico-primary" disabled={working} onClick={()=>void perform(
          ()=>repository.createWarRoomChallenge!(challenge.playerId),'Invitation submitted for source-current review.')}>Throw the Gauntlet</button>:
          <p>{season.loading?'Checking availability…':'This Season challenge is currently unavailable.'}</p>}
        <p>Formal Duel terms and Gold cost are pending in this environment.</p>
      </div>}
      {showFormal&&!challenge.entry&&canIssueSeason&&<details className="ico-more">
        <summary>Season challenge option</summary><p>1v1 · Availability follows current Season qualification.</p>
        <button type="button" disabled={working} onClick={()=>void perform(
          ()=>repository.createWarRoomChallenge!(challenge.playerId),'Invitation submitted for source-current review.')}>Throw the Gauntlet</button>
      </details>}
      {seasonNote&&<p role="status">{seasonNote}</p>}
      {!!seasonRelated.length&&<section className="ico-challenge-history"><h3>Season challenge history</h3>
        {recordItems(seasonRelated.map(row=>({source:'season',row})))}
      </section>}
    </Modal>}
  </>;
}

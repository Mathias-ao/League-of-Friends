import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowRight,Swords} from 'lucide-react';
import {canBrowseLeague,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../../src/domain/league';
import {mayAnswerWarChallenge,mayIssueWarChallenge,type WarRoomChallenge} from '../../src/domain/warRoom';
import type {CeremonialDisplay} from '../../src/ui/LivingWarRoom';
import {Modal} from '../../src/ui/Primitives';
import {useOwnerRead} from '../../src/ui/RevealedRetainer';
import {ReputationRelief} from '../../src/ui/ReputationRelief';
import {ImperialIconostasis} from './war-room-iconostasis';
import {fictionalPairs,pairFor,playerName,rankPairs,RelationshipList,RelationshipRegister,RelationshipSlide,
  type PublicPair,type SharedAccount,type Track} from './war-room-relationships';
import './war-room-front-page.css';

const rowKey=(row:WarRoomChallenge)=>row.challengeEntryId??row.challengeId+':'+row.challengeRevision;
const current=(row:WarRoomChallenge)=>row.historyState!=='ARCHIVED'&&
  (row.currentChallengeRevision??row.challengeRevision)===row.challengeRevision;
const statusNames:Record<string,string>={
  PENDING:'Awaiting reply',ACCEPTED:'Battle accepted',COMPLETED:'Battle completed',
  DECLINED:'Declined',INVALIDATED:'Eligibility corrected',
};
const statusOf=(row:WarRoomChallenge)=>row.historyState==='ARCHIVED'?'Archived invitation':statusNames[row.status]??'Under review';
const dateOf=(value:string|null)=>{
  if(!value)return null;
  const date=new Date(value);
  return Number.isNaN(date.getTime())?null:date.toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'});
};
const includesPlayer=(row:WarRoomChallenge,id:string)=>row.challenger.playerId===id||row.challenged.playerId===id;

// The isolated fixture exercises the approved Formal Duel presentation using the existing War Room permissions.
const formalDuelFee=60;
type WindowView=
  |{type:'profile';id:string;slide:'profile'|'relationship';track?:Track}
  |{type:'challenge';id:string;record?:string}
  |{type:'relationship';pair:PublicPair;fromRegister?:boolean}
  |{type:'register'}
  |{type:'chronicle'};

export function WarRoomFrontPage({snapshot,repository,ceremonial,renderProfile,renderChronicle,sharedAccounts}:{
  snapshot:LeagueSnapshot;repository:LeagueRepository;ceremonial?:CeremonialDisplay;
  renderProfile:(player:PlayerRecord)=>ReactNode;
  renderChronicle:(onClose:()=>void)=>ReactNode;
  sharedAccounts:(retainerId:string)=>SharedAccount[];
}){
  const ownerId=snapshot.viewer!.playerId;
  const records=useOwnerRead(repository,ownerId,async()=>{
    if(!canBrowseLeague(snapshot)||!repository.warRoom)throw Error('Unavailable');
    const data=await repository.warRoom();
    if(data.schemaVersion!=='WAR_ROOM_V1'||data.viewer.playerId!==ownerId||
        data.activeSeason?.seasonId!==(snapshot.season?.seasonId??null))throw Error('Viewer or Season changed');
    return {ownerPlayerId:ownerId,data};
  });
  const data=records.value?.data;
  const rows=(data?.viewerChallenges??[]).filter(row=>includesPlayer(row,ownerId));
  const invitations=rows.filter(row=>current(row)&&row.status==='PENDING');
  const incoming=invitations.filter(row=>row.challenged.playerId===ownerId);
  const outgoing=invitations.filter(row=>row.challenger.playerId===ownerId);
  const upcoming=rows.filter(row=>current(row)&&row.status==='ACCEPTED');
  const past=rows.filter(row=>!current(row)||(row.status!=='PENDING'&&row.status!=='ACCEPTED'));
  const pairs=fictionalPairs(snapshot.players,!!ceremonial);
  const [boardView,setBoardView]=useState<'upcoming'|'past'>('upcoming');
  const [view,setView]=useState<WindowView|null>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const [feedback,setFeedback]=useState<{text:string;error?:boolean}|null>(null);
  const [working,setWorking]=useState(false);
  const workingRef=useRef(false);
  const boardHeading=useRef<HTMLHeadingElement>(null);
  const trigger=useRef<HTMLElement|null>(null);
  const previousIncoming=useRef<Set<string>|null>(null);
  const [arrivals,setArrivals]=useState<ReadonlySet<string>>(()=>new Set());
  const incomingKeys=incoming.map(rowKey).join('|');
  const canIssue=!!data&&mayIssueWarChallenge(data)&&!!repository.createWarRoomChallenge;
  const counterpart=(row:WarRoomChallenge)=>row.challenger.playerId===ownerId?row.challenged:row.challenger;
  const player=(id:string)=>snapshot.players.find(entry=>entry.playerId===id);
  const owner=player(ownerId)!;

  useEffect(()=>{
    if(!data)return;
    const seen=previousIncoming.current;
    const keys=incomingKeys?incomingKeys.split('|'):[];
    if(seen){
      const fresh=keys.filter(key=>!seen.has(key));
      if(fresh.length)setArrivals(before=>new Set([...before,...fresh]));
      keys.forEach(key=>seen.add(key));
    }else previousIncoming.current=new Set(keys);
  },[incomingKeys,data]);

  function open(next:WindowView){
    if(!view&&document.activeElement instanceof HTMLElement)trigger.current=document.activeElement;
    setFeedback(null);setView(next);
  }
  function close(){
    setView(null);setFeedback(null);
    const anchor=trigger.current;
    if(anchor&&!anchor.isConnected)requestAnimationFrame(()=>boardHeading.current?.focus({preventScroll:true}));
  }
  function openProfile(id:string,track?:Track){
    setSelected(id);open({type:'profile',id,slide:track?'relationship':'profile',track});
  }
  function openChallenge(id:string,record?:WarRoomChallenge){
    setSelected(id);open({type:'challenge',id,record:record?rowKey(record):undefined});
  }

  async function act(action:()=>Promise<void>,text:string){
    if(workingRef.current)return;
    workingRef.current=true;
    setWorking(true);setFeedback(null);
    try {
      await action();
      setFeedback({text});
    }catch(cause){
      setFeedback({text:cause instanceof Error?cause.message:'This action is unavailable.',error:true});
    }finally{
      await records.retry();
      workingRef.current=false;setWorking(false);
    }
  }
  function issue(playerId:string){
    if(playerId===ownerId||!canIssue||!data?.viewer.qualifiedRivals.some(rival=>rival.playerId===playerId))return;
    void act(()=>repository.createWarRoomChallenge!(playerId),'Gauntlet thrown. The invitation is awaiting a reply.');
  }
  function answer(row:WarRoomChallenge,response:'ACCEPT'|'DECLINE'){
    if(!data||!repository.respondWarRoomChallenge||!mayAnswerWarChallenge(data,row))return;
    void act(()=>repository.respondWarRoomChallenge!(row.challengeId,response),
      response==='ACCEPT'?'Invitation accepted.':'Invitation declined.');
  }

  const notice=feedback&&<p className="ico-feedback" role={feedback.error?'alert':'status'}>{feedback.text}</p>;
  const readState=records.error
    ?<p role="alert">Challenge records unavailable. <button onClick={()=>void records.retry()}>Retry</button></p>
    :<p role="status">Reading challenge records…</p>;

  function recordsList(list:WarRoomChallenge[],prefix?:string){
    const renderRows=(items:WarRoomChallenge[])=><ul className="ico-records">{items.map(row=><li key={rowKey(row)}>
      <button type="button" onClick={()=>openChallenge(counterpart(row).playerId,row)}>
        <span><strong>{prefix}{playerName(counterpart(row))}</strong><small>{statusOf(row)}</small></span><ArrowRight size={15} aria-hidden="true"/>
      </button>
    </li>)}</ul>;
    return <>{renderRows(list.slice(0,4))}{list.length>4&&<details className="ico-more">
      <summary>Show {list.length-4} more</summary>{renderRows(list.slice(4))}
    </details>}</>;
  }

  const gauntlets=incoming.length>0&&<div className="ico-gauntlets" role="group" aria-label="Incoming challenge invitations">
    {incoming.map(row=>{
      const key=rowKey(row);
      return <button type="button" className="ico-gauntlet" key={key} data-fresh={arrivals.has(key)?'true':undefined}
        aria-haspopup="dialog" aria-label={'Invitation from '+playerName(row.challenger)}
        onAnimationEnd={()=>setArrivals(before=>new Set([...before].filter(id=>id!==key)))}
        onClick={()=>openChallenge(row.challenger.playerId,row)}>
        <ReputationRelief track="cruelty" stage={0} label="Gauntlet"/><span>{playerName(row.challenger)}</span>
      </button>;
    })}
  </div>;
  const boardRows=boardView==='upcoming'?upcoming:past;
  const showRelationship=(pair:PublicPair,fromRegister=false)=>open({type:'relationship',pair,fromRegister});

  function challengeContents(target:PlayerRecord,record?:string){
    const row=rows.find(item=>rowKey(item)===record)??(!record?invitations.find(item=>includesPlayer(item,target.playerId)):undefined);
    const canRespond=!!data&&!!row&&!!repository.respondWarRoomChallenge&&mayAnswerWarChallenge(data,row);
    const canChallenge=!!data&&!record&&!row&&canIssue&&data.viewer.qualifiedRivals.some(rival=>rival.playerId===target.playerId);
    const history=rows.filter(item=>item!==row&&includesPlayer(item,target.playerId));
    const reply=!!row&&current(row)&&row.status==='PENDING'&&row.challenged.playerId===ownerId;
    const issued=row&&dateOf(row.createdAt);
    const answered=row&&dateOf(row.respondedAt);
    const completed=row&&dateOf(row.completedAt);
    return <div className="ico-challenge-content">
      {!data?readState:record&&!row?<p>This challenge record is unavailable.</p>:<article className={'ico-challenge-sheet'+(reply?' ico-invitation-paper':'')}>
        <Swords size={32} strokeWidth={1.35} aria-hidden="true"/>
        <h3>{reply?'Invitation from '+playerName(target):'Formal Duel'}</h3>
        <dl className="ico-terms">
          <div><dt>Format</dt><dd>One-on-one Battle</dd></div>
          <div><dt>Gold cost</dt><dd>{formalDuelFee} Gold for the issuer · opponent free</dd></div>
          {row&&<div><dt>Status</dt><dd>{statusOf(row)}</dd></div>}
          {issued&&<div><dt>Issued</dt><dd>{issued}</dd></div>}
          {answered&&<div><dt>Answered</dt><dd>{answered}</dd></div>}
          {completed&&<div><dt>Completed</dt><dd>{completed}</dd></div>}
        </dl>
        <p>Both Retainers must consent and agree on the map, eligible civilizations and victory conditions.</p>
        {!row&&<p>The issuer needs a verified Rivalry and enough available Gold.</p>}
        {row?.eligibilityReview==='INVALIDATED'&&<p>Challenge eligibility was corrected.</p>}
        {row?.eligibilityReview==='PENDING_SOURCE'&&<p>Original qualification is pending review.</p>}
        <div className="ico-actions">
          {canChallenge&&<button type="button" className="ico-primary" disabled={working} onClick={()=>issue(target.playerId)}>Throw the Gauntlet</button>}
          {canRespond&&row&&<>
            <button type="button" className="ico-primary" disabled={working} onClick={()=>answer(row,'ACCEPT')}>Accept</button>
            <button type="button" disabled={working} onClick={()=>answer(row,'DECLINE')}>Decline</button>
          </>}
        </div>
        {reply&&!canRespond&&<p>Replies are paused until this invitation’s qualification is verified.</p>}
        {!row&&!canChallenge&&<p>No current challenge is available with this Retainer.</p>}
      </article>}
      {notice}
      <section className="ico-challenge-history" aria-label="Challenge history">
        <h3>Challenge history</h3>
        {history.length?recordsList(history):<p>No other challenges with this Retainer.</p>}
      </section>
    </div>;
  }

  const target=view&&(view.type==='profile'||view.type==='challenge')?player(view.id):undefined;
  const pair=target?pairFor(pairs,ownerId,target.playerId):undefined;
  const accent=(view?.type==='profile'?view.track:undefined)??
    (pair?[...pair.marks].sort((a,b)=>b.stage-a.stage)[0]?.track:undefined);
  const dialogTitle=view?.type==='profile'&&target?playerName(target):
    view?.type==='challenge'&&target?'Challenge · '+playerName(target):
      view?.type==='register'?'Relationship register':'Relationship progression';
  return <>
    <ImperialIconostasis players={snapshot.players} emperorId={snapshot.emperor?.playerId} viewerId={ownerId}
      pairs={pairs} ceremonial={ceremonial} selected={selected} invitationGauntlets={gauntlets}
      openProfile={openProfile} openChallenge={openChallenge} openDeeds={()=>open({type:'chronicle'})}>
      <section className="ico-board" aria-label="Challenge Board">
        <h2 tabIndex={-1} ref={boardHeading}>Challenge Board</h2>
        {data?.status==='CLOSED'&&<p>Challenges are closed.</p>}
        {data?.status==='PENDING_SOURCE'&&<p>Qualification is pending.</p>}
        <div className="ico-switch" role="group" aria-label="Challenge Board period">
          <button type="button" aria-pressed={boardView==='upcoming'} onClick={()=>setBoardView('upcoming')}>Upcoming</button>
          <button type="button" aria-pressed={boardView==='past'} onClick={()=>setBoardView('past')}>Past</button>
        </div>
        {!data?readState:boardRows.length?recordsList(boardRows):
          <p>{boardView==='upcoming'?'No upcoming challenges.':'No past challenges.'}</p>}
        {outgoing.length>0&&<details className="ico-more"><summary>Invitations sent</summary>{recordsList(outgoing,'To ')}</details>}
      </section>
      <section className="ico-forged" aria-label="Forged Relationships">
        <h2>Forged Relationships</h2>
        {pairs.length?<RelationshipList players={snapshot.players} pairs={rankPairs(pairs).slice(0,5)} open={showRelationship}/>:
          <p>No relationships have been established.</p>}
        <button type="button" className="ico-explore" aria-haspopup="dialog" onClick={()=>open({type:'register'})}>
          Explore all relationships <ArrowRight size={15} aria-hidden="true"/>
        </button>
      </section>
    </ImperialIconostasis>
    {view?.type==='chronicle'&&renderChronicle(close)}
    {view&&view.type!=='chronicle'&&<Modal title={dialogTitle} onClose={close} wide
      className={'ico-window ico-window-'+view.type+(accent?' ico-accent-'+accent:'')}>
      {view.type==='profile'&&target&&<>
        <div className="ico-slide-switch ico-switch" role="group" aria-label="Player window slide">
          {target.playerId!==ownerId?<><button type="button" aria-pressed={view.slide==='profile'} onClick={()=>setView({...view,slide:'profile'})}>Profile</button>
            <button type="button" aria-pressed={view.slide==='relationship'} onClick={()=>setView({...view,slide:'relationship'})}>Relationship</button></>:
            <button type="button" onClick={()=>open({type:'chronicle'})}>Chronicle</button>}
        </div>
        {view.slide==='profile'?<div className="ico-player-profile">{renderProfile(target)}</div>:
          <RelationshipSlide key={target.playerId+':'+view.track} left={owner} right={target} pair={pair}
            viewerId={ownerId} initialTrack={view.track} sharedAccounts={sharedAccounts(target.playerId)}/>}
      </>}
      {view.type==='challenge'&&target&&challengeContents(target,view.record)}
      {view.type==='register'&&<RelationshipRegister players={snapshot.players} pairs={pairs} viewerId={ownerId}
        open={entry=>showRelationship(entry,true)}/>}
      {view.type==='relationship'&&<>
        {view.fromRegister&&<button type="button" className="ico-back" onClick={()=>setView({type:'register'})}>Back to relationship register</button>}
        <RelationshipSlide key={view.pair.ids.join(':')} left={player(view.pair.ids[0])!} right={player(view.pair.ids[1])!}
          pair={view.pair} viewerId={ownerId}
          sharedAccounts={view.pair.ids.includes(ownerId)?sharedAccounts(view.pair.ids.find(id=>id!==ownerId)!):[]}/>
      </>}
    </Modal>}
  </>;
}

import {useId,useRef,useState,type ReactNode} from 'react';
import {ArrowDown,ArrowRight,Mail,Swords} from 'lucide-react';
import {canBrowseLeague,Player,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../../src/domain/league';
import {mayAnswerWarChallenge,mayIssueWarChallenge,type WarRoomChallenge} from '../../src/domain/warRoom';
import {LivingWarRoom,type CeremonialDisplay} from '../../src/ui/LivingWarRoom';
import {Modal} from '../../src/ui/Primitives';
import {useOwnerRead} from '../../src/ui/RevealedRetainer';
import './war-room-front-page.css';

const rowKey=(row:WarRoomChallenge)=>row.challengeEntryId??row.challengeId+':'+row.challengeRevision;
const current=(row:WarRoomChallenge)=>row.historyState!=='ARCHIVED'&&
  (row.currentChallengeRevision??row.challengeRevision)===row.challengeRevision;
const statusNames:Record<string,string>={
  PENDING:'Awaiting reply',ACCEPTED:'Battle accepted',COMPLETED:'Battle completed',
  DECLINED:'Declined',INVALIDATED:'Eligibility corrected',
};
const statusOf=(row:WarRoomChallenge)=>row.historyState==='ARCHIVED'?'Archived invitation':statusNames[row.status]??'Under review';
const participantName=(player:WarRoomChallenge['challenger'])=>new Player(player).name;
const dateOf=(value:string|null)=>{
  if(!value)return null;
  const date=new Date(value);
  return Number.isNaN(date.getTime())?null:date.toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'});
};
const includesPlayer=(row:WarRoomChallenge,id:string)=>row.challenger.playerId===id||row.challenged.playerId===id;
const noop=()=>{};

export function WarRoomFrontPage({snapshot,repository,ceremonial,renderProfile}:{
  snapshot:LeagueSnapshot;repository:LeagueRepository;ceremonial?:CeremonialDisplay;
  renderProfile:(player:PlayerRecord)=>ReactNode;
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
  const upcoming=rows.filter(row=>current(row)&&row.status==='ACCEPTED');
  const past=rows.filter(row=>!current(row)||(row.status!=='PENDING'&&row.status!=='ACCEPTED'));
  const [boardView,setBoardView]=useState<'upcoming'|'past'>('upcoming');
  const [paper,setPaper]=useState<string|null>(null);
  const [feedback,setFeedback]=useState<{text:string;error?:boolean}|null>(null);
  const [working,setWorking]=useState(false);
  const workingRef=useRef(false);
  const boardHeading=useRef<HTMLHeadingElement>(null);
  const invitationsHeading=useRef<HTMLHeadingElement>(null);
  const paperTrigger=useRef<HTMLElement|null>(null);
  const sectionId=useId();
  const paperRow=rows.find(row=>rowKey(row)===paper);
  const canIssue=!!data&&mayIssueWarChallenge(data)&&!!repository.createWarRoomChallenge;
  const counterpart=(row:WarRoomChallenge)=>row.challenger.playerId===ownerId?row.challenged:row.challenger;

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
    if(!canIssue||!data?.viewer.qualifiedRivals.some(player=>player.playerId===playerId))return;
    void act(()=>repository.createWarRoomChallenge!(playerId),'Invitation sent.');
  }

  function answer(row:WarRoomChallenge,response:'ACCEPT'|'DECLINE'){
    if(!data||!repository.respondWarRoomChallenge||!mayAnswerWarChallenge(data,row))return;
    void act(()=>repository.respondWarRoomChallenge!(row.challengeId,response),
      response==='ACCEPT'?'Invitation accepted.':'Invitation declined.');
  }

  const reveal=(heading:HTMLHeadingElement|null)=>{
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start'});
  };
  const openPaper=(row:WarRoomChallenge,trigger:HTMLElement)=>{
    paperTrigger.current=trigger;setFeedback(null);setPaper(rowKey(row));
  };
  const closePaper=()=>{
    setPaper(null);setFeedback(null);
    if(!paperTrigger.current?.isConnected)requestAnimationFrame(()=>reveal(invitationsHeading.current));
  };
  const notice=feedback&&<p className="wr-feedback" role={feedback.error?'alert':'status'}>{feedback.text}</p>;
  const readState=records.error
    ?<p className="wr-empty" role="alert">Challenge records unavailable. <button className="text-button" onClick={()=>void records.retry()}>Retry</button></p>
    :<p className="wr-empty" role="status">Reading challenge records…</p>;

  function recordsList(list:WarRoomChallenge[],label:(row:WarRoomChallenge)=>string){
    const renderRows=(items:WarRoomChallenge[])=><ul className="wr-records">{items.map(row=><li key={rowKey(row)}>
      <button type="button" className="wr-record" onClick={event=>openPaper(row,event.currentTarget)} aria-haspopup="dialog">
        <span><strong>{label(row)}</strong><small>{statusOf(row)}</small></span><ArrowRight size={14} aria-hidden="true"/>
      </button>
    </li>)}</ul>;
    return <>{renderRows(list.slice(0,3))}{list.length>3&&<details className="wr-more">
      <summary>Show {list.length-3} more</summary>{renderRows(list.slice(3))}
    </details>}</>;
  }

  const boardRows=boardView==='upcoming'?upcoming:past;
  const board=<section className="wr-board" aria-labelledby={sectionId+'-board'}>
    <h2 id={sectionId+'-board'} tabIndex={-1} ref={boardHeading}>Challenge Board</h2>
    {data?.status==='CLOSED'&&<p className="wr-board-state">Challenges are closed.</p>}
    {data?.status==='PENDING_SOURCE'&&<p className="wr-board-state">Qualification is pending.</p>}
    <div className="wr-switch" role="group" aria-label="Challenge Board period">
      <button type="button" aria-pressed={boardView==='upcoming'} onClick={()=>setBoardView('upcoming')}>Upcoming</button>
      <button type="button" aria-pressed={boardView==='past'} onClick={()=>setBoardView('past')}>Past</button>
    </div>
    {!data?readState:boardRows.length
      ?recordsList(boardRows,row=>participantName(counterpart(row)))
      :<p className="wr-empty">{boardView==='upcoming'?'No upcoming challenges.':'No past challenges.'}</p>}
  </section>;

  const invitationShelf=<section className="wr-invitations" aria-labelledby={sectionId+'-invitations'}>
    <h2 id={sectionId+'-invitations'} tabIndex={-1} ref={invitationsHeading}><Mail size={18} aria-hidden="true"/>Your invitations</h2>
    {!data?readState:invitations.length
      ?recordsList(invitations,row=>(row.challenged.playerId===ownerId?'From ':'To ')+participantName(counterpart(row)))
      :<p className="wr-empty">No open invitations.</p>}
  </section>;

  function playerDetails(player:PlayerRecord){
    const own=player.playerId===ownerId;
    const withPlayer=(row:WarRoomChallenge)=>includesPlayer(row,player.playerId);
    const history=own?past:past.filter(withPlayer);
    const open=own?invitations:invitations.filter(withPlayer);
    const eligible=!own&&canIssue&&data?.viewer.qualifiedRivals.some(rival=>rival.playerId===player.playerId);
    return <div className="wr-player-details">
      {eligible&&<button type="button" className="war-pair-action" disabled={working} onClick={()=>issue(player.playerId)}>
        <Swords size={16} aria-hidden="true"/>Issue challenge
      </button>}
      {!paper&&notice}
      {!data&&readState}
      {open.length>0&&<section aria-label="Open invitations"><h3>Invitations</h3>
        {recordsList(open,row=>(row.challenged.playerId===ownerId?'From ':'To ')+participantName(counterpart(row)))}</section>}
      <details>
        <summary>Challenge history{data?' · '+history.length:''}</summary>
        {history.length?recordsList(history,row=>participantName(counterpart(row))):<p className="wr-empty">No past challenges.</p>}
      </details>
      <details><summary>Full profile</summary>{renderProfile(player)}</details>
    </div>;
  }

  const isInvitation=!!paperRow&&current(paperRow)&&paperRow.status==='PENDING';
  const canRespond=!!data&&!!paperRow&&!!repository.respondWarRoomChallenge&&mayAnswerWarChallenge(data,paperRow);
  return <>
    <LivingWarRoom snapshot={snapshot} repository={repository} ceremonial={ceremonial} openPlayer={noop} openMatch={noop}
      frontPage={{
        startInRoom:true,board,invitations:invitationShelf,showBoard:()=>reveal(boardHeading.current),renderPlayer:playerDetails,
        invitationLink:<button type="button" className="wr-invitations-link" onClick={()=>reveal(invitationsHeading.current)}>
          <Mail size={16} aria-hidden="true"/>Your invitations{incoming.length>0&&<span>{incoming.length} incoming</span>}<ArrowDown size={14} aria-hidden="true"/>
        </button>,
      }}/>
    {paper&&<Modal title={isInvitation?'Challenge invitation':'Challenge record'} className="wr-paper-dialog" onClose={closePaper}>
      {!paperRow?data?<p>This invitation is no longer available.</p>:readState:<article className="wr-paper">
        <Swords size={30} strokeWidth={1.3} aria-hidden="true"/>
        <h3>{isInvitation?(paperRow.challenged.playerId===ownerId?'From ':'To ')+participantName(counterpart(paperRow)):
          participantName(paperRow.challenger)+' and '+participantName(paperRow.challenged)}</h3>
        <p className="wr-paper-status">{statusOf(paperRow)}</p>
        <dl>
          {dateOf(paperRow.createdAt)&&<div><dt>Issued</dt><dd>{dateOf(paperRow.createdAt)}</dd></div>}
          {dateOf(paperRow.respondedAt)&&<div><dt>Answered</dt><dd>{dateOf(paperRow.respondedAt)}</dd></div>}
          {dateOf(paperRow.completedAt)&&<div><dt>Completed</dt><dd>{dateOf(paperRow.completedAt)}</dd></div>}
        </dl>
        {paperRow.eligibilityReview!=='VERIFIED'&&<p>{paperRow.eligibilityReview==='INVALIDATED'?'Challenge eligibility was corrected.':'Original qualification is pending review.'}</p>}
        {canRespond&&<div className="wr-paper-actions">
          <button type="button" disabled={working} onClick={()=>answer(paperRow,'ACCEPT')}>Accept</button>
          <button type="button" disabled={working} onClick={()=>answer(paperRow,'DECLINE')}>Decline</button>
        </div>}
        {isInvitation&&current(paperRow)&&paperRow.challenged.playerId===ownerId&&!canRespond&&
          <p>Replies are paused until this invitation’s qualification is verified.</p>}
      </article>}
      {notice}
    </Modal>}
  </>;
}

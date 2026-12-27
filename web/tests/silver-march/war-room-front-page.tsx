import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowRight} from 'lucide-react';
import {canBrowseLeague,type LeagueRepository,type LeagueSnapshot,type PlayerRecord} from '../../src/domain/league';
import {mayAnswerWarChallenge,mayIssueWarChallenge,type WarRoomChallenge} from '../../src/domain/warRoom';
import type {CeremonialDisplay} from '../../src/ui/LivingWarRoom';
import {Modal} from '../../src/ui/Primitives';
import {useOwnerRead} from '../../src/ui/RevealedRetainer';
import {ChallengeInsignia} from '../../src/ui/ChallengeInsignia';
import {InvitationGlove} from '../../src/ui/CourtArt';
import {WarRoomDuels} from '../../src/ui/WarRoomDuels';
import {ChallengeStage} from '../../src/ui/ChallengeStage';
import {ImperialIconostasis} from './war-room-iconostasis';
import {Duo,fictionalPairs,pairFor,playerName,rankPairs,RelationshipList,RelationshipRegister,RelationshipSlide,
  type VisiblePair,type SharedAccount,type Track} from './war-room-relationships';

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

// The approved catalogue of design 12 §5. The preview does not spend Gold. Only the Formal Duel can be played today.
const catalogue:readonly {id:string;name:string;format:string;gold:string}[]=[
  {id:'THE_UPSET',name:'The Upset',format:'One-on-one Battle',gold:'50 Gold for the issuer · opponent free'},
  {id:'FORMAL_DUEL',name:'Formal Duel',format:'One-on-one Battle',gold:'60 Gold for the issuer · opponent free'},
  {id:'NEMESIS_CHALLENGE',name:'Nemesis Challenge',format:'One-on-one Battle',gold:'100 Gold for the issuer · opponent free'},
  {id:'GRUDGE_MATCH',name:'Grudge Match',format:'One-on-one Battle',gold:'60 Gold for the issuer · opponent free'},
  {id:'FEUD',name:'Feud',format:'Best of three, one-on-one',gold:'100 Gold for the issuer · opponent free'},
  {id:'TRIAL_OF_SUPREMACY',name:'Trial of Supremacy',format:'Best of three, one-on-one',gold:'100 Gold each'},
  {id:'BROTHERS_IN_ARMS',name:'Brothers in Arms',format:'2v2, 3v3 or 4v4',gold:'100 Gold for each companion · others free'},
  {id:'AGAINST_THE_ODDS',name:'Against the Odds',format:'2v3',gold:'150 Gold for each of the two · opponents free'},
  {id:'FAST_CASTLE_RACE',name:'Fast Castle Race',format:'Race to the Castle Age',gold:'200 Gold for the initiator · 100 for each other entrant'},
  {id:'WONDER_RACE',name:'Wonder Race',format:'Individual Wonder Race',gold:'200 Gold for the initiator · 100 for each other entrant'},
  {id:'THE_LAST_CONTEST',name:'The Last Contest',format:'One decisive one-on-one Battle',gold:'150 Gold each'},
  {id:'BATTLE_TO_THE_DEATH',name:'Battle to the Death',format:'One decisive one-on-one Battle',gold:'150 Gold for the issuer · opponent free'},
];
/** Fictional: which challenge each sample correspondence is. */
const kindOf=(row:WarRoomChallenge|undefined)=>({'silver-march-cedric-invitation':'GRUDGE_MATCH','silver-march-edmund-invitation':'BROTHERS_IN_ARMS',
  'silver-march-aldric-upcoming':'NEMESIS_CHALLENGE','silver-march-geoffrey-past':'FEUD'} as Record<string,string>)[row?.challengeId??'']??'FORMAL_DUEL';
type WindowView=
  |{type:'profile';id:string;slide:'profile'|'relationship';track?:Track}
  |{type:'challenge';id:string;record?:string}
  |{type:'relationship';pair:VisiblePair;fromRegister?:boolean}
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
  const [contract,setContract]=useState('');
  const [kind,setKind]=useState('FORMAL_DUEL');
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
  /** The challenges of design 12 §5 that the viewer's standing with this Retainer opens. The others are not spoken of. */
  function offersWith(id:string){
    const marks=pairFor(pairs,ownerId,id)?.marks??[];
    const stage=(track:Track,direction:'INCOMING'|'OUTGOING')=>Math.max(0,...marks.filter(mark=>mark.track===track&&(!mark.direction||mark.direction===direction)).map(mark=>mark.stage));
    const both=(track:Track)=>Math.min(stage(track,'OUTGOING'),stage(track,'INCOMING'));
    return [stage('rivalry','OUTGOING')>=3&&'FORMAL_DUEL',both('rivalry')>=4&&'TRIAL_OF_SUPREMACY',stage('hostility','OUTGOING')>=3&&'GRUDGE_MATCH',both('hostility')>=3&&'FEUD',
      both('bond')>=3&&'BROTHERS_IN_ARMS',both('bond')>=4&&'AGAINST_THE_ODDS'].filter((id):id is string=>!!id);
  }
  function openProfile(id:string,track?:Track){
    setSelected(id);open({type:'profile',id,slide:track?'relationship':'profile',track});
  }
  function openChallenge(id:string,record?:WarRoomChallenge){
    setKind(offersWith(id)[0]??'FORMAL_DUEL');setContract('');setSelected(id);open({type:'challenge',id,record:record?rowKey(record):undefined});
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
        <Duo left={owner} right={counterpart(row)}/>
        <span><strong>{prefix}{playerName(counterpart(row))}</strong><small>{catalogue.find(entry=>entry.id===kindOf(row))!.name} · {statusOf(row)}</small></span><ChallengeInsignia id={kindOf(row)} form="register" height={42}/>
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
        <InvitationGlove/><span>{playerName(row.challenger)}</span>
      </button>;
    })}
  </div>;
  const boardRows=boardView==='upcoming'?upcoming:past;
  const showRelationship=(pair:VisiblePair,fromRegister=false)=>open({type:'relationship',pair,fromRegister});

  function challengeContents(target:PlayerRecord,record?:string){
    const row=rows.find(item=>rowKey(item)===record)??(!record?invitations.find(item=>includesPlayer(item,target.playerId)):undefined);
    const canRespond=!!data&&!!row&&!!repository.respondWarRoomChallenge&&mayAnswerWarChallenge(data,row);
    const canChallenge=!!data&&!record&&!row&&canIssue&&data.viewer.qualifiedRivals.some(rival=>rival.playerId===target.playerId);
    const history=rows.filter(item=>item!==row&&includesPlayer(item,target.playerId));
    const reply=!!row&&current(row)&&row.status==='PENDING'&&row.challenged.playerId===ownerId;
    const issued=row&&dateOf(row.createdAt);
    const answered=row&&dateOf(row.respondedAt);
    const completed=row&&dateOf(row.completedAt);
    const offered=offersWith(target.playerId),shown=catalogue.find(entry=>entry.id===(row?kindOf(row):kind))!,playable=shown.id==='FORMAL_DUEL';
    if(data&&!record&&!row){
      const day=864e5,duel=(contractId:string,status:'ARRANGED'|'RESOLVED',at:number,map:string,won?:string)=>({contractId,revision:1,status,issuerPlayerId:ownerId,opponentPlayerId:target.playerId,
        terms:{map,civilizations:'Any',victory:'CONQUEST' as const},offeredTimes:[at],agreedAtMs:at,rescheduleBy:null,cancelBy:null,fee:60,reservation:status==='ARRANGED'?'HELD':'SPENT',feeReview:null,completeByMs:null,
        matchId:null,outcome:won?{winningPlayerIds:[won]}:null,expiresAtMs:null,independentReviewer:true});
      const read={value:{version:'AOF_FORMAL_DUEL_V1',fee:60,availableGold:240,duels:[duel('sample-open','ARRANGED',Date.now()+3*day,'Arabia'),duel('sample-past','RESOLVED',Date.now()-35*day,'Black Forest',ownerId)]},loading:false,error:false,retry:async()=>{}};
      return <div className="ico-challenge-content">
        <ChallengeStage left={owner} right={target} id={shown.id}/>
        {offered.length>1&&<div className="ico-offers" role="group" aria-label="Kind of challenge">{offered.map(id=><button key={id} type="button" aria-pressed={id===shown.id} onClick={()=>{setKind(id);setContract('');}}>
          <ChallengeInsignia id={id} form="register" height={34}/>{catalogue.find(entry=>entry.id===id)!.name}</button>)}</div>}
        {playable?<WarRoomDuels issuable={offered.includes('FORMAL_DUEL')} key={target.playerId+contract} contextual repository={{issueWarRoomDuel:async()=>{},answerWarRoomDuel:async()=>{}} as unknown as LeagueRepository} viewerId={ownerId} players={snapshot.players}
          sharedRead={read as never} opponentId={contract?undefined:target.playerId} contractId={contract||undefined} openContract={setContract}/>:
          <p className="sm-sample">{shown.format} · {shown.gold}. Sample only: this challenge is not built yet.</p>}
        {notice}
      </div>;
    }
    return <div className="ico-challenge-content">
      {!data?readState:record&&!row?<p>This challenge record is unavailable.</p>:<article className={'ico-challenge-sheet'+(reply?' ico-invitation-paper':'')}>
        <ChallengeStage left={owner} right={target} id={shown.id}/>
        {reply&&<p>Invitation from {playerName(target)}</p>}
        <dl className="ico-terms">
          {row&&<div><dt>Gold cost</dt><dd>{shown.gold}</dd></div>}
          {row&&<div><dt>Status</dt><dd>{statusOf(row)}</dd></div>}
          {issued&&<div><dt>Issued</dt><dd>{issued}</dd></div>}
          {answered&&<div><dt>Answered</dt><dd>{answered}</dd></div>}
          {completed&&<div><dt>Completed</dt><dd>{completed}</dd></div>}
        </dl>
        <p>Both Retainers must consent and agree on the map, eligible civilizations and victory conditions.</p>
        {row?.eligibilityReview==='INVALIDATED'&&<p>Challenge eligibility was corrected.</p>}
        {row?.eligibilityReview==='PENDING_SOURCE'&&<p>Original qualification is pending review.</p>}
        <div className="ico-actions">
          {canRespond&&row&&<>
            <button type="button" className="ico-primary" disabled={working} onClick={()=>answer(row,'ACCEPT')}>Accept</button>
            <button type="button" disabled={working} onClick={()=>answer(row,'DECLINE')}>Decline</button>
          </>}
        </div>
        {reply&&!canRespond&&<p>Replies are paused until this invitation’s qualification is verified.</p>}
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
  const shownRow=view?.type==='challenge'?rows.find(item=>rowKey(item)===view.record)??(!view.record&&target?invitations.find(item=>includesPlayer(item,target.playerId)):undefined):undefined;
  const accent=(view?.type==='profile'?view.track:undefined)??
    (pair?[...pair.marks].sort((a,b)=>b.stage-a.stage)[0]?.track:undefined);
  const dialogTitle=view?.type==='profile'&&target?playerName(target):
    view?.type==='challenge'&&target?catalogue.find(entry=>entry.id===(shownRow?kindOf(shownRow):kind))!.name:
      view?.type==='register'?'Relationship register':'Relationship progression';
  return <>
    <ImperialIconostasis players={snapshot.players} emperorId={snapshot.emperor?.playerId} viewerId={ownerId}
      pairs={pairs} ceremonial={ceremonial} selected={selected} invitationGauntlets={gauntlets}
      openProfile={openProfile} openChallenge={openChallenge} mayChallenge={id=>offersWith(id).length>0||[...upcoming,...invitations].some(row=>includesPlayer(row,id))} openDeeds={()=>open({type:'chronicle'})}>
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
          Explore all <ArrowRight size={15} aria-hidden="true"/>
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

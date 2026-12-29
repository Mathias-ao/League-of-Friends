import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {Archive,Mail,MailOpen,Swords} from 'lucide-react';
import {formatName,isWarmupMatch,Player,type EventDetail,type EventWarmupInvitation,type EventWarmupDetail,type LeagueRepository,type PlayerRecord} from '../domain/league';
import {warmupFormatSizes,warmupModeNames,type EventWarmupChallengeInput,type EventWarmupMode} from '../domain/eventAdministration';
import {publishedEventTime,publishedEventWindow} from '../domain/eventPlaque';
import {DateLabel} from './Primitives';
import {GameSettingsSummary} from './GameSettingsEditor';
import {RoundTableBanner,RoundTableDialog,RoundTableSeats} from './RoundTableSeats';
import './RoundTable.css';

type Props={
  data:EventDetail;
  seenLetters?:Set<string>;
  repository:LeagueRepository;
  now:number;
  onUpdated:()=>void;
  openMatch:(matchId:string)=>void;
};

const modeDescription:Record<EventWarmupMode,string>={
  RIGID:'Challenge a player under the announced rules.',
  SEMI_OPEN:'Propose an announced format. Each invited player must accept.',
  SPECIAL:'Arrange the announced scenario. The Emperor reviews the result.',
};

const privateOutcomes:Record<string,string>={
  DECLINED:'Challenge declined',
  CANCELLED:'Challenge cancelled',
  WITHDRAWN:'Challenge withdrawn',
  EXPIRED:'Challenge expired',
};

function PlayerChoices({label,players,selected,maximum,onChange}:{label:string;players:PlayerRecord[];selected:string[];maximum:number;onChange:(ids:string[])=>void}){
  if(maximum===0)return null;
  return <fieldset className="warmup-player-choices"><legend>{label}</legend>
    {players.map(player=><label key={player.playerId}><input type="checkbox" checked={selected.includes(player.playerId)}
      disabled={!selected.includes(player.playerId)&&selected.length===maximum}
      onChange={event=>onChange(event.target.checked?[...selected,player.playerId]:selected.filter(id=>id!==player.playerId))}/>{new Player(player).name}</label>)}
  </fieldset>;
}

function participants(invite:EventWarmupInvitation){
  return invite.participantIds?.length?invite.participantIds:[invite.challengerPlayerId,invite.guestPlayerId];
}
function acceptances(invite:EventWarmupInvitation){
  return invite.acceptedPlayerIds?.length?invite.acceptedPlayerIds:[invite.challengerPlayerId];
}

function correspondenceTitle(invite:EventWarmupInvitation,viewerId:string){
  const other=invite.challengerPlayerId===viewerId?invite.guestName:invite.challengerName;
  if(invite.mercenary)return `Mercenary Match with ${other??'another Retainer'}${invite.status==='ACCEPTED'?' · agreed':''}`;
  if(invite.status==='PENDING'){
    if(invite.challengerPlayerId!==viewerId)return `${other??'A player'} challenged you`;
    return participants(invite).length>2?'Waiting for the players you invited':`Waiting for ${other??'another player'}`;
  }
  return `Agreed with ${other??'your opponents'}`;
}

type RoundTableWarmup=EventWarmupDetail&{
  pairingPolicy?:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1'|null;
  viewerHasOrdinaryWarmup?:boolean;
};

type OpenCard={player:PlayerRecord}|{challengeId:string}|{archive:true};

export function EventWarmupChallenges(props:Props){
  return <RoundTable key={props.data.event.eventId+'/'+props.data.viewer.playerId} {...props}/>;
}

function RoundTable({data,repository,now,onUpdated,openMatch,seenLetters}:Props){
  const localSeen=useRef(new Set<string>());
  const seen=seenLetters??localSeen.current;
  const [card,setCard]=useState<OpenCard|null>(null);
  const [formatIndex,setFormatIndex]=useState(0);
  const [teammates,setTeammates]=useState<string[]>([]),[opponents,setOpponents]=useState<string[]>([]);
  const [pending,setPending]=useState<string|null>(null),[error,setError]=useState<string|null>(null);
  const [feedback,setFeedback]=useState<string|null>(null);
  const [confirmCancel,setConfirmCancel]=useState(false),[slow,setSlow]=useState(false);
  useEffect(()=>{setSlow(false);if(!pending)return;const timer=setTimeout(()=>setSlow(true),5000);return()=>clearTimeout(timer);},[pending]);
  const tableId=useId();
  const heading=useRef<HTMLHeadingElement>(null),previousFocus=useRef<HTMLButtonElement|null>(null);
  const currentOperation=useRef(false),request=useRef<{selection:string;id:string}|null>(null);
  const restoreFocus=useCallback(()=>{
    if(previousFocus.current?.isConnected&&!previousFocus.current.disabled)previousFocus.current.focus();
    else heading.current?.focus();
  },[]);

  const warmup=data.warmup as RoundTableWarmup|undefined;
  if(!warmup?.mode)return null;
  const playerId=data.viewer.playerId;
  const options=warmup.formats??[],players=warmup.eligibleOpponents??[];
  const mercenaryOpponents=warmup.mercenaryOpponents??[];
  const activeEvent=['PUBLISHED','ACTIVE'].includes(data.event.status);
  // Only these ordinary pairings agree Gold terms with a bounty by opponent strength.
  const exclusivePairing=warmup.pairingPolicy==='AOF_EXCLUSIVE_ORDINARY_WARMUP_V1';
  const alreadyPaired=warmup.mode!=='SPECIAL'&&exclusivePairing&&
    warmup.viewerHasOrdinaryWarmup===true;
  const startsAt=Date.parse(data.event.warmupOpensAt??'');
  const closesAt=Date.parse(data.event.warmupClosesAt??'');
  const open=activeEvent&&warmup.challengeOpen===true&&!(now>=closesAt);
  const seats=[...new Map([
    ...(data.signup.rosterVisible?data.signup.confirmed??[]:[]),
    ...players,...mercenaryOpponents,
  ].map(player=>[player.playerId,player])).values()];
  if(data.viewer.signupState==='CONFIRMED'&&!seats.some(player=>player.playerId===playerId)){
    seats.unshift({playerId,steamName:'You'});
  }
  const visibleInvitations=warmup.challenges.filter(invite=>participants(invite).includes(playerId));
  const pendingInvite=(invite:EventWarmupInvitation)=>invite.status==='PENDING'&&activeEvent&&
    !(now>=Date.parse(invite.deadlineAt??data.event.warmupClosesAt??''));
  const readyInvite=(invite:EventWarmupInvitation)=>invite.status==='ACCEPTED'&&
    data.matches.some(match=>match.matchId===invite.matchId&&match.status==='READY');
  const needsReply=(letter:EventWarmupInvitation)=>pendingInvite(letter)&&!acceptances(letter).includes(playerId);
  const letters=visibleInvitations.filter(invite=>pendingInvite(invite)||readyInvite(invite))
    .sort((a,b)=>Number(needsReply(b))-Number(needsReply(a)));
  const closedLetters=visibleInvitations.filter(invite=>Object.hasOwn(privateOutcomes,invite.status)||
    (invite.status==='PENDING'&&!pendingInvite(invite)));

  const player=card&&'player' in card?card.player:null;
  const opponent=player?.playerId;
  const invite=card&&'challengeId' in card?visibleInvitations.find(row=>row.challengeId===card.challengeId):null;
  const chosen=options[formatIndex],format=chosen?.format??'ONE_V_ONE';
  const extraPerSide=format==='FFA'?0:warmupFormatSizes[format]/2-1;
  const eligibleTeammates=players.filter(row=>row.playerId!==opponent&&!opponents.includes(row.playerId));
  const eligibleOtherOpponents=players.filter(row=>row.playerId!==opponent&&!teammates.includes(row.playerId));
  const allowedTeammates=teammates.filter(id=>eligibleTeammates.some(row=>row.playerId===id));
  const allowedOpponents=opponents.filter(id=>eligibleOtherOpponents.some(row=>row.playerId===id));
  const canChallenge=open&&!alreadyPaired&&!!opponent&&players.some(row=>row.playerId===opponent)&&!!repository.challengeEventWarmup&&!!chosen;
  const canIssue=canChallenge&&allowedTeammates.length===extraPerSide&&
    (format==='FFA'||allowedOpponents.length===extraPerSide);
  const canVolunteer=open&&!!repository.manageMercenaryWarmup&&mercenaryOpponents.some(row=>row.playerId===opponent);

  // One word for each opponent. Several letters may be open at once, so the one that needs an answer speaks first.
  const relation=(id:string)=>{
    const own=letters.filter(letter=>pendingInvite(letter)&&participants(letter).includes(id)),incoming=own.find(needsReply);
    if(incoming)return {word:'Answer',act:'ANSWER' as const};
    if(own.length)return {word:'Waiting'};
    return open&&!alreadyPaired&&players.some(row=>row.playerId===id)&&!!repository.challengeEventWarmup&&!!options.length?{word:'Challenge',act:'CHALLENGE' as const}:null;
  };
  const openSeat=(selected:PlayerRecord,trigger:HTMLButtonElement)=>{
    const letter=letters.find(row=>needsReply(row)&&participants(row).includes(selected.playerId))??letters.find(row=>pendingInvite(row)&&participants(row).includes(selected.playerId));
    showCard(letter&&selected.playerId!==playerId?{challengeId:letter.challengeId}:{player:selected},trigger);
  };
  const showCard=(next:OpenCard,trigger:HTMLButtonElement)=>{
    previousFocus.current=trigger;
    setError(null);setCard(next);setConfirmCancel(false);
    setFormatIndex(0);setTeammates([]);setOpponents([]);
  };
  const run=async(label:string,action:()=>Promise<void>,message:string)=>{
    if(currentOperation.current)return;
    currentOperation.current=true;setPending(label);setError(null);setFeedback(null);
    try {await action();setCard(null);setFeedback(message);onUpdated();}
    catch(failure){
      setError(failure instanceof Error?failure.message:'The Warmup response could not be saved. Try again.');
      // The answer may have been lost after it was saved: read the letters again before anyone sends twice.
      if(/deadline-exceeded|unavailable|internal|unknown/.test(String((failure as {code?:unknown})?.code??'')))onUpdated();
    }
    finally {currentOperation.current=false;setPending(null);}
  };
  const issue=()=>{
    if(!canIssue||!opponent)return;
    const selection:EventWarmupChallengeInput={opponentPlayerId:opponent,formatIndex,
      ...(allowedTeammates.length?{teammatePlayerIds:allowedTeammates}:{}),
      ...(allowedOpponents.length?{otherOpponentPlayerIds:allowedOpponents}:{})};
    const key=JSON.stringify(selection);
    if(request.current?.selection!==key)request.current={selection:key,id:crypto.randomUUID()};
    const id=request.current.id;
    void run(`Sending your challenge to ${player?new Player(player).name:'the player'}…`,async()=>{
      await repository.challengeEventWarmup!(data.event.eventId,id,selection);
      request.current=null;
    },'Challenge sent. Watch your sealed scrolls for replies.');
  };
  const volunteer=()=>{
    if(!canVolunteer||!opponent)return;
    const key='Mercenary:'+opponent;
    if(request.current?.selection!==key)request.current={selection:key,id:crypto.randomUUID()};
    const id=request.current.id;
    void run('Sending Mercenary offer…',async()=>{
      await repository.manageMercenaryWarmup!(data.event.eventId,{action:'OFFER',assistedPlayerId:opponent,requestId:id});
      request.current=null;
    },'Mercenary offer sent. The Battle opens when the other Retainer accepts.');
  };

  const waiting=!!invite&&pendingInvite(invite),ready=!!invite&&readyInvite(invite);
  const agreedOption=invite?.option;
  const acceptedIds=invite?acceptances(invite):[];
  const cancelIsMine=invite?.cancellationPlayerIds?.includes(playerId);
  const canRespond=waiting&&!acceptedIds.includes(playerId)&&
    (invite.mercenary?!!repository.manageMercenaryWarmup:!!repository.respondEventWarmup);
  const canCancel=ready&&activeEvent&&!!repository.cancelEventWarmup&&!cancelIsMine;
  const respond=(response:'ACCEPT'|'DECLINE',withdraw=false)=>{
    if(!invite)return;
    if(invite.mercenary&&repository.manageMercenaryWarmup){
      void run('Saving Mercenary response…',()=>repository.manageMercenaryWarmup!(data.event.eventId,{
        action:response==='ACCEPT'?'CONSENT':'DECLINE',challengeId:invite.challengeId,
      }),response==='ACCEPT'?'Mercenary response recorded. Check your scrolls for the Battle.':'Mercenary offer closed.');
      return;
    }
    if(!repository.respondEventWarmup)return;
    const submit=repository.respondEventWarmup.bind(repository);
    void run(response==='ACCEPT'?'Accepting challenge…':withdraw?'Withdrawing challenge…':'Declining challenge…',
      ()=>submit(data.event.eventId,invite.challengeId,response),
      'Response submitted. Check your sealed scrolls for its current status.');
  };
  const liveFeedback=<>{pending&&<p role="status">{pending}{slow&&' This takes longer than usual. You may close this card, it is still being sent.'}</p>}{error&&<p role="alert">{error}</p>}</>;

  // Nobody left to challenge: the invitation has done its work, the table stays.
  const invites=activeEvent&&(open&&!alreadyPaired&&(players.length>0||mercenaryOpponents.length>0)||now<startsAt);
  const special=warmup.mode==='SPECIAL';
  const visibleGames=data.matches.filter(m=>isWarmupMatch(m)&&!m.replacementMatchId&&!['PROPOSED','CANCELLED','SUPERSEDED','VOID'].includes(m.status));
  return <section className={'event-warmup-challenges '+(special?'special-warmup':'round-table')} aria-labelledby={tableId}>
    <header className="round-table-heading">
      <Swords size={24} aria-hidden="true"/>
      <div><h3 id={tableId} tabIndex={-1} ref={heading}>{special?'Special Warmup':'Round Table'}</h3>
        <p>{Number.isFinite(startsAt)&&Number.isFinite(closesAt)&&<>{publishedEventWindow(data.event.warmupOpensAt,data.event.warmupClosesAt,data.event.timezone)}{invites&&' · '}</>}{invites&&<><strong>{warmupModeNames[warmup.mode]}</strong> · {modeDescription[warmup.mode]}</>}</p></div>
    </header>
    {activeEvent&&!open&&now<startsAt&&<p>Challenges open <DateLabel value={data.event.warmupOpensAt}/>.</p>}
    {activeEvent&&open&&data.viewer.signupState!=='CONFIRMED'&&<p>Confirm your Event place to send a challenge.</p>}
    {activeEvent&&open&&!alreadyPaired&&data.viewer.signupState==='CONFIRMED'&&!players.length&&<p>You can be challenged. Nobody else is free for a Warmup right now.</p>}
    {activeEvent&&!open&&now>=closesAt&&<p>Warmup play has ended. Open your played Battle to submit its recording.</p>}
    {!special&&!data.signup.rosterVisible&&<p>Roster hidden · challenge candidates may appear without a confirmed place.</p>}
    <div className="table-composition">
    {special?<ul aria-label="Special Warmup participants">{players.map(selected=><li key={selected.playerId}>
      <button type="button" disabled={pending!==null} aria-label={`Open player card for ${selected.steamName}`}
        onClick={event=>showCard({player:selected},event.currentTarget)}>
        {selected.steamName}</button></li>)}</ul>:!!seats.length&&<RoundTableSeats players={seats} viewerId={playerId} open={open} reserved={alreadyPaired}
      matches={visibleGames} relation={relation}
      disabled={pending!==null} openPlayer={openSeat} openMatch={openMatch}/>}
    {(!!letters.length||!!closedLetters.length)&&<div className="round-table-correspondence" role="group" aria-label="Warmup correspondence">
      {!!letters.length&&<ul className="round-table-letters" aria-label={letters.length+' active letters'}>{letters.map(letter=>{
        const isPending=pendingInvite(letter);
        const incoming=needsReply(letter);
        const key=JSON.stringify([data.event.eventId,playerId,letter.challengeId,letter.status,letter.acceptedPlayerIds,letter.cancellationPlayerIds]);
        const unread=incoming&&!seen.has(key);
        const title=correspondenceTitle(letter,playerId)+(isPending?` · reply by ${publishedEventTime(letter.deadlineAt??data.event.warmupClosesAt,data.event.timezone)}`:'');
        return <li key={letter.challengeId}><button type="button" disabled={pending!==null} aria-haspopup="dialog"
          title={title} className={unread?'unread':''} onClick={event=>{
            seen.add(key);showCard({challengeId:letter.challengeId},event.currentTarget);
          }}>
          {unread?<Mail size={22}/>:<MailOpen size={22}/>}<span className="letter-caption">{unread?'Unread · ':''}{title}</span>
        </button></li>;
      })}</ul>}
      {!!closedLetters.length&&<button type="button" className="archive-trigger" title="Past correspondence" aria-label="Past correspondence"
        aria-haspopup="dialog" disabled={pending!==null} onClick={event=>showCard({archive:true},event.currentTarget)}><Archive size={19}/></button>}
    </div>}
    </div>
    {card&&'archive' in card&&<RoundTableDialog title="Past correspondence" onClose={()=>setCard(null)} returnFocus={restoreFocus}>
      <ul className="round-table-archive">{closedLetters.map(letter=><li key={letter.challengeId}><strong>{privateOutcomes[letter.status]??'Challenge expired'}</strong>
        <span>{letter.challengerName??'Player'} → {letter.guestName??'Player'}</span></li>)}</ul>
    </RoundTableDialog>}
    {feedback&&<p role="status">{feedback}</p>}
    {!card&&liveFeedback}
    {player&&<RoundTableDialog key={player.playerId} title={canChallenge?'Challenge '+new Player(player).name:new Player(player).name} onClose={()=>setCard(null)} returnFocus={restoreFocus}>
      <div className="round-table-card-player"><RoundTableBanner player={player}/></div>
      {opponent===playerId?<p>Your seat · {visibleGames.filter(m=>m.participants.some(p=>p.playerId===playerId)).map(m=>
        <button key={m.matchId} className="text-button" onClick={()=>openMatch(m.matchId)}>Open {m.mercenary?'Mercenary':'Warmup'} Battle</button>)} Look for correspondence beside the table.</p>:canChallenge?<form className="warmup-challenge-form" onSubmit={event=>{event.preventDefault();issue();}}>
        <p>{data.event.title} · Warmup. Nothing is sent until you seal it.</p>
        {warmup.mode==='SEMI_OPEN'&&<label>Proposed format<select value={formatIndex} onChange={event=>{
          setFormatIndex(Number(event.target.value));setTeammates([]);setOpponents([]);
        }}>{options.map((option,i)=><option key={i} value={i}>{option.label} · {formatName(option.format)}</option>)}</select></label>}
        <details className="round-table-rules" open={warmup.mode!=='SEMI_OPEN'||undefined}><summary>{chosen.label} · {formatName(chosen.format)}</summary>
          <GameSettingsSummary config={chosen.gameConfig}/>
        </details>
        <PlayerChoices label="Team up with" selected={allowedTeammates} maximum={extraPerSide} onChange={setTeammates} players={eligibleTeammates}/>
        <PlayerChoices label="Other opponents" selected={allowedOpponents} maximum={format==='FFA'?6:extraPerSide} onChange={setOpponents} players={eligibleOtherOpponents}/>
        {!special&&format==='ONE_V_ONE'&&data.event.finalEventEconomy&&exclusivePairing&&
          <small>Defeating a stronger opponent can earn a larger Gold bounty.</small>}
        <button className="primary" disabled={!canIssue||pending!==null} type="submit">Seal and send challenge</button>
      </form>:canVolunteer?<button className="primary" type="button" disabled={pending!==null} onClick={volunteer}>
        Offer Mercenary service</button>:<p>{open?'This player is unavailable for a new challenge.':'Challenges are closed.'}</p>}
      {liveFeedback}
    </RoundTableDialog>}
    {card&&'challengeId' in card&&<RoundTableDialog key={card.challengeId} title={invite?correspondenceTitle(invite,playerId):'Warmup correspondence'} onClose={()=>setCard(null)} returnFocus={restoreFocus}>
      {invite&&(waiting||ready)?<>
        {agreedOption?<details className="round-table-rules">
          <summary>{agreedOption.label} · {formatName(agreedOption.format)}</summary>
          <GameSettingsSummary config={agreedOption.gameConfig}/>
        </details>:<p>{ready?'Open Battle to see the agreed settings.':'The proposed settings are unavailable.'}</p>}
        {waiting&&<p>{acceptedIds.length} of {participants(invite).length} accepted · Reply by <DateLabel value={invite.deadlineAt}/></p>}
        {waiting&&participants(invite).length>2&&<ul className="round-table-responders" aria-label="Players invited">
          {participants(invite).map(id=><li key={id}>{id===playerId?'You':id===invite.challengerPlayerId?invite.challengerName:id===invite.guestPlayerId?invite.guestName:seats.find(row=>row.playerId===id)?.steamName??'Invited player'}</li>)}
        </ul>}
        {canRespond&&<div className="actions">
          <button type="button" className="primary" disabled={pending!==null||!agreedOption} onClick={()=>respond('ACCEPT')}>
            {invite.mercenary?'Consent to Mercenary Match':'Accept challenge'}</button>
          <button type="button" disabled={pending!==null} onClick={()=>respond('DECLINE')}>Decline privately</button>
        </div>}
        {waiting&&invite.challengerPlayerId===playerId&&
          (invite.mercenary?repository.manageMercenaryWarmup:repository.respondEventWarmup)&&<button type="button" className="text-button" disabled={pending!==null}
          onClick={()=>respond('DECLINE',true)}>Withdraw challenge</button>}
        {ready&&invite.matchId&&<button type="button" className="primary" onClick={()=>{setCard(null);openMatch(invite.matchId!);}}>Open Battle</button>}
        {cancelIsMine&&<p>Cancellation requested. The other players must agree.</p>}
        {canCancel&&!confirmCancel&&<button type="button" className="text-button" onClick={()=>setConfirmCancel(true)}>
          {invite.cancellationPlayerIds?.length?'Agree to cancel':'Request cancellation'}
        </button>}
        {canCancel&&confirmCancel&&<div className="actions">
          <button type="button" disabled={pending!==null} onClick={()=>void run('Saving cancellation…',
            ()=>repository.cancelEventWarmup!(data.event.eventId,invite.challengeId),'Cancellation response saved.')}>
            Confirm this Battle has not been played
          </button>
          <button type="button" disabled={pending!==null} onClick={()=>setConfirmCancel(false)}>Keep Battle</button>
        </div>}
      </>:<p>{invite&&privateOutcomes[invite.status]||'This scroll is no longer actionable.'}</p>}
      {liveFeedback}
    </RoundTableDialog>}
  </section>;
}

import {useRef,useState} from 'react';
import {formatName,type EventDetail,type LeagueRepository,type PlayerRecord} from '../domain/league';
import {warmupFormatSizes,type EventWarmupChallengeInput} from '../domain/eventAdministration';
import {DateLabel} from './Primitives';

type Props={
  data:EventDetail;
  repository:LeagueRepository;
  now:number;
  onUpdated:()=>void;
  openMatch:(matchId:string)=>void;
};

function PlayerChoices({label,players,selected,maximum,onChange}:{label:string;players:PlayerRecord[];selected:string[];maximum:number;onChange:(ids:string[])=>void}){
  if(maximum===0)return null;
  return <fieldset className="warmup-player-choices"><legend>{label}</legend>
    {players.map(player=><label key={player.playerId}><input type="checkbox" checked={selected.includes(player.playerId)}
      disabled={!selected.includes(player.playerId)&&selected.length===maximum}
      onChange={event=>onChange(event.target.checked?[...selected,player.playerId]:selected.filter(id=>id!==player.playerId))}/>{player.steamName}</label>)}
  </fieldset>;
}

export function EventWarmupChallenges({data,repository,now,onUpdated,openMatch}:Props){
  const [opponent,setOpponent]=useState(''),[formatIndex,setFormatIndex]=useState(0);
  const [teammates,setTeammates]=useState<string[]>([]),[opponents,setOpponents]=useState<string[]>([]);
  const [pending,setPending]=useState<string|null>(null),[error,setError]=useState<string|null>(null);
  const [confirmCancel,setConfirmCancel]=useState<string|null>(null);
  const currentOperation=useRef(false),request=useRef<{selection:string;id:string}|null>(null);
  const warmup=data.warmup;
  if(!warmup?.mode)return null;
  const playerId=data.viewer.playerId;
  const options=warmup.formats??[],players=warmup.eligibleOpponents??[];
  const activeEvent=['PUBLISHED','ACTIVE'].includes(data.event.status);
  const startsAt=Date.parse(data.event.warmupOpensAt??'');
  const closesAt=Date.parse(data.event.warmupClosesAt??'');
  const open=activeEvent&&warmup.challengeOpen===true&&!(now>=closesAt);
  const chosen=options[formatIndex],format=chosen?.format??'ONE_V_ONE';
  const extraPerSide=format==='FFA'?0:warmupFormatSizes[format]/2-1;
  const canIssue=open&&!!chosen&&!!opponent&&teammates.length===extraPerSide&&
    (format==='FFA'||opponents.length===extraPerSide)&&!!repository.challengeEventWarmup;
  const visibleInvitations=warmup.challenges.filter(invite=>{
    const roster=invite.participantIds??[invite.challengerPlayerId,invite.guestPlayerId];
    return roster.includes(playerId)&&(
      invite.status==='PENDING'&&activeEvent&&!(now>=Date.parse(invite.deadlineAt??data.event.warmupClosesAt??''))||
      invite.status==='ACCEPTED'&&data.matches.some(match=>match.matchId===invite.matchId&&match.status==='READY')
    );
  });
  const run=async(label:string,action:()=>Promise<void>)=>{
    if(currentOperation.current)return;
    currentOperation.current=true;setPending(label);setError(null);
    try {await action();onUpdated();}
    catch(failure){setError(failure instanceof Error?failure.message:'The Warmup response could not be saved. Try again.');}
    finally {currentOperation.current=false;setPending(null);}
  };
  const issue=()=>{
    const selection:EventWarmupChallengeInput={opponentPlayerId:opponent,formatIndex,
      ...(teammates.length?{teammatePlayerIds:teammates}:{}),
      ...(opponents.length?{otherOpponentPlayerIds:opponents}:{})};
    const key=JSON.stringify(selection);
    if(request.current?.selection!==key)request.current={selection:key,id:crypto.randomUUID()};
    const id=request.current.id;
    void run('Sending challenge…',async()=>{
      await repository.challengeEventWarmup!(data.event.eventId,id,selection);
      request.current=null;setOpponent('');setTeammates([]);setOpponents([]);
    });
  };
  return <section className={'event-warmup-challenges'+(open?' is-actionable':'')} aria-label="Your Warmup challenges">
    {open&&players.length>0&&<form className="warmup-challenge-form" onSubmit={event=>{event.preventDefault();if(canIssue)issue();}}>
      <div className="event-section-heading"><h4>Challenge players</h4></div>
      {warmup.mode==='SEMI_OPEN'&&<label>Agreed format<select value={formatIndex} onChange={event=>{
        setFormatIndex(Number(event.target.value));setTeammates([]);setOpponents([]);
      }}>{options.map((option,i)=><option key={i} value={i}>{option.label} · {formatName(option.format)}</option>)}</select></label>}
      <label>Opponent<select value={opponent} onChange={event=>{
        setOpponent(event.target.value);setTeammates(teammates.filter(id=>id!==event.target.value));setOpponents(opponents.filter(id=>id!==event.target.value));
      }}><option value="">Choose a player</option>{players.map(player=><option key={player.playerId} value={player.playerId}>{player.steamName}</option>)}</select></label>
      <PlayerChoices label="Team up with" selected={teammates} maximum={extraPerSide} onChange={setTeammates}
        players={players.filter(player=>player.playerId!==opponent&&!opponents.includes(player.playerId))}/>
      <PlayerChoices label="Other opponents" selected={opponents} maximum={format==='FFA'?6:extraPerSide} onChange={setOpponents}
        players={players.filter(player=>player.playerId!==opponent&&!teammates.includes(player.playerId))}/>
      <small>Choosing a stronger opponent can earn extra Gold after completed play.</small>
      <button className="primary" disabled={!canIssue||pending!==null}>Send challenge</button>
    </form>}
    {activeEvent&&!open&&now<startsAt&&<p>Challenges open <DateLabel value={data.event.warmupOpensAt}/>.</p>}
    {activeEvent&&open&&!players.length&&<p>Eligible players will appear here as they join the Event.</p>}
    {activeEvent&&!open&&now>=closesAt&&<p>Warmup play has ended. Open your played Battle to submit a recording for review.</p>}
    {visibleInvitations.map(invite=>{
      const waiting=invite.status==='PENDING',acceptedIds=invite.acceptedPlayerIds??[invite.challengerPlayerId];
      const someoneElse=invite.challengerPlayerId===playerId?invite.guestName:invite.challengerName;
      const canRespond=waiting&&!acceptedIds.includes(playerId)&&!!repository.respondEventWarmup;
      const cancelIsMine=invite.cancellationPlayerIds?.includes(playerId);
      const canCancel=!waiting&&activeEvent&&!!repository.cancelEventWarmup&&!cancelIsMine;
      return <div className="warmup-invitation" key={invite.challengeId}>
        <strong>{waiting?(canRespond?`Challenge from ${someoneElse??'another player'}`:`Waiting for ${someoneElse??'the players'}`):`Warmup with ${someoneElse??'your opponents'}`}</strong>
        {options[invite.formatIndex??0]?.label&&<span>{options[invite.formatIndex??0].label}</span>}
        {waiting&&(invite.participantIds?.length??0)>2&&<span>{acceptedIds.length} of {invite.participantIds!.length} accepted</span>}
        {canRespond&&<div className="actions">{(['ACCEPT','DECLINE'] as const).map(response=><button type="button" className={response==='ACCEPT'?'primary':''} key={response} disabled={pending!==null}
          onClick={()=>void run(response==='ACCEPT'?'Accepting challenge…':'Declining challenge…',()=>repository.respondEventWarmup!(data.event.eventId,invite.challengeId,response))}>{response==='ACCEPT'?'Accept challenge':'Decline'}</button>)}</div>}
        {waiting&&invite.challengerPlayerId===playerId&&repository.respondEventWarmup&&<button type="button" className="text-button" disabled={pending!==null}
          onClick={()=>void run('Withdrawing challenge…',()=>repository.respondEventWarmup!(data.event.eventId,invite.challengeId,'DECLINE'))}>Withdraw challenge</button>}
        {!waiting&&invite.matchId&&<button type="button" className="text-button" onClick={()=>openMatch(invite.matchId!)}>Open Battle</button>}
        {cancelIsMine&&<span>Cancellation requested. The other players must agree.</span>}
        {canCancel&&confirmCancel!==invite.challengeId&&<button type="button" className="text-button" onClick={()=>setConfirmCancel(invite.challengeId)}>
          {invite.cancellationPlayerIds?.length?'Agree to cancel':'Request cancellation'}
        </button>}
        {canCancel&&confirmCancel===invite.challengeId&&<div className="actions">
          <button type="button" disabled={pending!==null} onClick={()=>void run('Saving cancellation…',async()=>{
            await repository.cancelEventWarmup!(data.event.eventId,invite.challengeId);setConfirmCancel(null);
          })}>Confirm this Battle has not been played</button>
          <button type="button" disabled={pending!==null} onClick={()=>setConfirmCancel(null)}>Keep Battle</button>
        </div>}
      </div>;
    })}
    {pending&&<p role="status">{pending}</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}

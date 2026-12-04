import {EventAdministration} from './EventAdministration';
import {useState} from 'react';
import type {EventDetail,MatchDetail,LeagueRepository} from '../domain/league';
import {DateLabel} from './Primitives';
import type {ViewProps} from './App';
type Props=Pick<ViewProps,'repository'|'busy'|'act'|'preview'>&{data:EventDetail;onUpdated:()=>void;showClosure?:boolean};
export function EventLifecycle({data,repository,busy,act,preview,onUpdated,showClosure=false}:Props) {
  const [agreed,setAgreed]=useState(false),[guest,setGuest]=useState(''),[map,setMap]=useState('Arabia'),[reason,setReason]=useState(''),[cancel,setCancel]=useState(''),[unplayed,setUnplayed]=useState(false),[pair,setPair]=useState(''),[withdrawn,setWithdrawn]=useState(''),[replacement,setReplacement]=useState('');
  if(preview)return null;
  const warmup=data.warmup,legacyWarmup=data.warmup?.mode==null,admin=data.viewer.role==='ADMIN',open=['PUBLISHED','ACTIVE'].includes(data.event.status);
  const mercenaryCouncil=open&&warmup?.mercenaryCouncil&&repository.manageMercenaryWarmup;
  const battleName=(id:string)=>data.matches.find(match=>match.matchId===id)?.participants.map(player=>player.steamName).join(' vs ')||'Battle';
  const perform=async(action:()=>Promise<void>,message:string)=>{if(await act(action,message))onUpdated();};
  if(!admin&&!mercenaryCouncil&&(!legacyWarmup||!warmup?.configured&&!warmup?.isGuest&&!warmup?.challenges.some(c=>c.status==='PENDING')))return null;
  return <section className="event-lifecycle" aria-label={admin||mercenaryCouncil?"Emperor's Council":"Warmup arrangements"}>
    {(admin||mercenaryCouncil)&&<h3>Emperor’s Council</h3>}
    {mercenaryCouncil&&warmup.challenges.filter(row=>row.mercenary&&row.status==='AWAITING_AUTHORIZATION').map(row=><div key={row.challengeId}>
      <p>{row.challengerName} and {row.guestName} consented to a Mercenary Match.</p>
      <button type="button" disabled={busy} onClick={()=>perform(()=>repository.manageMercenaryWarmup!(data.event.eventId,{
        action:'AUTHORIZE',challengeId:row.challengeId}),'Mercenary Match authorized.')}>Authorize Mercenary Match</button>
    </div>)}
    {admin&&<EventAdministration data={data} repository={repository} busy={busy} onUpdated={onUpdated}/>}
    {admin&&data.event.status==='DRAFT'&&<button disabled={busy||!repository.publishEvent} onClick={()=>perform(()=>repository.publishEvent!(data.event.eventId),'Event published.')}>Publish announced Event</button>}
    {legacyWarmup&&warmup?.configured&&<p>Warm-up: {warmup.map} · Each player’s best warm-up result counts once. Guest acceptance closes <DateLabel value={warmup.guestAcceptanceDeadlineAt}/>. Play ends <DateLabel value={data.event.warmupClosesAt}/> in {data.event.timezone??'Europe/Copenhagen'}.</p>}
    {legacyWarmup&&warmup?.isGuest&&<p>You accepted a warm-up guest place. Main-event signup remains separate.</p>}
    {legacyWarmup&&open&&['GUEST_PENDING','ADMIN_REVIEW'].includes(warmup?.schedule?.status??'')&&warmup?.schedule?.unpairedPlayerId===data.viewer.playerId&&<div className="event-pending"><div><h3>Choose your guest opponent</h3><p>Any active league player may accept, including a player already paired. Only each player’s best warm-up contributes to Event points.</p><label>League player<select value={guest} onChange={e=>setGuest(e.target.value)}><option value="">Choose a member</option>{warmup.eligibleGuests.map(p=><option key={p.playerId} value={p.playerId}>{p.steamName}</option>)}</select></label><button className="primary" disabled={busy||!guest||!repository.challengeGuest} onClick={()=>perform(()=>repository.challengeGuest!(data.event.eventId,guest),'Guest challenge issued.')}>Challenge guest</button>{!warmup.eligibleGuests.length&&<p>No eligible opponents are available. Contact the Emperor to resolve the unplayed warm-up.</p>}</div></div>}
    {legacyWarmup&&warmup?.challenges.filter(c=>c.status==='PENDING').map(c=><div className="event-pending" key={c.challengeId}><div><strong>{c.guestPlayerId===data.viewer.playerId?`Warm-up challenge from ${c.challengerName??c.challengerPlayerId}`:`Waiting for ${c.guestName??c.guestPlayerId}`}</strong><p>Acceptance closes <DateLabel value={c.deadlineAt}/>.</p>{open&&c.guestPlayerId===data.viewer.playerId&&<div className="actions"><button disabled={busy||!repository.respondGuest} onClick={()=>perform(()=>repository.respondGuest!(data.event.eventId,c.challengeId,true),'Warm-up accepted.')}>Accept warm-up</button><button disabled={busy||!repository.respondGuest} onClick={()=>perform(()=>repository.respondGuest!(data.event.eventId,c.challengeId,false),'Invitation declined.')}>Decline</button></div>}</div></div>)}
    {legacyWarmup&&admin&&open&&data.event.warmupEnabled!==false&&!warmup?.configured&&!data.matches.some(m=>m.scoringAct==='WARMUP')&&<details><summary>Configure automatic warm-ups</summary><form className="form" onSubmit={e=>{e.preventDefault();perform(()=>repository.configureWarmups!(data.event.eventId,map,''),'Warm-up settings announced.');}}><p>Pairings open seven days before the Event. Human invitations stay open until the end of the main Event day.</p><label>Warm-up map<input required maxLength={80} value={map} onChange={e=>setMap(e.target.value)}/></label><button disabled={busy||!repository.configureWarmups}>Announce warm-up settings</button></form></details>}
    {legacyWarmup&&admin&&open&&['GUEST_PENDING','ADMIN_REVIEW'].includes(warmup?.schedule?.status??'')&&<details><summary>Emperor · agree a human opponent for the unpaired player</summary><label>Opponent<select value={guest} onChange={e=>setGuest(e.target.value)}><option value="">Choose a league player</option>{warmup?.replacementGuests?.filter(p=>p.playerId!==warmup.schedule?.unpairedPlayerId).map(p=><option key={p.playerId} value={p.playerId}>{p.steamName}</option>)}</select></label><label><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/>Both players agreed to this pairing.</label><label>Exception reason<textarea minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={busy||!agreed||!guest||reason.trim().length<8||!repository.assignUnpairedWarmup} onClick={()=>perform(()=>repository.assignUnpairedWarmup!(data.event.eventId,guest,reason),'Agreed human warm-up recorded.')}>Record agreed pairing</button></details>}
    {admin&&showClosure&&data.finalisation&&<details><summary>{data.event.status==='COMPLETED'?'Event closure record':'Emperor’s Event checklist'}</summary>{data.finalisation.blockers.length?<ul>{data.finalisation.blockers.map((b,i)=><li key={i}>{b.matchId?`${battleName(b.matchId)} · `:''}{b.message}</li>)}</ul>:<p>All scheduled Battles and required processing are resolved.</p>}{data.finalisation.notices?.map(n=><p key={n.matchId}>{n.message}</p>)}{open&&<><button className="primary" disabled={busy||!data.finalisation.canFinalise||!repository.finaliseEvent} onClick={()=>perform(()=>repository.finaliseEvent!(data.event.eventId,data.finalisation!.revision),'Event finalised.')}>Finalise Event</button><form className="form" onSubmit={e=>{e.preventDefault();if(!unplayed)return;perform(()=>repository.resolveUnplayedMatch!(cancel,reason,unplayed),'Unplayed Battle cancelled.');}}><label>Unplayed Battle<select value={cancel} onChange={e=>{setCancel(e.target.value);setUnplayed(false);}}><option value="">Choose a Battle</option>{data.matches.filter(m=>!['COMPLETED','CANCELLED','DISPUTED'].includes(m.status)).map(m=><option key={m.matchId} value={m.matchId}>{battleName(m.matchId)}</option>)}</select></label><label>Cancellation reason<textarea required minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><label><input type="checkbox" checked={unplayed} onChange={event=>setUnplayed(event.target.checked)}/>I confirmed that this Battle has not started, including offline play.</label><button disabled={busy||!cancel||!unplayed||reason.trim().length<8||!repository.resolveUnplayedMatch}>Cancel unplayed Battle</button>{['GUEST_PENDING','ADMIN_REVIEW'].includes(warmup?.schedule?.status??'')&&<button type="button" disabled={busy||reason.trim().length<8||!repository.resolveUnpairedWarmup} onClick={()=>perform(()=>repository.resolveUnpairedWarmup!(data.event.eventId,reason),'Unpaired warm-up resolved without points.')}>Resolve unpaired warm-up as unplayed</button>}</form></>}{legacyWarmup&&open&&<form className="form" onSubmit={e=>{e.preventDefault();perform(()=>repository.replaceWarmupOpponent!(pair,withdrawn,replacement,reason),'Warm-up replacement recorded.');}}><h4>Replace an unplayed warm-up opponent</h4><label>Pairing<select value={pair} onChange={e=>{setPair(e.target.value);setWithdrawn('');}}><option value="">Choose a pairing</option>{data.matches.filter(m=>m.scoringAct==='WARMUP'&&m.opponentKind!=='AI'&&['READY','CANCELLED'].includes(m.status)).map(m=><option key={m.matchId} value={m.matchId}>{m.participants.map(p=>p.steamName).join(' vs ')}</option>)}</select></label><label>Withdrawn opponent<select value={withdrawn} onChange={e=>setWithdrawn(e.target.value)}><option value="">Choose the withdrawn player</option>{data.matches.find(m=>m.matchId===pair)?.participants.map(p=><option key={p.playerId} value={p.playerId}>{p.steamName}</option>)}</select></label><label>Agreed replacement guest<select value={replacement} onChange={e=>setReplacement(e.target.value)}><option value="">Choose the replacement</option>{warmup?.replacementGuests?.map(p=><option key={p.playerId} value={p.playerId}>{p.steamName}</option>)}</select></label><label>Exception reason<textarea required minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={busy||!pair||!withdrawn||!replacement||reason.trim().length<8||!repository.replaceWarmupOpponent}>Record replacement pairing</button></form>}{data.finalisation.finalisedAt&&<p>Closed <DateLabel value={data.finalisation.finalisedAt}/>. Subsequent corrections remain part of the Event record.</p>}</details>}
  </section>;
}
export function AIWarmupReview({data,gameId,repository,admin,onUpdated}:{data:MatchDetail;gameId:string;repository:LeagueRepository;admin:boolean;onUpdated:()=>void}) {
  const [reason,setReason]=useState(''),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  if(data.match.opponentKind!=='AI')return null;
  const sourceHash=data.games.find(g=>g.gameId===gameId)?.replay?.statisticsId;
  const perform=async(action:()=>Promise<void>)=>{setBusy(true);setError('');try{await action();onUpdated();}catch(e){setError(e instanceof Error?e.message:'Review could not be saved.');}finally{setBusy(false);}};
  return <section className="ai-warmup-review"><h3>AI warm-up · {data.match.aiOpponent?.difficulty}</h3><p>One participation point. No victory bonus, competitive rating or human-opponent records. The Emperor verifies participation and settings against the recording.</p>{error&&<p role="alert">{error}</p>}{admin&&sourceHash&&<form className="form" onSubmit={e=>{e.preventDefault();perform(()=>repository.verifyAIWarmup!(data.match.matchId,sourceHash,reason));}}><label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/>I verified the AI opponent, announced settings and completion before the play deadline.</label><label>Evidence and review reason<textarea required minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={busy||!verified||reason.trim().length<8||!repository.verifyAIWarmup}>Verify participation</button><button type="button" disabled={busy||reason.trim().length<8||!repository.rejectAIWarmup} onClick={()=>perform(()=>repository.rejectAIWarmup!(data.match.matchId,reason))}>Reject participation evidence</button></form>}{data.viewer.isParticipant&&data.match.status==='COMPLETED'&&<form className="form" onSubmit={e=>{e.preventDefault();perform(()=>repository.disputeAIWarmup!(data.match.matchId,reason));}}><label>Correction reason<textarea required minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={busy||reason.trim().length<8||!repository.disputeAIWarmup}>Request correction</button></form>}</section>;
}

export function LateWarmupReview({data,gameId,repository,onUpdated}:{data:MatchDetail;gameId:string;repository:LeagueRepository;onUpdated:()=>void}) {
  const [reason,setReason]=useState(''),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const game=data.games.find(g=>g.gameId===gameId),claims=game?.timingReviewRequests??[],sourceHash=game?.replay?.statisticsId;
  const [original,setOriginal]=useState<File|null>(null);
  const retained=game?.retainedReview;
  if(!claims.length)return null;
  const winnerNames=(outcome:Record<string,unknown>|null)=>{
    const ids=Array.isArray(outcome?.winnerPlayerIds)?outcome.winnerPlayerIds:[outcome?.winnerPlayerId];
    return game!.players.filter(p=>ids.includes(p.playerId)||outcome?.winnerTeam!=null&&p.team===outcome.winnerTeam).map(p=>p.steamName).join(', ')||'No victory claimed';
  };
  const review=async(submissionId:string,timing:boolean,rejected=false,submissionRevision?:string)=>{
    setBusy(true);setError('');
    try{
      if(timing&&!rejected&&!sourceHash&&retained&&original&&submissionRevision){
        const digest=await crypto.subtle.digest('SHA-256',await original.arrayBuffer());
        const sha256=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
        await repository.reviewLateWarmup!(data.match.matchId,gameId,submissionId,undefined,reason,false,true,
          {uploadId:retained.uploadId,sha256,submissionRevision});
      }else await repository.reviewLateWarmup!(data.match.matchId,gameId,submissionId,timing?sourceHash??undefined:undefined,reason,rejected,timing);
      onUpdated();
    }
    catch(e){setError(e instanceof Error?e.message:'Review could not be saved.');}
    finally{setBusy(false);}
  };
  return <section className="ai-warmup-review"><h3>Review reported result</h3>
    {claims.some(claim=>claim.requiresTimingReview!==false)&&<p>Verify late submissions against the recording. The Battle must have finished within its play window.</p>}
    {retained&&!sourceHash&&<label>Choose the same original after reviewing it with the player ({retained.fileName})
      <input type="file" accept=".aoe2record" onChange={event=>{setOriginal(event.target.files?.[0]??null);setVerified(false);}}/>
    </label>}
    {error&&<p role="alert">{error}</p>}
    <label><input type="checkbox" checked={verified} onChange={event=>setVerified(event.target.checked)}/>I verified the participants, reported winner and that the Battle was played within its play window.</label>
    <label>What did you verify?<textarea minLength={8} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    {claims.map(claim=>{
      const timing=claim.requiresTimingReview!==false;
      return <div key={claim.submissionId}><p>{claim.submittedBy.steamName} reported {winnerNames(claim.outcome)}.</p>
        <button disabled={busy||timing&&!sourceHash&&!(retained&&original&&claim.reviewRevision)||!verified||reason.trim().length<8||!repository.reviewLateWarmup}
          onClick={()=>void review(claim.submissionId,timing,false,claim.reviewRevision)}>Accept reviewed result</button>
        {timing&&<button disabled={busy||reason.trim().length<8||!repository.reviewLateWarmup}
          onClick={()=>void review(claim.submissionId,true,true)}>Reject late submission</button>}
      </div>;
    })}
  </section>;
}

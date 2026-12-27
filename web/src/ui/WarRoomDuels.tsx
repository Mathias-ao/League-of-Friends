import {ChevronRight} from 'lucide-react';
import {useRef,useState} from 'react';
import type {LeagueRepository,PlayerRecord} from '../domain/league';
import {Player} from '../domain/league';
import {duelFeeText,duelTurn,duelIsOpen,type DuelsRead,type DuelRow,type DuelTerms} from '../domain/warRoomDuel';
import {useServerRead} from './useServerRead';

const when=(ms:number)=>new Date(ms).toLocaleString();
/** One way of writing a time in the War Room: the day, the hour and the zone it is meant in. */
export const warTime=(ms:number)=>new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',
  year:new Date(ms).getFullYear()===new Date().getFullYear()?undefined:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}).format(new Date(ms));
const zone=()=>new Intl.DateTimeFormat('en-GB',{timeZoneName:'short'}).formatToParts(new Date()).find(part=>part.type==='timeZoneName')?.value??'local time';
const victoryName={CONQUEST:'Conquest',STANDARD:'Standard'};
const asMillis=(local:string)=>{const ms=new Date(local).getTime();return Number.isFinite(ms)?ms:null;};

/** Formal Duels for the viewer (design 12 §§10-13): their own challenges with fee, turn and lifecycle, and a
 * challenge to the Retainer being looked at. Eligibility is the server's alone, decided inside the issuing
 * transaction; a refusal says only that the challenge is not available. */
type DuelRead=ReturnType<typeof useServerRead<DuelsRead>>;
export function WarRoomDuels({repository,viewerId,players,opponentId,sharedRead,contractId,contextual,openMatch,openContract,issuable=true,authorized=()=>true}:{
  repository:LeagueRepository;viewerId:string;players:PlayerRecord[];opponentId?:string|null;
  sharedRead?:DuelRead;contractId?:string;contextual?:boolean;openMatch?:(id:string)=>void;
  /** In the War Room's window: turn to another challenge between the same two. */
  openContract?:(contractId:string)=>void;
  /** False when the viewer's own standing already shows that no Formal Duel is open to them here. The server decides in any case. */
  issuable?:boolean;authorized?:()=>boolean;
}){
  const ownRead=useServerRead(repository.myWarRoomDuels?.bind(repository),!sharedRead);
  const read=sharedRead??ownRead;
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState<string|null>(null);
  const [draft,setTerms]=useState<DuelTerms>({map:'Arabia',civilizations:'Any',victory:'CONQUEST'});
  const [time,setTime]=useState('');
  const [offer,setOffer]=useState<{contractId:string;action:'COUNTER'|'RESCHEDULE';time:string}|null>(null);
  // One request id per intended challenge, so a retry after a lost reply cannot reserve twice.
  const requestId=useRef<string>(crypto.randomUUID());
  const nameOf=(id:string)=>{const found=players.find(player=>player.playerId===id);return found?new Player(found).name:'A Retainer';};
  const run=async(work:()=>Promise<unknown>,failure:string)=>{
    if(busy||!authorized())return;
    setBusy(true);setNote(null);
    try{await work();if(authorized())await read.retry();}
    catch{if(authorized()){setNote(failure);void read.retry();}}
    finally{setBusy(false);}
  };
  const answer=(row:DuelRow,body:Parameters<NonNullable<LeagueRepository['answerWarRoomDuel']>>[2])=>
    run(()=>repository.answerWarRoomDuel!(row.contractId,row.revision,body),'That could not be done. Refresh and try again.');
  const propose=(row:DuelRow)=>{
    if(!offer||offer.contractId!==row.contractId)return;
    const time=asMillis(offer.time);
    if(time===null||time<=Date.now()){setNote('Choose a future time.');return;}
    void answer(row,{action:offer.action,times:[time]}).then(()=>setOffer(null));
  };
  const issue=()=>{
    const start=asMillis(time);
    if(!opponentId||start===null||start<=Date.now()){setNote('Choose a future time.');return;}
    void run(async()=>{
      await repository.issueWarRoomDuel!({opponentPlayerId:opponentId,requestId:requestId.current,times:[start],terms:draft});
      requestId.current=crypto.randomUUID();setTime('');
    },'This challenge is not currently available.');
  };
  const all=read.value?.duels??[];
  const otherParty=(row:DuelRow)=>row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId;
  const rows=all.filter(row=>!contextual||
    (opponentId?otherParty(row)===opponentId:row.contractId===contractId||
      all.some(selected=>selected.contractId===contractId&&otherParty(selected)===otherParty(row))));
  const open=rows.filter(duelIsOpen),past=rows.filter(row=>!duelIsOpen(row));
  const changes=(row:DuelRow,turn:ReturnType<typeof duelTurn>)=><>
          {contextual&&repository.answerWarRoomDuel&&(turn==='ANSWER'||row.status==='ARRANGED')&&
            <button type="button" disabled={busy} onClick={()=>setOffer({contractId:row.contractId,
              action:turn==='ANSWER'?'COUNTER':'RESCHEDULE',time:''})}>
              {turn==='ANSWER'?'Counter with another time':'Propose a new time'}
            </button>}
          {contextual&&offer?.contractId===row.contractId&&<form onSubmit={event=>{event.preventDefault();propose(row);}}>
            <label>New proposed time <input type="datetime-local" value={offer.time}
              onChange={event=>setOffer({...offer,time:event.target.value})}/></label>
            <button type="submit" disabled={busy}>Send proposed time</button>
          </form>}
          {repository.answerWarRoomDuel&&(row.status==='INVITED'||contextual&&row.status==='COUNTERED')&&row.issuerPlayerId===viewerId&&
            <button type="button" disabled={busy} onClick={()=>void answer(row,{action:'WITHDRAW'})}>Withdraw</button>}
          {repository.answerWarRoomDuel&&row.status==='ARRANGED'&&<button type="button" disabled={busy} onClick={()=>void answer(row,{action:'CANCEL'})}>
            {row.cancelBy&&row.cancelBy!==viewerId?'Agree to cancel':contextual?'Request cancellation':'Cancel'}</button>}
  </>;
  if(contextual){
    const chosen=rows.find(row=>row.contractId===contractId),others=[...open,...past].filter(row=>row!==chosen);
    const terms=(row:DuelRow)=>`1v1 · ${row.terms.map} · ${row.terms.civilizations} · ${victoryName[row.terms.victory]}`;
    return <section className="war-room-duels" aria-label="Formal Duel">
      {read.error?<p role="alert">Duels are unavailable. <button type="button" onClick={()=>void read.retry()}>Retry</button></p>
        :!read.value?<p role="status">Reading…</p>:<>
        {note&&<p role="alert">{note}</p>}
        {opponentId&&!issuable&&<p className="ico-none">No new challenge is open between you now.</p>}
        {opponentId&&opponentId!==viewerId&&issuable&&<form onSubmit={event=>{event.preventDefault();issue();}} aria-label={`Challenge ${nameOf(opponentId)}`}>
          <label>Map<input value={draft.map} onChange={event=>setTerms({...draft,map:event.target.value})}/></label>
          <label>Civilizations<input value={draft.civilizations} onChange={event=>setTerms({...draft,civilizations:event.target.value})}/></label>
          <label>Victory<select value={draft.victory} onChange={event=>setTerms({...draft,victory:event.target.value as DuelTerms['victory']})}>
            <option value="CONQUEST">Conquest</option><option value="STANDARD">Standard</option></select></label>
          <label>{`Time (${zone()})`}<input type="datetime-local" value={time} onChange={event=>setTime(event.target.value)}/></label>
          <footer><p><strong>{read.value.fee} Gold</strong><span>{read.value.availableGold<read.value.fee?'You have only ':'of your '}{read.value.availableGold}</span></p>
            <button type="submit" className="primary ico-primary" disabled={busy||!repository.issueWarRoomDuel||read.value.availableGold<read.value.fee}>Throw the Gauntlet</button></footer>
          <small>{nameOf(opponentId)} plays for free and must accept the terms and the time. Your Gold is reserved now and spent when play begins.</small>
        </form>}
        {contractId&&!chosen&&<p>This correspondence is unavailable.</p>}
        {chosen&&(()=>{
          const row=chosen,turn=duelTurn(row,viewerId),other=nameOf(otherParty(row)),invitation=turn==='ANSWER';
          const moving=row.status==='ARRANGED'&&row.rescheduleBy;
          return <div className={invitation?'ico-invitation-paper':'ico-contract'}>
            <h3>{invitation?`${other} challenges you`:row.agreedAtMs&&duelIsOpen(row)?warTime(row.agreedAtMs):turn==='WAIT'?`Waiting for ${other}`:row.status.charAt(0)+row.status.slice(1).toLowerCase().replaceAll('_',' ')}</h3>
            <p>{duelFeeText(row)} · {terms(row)}</p>
            {row.completeByMs&&<p>To be played by {warTime(row.completeByMs)}</p>}
            {row.feeReview==='SHORTFALL'&&<p role="status">The fee is held for review; your play stands.</p>}
            {moving&&<p>{row.rescheduleBy===viewerId?`Waiting for ${other} to accept a new time.`:'A new time has been proposed.'}</p>}
            {row.outcome?.winningPlayerIds[0]&&<p>Won by {nameOf(row.outcome.winningPlayerIds[0])}</p>}
            <div className="ico-actions">
              {(invitation||moving&&row.rescheduleBy!==viewerId)&&repository.answerWarRoomDuel&&row.offeredTimes.map(offered=><button type="button" className="ico-primary" key={offered} disabled={busy}
                onClick={()=>void answer(row,{action:'ACCEPT',time:offered})}>Accept {warTime(offered)}</button>)}
              {row.matchId&&openMatch&&<button type="button" className="ico-primary" onClick={()=>openMatch(row.matchId!)}>View Battle</button>}
              {changes(row,turn)}
              {invitation&&repository.answerWarRoomDuel&&<button type="button" disabled={busy} onClick={()=>void answer(row,{action:'DECLINE'})}>Decline</button>}
            </div>
            {row.status==='ARRANGED'&&!row.independentReviewer&&<small role="status">No independent reviewer is available if this is disputed.</small>}
          </div>;})()}
        {others.length>0&&<section className="ico-between" aria-label="Other challenges between you"><header className="profile-rule"><h3>Between you</h3></header><ul>{others.map(row=>{
          const at=row.agreedAtMs??row.offeredTimes[0],turn=duelTurn(row,viewerId),won=row.outcome?.winningPlayerIds[0];
          const state=turn==='ANSWER'?'Awaits your reply':turn==='WAIT'?'Awaits their reply':won?won===viewerId?'Victory':'Defeat':row.status.charAt(0)+row.status.slice(1).toLowerCase().replaceAll('_',' ');
          const open=duelIsOpen(row)?openContract&&(()=>openContract(row.contractId)):row.matchId&&openMatch?()=>openMatch(row.matchId!):undefined;
          const words=<><time>{at?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short'}).format(at):''}</time><strong>{row.terms.map}</strong><em>{state}</em></>;
          return <li key={row.contractId}>{open?<button type="button" onClick={open}>{words}<ChevronRight size={16} aria-hidden="true"/></button>:<span>{words}</span>}</li>;})}</ul></section>}
      </>}
    </section>;
  }
  return <section className="war-room-duels" aria-label="Formal Duels">
    <h3>Formal Duels</h3>
    {read.error?<p role="alert">Duels are unavailable. <button type="button" onClick={()=>void read.retry()}>Retry</button></p>
      :!read.value?<p role="status">Reading…</p>:<>
      {note&&<p role="alert">{note}</p>}
      {opponentId&&opponentId!==viewerId&&<form onSubmit={event=>{event.preventDefault();issue();}} aria-label={`Challenge ${nameOf(opponentId)}`}>
        <p>Challenge {nameOf(opponentId)} in a 1v1 Formal Duel. {read.value.fee} Gold is reserved when issued and spent when play begins.</p>
        <label>Map <input value={draft.map} onChange={event=>setTerms({...draft,map:event.target.value})}/></label>
        <label>Civilizations <input value={draft.civilizations} onChange={event=>setTerms({...draft,civilizations:event.target.value})}/></label>
        <label>Victory <select value={draft.victory} onChange={event=>setTerms({...draft,victory:event.target.value as DuelTerms['victory']})}>
          <option value="CONQUEST">Conquest</option><option value="STANDARD">Standard</option></select></label>
        <label>Proposed time <input type="datetime-local" value={time} onChange={event=>setTime(event.target.value)}/></label>
        <button type="submit" className="primary" disabled={busy||!repository.issueWarRoomDuel||read.value.availableGold<read.value.fee}>Issue challenge</button>
        {read.value.availableGold<read.value.fee&&<small role="status">You have {read.value.availableGold} Gold available.</small>}
      </form>}
      {!rows.length&&<p>No challenges yet.</p>}
      <ul aria-label="Your challenges">{open.map(row=>{
        const turn=duelTurn(row,viewerId),other=nameOf(row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId);
        return <li key={row.contractId}>
          <strong>{other}</strong> · {row.status.replace('_',' ').toLowerCase()} · {duelFeeText(row)}
          {row.matchId&&openMatch&&<button type="button" onClick={()=>openMatch(row.matchId!)}>View Battle</button>}
          {row.agreedAtMs&&<> · {when(row.agreedAtMs)}</>}
          {row.completeByMs&&<> · to be played by {when(row.completeByMs)}</>}
          {row.feeReview==='SHORTFALL'&&<p role="status">The fee is held for review; your play stands.</p>}
          {turn==='WAIT'&&<p>Waiting for {other}.</p>}
          {turn==='ANSWER'&&
            repository.answerWarRoomDuel&&<span className="ico-actions">
            {row.offeredTimes.map(offered=><button type="button" key={offered} disabled={busy}
              onClick={()=>void answer(row,{action:'ACCEPT',time:offered})}>Accept {when(offered)}</button>)}
            {turn==='ANSWER'&&<button type="button" disabled={busy} onClick={()=>void answer(row,{action:'DECLINE'})}>Decline</button>}</span>}
          {changes(row,turn)}
          {row.status==='ARRANGED'&&!row.independentReviewer&&<small role="status"> No independent reviewer is available if this is disputed.</small>}
        </li>;})}</ul>
      {past.length>0&&<ul aria-label="Past challenges">{past.map(row=><li key={row.contractId}>
        {nameOf(row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId)} · {row.status.toLowerCase()} · {duelFeeText(row)}
        {row.outcome?.winningPlayerIds[0]&&<> · won by {nameOf(row.outcome.winningPlayerIds[0])}</>}
        {row.matchId&&openMatch&&<button type="button" onClick={()=>openMatch(row.matchId!)}>View Battle</button>}</li>)}</ul>}
    </>}
  </section>;
}

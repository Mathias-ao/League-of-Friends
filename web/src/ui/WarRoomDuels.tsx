import {useRef,useState} from 'react';
import type {LeagueRepository,PlayerRecord} from '../domain/league';
import {Player} from '../domain/league';
import {duelFeeText,duelTurn,duelIsOpen,type DuelsRead,type DuelRow,type DuelTerms} from '../domain/warRoomDuel';
import {useServerRead} from './useServerRead';

const when=(ms:number)=>new Date(ms).toLocaleString();
const asMillis=(local:string)=>{const ms=new Date(local).getTime();return Number.isFinite(ms)?ms:null;};

/** Formal Duels for the viewer (design 12 §§10-13): their own challenges with fee, turn and lifecycle, and a
 * challenge to the Retainer being looked at. Eligibility is the server's alone, decided inside the issuing
 * transaction; a refusal says only that the challenge is not available. */
type DuelRead=ReturnType<typeof useServerRead<DuelsRead>>;
export function WarRoomDuels({repository,viewerId,players,opponentId,sharedRead,contractId,contextual,openMatch,authorized=()=>true}:{
  repository:LeagueRepository;viewerId:string;players:PlayerRecord[];opponentId?:string|null;
  sharedRead?:DuelRead;contractId?:string;contextual?:boolean;openMatch?:(id:string)=>void;authorized?:()=>boolean;
}){
  const ownRead=useServerRead(repository.myWarRoomDuels?.bind(repository),!sharedRead);
  const read=sharedRead??ownRead;
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState<string|null>(null);
  const [terms,setTerms]=useState<DuelTerms>({map:'Arabia',civilizations:'Any',victory:'CONQUEST'});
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
      await repository.issueWarRoomDuel!({opponentPlayerId:opponentId,requestId:requestId.current,times:[start],terms});
      requestId.current=crypto.randomUUID();setTime('');
    },'This challenge is not currently available.');
  };
  const all=read.value?.duels??[];
  const otherParty=(row:DuelRow)=>row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId;
  const rows=all.filter(row=>!contextual||
    (opponentId?otherParty(row)===opponentId:row.contractId===contractId||
      all.some(selected=>selected.contractId===contractId&&otherParty(selected)===otherParty(row))));
  const open=rows.filter(duelIsOpen),past=rows.filter(row=>!duelIsOpen(row));
  return <section className="war-room-duels" aria-label="Formal Duels">
    {!contextual&&<h3>Formal Duels</h3>}
    {read.error?<p role="alert">Duels are unavailable. <button type="button" onClick={()=>void read.retry()}>Retry</button></p>
      :!read.value?<p role="status">Reading…</p>:<>
      {note&&<p role="alert">{note}</p>}
      {opponentId&&opponentId!==viewerId&&<form onSubmit={event=>{event.preventDefault();issue();}} aria-label={`Challenge ${nameOf(opponentId)}`}>
        <p>Challenge {nameOf(opponentId)} in a 1v1 Formal Duel. {read.value.fee} Gold is reserved when issued and spent when play begins.</p>
        {contextual&&<p>The other Retainer must accept the terms and a proposed time. Current eligibility is checked when you issue the challenge.</p>}
        <label>Map <input value={terms.map} onChange={event=>setTerms({...terms,map:event.target.value})}/></label>
        <label>Civilizations <input value={terms.civilizations} onChange={event=>setTerms({...terms,civilizations:event.target.value})}/></label>
        <label>Victory <select value={terms.victory} onChange={event=>setTerms({...terms,victory:event.target.value as DuelTerms['victory']})}>
          <option value="CONQUEST">Conquest</option><option value="STANDARD">Standard</option></select></label>
        <label>Proposed time <input type="datetime-local" value={time} onChange={event=>setTime(event.target.value)}/></label>
        <button type="submit" className={contextual?'primary ico-primary':'primary'} disabled={busy||!repository.issueWarRoomDuel||read.value.availableGold<read.value.fee}>{contextual?'Throw the Gauntlet':'Issue challenge'}</button>
        {read.value.availableGold<read.value.fee&&<small role="status">You have {read.value.availableGold} Gold available.</small>}
      </form>}
      {contextual&&<h3>{contractId?'Invitation and history':'Challenge history'}</h3>}
      {!rows.length&&<p>{contractId?'This correspondence is unavailable.':'No challenges yet.'}</p>}
      <ul aria-label="Your challenges">{[...open].sort((a,b)=>Number(b.contractId===contractId)-Number(a.contractId===contractId)).map(row=>{
        const turn=duelTurn(row,viewerId),other=nameOf(row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId);
        const invitation=contextual&&row.contractId===contractId&&turn==='ANSWER';
        return <li key={row.contractId} className={invitation?'ico-invitation-paper':undefined}>
          {invitation&&<h3>Challenge invitation</h3>}
          <strong>{other}</strong> · {row.status.replace('_',' ').toLowerCase()} · {duelFeeText(row)}
          {contextual&&<p>1v1 · {row.terms.map} · {row.terms.civilizations} · {row.terms.victory==='CONQUEST'?'Conquest':'Standard'}</p>}
          {row.matchId&&openMatch&&<button type="button" onClick={()=>openMatch(row.matchId!)}>View Battle</button>}
          {row.agreedAtMs&&<> · {when(row.agreedAtMs)}</>}
          {row.completeByMs&&<> · to be played by {when(row.completeByMs)}</>}
          {row.feeReview==='SHORTFALL'&&<p role="status">The fee is held for review; your play stands.</p>}
          {turn==='WAIT'&&<p>Waiting for {other}.</p>}
          {contextual&&row.rescheduleBy&&<p>{row.rescheduleBy===viewerId?'Waiting for the other Retainer to accept a new date.':'A new date has been proposed.'}</p>}
          {(turn==='ANSWER'||contextual&&row.status==='ARRANGED'&&row.rescheduleBy&&row.rescheduleBy!==viewerId)&&
            repository.answerWarRoomDuel&&<span className="ico-actions">
            {row.offeredTimes.map(offered=><button type="button" key={offered} disabled={busy}
              onClick={()=>void answer(row,{action:'ACCEPT',time:offered})}>Accept {when(offered)}</button>)}
            {turn==='ANSWER'&&<button type="button" disabled={busy} onClick={()=>void answer(row,{action:'DECLINE'})}>Decline</button>}</span>}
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
          {row.status==='ARRANGED'&&!row.independentReviewer&&<small role="status"> No independent reviewer is available if this is disputed.</small>}
        </li>;})}</ul>
      {past.length>0&&<ul aria-label="Past challenges">{past.map(row=><li key={row.contractId}>
        {nameOf(row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId)} · {row.status.toLowerCase()} · {duelFeeText(row)}
        {row.outcome?.winningPlayerIds[0]&&<> · won by {nameOf(row.outcome.winningPlayerIds[0])}</>}
        {row.matchId&&openMatch&&<button type="button" onClick={()=>openMatch(row.matchId!)}>View Battle</button>}</li>)}</ul>}
    </>}
  </section>;
}

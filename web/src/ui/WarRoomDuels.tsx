import {useRef,useState} from 'react';
import type {LeagueRepository,PlayerRecord} from '../domain/league';
import {Player} from '../domain/league';
import {duelFeeText,duelTurn,duelIsOpen,type DuelRow,type DuelTerms} from '../domain/warRoomDuel';
import {useServerRead} from './useServerRead';

const when=(ms:number)=>new Date(ms).toLocaleString();
const asMillis=(local:string)=>{const ms=new Date(local).getTime();return Number.isFinite(ms)?ms:null;};

/** Formal Duels for the viewer (design 12 §§10-13): their own challenges with fee, turn and lifecycle, and a
 * challenge to the Retainer being looked at. Eligibility is the server's alone, decided inside the issuing
 * transaction; a refusal says only that the challenge is not available. */
export function WarRoomDuels({repository,viewerId,players,opponentId}:{
  repository:LeagueRepository;viewerId:string;players:PlayerRecord[];opponentId?:string|null}){
  const read=useServerRead(repository.myWarRoomDuels?.bind(repository));
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState<string|null>(null);
  const [terms,setTerms]=useState<DuelTerms>({map:'Arabia',civilizations:'Any',victory:'CONQUEST'});
  const [time,setTime]=useState('');
  // One request id per intended challenge, so a retry after a lost reply cannot reserve twice.
  const requestId=useRef<string>(crypto.randomUUID());
  const nameOf=(id:string)=>{const found=players.find(player=>player.playerId===id);return found?new Player(found).name:'A Retainer';};
  const run=async(work:()=>Promise<unknown>,failure:string)=>{
    setBusy(true);setNote(null);
    try{await work();await read.retry();}
    catch{setNote(failure);}
    finally{setBusy(false);}
  };
  const answer=(row:DuelRow,body:Parameters<NonNullable<LeagueRepository['answerWarRoomDuel']>>[2])=>
    run(()=>repository.answerWarRoomDuel!(row.contractId,row.revision,body),'That could not be done. Refresh and try again.');
  const issue=()=>{
    const start=asMillis(time);
    if(!opponentId||start===null||start<=Date.now()){setNote('Choose a future time.');return;}
    void run(async()=>{
      await repository.issueWarRoomDuel!({opponentPlayerId:opponentId,requestId:requestId.current,times:[start],terms});
      requestId.current=crypto.randomUUID();setTime('');
    },'This challenge is not currently available.');
  };
  const rows=read.value?.duels??[];
  const open=rows.filter(duelIsOpen),past=rows.filter(row=>!duelIsOpen(row));
  return <section className="war-room-duels" aria-label="Formal Duels">
    <h3>Formal Duels</h3>
    {read.error?<p role="alert">Duels are unavailable. <button type="button" onClick={()=>void read.retry()}>Retry</button></p>
      :!read.value?<p role="status">Reading…</p>:<>
      {note&&<p role="alert">{note}</p>}
      {opponentId&&opponentId!==viewerId&&<form onSubmit={event=>{event.preventDefault();issue();}} aria-label={`Challenge ${nameOf(opponentId)}`}>
        <p>Challenge {nameOf(opponentId)}: {read.value.fee} Gold is reserved now and spent only when play truly begins.</p>
        <label>Map <input value={terms.map} onChange={event=>setTerms({...terms,map:event.target.value})}/></label>
        <label>Civilizations <input value={terms.civilizations} onChange={event=>setTerms({...terms,civilizations:event.target.value})}/></label>
        <label>Victory <select value={terms.victory} onChange={event=>setTerms({...terms,victory:event.target.value as DuelTerms['victory']})}>
          <option value="CONQUEST">Conquest</option><option value="STANDARD">Standard</option></select></label>
        <label>Proposed time <input type="datetime-local" value={time} onChange={event=>setTime(event.target.value)}/></label>
        <button type="submit" className="primary" disabled={busy||read.value.availableGold<read.value.fee}>Issue challenge</button>
        {read.value.availableGold<read.value.fee&&<small role="status">You have {read.value.availableGold} Gold available.</small>}
      </form>}
      {!rows.length&&<p>No challenges yet.</p>}
      <ul aria-label="Your challenges">{open.map(row=>{
        const turn=duelTurn(row,viewerId),other=nameOf(row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId);
        return <li key={row.contractId}>
          <strong>{other}</strong> · {row.status.replace('_',' ').toLowerCase()} · {duelFeeText(row)}
          {row.agreedAtMs&&<> · {when(row.agreedAtMs)}</>}
          {row.completeByMs&&<> · to be played by {when(row.completeByMs)}</>}
          {row.feeReview==='SHORTFALL'&&<p role="status">The fee is held for review; your play stands.</p>}
          {turn==='WAIT'&&<p>Waiting for {other}.</p>}
          {turn==='ANSWER'&&<span>
            {row.offeredTimes.map(offered=><button type="button" key={offered} disabled={busy}
              onClick={()=>void answer(row,{action:'ACCEPT',time:offered})}>Accept {when(offered)}</button>)}
            <button type="button" disabled={busy} onClick={()=>void answer(row,{action:'DECLINE'})}>Decline</button></span>}
          {row.status==='INVITED'&&row.issuerPlayerId===viewerId&&
            <button type="button" disabled={busy} onClick={()=>void answer(row,{action:'WITHDRAW'})}>Withdraw</button>}
          {row.status==='ARRANGED'&&<button type="button" disabled={busy} onClick={()=>void answer(row,{action:'CANCEL'})}>
            {row.cancelBy&&row.cancelBy!==viewerId?'Agree to cancel':'Cancel'}</button>}
          {row.status==='ARRANGED'&&!row.independentReviewer&&<small role="status"> No independent reviewer is available if this is disputed.</small>}
        </li>;})}</ul>
      {past.length>0&&<ul aria-label="Past challenges">{past.map(row=><li key={row.contractId}>
        {nameOf(row.issuerPlayerId===viewerId?row.opponentPlayerId:row.issuerPlayerId)} · {row.status.toLowerCase()} · {duelFeeText(row)}
        {row.outcome?.winningPlayerIds[0]&&<> · won by {nameOf(row.outcome.winningPlayerIds[0])}</>}</li>)}</ul>}
    </>}
  </section>;
}

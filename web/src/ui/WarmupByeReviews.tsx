import {useState} from 'react';
import type {LeagueRepository,WarmupByeReview} from '../domain/league';

export function WarmupByeReviews({eventId,repository,playerName,onUpdated}:{
  eventId:string;repository:LeagueRepository;playerName:(id:string)=>string;onUpdated:()=>void;
}) {
  const [reviews,setReviews]=useState<WarmupByeReview[]|null>(null),[selection,setSelection]=useState<WarmupByeReview|null>(null);
  const [reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const perform=async(action:()=>Promise<void>)=>{
    setBusy(true);setError('');
    try {await action();}
    catch(failure){setError(failure instanceof Error?failure.message:'The Bye review could not be saved.');}
    finally{setBusy(false);}
  };
  const read=async()=>setReviews((await repository.warmupByeReviews!(eventId)).reviews);
  return <details className="admin-section"><summary>Warmup Bye review</summary>
    <button type="button" disabled={busy} onClick={()=>void perform(read)}>Check eligible attempts</button>
    {reviews?.length===0&&<p>No Bye reviews are available.</p>}
    {reviews?.map(row=><button type="button" key={row.playerId} disabled={busy} onClick={()=>setSelection(row)}>
      {playerName(row.playerId)} · {row.confirmed?'Confirmed Bye':'Review lost opportunity'}</button>)}
    {selection&&<form onSubmit={event=>{event.preventDefault();void perform(async()=>{
      await repository.reviewWarmupBye!(eventId,selection,selection.confirmed?'WITHDRAW':'CONFIRM',reason);
      setSelection(null);setReason('');await read();onUpdated();
    });}}>
      <label>{selection.confirmed?'Why is this Bye being withdrawn?':'Why could this willing Retainer not get a replacement Warmup?'}
        <textarea required minLength={8} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)}/>
      </label>
      <button type="submit" disabled={busy||reason.trim().length<8}>{selection.confirmed?'Withdraw Bye':'Confirm eligible Bye'}</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
  </details>;
}

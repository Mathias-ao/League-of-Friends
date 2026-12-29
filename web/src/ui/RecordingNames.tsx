import {useEffect,useRef,useState} from 'react';
import type {LeagueRepository} from '../domain/league';
import {nameProblems,plain,type RecordingNames as Names} from '../domain/recordingNames';
import {DateLabel} from './Primitives';

const failed=(reason:unknown)=>reason instanceof Error?reason.message:'The names could not be read.';
/** A confirmed name in the spelling of the recording, if the recording has it: one name never stands twice in the list. */
const inRecording=(value:Names,name:string|null)=>name===null?null:value.recording?.names.find(row=>plain(row.recordingName)===plain(name))?.recordingName??name;
/** Who is who in one recording: what is confirmed, what the recording says, and one confirmation that is about names alone. */
export function RecordingNames({matchId,gameId,repository,onUpdated}:{matchId:string;gameId:string;repository:LeagueRepository;onUpdated:()=>void}){
  const [open,setOpen]=useState(false),[read,setRead]=useState<Names|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [names,setNames]=useState<Record<string,string>>({}),[reason,setReason]=useState(''),[confirming,setConfirming]=useState(false),[busy,setBusy]=useState(false);
  const turn=useRef(0);
  const load=async()=>{
    const own=++turn.current;setRead(null);setError('');setConfirming(false);
    try{
      const value=await repository.recordingNames!(matchId,gameId);if(own!==turn.current)return;
      setRead(value);
      // What is confirmed, or what the recording itself already recognised. A name seen elsewhere is never filled in.
      setNames(Object.fromEntries(value.starters.map(player=>[player.playerId,inRecording(value,player.confirmedName)??value.recording?.names.find(row=>row.playerId===player.playerId)?.recordingName??''])));
    }catch(cause){if(own===turn.current)setError(failed(cause));}
  };
  useEffect(()=>{setNotice('');if(open)void load();return()=>{turn.current++;};},[open,matchId,gameId,repository]);
  if(!repository.recordingNames||!repository.bindReplayParticipants)return null;
  const problems=read?nameProblems(read.starters,names):{},ready=!!read&&!Object.keys(problems).length&&reason.trim().length>=8;
  const changed=!!read&&read.starters.some(player=>(player.confirmedName??'')!==(names[player.playerId]??'').trim());
  const save=async()=>{
    if(!read||busy)return;setBusy(true);setError('');
    try{
      const answer=await repository.bindReplayParticipants!(matchId,gameId,read.starters.map(player=>({playerId:player.playerId,sourceName:names[player.playerId].trim()})),reason.trim(),read.revision);
      setReason('');await load();
      setNotice(answer&&answer.readingAgain?'Names saved. The recording is being read again.':'Names saved. Ask the player to upload the same original recording again.');
      onUpdated();
    }catch(cause){
      const stale=String((cause as {code?:unknown})?.code??'').endsWith('aborted');
      if(stale)await load();else setConfirming(false);
      setError(stale?'The names were changed meanwhile. Look at them again.':failed(cause));
    }finally{setBusy(false);}
  };
  return <details className="recording-names" onToggle={event=>setOpen(event.currentTarget.open)}><summary>Recording names</summary>
    {open&&!read&&!error&&<p role="status">Reading the names…</p>}
    {error&&<p className="admin-error" role="alert">{error} {!read&&<button type="button" onClick={()=>void load()}>Try again</button>}</p>}
    {notice&&<p className="admin-success" role="status">{notice}</p>}
    {read&&(confirming?<section className="admin-confirmation" aria-label="Confirm the recording names"><h4>Confirm the names in this recording</h4>
        <dl>{read.starters.map(player=><div key={player.playerId}><dt>{player.name}</dt><dd>{player.confirmedName&&player.confirmedName!==names[player.playerId].trim()?`${player.confirmedName} → `:''}{names[player.playerId].trim()}</dd></div>)}</dl>
        <p>For this Game only. Nobody is recognised by it elsewhere, and no player’s name changes.</p><p>Reason: {reason.trim()}</p>
        <div className="admin-actions"><button type="button" disabled={busy} onClick={()=>setConfirming(false)}>Back</button><button type="button" className="primary" disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save these names'}</button></div></section>:<>
      <p>{read.review?<>Confirmed by {read.review.reviewedBy.name}{read.review.reviewedAt&&<>, <DateLabel value={read.review.reviewedAt}/></>}. {read.review.reason}</>:read.starters.some(player=>player.confirmedName)?'Names are confirmed for this Game.':'No names are confirmed for this Game yet.'}
        {read.recording?.fileName&&<> Recording: {read.recording.fileName}.</>}</p>
      <table className="recording-name-table"><thead><tr><th scope="col">AoF player</th><th scope="col">Confirmed</th><th scope="col">Recording name</th></tr></thead><tbody>{read.starters.map(player=>{
        const hints=[...new Map([...player.seen].reverse().map(row=>[plain(row.name),row])).values()].slice(0,3),label=`Recording name of ${player.name}`,value=names[player.playerId]??'',set=(next:string)=>setNames({...names,[player.playerId]:next});
        const offered=read.recording?.names.map(row=>row.recordingName)??[];
        return <tr key={player.playerId}><th scope="row">{player.name}</th><td>{player.confirmedName??'None'}</td><td>
          {!read.editable?value||'—':offered.length?<select aria-label={label} value={value} onChange={event=>set(event.target.value)}><option value="">Choose a name</option>{[...new Set([...offered,...(value&&!offered.some(name=>plain(name)===plain(value))?[value]:[])])].map(name=><option key={name}>{name}</option>)}</select>
            :<input aria-label={label} maxLength={100} value={value} placeholder="Exactly as in the recording" onChange={event=>set(event.target.value)}/>}
          {hints.length>0&&<small>Seen in other Games: {hints.map(row=>row.name+(row.confirmedByHand?' (confirmed by hand)':'')).join(', ')}</small>}
          {read.editable&&value&&problems[player.playerId]&&<small className="admin-error" role="alert">{problems[player.playerId]}</small>}</td></tr>;
      })}</tbody></table>
      {read.editable?<><label>Reason<textarea maxLength={1000} minLength={8} value={reason} onChange={event=>setReason(event.target.value)}/></label>
        <button type="button" disabled={!ready||!changed} onClick={()=>{setNotice('');setError('');setConfirming(true);}}>Review the names</button></>:<p>The result is official, so the names stay as they are.</p>}</>)}
  </details>;
}

import {useState} from 'react';
import type {LeagueRepository} from '../domain/league';
import {blockerText,confirmableEvents,type OpeningReadiness} from '../domain/grandOpeningAdmin';

const MIN_EVENTS=2;

/** The reigning Emperor's readiness and opening (design 12 §3). Reading every Retainer's history is slow, so
 * nothing runs until asked; the opening is sent only against the exact readiness shown, with the counted
 * Events the Emperor confirms as genuine. Nothing here opens by itself. */
export function GrandOpeningAdmin({repository}:{repository:Pick<LeagueRepository,'adminGrandOpeningReadiness'|'adminOpenWarRoom'>}){
  const [readiness,setReadiness]=useState<OpeningReadiness|null>(null);
  const [chosen,setChosen]=useState<string[]>([]);
  const [busy,setBusy]=useState<'reading'|'opening'|null>(null);
  const [message,setMessage]=useState<string|null>(null);
  const [opened,setOpened]=useState(false);
  const check=async()=>{
    if(!repository.adminGrandOpeningReadiness)return;
    setBusy('reading');setMessage(null);setChosen([]);
    try{setReadiness(await repository.adminGrandOpeningReadiness());}
    catch{setReadiness(null);setMessage('Readiness could not be read. Try again.');}
    finally{setBusy(null);}
  };
  const open=async()=>{
    if(!readiness||!repository.adminOpenWarRoom)return;
    setBusy('opening');setMessage(null);
    try{await repository.adminOpenWarRoom(readiness.revision,chosen);setOpened(true);}
    catch(error){
      const code=(error as {code?:string}).code??'';
      setMessage(code.endsWith('aborted')?'Readiness changed since you read it. Check it again.'
        :'The War Room could not be opened. Check readiness again.');
    }finally{setBusy(null);}
  };
  const events=readiness?confirmableEvents(readiness):[];
  const ready=!!readiness&&!readiness.open&&readiness.blockers.length===0&&chosen.length>=MIN_EVENTS;
  return <section className="grand-opening-admin" aria-label="Grand Opening readiness">
    <h3>The Grand Opening</h3>
    {opened||readiness?.open?<p role="status">The War Room is open.</p>:<>
      <button type="button" disabled={busy!==null} onClick={()=>void check()}>
        {busy==='reading'?'Reading every Retainer…':readiness?'Check again':'Check readiness'}</button>
      {message&&<p role="alert">{message}</p>}
      {readiness&&<>
        {readiness.blockers.length>0&&<ul aria-label="Not yet ready">
          {readiness.blockers.map(blocker=><li key={blocker}>{blockerText[blocker]}</li>)}</ul>}
        <p>{readiness.coverage.settledEvents} settled Events · {readiness.coverage.qualifiedGames} qualified Games ·
          {' '}{readiness.coverage.unreadableRetainers} histories unreadable</p>
        <fieldset><legend>Confirm the genuine Events (at least {MIN_EVENTS}; leave out any test Event)</legend>
          {readiness.eventCoverage.map(row=><label key={row.eventId}>
            <input type="checkbox" disabled={row.qualifiedGames===0} checked={chosen.includes(row.eventId)}
              onChange={event=>setChosen(event.target.checked?[...chosen,row.eventId]:chosen.filter(id=>id!==row.eventId))}/>
            {' '}{row.eventId} · {row.qualifiedGames} qualified Game{row.qualifiedGames===1?'':'s'}
            {row.qualifiedGames===0?' (no qualified coverage)':''}</label>)}
          {events.length<MIN_EVENTS&&<p role="status">Fewer than {MIN_EVENTS} counted Events have qualified coverage.</p>}
        </fieldset>
        <button type="button" className="primary" disabled={!ready||busy!==null} onClick={()=>void open()}>
          {busy==='opening'?'Opening…':'Open the War Room'}</button>
      </>}
    </>}
  </section>;
}

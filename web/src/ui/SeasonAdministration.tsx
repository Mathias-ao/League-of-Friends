import {useCallback,useEffect,useRef,useState} from 'react';
import type {ViewProps} from './App';
import {DateLabel} from './Primitives';
import {formatLeaguePoints} from '../domain/seasonPoints';
import {goldPolicyValues,seasonCreation,type SeasonClosing,type SeasonAdministrationData,type SeasonCreationInput,type SeasonSetupRecord} from '../domain/seasonAdministration';
import '../admin-release.css';
import '../season-archive.css';

type Props=Pick<ViewProps,'snapshot'|'repository'|'preview'|'busy'|'act'>&{authUid:string|null|undefined};
export function SeasonAdministration({snapshot,repository,preview,busy,act,authUid}:Props){
  const [setup,setSetup]=useState<SeasonAdministrationData|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [name,setName]=useState(''),[starts,setStarts]=useState(''),[ends,setEnds]=useState(''),[mains,setMains]=useState('9');
  const [closing,setClosing]=useState<SeasonClosing|null>(null),[reopening,setReopening]=useState<SeasonSetupRecord|null>(null),[reason,setReason]=useState('');
  const [creation,setCreation]=useState<SeasonCreationInput|null>(null),[activation,setActivation]=useState<SeasonSetupRecord|null>(null);
  const generation=useRef(0),request=useRef<{key:string;id:string}|null>(null),activationRequests=useRef(new Map<string,string>()),working=useRef(false);
  const allowed=!preview&&snapshot.membership==='ACTIVE'&&snapshot.viewer?.role==='ADMIN'&&!!authUid&&repository.currentAuthUid?.()===authUid;
  const identity=JSON.stringify([authUid,snapshot.viewer?.playerId,allowed]),currentIdentity=useRef(identity);currentIdentity.current=identity;
  const load=useCallback(async()=>{
    const id=++generation.current;
    if(!allowed){setSetup(null);return;}
    setLoading(true);setError('');
    try{
      if(!repository.seasonSetup)throw Error('Season administration is not available in this release.');
      const value=await repository.seasonSetup();
      if(id===generation.current&&identity===currentIdentity.current&&repository.currentAuthUid?.()===authUid)setSetup(value);
    }catch(e){if(id===generation.current&&identity===currentIdentity.current){setSetup(null);setError(e instanceof Error?e.message:'Season setup could not be read. Retry.');}}
    finally{if(id===generation.current&&identity===currentIdentity.current)setLoading(false);}
  },[allowed,repository,identity,authUid]);
  useEffect(()=>{setCreation(null);setActivation(null);setClosing(null);setReopening(null);setNotice('');request.current=null;activationRequests.current.clear();void load();return()=>{generation.current++;};},[load]);
  // The next step opens below the form. Without this it would open out of sight.
  const workspace=useRef<HTMLElement>(null);
  useEffect(()=>{workspace.current?.querySelector('.admin-confirmation')?.scrollIntoView?.({block:'start'});},[closing,reopening,creation,activation]);
  if(!allowed)return null;
  const disabled=busy||loading;
  const perform=async(action:()=>Promise<void>,message:string)=>{
    if(working.current||repository.currentAuthUid?.()!==authUid)return false;
    working.current=true;setError('');let failure:unknown;
    try{
      const saved=await act(async()=>{try{await action();}catch(e){failure=e;throw e;}},message);
      if(identity!==currentIdentity.current||repository.currentAuthUid?.()!==authUid)return false;
      if(saved){setNotice(message);await load();}else setError(failure instanceof Error?failure.message:'The operation was not confirmed. Refresh the Season ledger before retrying.');
      return saved;
    }finally{working.current=false;}
  };
  const prepare=(event:React.FormEvent)=>{
    event.preventDefault();setError('');setNotice('');
    try{
      const key=JSON.stringify([name.trim(),starts,ends,mains]);
      if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
      const value=seasonCreation(name,starts,ends,request.current!.id,Number(mains));
      setCreation(value);
    }catch(e){setError(e instanceof Error?e.message:'Review the Season details.');}
  };
  const retryIdentity=(key:string)=>{const known=activationRequests.current.get(key)??crypto.randomUUID();activationRequests.current.set(key,known);return known;};
  const choose=(next:()=>void)=>{setCreation(null);setActivation(null);setClosing(null);setReopening(null);setReason('');setError('');setNotice('');next();};
  const reviewClosing=async(seasonId:string)=>{
    const id=generation.current;setError('');setLoading(true);
    try{
      const value=await repository.seasonClosing!(seasonId);
      if(id===generation.current&&identity===currentIdentity.current)choose(()=>setClosing(value));
    }catch(e){if(id===generation.current&&identity===currentIdentity.current)setError(e instanceof Error?e.message:'The Season could not be reviewed. Retry.');}
    finally{if(id===generation.current&&identity===currentIdentity.current)setLoading(false);}
  };
  const governs=!!setup&&setup.mayGovern!==false,reasoned=reason.trim().length>=8;
  return <section ref={workspace} className="admin-workspace season-administration" aria-label="Season administration">
    <header className="admin-workspace-heading"><span className="eyebrow">SEASON LEDGER</span><h3>Season administration</h3><p>Prepare a Season, open it, and close it when its last Event is concluded. A closed Season is locked until you reopen it.</p></header>
    {error&&<p className="admin-error" role="alert">{error}</p>}{notice&&<p className="admin-success" role="status">{notice}</p>}
    <section className="admin-section"><div className="admin-section-heading"><h4>Season ledger</h4><button type="button" disabled={busy||loading} onClick={()=>void load()}>Refresh ledger</button></div>
      {loading?<p role="status">Reading Season setup…</p>:setup?<>
        <p>{setup.activeSeasonId?'One Season is active. Close it before you open another.':'No Season is currently active. A draft may be prepared and activated below.'}</p>
        <div className="admin-season-list">{setup.seasons.map(season=><article key={season.seasonId} className="admin-season-record"><div><strong>{season.name}</strong><span className="admin-state">{season.reopened&&setup.activeSeasonId!==season.seasonId?'REOPENED FOR CORRECTIONS':season.status}{setup.activeSeasonId===season.seasonId?' · Current Season':''}</span><p><DateLabel value={season.startsAt}/> — <DateLabel value={season.endsAt}/>{season.plannedMainEvents?` · ${season.plannedMainEvents} Main Events planned`:''}</p>{season.catchingUp&&<p>Catching up on what arrived while the Season was closed.</p>}</div>
          {['DRAFT','UPCOMING'].includes(season.status)&&<button type="button" disabled={disabled||!governs||!!setup.activeSeasonId||!repository.activateSeason} onClick={()=>choose(()=>setActivation(season))}>Review activation</button>}
          {season.status==='ACTIVE'&&<button type="button" disabled={disabled||!governs||!repository.seasonClosing} onClick={()=>void reviewClosing(season.seasonId)}>Review closing</button>}
          {['COMPLETED','ARCHIVED'].includes(season.status)&&<button type="button" disabled={disabled||!governs||!repository.reopenSeason} onClick={()=>choose(()=>setReopening(season))}>Reopen</button>}
        </article>)}</div>{!setup.seasons.length&&<p>No Seasons have been created.</p>}
        {!governs&&<p>Opening, closing and reopening require both administrator permission and the Emperor designation. Ask the owner to verify the designation.</p>}
      </>:<p>Refresh to read the authoritative Season setup.</p>}
    </section>
    <section className="admin-section"><h4>Prepare a new Season</h4><form className="admin-form" onSubmit={prepare}>
      <label>Season name<input name="seasonName" required maxLength={100} value={name} onChange={e=>{setName(e.target.value);setCreation(null);}}/></label>
      <div className="admin-field-grid"><label>Season opening<input name="seasonStarts" type="datetime-local" required value={starts} onChange={e=>{setStarts(e.target.value);setCreation(null);}}/></label><label>Expected closing<input name="seasonEnds" type="datetime-local" required value={ends} onChange={e=>{setEnds(e.target.value);setCreation(null);}}/></label><label>Main Events<input name="seasonMainEvents" type="number" min={1} max={50} required value={mains} onChange={e=>{setMains(e.target.value);setCreation(null);}}/></label></div>
      <p className="admin-help">Dates use your device’s local timezone and are saved as exact instants. The closing date and the number of Main Events are a plan. Only you close the Season.</p><button className="primary" disabled={disabled||!setup||!repository.createSeason}>Review Season draft</button>
    </form></section>
    {creation&&<section className="admin-confirmation" aria-label="Review Season draft"><h4>Review before creating</h4><dl><dt>Season</dt><dd>{creation.name}</dd><dt>Opens</dt><dd><DateLabel value={creation.startsAt}/></dd><dt>Expected to close</dt><dd><DateLabel value={creation.endsAt}/></dd><dt>Main Events</dt><dd>{creation.mainEvents}</dd></dl><p>This creates a draft. It does not activate the Season, open the War Room or change previous results.</p><div className="admin-actions"><button type="button" disabled={busy} onClick={()=>setCreation(null)}>Back to details</button><button className="primary" disabled={disabled||!repository.createSeason} onClick={async()=>{if(await perform(async()=>{await repository.createSeason!(creation);},'Season draft created. Review activation separately.')){setCreation(null);setName('');setStarts('');setEnds('');request.current=null;}}}>Create Season draft</button></div></section>}
    {activation&&<section className="admin-confirmation admin-consequential" aria-label="Confirm Season activation"><h4>Activate {activation.name}?</h4><p>This makes the selected draft the current Season. It does not enroll players or change historical Seasons. The Grand Opening, Gold, ratings and earned honours carry over. Season Points start at zero.</p><p><DateLabel value={activation.startsAt}/> — <DateLabel value={activation.endsAt}/>{activation.plannedMainEvents?` · ${activation.plannedMainEvents} Main Events planned`:''}</p>
      {setup?.goldPolicy?<><h4>Event Gold</h4><p>By opening this Season you approve the policy {setup.goldPolicy.policy.policyId} for its Events, in whole Gold:</p>
        <dl>{goldPolicyValues(setup.goldPolicy).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>:<p>This release has no approved Gold policy. Events in this Season pay no Event Gold.</p>}
      <div className="admin-actions"><button type="button" disabled={busy} onClick={()=>setActivation(null)}>Keep as draft</button><button className="primary" disabled={disabled||!!setup?.activeSeasonId||!repository.activateSeason} onClick={async()=>{const gold=setup?.goldPolicy?.fingerprint??null,id=retryIdentity(activation.seasonId+':'+gold);if(await perform(()=>repository.activateSeason!(activation.seasonId,id,gold),'Season activated. Players may now enter it.'))setActivation(null);}}>Confirm Season activation</button></div></section>}
    {closing&&<section className="admin-confirmation admin-consequential" aria-label="Review Season closing"><h4>Close {closing.name}?</h4>
      <p>{closing.mainEventsPlayed} of {closing.plannedMainEvents} planned Main Events have been played.{closing.mainEventsPlayed<closing.plannedMainEvents?' You may close the Season early.':''}</p>
      {!!closing.notices?.length&&<><h4>Before you close</h4><ul>{closing.notices.map((notice,index)=><li key={index}>{notice.eventTitle}{' — '}{notice.message}</li>)}</ul></>}
      {closing.blockers.length?<><h4>To finish first</h4><ul>{closing.blockers.map((blocker,index)=><li key={index}>{blocker.eventTitle??(blocker.kind==='DUEL'?'Formal Duel':'Battle')}{' — '}{blocker.message}{blocker.endsAt&&<> It ends by itself on <DateLabel value={blocker.endsAt}/>.</>}
        {blocker.cancellable&&blocker.eventId&&repository.cancelEvent&&<> <button type="button" disabled={disabled||!reasoned} onClick={async()=>{if(await perform(()=>repository.cancelEvent!(blocker.eventId!,reason.trim()),'Event cancelled.'))await reviewClosing(closing.seasonId);}}>Cancel this Event</button></>}</li>)}</ul>
        {closing.blockers.some(blocker=>blocker.cancellable)&&<label>Reason for cancelling an Event<textarea minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>}</>
      :<><h4>Final standings</h4>{closing.standings.length?<ol className="admin-final-standings">{closing.standings.map(row=><li key={row.playerId} value={row.rank}>{row.steamName} · {formatLeaguePoints(row.leaguePoints)}{closing.championPlayerIds.includes(row.playerId)?` · Champion of ${closing.name}`:''}</li>)}</ol>:<p>No player has earned Season Points.</p>}
        <p>Closing saves these standings and locks every result of the Season. No Games are played until you open the next one.</p></>}
      <div className="admin-actions"><button type="button" disabled={busy} onClick={()=>setClosing(null)}>Keep open</button><button type="button" disabled={disabled} onClick={()=>void reviewClosing(closing.seasonId)}>Check again</button>
        <button className="primary" disabled={disabled||!!closing.blockers.length||!repository.closeSeason} onClick={async()=>{if(await perform(()=>repository.closeSeason!(closing.seasonId,retryIdentity('close:'+closing.seasonId)),'Season closed. The final standings are saved.')){activationRequests.current.delete('close:'+closing.seasonId);setClosing(null);}}}>Close the Season</button></div></section>}
    {reopening&&<section className="admin-confirmation admin-consequential" aria-label="Confirm Season reopening"><h4>Reopen {reopening.name}?</h4>
      <p>{setup?.activeSeasonId?'Another Season is active, so this one opens for corrections only: no new Events, entries or play.':'If this is the Season you closed last, it becomes the current Season again. An older one opens for corrections only.'} The announced standings stay until you close it again. If a correction changes them, a note says so.</p>
      <label>Reason<textarea minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <div className="admin-actions"><button type="button" disabled={busy} onClick={()=>setReopening(null)}>Keep closed</button><button className="primary" disabled={disabled||!reasoned||!repository.reopenSeason} onClick={async()=>{if(await perform(()=>repository.reopenSeason!(reopening.seasonId,retryIdentity('reopen:'+reopening.seasonId),reason.trim()),'Season reopened.')){activationRequests.current.delete('reopen:'+reopening.seasonId);setReopening(null);}}}>Reopen the Season</button></div></section>}
  </section>;
}

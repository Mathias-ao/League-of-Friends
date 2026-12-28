import {useEffect,useId,useState,type ReactNode} from 'react';
import {eventLocalInput,type EventTimingField} from '../../../functions/src/engines/eventTimetable';
import {displayEventTime,placesText,planningText,publishOnce,teaserNames,warmupEndText,warmupModeNames,type EventEditorValues,type EventManagementPreview} from '../domain/eventAdministration';
import {formatName} from '../domain/league';
import {GameSettingsSummary} from './GameSettingsEditor';
import {BattleOverlay} from './BattleOverlay';
import type {ViewProps} from './App';

type Times=Partial<Record<EventTimingField,string|number|null>>;
/** Everything that is, or will be, saved for an Event. The review of a new one and the publication of a draft show the same. */
export function EventSummary({values,startsAt=values.startsAt,times=values,byHand}:{values:EventEditorValues;startsAt?:string|number;times?:Times;byHand?:Record<string,boolean>|null}){
  const zone=values.timezone||'Europe/Copenhagen',at=(value:string|number|null|undefined)=>typeof value==='number'?value:Date.parse(value??'');
  const part=(title:string,body:ReactNode)=><section><h5>{title}</h5>{body}</section>;
  const row=(name:string,value:ReactNode)=><div><dt>{name}</dt><dd>{value}</dd></div>;
  const mark=(key:EventTimingField)=>byHand?.[key]&&<i>set by hand</i>;
  // Both days are written where a window passes midnight.
  const window=(name:string,from:EventTimingField,to:EventTimingField,after?:ReactNode)=>{
    const same=Number.isFinite(at(times[from]))&&Number.isFinite(at(times[to]))&&eventLocalInput(at(times[from]),zone).slice(0,10)===eventLocalInput(at(times[to]),zone).slice(0,10);
    return row(name,<>{displayEventTime(times[from],zone)} {mark(from)} – {same?eventLocalInput(at(times[to]),zone).slice(11):displayEventTime(times[to],zone)} {mark(to)}{after&&<span>{after}</span>}</>);
  };
  const policy=values.warmupPolicy;
  return <div className="event-summary">
    {part('Times',<dl>{row('Kickoff',<>{displayEventTime(startsAt,zone)}<span>{zone}</span></>)}{window('Registration','signupOpensAt','signupDeadlineAt')}{window('Check-in','checkInOpensAt','checkInClosesAt')}
      {values.includeWarmup&&window('Warmups','warmupOpensAt','warmupClosesAt',warmupEndText(startsAt,times.warmupClosesAt))}</dl>)}
    {part('Players',<dl>{row('Places',placesText(values.minParticipants,values.maxParticipants))}{row('Waiting list',values.waitingListEnabled?'On':'Off')}{row('Who has registered',values.signupRosterVisibility==='HIDDEN'?'Hidden from players':'Visible to players')}
      {row('Gold',values.goldRewardSnapshot?`${values.goldRewardSnapshot.matchCompletion} for completing, ${values.goldRewardSnapshot.matchWin} for a victory`:'As set when the draft was made')}</dl>)}
    {part('Main Battle · '+formatName(values.competitionStyle),<><GameSettingsSummary config={values.gameConfig}/>{values.gameConfig.diplomacyEnabled&&<p>Diplomacy allowed</p>}{['BIG_TEAM','TWO_V_TWO'].includes(values.competitionStyle)&&<p>{planningText(values.planningConfig)}</p>}</>)}
    {part(values.includeWarmup?'Warmup'+(policy?` · ${warmupModeNames[policy.mode]}`:''):'No Warmup',values.includeWarmup&&(policy?.mode==='SEMI_OPEN'
      ?policy.formats?.map((option,index)=><div key={index}><h6>{option.label} · {formatName(option.format)}</h6><GameSettingsSummary config={option.gameConfig}/></div>)
      :<>{policy?.format&&<p>{formatName(policy.format)}</p>}<GameSettingsSummary config={policy?.gameConfig??values.warmupGameConfig}/></>))}
    {part('Announcement',<dl>{row('Motto',values.motto||'None')}{row('Briefing',values.description||'None')}
      {row('Pictures',values.artworkUrl||values.bannerUrl?<span className="event-summary-pictures">{[values.artworkUrl,values.bannerUrl].map((picture,index)=>picture&&<img key={index} src={picture} alt={index?'Banner':'Tile'}/>)}</span>:'None, only the icon')}
      {row('Shown while a draft',teaserNames[values.teaser??'HIDDEN'])}</dl>)}
    <p className="event-summary-rest">Every other game setting stays as the game has it.</p>
  </div>;
}

/** The one confirmation before an existing draft goes out. */
export function PublishDialog({eventId,title,repository,act,busy,season,onClose,onPublished}:Pick<ViewProps,'repository'|'act'|'busy'>&{eventId:string;title:string;season?:string;onClose:()=>void;onPublished:()=>void}){
  const [draft,setDraft]=useState<EventManagementPreview|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[publishing,setPublishing]=useState(false),hint=useId();
  useEffect(()=>{
    let current=true;setDraft(null);setError('');
    Promise.resolve(repository.manageEvent?.(eventId,{})).then(value=>{if(!current)return;if(value)setDraft(value);else setError('The draft could not be read.');},
      reason=>{if(current)setError(reason instanceof Error?reason.message:'The draft could not be read.');});
    return()=>{current=false;};
  },[repository,eventId,attempt]);
  const publish=async()=>{
    setPublishing(true);setError('');let failed='',done=false;
    await act(async()=>{try{await publishOnce(repository,eventId);done=true;}catch(reason){failed=reason instanceof Error?reason.message:'';throw reason;}},`${title} is published.`);
    setPublishing(false);
    if(done)onPublished();else setError('Not published. '+failed);
  };
  return <BattleOverlay title={'Publish '+title+'?'} wide onClose={onClose}>
    {!draft&&!error&&<p role="status">Reading the draft…</p>}
    {draft&&<><p id={hint}>{season?season+' · ':''}Every player of the Season sees it at once and can register during the registration window. Nobody is registered by this.</p><EventSummary values={draft.current} byHand={draft.timingOverrides}/></>}
    {error&&<p className="admin-error" role="alert">{error}</p>}
    <div className="actions">{draft?<button type="button" className="primary" aria-describedby={hint} disabled={busy||publishing} onClick={()=>void publish()}>{publishing?'Publishing…':'Publish Event'}</button>:error&&<button type="button" className="primary" onClick={()=>setAttempt(value=>value+1)}>Try again</button>}
      <button type="button" className="text-button" disabled={publishing} onClick={onClose}>Not yet</button></div>
  </BattleOverlay>;
}

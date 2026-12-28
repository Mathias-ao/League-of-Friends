import {useEffect,useRef,useState} from 'react';
import type {ViewProps} from './App';
import {copiedRules,publishOnce,type EventEditorValues} from '../domain/eventAdministration';
import {resolveEventTimetable} from '../../../functions/src/engines/eventTimetable';
import {EventEditor} from './EventEditor';
import {EventSummary,PublishDialog} from './EventSummary';

interface Saved {eventId:string;title:string;values:EventEditorValues;published:boolean;error?:string}
/** Making an Event: a form, its complete review, and afterwards what can be done with what was saved. */
export function EmperorCampaignControls({snapshot,repository,busy,act,openEvent,preview}:ViewProps){
 const [review,setReview]=useState<EventEditorValues|null>(null),[saved,setSaved]=useState<Saved|null>(null),[form,setForm]=useState<{key:number;source:string;copy?:EventEditorValues}>({key:0,source:''});
 const [working,setWorking]=useState(''),[error,setError]=useState(''),[publishing,setPublishing]=useState(false),result=useRef<HTMLElement>(null);
 // One review is one Event, however often it is sent: the server refuses the same request twice.
 const request=useRef<{key:string;id:string}|null>(null),sending=useRef(false),picked=useRef('');
 useEffect(()=>{if(saved)result.current?.focus();},[saved?.eventId]);
 if(snapshot.viewer?.role!=='ADMIN'||preview)return null;
 const schedule=review&&resolveEventTimetable({...review,warmupMode:review.warmupPolicy?.mode});
 const sources=repository.manageEvent?snapshot.events.filter(event=>['DRAFT','PUBLISHED','ACTIVE'].includes(event.status)):[];
 const begin=(copy?:EventEditorValues,source='')=>{picked.current=source;setSaved(null);setReview(null);setError('');setForm(current=>({key:current.key+1,source,copy:copy&&copiedRules(copy)}));};
 const pick=async(eventId:string)=>{
  begin(undefined,eventId);if(!eventId)return;
  setWorking('Reading its rules…');
  try{const {current}=await repository.manageEvent!(eventId,{});if(picked.current===eventId)begin(current,eventId);}
  catch(reason){if(picked.current===eventId){begin();setError('The rules could not be read. '+(reason instanceof Error?reason.message:''));}}
  finally{setWorking('');}
 };
 const save=async(publish:boolean)=>{
  if(!review||sending.current)return;sending.current=true;setError('');setWorking('Saving the draft…');
  const key=JSON.stringify(review);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
  const {warmupGameConfig,warmupPolicy,guestAcceptanceDeadlineAt,...values}=review,payload=warmupPolicy??{gameConfig:warmupGameConfig,guestAcceptanceDeadlineAt};
  let eventId='',published=false,failed='',code='';
  await act(async()=>{
   try{
    eventId=(await repository.createEvent!({...values,requestId:request.current!.id,placementPolicy:review.competitionStyle==='FFA'?'ELIMINATION_ORDER':'NONE',...(review.includeWarmup?{warmupPolicy:payload}:{})})).eventId;
    if(publish){setWorking(`Publishing ${review.title}…`);await publishOnce(repository,eventId);published=true;}
   }catch(reason){failed=reason instanceof Error?reason.message:'The answer was lost.';code=String((reason as {code?:unknown})?.code??'');if(!eventId)throw reason;}
  },publish?`${review.title} is saved.`:'Event draft saved.');
  sending.current=false;setWorking('');
  if(eventId){request.current=null;setSaved({eventId,title:review.title,values:review,published,error:failed});setReview(null);setForm(current=>({key:current.key+1,source:''}));}
  else if(code.endsWith('already-exists'))setError('This draft was already saved by the first attempt. It stands in the list below.');
  else setError('Not saved. '+failed+' Your entries are kept. Trying again cannot create a second Event.');
 };
 return <details className="admin-workspace"><summary>{form.copy?'New Event with copied rules':'New Event'}</summary>
  {saved?<section className="admin-confirmation event-saved" ref={result} tabIndex={-1} aria-label="Saved Event"><h4>{saved.title}</h4>
    <p role="status">{saved.published?'Published. Players can register during the registration window.':'Draft saved. Players can register once you publish.'}</p>
    {saved.error&&<p className="admin-error" role="alert">Not published. {saved.error}</p>}
    <div className="admin-actions">{!saved.published&&<button className="primary" disabled={busy||!repository.publishEvent} onClick={()=>setPublishing(true)}>Publish</button>}
      <button onClick={()=>openEvent(saved.eventId)}>{saved.published?'Open the Event':'Open the draft'}</button><button onClick={()=>begin(saved.values)}>Duplicate</button><button onClick={()=>begin()}>New Event</button></div></section>:<>
   <div hidden={!!review}>{!!sources.length&&<label className="event-source">Begin with<select value={form.source} disabled={busy} onChange={event=>void pick(event.target.value)}><option value="">An empty form</option>{sources.map(event=><option key={event.eventId} value={event.eventId}>The rules of {event.title}</option>)}</select></label>}
    {form.copy&&<p>Rules, places and roster settings are taken over{form.copy.goldRewardSnapshot?', and the Gold':'. Set the Gold yourself'}. Give it its own title, time, briefing and pictures.</p>}
    <EventEditor key={form.key} copy={form.copy} upload={repository.uploadEventPicture?.bind(repository)} busy={busy||!!working} onReview={async values=>{setError('');setReview(values);}}/></div>
   {review&&schedule&&<section className="admin-confirmation" aria-label="Event review"><h4>{review.title}</h4>
    <p>{snapshot.season?.name&&snapshot.season.name+' · '}As a draft it stays with you{(review.teaser??'HIDDEN')==='HIDDEN'?'':', apart from what players may glimpse'}. Published, every player of the Season sees it at once and can register during the registration window.</p>
    <EventSummary values={review} startsAt={schedule.startsAt} times={schedule} byHand={schedule.timingOverrides}/>
    <div className="admin-actions"><button type="button" disabled={busy||!!working} onClick={()=>{setError('');setReview(null);}}>Back to edit</button>
     <button type="button" disabled={busy||!!working||!repository.createEvent} onClick={()=>void save(false)}>Save draft</button>
     <button type="button" className="primary" disabled={busy||!!working||!repository.createEvent||!repository.publishEvent} onClick={()=>void save(true)}>Save and publish</button></div></section>}
   {working&&<p role="status">{working}</p>}{error&&<p className="admin-error" role="alert">{error}</p>}</>}
  {publishing&&saved&&<PublishDialog eventId={saved.eventId} title={saved.title} season={snapshot.season?.name} repository={repository} act={act} busy={busy} onClose={()=>setPublishing(false)} onPublished={()=>{setPublishing(false);setSaved({...saved,published:true,error:undefined});}}/>}
 </details>;
}

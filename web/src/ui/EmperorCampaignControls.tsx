import {useRef,useState} from 'react';
import type {ViewProps} from './App';
import {displayEventTime,eventTimeLabels,warmupModeNames,type EventEditorValues} from '../domain/eventAdministration';
import {resolveEventTimetable,EVENT_TIMING_FIELDS} from '../../../functions/src/engines/eventTimetable';
import {formatName} from '../domain/league';
import {EventEditor} from './EventEditor';
import {GameSettingsSummary} from './GameSettingsEditor';
export function EmperorCampaignControls({snapshot,repository,busy,act,openEvent,preview}:ViewProps){
 const [review,setReview]=useState<EventEditorValues|null>(null),request=useRef<{key:string;id:string}|null>(null);
 if(snapshot.viewer?.role!=='ADMIN'||preview)return null;
 const schedule=review&&resolveEventTimetable({...review,warmupMode:review.warmupPolicy?.mode});
 return <details className="admin-workspace"><summary>Prepare a new Event</summary><div hidden={!!review}><EventEditor upload={repository.uploadEventPicture?.bind(repository)} busy={busy} onReview={async values=>setReview(values)}/></div>{review&&schedule&&<section className="admin-confirmation" aria-label="Event announcement"><h4>{review.title}</h4>
  {review.description&&<p>{review.description}</p>}
  <h5>Main Event · {formatName(review.competitionStyle)}</h5>
  <dl><dt>Kickoff · {review.timezone}</dt><dd>{displayEventTime(schedule.startsAt,review.timezone)}</dd>
    {EVENT_TIMING_FIELDS.filter(key=>schedule[key]!=null&&key!=='guestAcceptanceDeadlineAt').map(key=><div key={key}><dt>{eventTimeLabels[key]}</dt><dd>{displayEventTime(schedule[key],review.timezone)}</dd></div>)}
  </dl>
  <GameSettingsSummary config={review.gameConfig}/>
  {review.includeWarmup&&<><h5>Warmup · {review.warmupPolicy?warmupModeNames[review.warmupPolicy.mode]:'Announced rules'}</h5>
    {review.warmupPolicy?.mode==='SEMI_OPEN'?review.warmupPolicy.formats?.map((row,index)=><section key={index}><h6>{row.label} · {formatName(row.format)}</h6><GameSettingsSummary config={row.gameConfig}/></section>):<GameSettingsSummary config={review.warmupGameConfig}/>}
  </>}
  <div className="admin-actions"><button disabled={busy} onClick={()=>setReview(null)}>Back to details</button><button className="primary" disabled={busy||!repository.createEvent} onClick={async()=>{
  const key=JSON.stringify(review);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};let eventId='';
  const {warmupGameConfig,warmupPolicy,guestAcceptanceDeadlineAt,...values}=review;
  const payload=warmupPolicy??{gameConfig:warmupGameConfig,guestAcceptanceDeadlineAt};
  if(await act(async()=>{const result=await repository.createEvent!({...values,requestId:request.current!.id,placementPolicy:review.competitionStyle==='FFA'?'ELIMINATION_ORDER':'NONE',...(review.includeWarmup?{warmupPolicy:payload}:{})});eventId=result.eventId;},'Event draft saved.')){setReview(null);openEvent(eventId);}
 }}>Create Event draft</button></div></section>}</details>;
}

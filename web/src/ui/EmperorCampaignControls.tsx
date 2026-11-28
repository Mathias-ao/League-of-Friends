import {useRef,useState} from 'react';
import type {ViewProps} from './App';
import type {EventEditorValues} from '../domain/eventAdministration';
import {EventEditor} from './EventEditor';
import {GameSettingsSummary} from './GameSettingsEditor';
export function EmperorCampaignControls({snapshot,repository,busy,act,openEvent,preview}:ViewProps){
 const [review,setReview]=useState<EventEditorValues|null>(null),request=useRef<{key:string;id:string}|null>(null);
 if(snapshot.viewer?.role!=='ADMIN'||preview)return null;
 return <details className="admin-workspace"><summary>Emperor · prepare a new Event</summary><div hidden={!!review}><EventEditor busy={busy} onReview={async values=>setReview(values)}/></div>{review&&<section className="admin-confirmation"><h4>Review Event draft</h4><p>{review.title} · {review.competitionStyle} · {review.startsAt} · {review.timezone}</p><p>{review.includeWarmup?'Warmup included':'No warmup'}. Dates and settings below will be announced after separate publication.</p><dl>{Object.entries(review).filter(([key])=>key.endsWith('At')).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{String(value??'Automatic')}</dd></div>)}</dl><GameSettingsSummary config={review.gameConfig}/>{review.includeWarmup&&<GameSettingsSummary config={review.warmupGameConfig}/>}<div className="admin-actions"><button disabled={busy} onClick={()=>setReview(null)}>Back to details</button><button className="primary" disabled={busy||!repository.createEvent} onClick={async()=>{
  const key=JSON.stringify(review);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};let eventId='';
  const {warmupGameConfig,guestAcceptanceDeadlineAt,...values}=review;
  if(await act(async()=>{const result=await repository.createEvent!({...values,requestId:request.current!.id,placementPolicy:review.competitionStyle==='FFA'?'ELIMINATION_ORDER':'NONE',...(review.includeWarmup?{warmupPolicy:{gameConfig:warmupGameConfig,guestAcceptanceDeadlineAt}}:{})});eventId=result.eventId;},'Event draft saved. Review before publication.')){setReview(null);openEvent(eventId);}
 }}>Create Event draft</button></div></section>}</details>;
}

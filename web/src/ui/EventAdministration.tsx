import {Fragment,useEffect,useRef,useState} from 'react';
import {formatName,type EventDetail,type LeagueRepository} from '../domain/league';
import {scheduleImpact,displayEventTime,eventTimeLabels,planningText,warmupModeNames,type EventEditorValues,type EventManagementPreview,type WarmupAdjustmentPreview} from '../domain/eventAdministration';
import {useScheduleClock} from '../hooks/useScheduleClock';
import {EventEditor} from './EventEditor';
import {GameSettingsSummary} from './GameSettingsEditor';
import {MainBattleRosterChange} from './MainBattleRosterChange';

const fieldLabels:Record<string,string>={...eventTimeLabels,title:'Event title',motto:'Motto',description:'Campaign briefing',startsAt:'Main kickoff',timezone:'Event timezone',
  includeWarmup:'Include Warmups',competitionStyle:'Main Event format',gameConfig:'Main game settings',warmupGameConfig:'Warmup game settings',
  warmupPolicy:'Warmup mode and formats',planningConfig:'Team planning',minParticipants:'Minimum participants',maxParticipants:'Participant limit',
  waitingListEnabled:'Waiting list',artworkUrl:'Tile picture',bannerUrl:'Banner picture',tileIcon:'Timeline icon',teaser:'Shown while a draft',signupRosterVisibility:'Roster visibility'};
function changedValue(values:EventEditorValues,key:string){
  if(key==='competitionStyle')return formatName(values.competitionStyle);
  if(key==='gameConfig'||key==='warmupGameConfig')return values[key]?<GameSettingsSummary config={values[key]}/>:<>No configuration</>;
  if(key==='warmupPolicy'){
    const policy=values.warmupPolicy;
    if(!policy)return 'Original Warmup settings';
    return <><p>{warmupModeNames[policy.mode]}{policy.format&&` · ${formatName(policy.format)}`}</p>
      {policy.formats?.map((row,index)=><section key={index}><h5>{row.label} · {formatName(row.format)}</h5><GameSettingsSummary config={row.gameConfig}/></section>)}</>;
  }
  if(key==='planningConfig'){
    return planningText(values.planningConfig);
  }
  if(key==='artworkUrl'||key==='bannerUrl')return values[key]?<img className="changed-picture" src={values[key]} alt={key==='bannerUrl'?'Banner':'Tile'}/>:'None';
  const value=values[key as keyof EventEditorValues];
  if(key.endsWith('At'))return typeof value==='string'?displayEventTime(value,values.timezone)+' · '+(values.timezone||'Europe/Copenhagen'):'Not scheduled';
  if(typeof value==='boolean')return value?'Yes':'No';
  return typeof value==='string'||typeof value==='number'?String(value)||'None':'None';
}
function ChangeList({review,changes}:{review:EventManagementPreview;changes:EventEditorValues}){
 const now=useScheduleClock([review.current,review.proposed].flatMap(row=>[row.signupOpensAt,row.signupDeadlineAt,row.checkInOpensAt,row.checkInClosesAt,row.warmupOpensAt,row.warmupClosesAt]));
 const {fields,immediate,after}=scheduleImpact(review,changes,now);
 return <>
  {immediate.map(name=><p key={name} role="status"><strong>{name} opens immediately on confirmation.</strong></p>)}
  <dl className="event-change-list">{fields.map(key=><Fragment key={key}>
    <dt>{fieldLabels[key]??'Event settings'}{Object.hasOwn(eventTimeLabels,key)&&after[key as keyof EventEditorValues]!=null&&
      <small>{changes[key as keyof EventEditorValues]==null?'Automatic':'Set by hand'}</small>}</dt>
    <dd><div>Before {changedValue(review.current,key)}</div><div>After {changedValue(after,key)}</div></dd>
  </Fragment>)}</dl>
 </>;
}
export function EventAdministration({data,repository,busy,onUpdated,onSaved,editing=false}:{data:EventDetail;repository:LeagueRepository;busy:boolean;onUpdated:()=>void;onSaved?:(message:string)=>void;/** Opened to edit: the setup is read at once. */ editing?:boolean}){
 const [initial,setInitial]=useState<EventManagementPreview|null>(null),[review,setReview]=useState<EventManagementPreview|null>(null),[adjustment,setAdjustment]=useState<WarmupAdjustmentPreview|null>(null),[changes,setChanges]=useState<EventEditorValues|null>(null);
 const [loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reason,setReason]=useState(''),[unplayed,setUnplayed]=useState(false),[consent,setConsent]=useState(false),[player,setPlayer]=useState(''),[response,setResponse]=useState<'YES'|'NO'>('YES');
 const [rosterReason,setRosterReason]=useState(''),[adjustReason,setAdjustReason]=useState(''),[adjustUnplayed,setAdjustUnplayed]=useState(false);
 const [saving,setSaving]=useState('');
 const resetRoster=()=>{setConsent(false);setRosterReason('');};
 const identity=JSON.stringify([data.event.eventId,authIdentity(repository),data.viewer.role]);
 const latest=useRef(identity);latest.current=identity;
 const request=useRef<{key:string;id:string}|null>(null),working=useRef(false),epoch=useRef(0),auth=repository.currentAuthUid?.();
 useEffect(()=>{epoch.current++;setInitial(null);setReview(null);setAdjustment(null);setError('');setReason('');resetRoster();setAdjustReason('');setAdjustUnplayed(false);setPlayer('');setNotice('');setSaving('');setLoading(false);return()=>{epoch.current++;};},[data.event.eventId,auth,data.viewer.role]);
 const readSetup=useRef(()=>{});
 useEffect(()=>{if(editing)readSetup.current();},[editing,data.event.eventId]);
 if(data.viewer.role!=='ADMIN'||!['DRAFT','PUBLISHED','ACTIVE'].includes(data.event.status))return null;
 const perform=async(action:()=>Promise<void>,operation='')=>{if(working.current)return;working.current=true;setSaving(operation);setNotice('');setLoading(true);setError('');const id=epoch.current;try{await action();}catch(e){if(id===epoch.current)setError(e instanceof Error?e.message:'Could not save. Refresh and retry.');}finally{if(id===epoch.current){setLoading(false);setSaving('');}working.current=false;}};
 const current=()=>latest.current===identity&&repository.currentAuthUid?.()===auth;
 const stableId=(key:string)=>{if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};return request.current.id;};
 const load=()=>perform(async()=>{if(!repository.manageEvent)throw Error('Event management is unavailable.');const value=await repository.manageEvent(data.event.eventId,{});if(current()){setInitial(value);setReview(null);setAdjustment(null);setNotice('');}});
 readSetup.current=()=>void load();
 const disabled=busy||loading;
 const saved=(message:string)=>{setNotice(message);if(onSaved)onSaved(message);else onUpdated();};
 const playerName=(playerId:string)=>(data.signup?.confirmed??[]).find(player=>player.playerId===playerId)?.steamName??
   data.warmup?.replacementGuests?.find(player=>player.playerId===playerId)?.steamName??'Player';
 const battleName=(matchId:string)=>data.matches?.find(match=>match.matchId===matchId)?.participants.map(player=>player.steamName).join(' vs ')||'Battle';
 return <details className="admin-workspace event-administration" open={editing||undefined}><summary>Manage Event</summary><p>Review exact changes before committing. Protected Battles retain their original settings, playing windows and evidence.</p>{error&&<p className="admin-error" role="alert">{error}</p>}{notice&&<p className="admin-success" role="status">{notice}</p>}<div className="admin-actions"><button disabled={disabled} onClick={()=>void load()}>{loading&&!initial?'Reading Event setup…':initial?'Refresh Event management':'Read Event setup'}</button></div>
 {initial&&<div hidden={!!review}><EventEditor upload={repository.uploadEventPicture?.bind(repository)} key={initial.previewToken} initial={initial} busy={disabled} onReview={async values=>{
  setError('');setLoading(true);try{const preview=await repository.manageEvent!(data.event.eventId,values);if(current()){setChanges(values);setReview(preview);setNotice('');setUnplayed(false);setReason('');}}finally{setLoading(false);}
 }}/></div>}
 {review&&changes&&<section className="admin-confirmation admin-consequential" aria-label="Review Event changes"><h4>Confirm Event changes</h4>
  {!review.changedFields.length&&<p>No changes to save.</p>}
  {!!review.affectedBattles.length&&<p>Battles receiving the new rules or timetable: {review.affectedBattles.map(battleName).join(', ')}</p>}
  {!!review.preservedBattles.length&&<ul>{review.preservedBattles.map(b=><li key={b.matchId}>{battleName(b.matchId)} keeps its original orders · {b.reasons.join(', ')}</li>)}</ul>}
  <ChangeList review={review} changes={changes}/><label>Change reason<textarea minLength={8} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>{!!review.affectedBattles.length&&<label><input type="checkbox" checked={unplayed} onChange={e=>setUnplayed(e.target.checked)}/>I verified every affected Battle has not started or been played offline.</label>}<div className="admin-actions"><button disabled={disabled} onClick={()=>setReview(null)}>Back to details</button><button className="primary" disabled={disabled||!review.changedFields.length||reason.trim().length<8||!!review.affectedBattles.length&&!unplayed} onClick={()=>void perform(async()=>{await repository.manageEvent!(data.event.eventId,changes,{confirm:true,previewToken:review.previewToken,requestId:stableId(JSON.stringify(['edit',review.previewToken,changes,reason,unplayed])),reason,offlineUnplayed:unplayed});if(current()){setReason('');setInitial(null);setReview(null);saved('Event changes saved. Protected history remains unchanged.');}},'edit')}>{saving==='edit'?'Saving changes…':'Confirm Event changes'}</button></div></section>}
 {['PUBLISHED','ACTIVE'].includes(data.event.status)&&<section className="admin-section"><h4>Late entry or cancellation</h4><p>Record the player’s actual request without reopening registration. Capacity, Season eligibility and waiting-list priority still apply. Cancellation preserves played history; main attendance remains separate.</p><label>Player<select disabled={disabled} value={player} onChange={e=>{setPlayer(e.target.value);resetRoster();}}><option value="">Choose a league player</option>{data.warmup?.replacementGuests?.map(p=><option key={p.playerId} value={p.playerId}>{p.steamName}</option>)}</select></label><label>Requested response<select disabled={disabled} value={response} onChange={e=>{setResponse(e.target.value as 'YES'|'NO');resetRoster();}}><option value="YES">Requested late entry</option><option value="NO">Requested cancellation</option></select></label><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>The player explicitly requested and agreed to this response.</label><label>Exception reason<textarea maxLength={1000} minLength={8} value={rosterReason} onChange={e=>setRosterReason(e.target.value)}/></label><button disabled={disabled||!player||!consent||rosterReason.trim().length<8||!repository.manageEventRoster} onClick={()=>void perform(async()=>{await repository.manageEventRoster!(data.event.eventId,{playerId:player,rsvp:response,consentConfirmed:consent,reason:rosterReason,requestId:stableId(JSON.stringify(['roster',player,response,rosterReason,consent]))});if(current()){resetRoster();saved('Player response saved.'); }},'roster')}>{saving==='roster'?'Saving response…':'Confirm requested roster response'}</button></section>}
 {['PUBLISHED','ACTIVE'].includes(data.event.status)&&<MainBattleRosterChange data={data} repository={repository} busy={disabled} onUpdated={onUpdated}/>}
 {data.event.warmupEnabled!==false&&!data.warmup?.mode&&data.warmup?.configured&&['PUBLISHED','ACTIVE'].includes(data.event.status)&&<section className="admin-section"><h4>Adjust warmup pairings</h4><p>Only roster-driven changes are proposed. Unaffected pairs, accepted guests and every protected Battle stay in place.</p><button disabled={disabled||!repository.adjustWarmupPairings} onClick={()=>void perform(async()=>{const value=await repository.adjustWarmupPairings!(data.event.eventId,{});if(current()){setAdjustment(value);setAdjustUnplayed(false);setAdjustReason('');}})}>Preview necessary pairing adjustments</button>
 {adjustment&&<section className="admin-confirmation"><p>{adjustment.changed?'Roster changes require review.':'Roster unchanged. No random redraw is available.'}</p><p>Late eligible players: {adjustment.added.map(playerName).join(', ')||'None'} · Withdrawals/ineligible: {adjustment.removed.map(playerName).join(', ')||'None'}</p><p>Eligible roster: {adjustment.roster.map(p=>p.steamName).join(', ')||'None'}</p><p>Retained pairings: {[...adjustment.retainedIds,...adjustment.protectedIds].map(battleName).join(', ')||'None'}</p><ul>{adjustment.preserved.map(b=><li key={b.matchId}>{battleName(b.matchId)} · {b.reasons.join('; ')}</li>)}</ul><p>Proposed cancellations: {adjustment.cancelIds.map(battleName).join(', ')||'None'}</p><ul>{adjustment.pairs.map((pair,i)=><li key={i}>{pair.map(id=>adjustment.roster.find(p=>p.playerId===id)?.steamName??playerName(id)).join(' vs ')}</li>)}</ul><p>Unpaired: {adjustment.unpairedPlayerId?playerName(adjustment.unpairedPlayerId):'None'} · existing human guest workflow applies.</p><label><input type="checkbox" checked={adjustUnplayed} onChange={e=>setAdjustUnplayed(e.target.checked)}/>I verified that every proposed cancelled Battle has not started or been played offline. System evidence overrides this assertion.</label><label>Adjustment reason<textarea minLength={8} maxLength={1000} value={adjustReason} onChange={e=>setAdjustReason(e.target.value)}/></label><button className="primary" disabled={disabled||!adjustment.changed||!adjustUnplayed||adjustReason.trim().length<8} onClick={()=>void perform(async()=>{await repository.adjustWarmupPairings!(data.event.eventId,{confirm:true,previewToken:adjustment.previewToken,requestId:stableId(JSON.stringify(['adjust',adjustment.previewToken,adjustReason,adjustUnplayed])),reason:adjustReason,offlineUnplayed:adjustUnplayed});if(current()){setAdjustment(null);setAdjustReason('');setAdjustUnplayed(false);saved('Necessary warmup adjustments saved.'); }},'adjust')}>{saving==='adjust'?'Saving adjustments…':'Confirm necessary pairing adjustments'}</button></section>}</section>}
 </details>;
}

function authIdentity(repository:LeagueRepository){return repository.currentAuthUid?.()??null;}

/** Vite-only visual witness. All identities and responses are local simulations.
 * Mounts production components; never imports a Firebase repository or client. */
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import type {EventDetail,LeagueRepository} from '../src/domain/league';
import type {EventEditorValues,EventManagementPreview,WarmupAdjustmentPreview} from '../src/domain/eventAdministration';
import {defaultEventGame,defaultEventPlanning} from '../src/domain/eventAdministration';
import {EventEditor} from '../src/ui/EventEditor';
import {EventAdministration} from '../src/ui/EventAdministration';
import {GameSettingsSummary} from '../src/ui/GameSettingsEditor';
import {EVENT_TIMING_FIELDS,eventLocalInput,eventLocalInstant,resolveEventTimetable} from '../../functions/src/engines/eventTimetable';
import '@fontsource/cinzel/500';
import '@fontsource/cinzel/600';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '../src/styles.css';
import '../src/aof-seal.css';
import '../src/stone-shell.css';
import '../src/stone-content.css';
import '../src/event-details.css';
import '../src/admin-release.css';

const states=['create','journey','duel','registration','no-prelude','underway','provisional','verdict','single','empty','unavailable','ffa','regicide','hill','pairs','edit','preview','roster','pairing','pairing-odd','pairing-noop','no-warmup'] as const;
const requested=new URLSearchParams(location.search).get('state');
const state=states.find(value=>value===requested)??'create';
const now=Date.now(),zone='Europe/Copenhagen';
const kickoff=eventLocalInput(now+14*86400000,zone).slice(0,11)+'19:30';
const startsAt=new Date(eventLocalInstant(kickoff,zone)).toISOString();
const times=resolveEventTimetable({startsAt,timezone:zone,includeWarmup:true},now);
const current:EventEditorValues={
 title:'The winter campaign',description:'A local visual fixture for the approved Event management journey.',
 startsAt,timezone:zone,includeWarmup:state!=='no-warmup',competitionStyle:'BIG_TEAM',
 gameConfig:{...defaultEventGame(),maps:{pool:['Arena'],selectionMode:'ADMIN'},additionalSettings:{population:200,gameSpeed:'NORMAL'}},
 warmupGameConfig:{...defaultEventGame(),additionalSettings:{population:150}},
 planningConfig:defaultEventPlanning(),minParticipants:2,maxParticipants:8,waitingListEnabled:true,signupRosterVisibility:'VISIBLE',
 ...Object.fromEntries(EVENT_TIMING_FIELDS.map(key=>[key,times[key]===null?null:new Date(times[key]!).toISOString()]))
};
const players=[['local-anna','Anna'],['local-bjorn','Bjorn'],['local-clara','Clara'],['local-dan','Dan'],['local-elin','Elin'],['local-finn','Finn'],['local-greta','Greta']].map(([playerId,steamName])=>({playerId,steamName}));
const data:EventDetail={
 event:{eventId:'local-visual-event',title:current.title,status:'PUBLISHED',startsAt,timezone:zone,warmupEnabled:state!=='no-warmup'},
 viewer:{playerId:'local-visual-admin',role:'ADMIN',rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED'},
 signup:{confirmedCount:6,waitingListCount:0,rosterVisible:true,confirmed:players.slice(0,6)},matches:[],
 warmup:{configured:state!=='no-warmup',schedule:{status:'DRAWN',unpairedPlayerId:null},aiDifficulty:null,map:'Arabia',guestAcceptanceDeadlineAt:current.guestAcceptanceDeadlineAt??null,eligibleGuests:[],replacementGuests:players,challenges:[],isGuest:false}
};
const preview=(changes:Partial<EventEditorValues>={}):EventManagementPreview=>{
 const proposed={...structuredClone(current),...structuredClone(changes)};
 const effective=resolveEventTimetable(proposed,now);
 for(const key of EVENT_TIMING_FIELDS)proposed[key]=effective[key]===null?null:new Date(effective[key]!).toISOString();
 return {
  eventId:data.event.eventId,previewToken:'local-preview-1',current:structuredClone(current),proposed,
  timingReferenceAt:new Date(now).toISOString(),timingOverrides:{},
  changedFields:Object.keys(changes).filter(key=>JSON.stringify(proposed[key as keyof EventEditorValues])!==JSON.stringify(current[key as keyof EventEditorValues])),
  affectedBattles:['warmup-untouched-03'],
  preservedBattles:[{matchId:'warmup-completed-01',reasons:['Completed Battle; accepted result and scoring ledger retained']},{matchId:'warmup-pending-02',reasons:['Pending recording ingress; original playing window and snapshot retained']}]
 };
};
const adjustment:WarmupAdjustmentPreview={
 previewToken:'local-adjustment-1',changed:state!=='pairing-noop',
 added:state==='pairing-noop'?[]:['local-elin','local-finn',...(state==='pairing-odd'?['local-greta']:[])],removed:[],
 eligible:players.map(player=>player.playerId),protectedIds:['warmup-completed-01'],retainedIds:['warmup-untouched-02'],cancelIds:[],
 pairs:state==='pairing-noop'?[]:[['local-elin','local-finn']],unpairedPlayerId:state==='pairing-odd'?'local-greta':null,
 preserved:[{matchId:'warmup-completed-01',reasons:['Played result, immutable rules and ledger protected']},{matchId:'warmup-untouched-02',reasons:['Unaffected pairing retained']}],roster:players
};
// Only these local methods exist. No hosted transport, Auth claim, or persistence.
const localMethods:Pick<LeagueRepository,'mode'|'currentAuthUid'|'manageEvent'|'manageEventRoster'|'adjustWarmupPairings'>={
 mode:'preview',currentAuthUid:()=> 'local-visual-admin',
 manageEvent:async(_eventId,changes,options)=>{
  if(options?.confirm)document.dispatchEvent(new CustomEvent('fixture-saved',{detail:'Simulated local Event save; no data was written.'}));
  return preview(changes as Partial<EventEditorValues>);
 },
 manageEventRoster:async()=>{document.dispatchEvent(new CustomEvent('fixture-saved',{detail:'Simulated local roster response; no player or hosted data was changed.'}));},
 adjustWarmupPairings:async(_eventId,input)=>{
  if(input.confirm)document.dispatchEvent(new CustomEvent('fixture-saved',{detail:'Simulated local pairing confirmation; no Battles or slots were written.'}));
  return structuredClone(adjustment);
 }
};
const repository=localMethods as unknown as LeagueRepository;

function Fixture(){
 const host=useRef<HTMLDivElement>(null),[ready,setReady]=useState('Preparing representative local state…'),[review,setReview]=useState<EventEditorValues|null>(null),[notice,setNotice]=useState('');
 useEffect(()=>{
  const saved=(event:Event)=>setNotice((event as CustomEvent<string>).detail);
  document.addEventListener('fixture-saved',saved);
  let cancelled=false;
  const wait=async<T,>(find:()=>T|null|undefined):Promise<T>=>{for(let attempt=0;attempt<100;attempt++){if(cancelled)throw Error('Fixture unmounted');const value=find();if(value)return value;await new Promise(resolve=>setTimeout(resolve,30));}throw Error('Local fixture setup timed out; use the visible controls.');};
  const button=(text:string)=>Array.from(host.current?.querySelectorAll('button')??[]).find(element=>element.textContent?.trim()===text);
  const field=(text:string)=>Array.from(host.current?.querySelectorAll('label')??[]).find(label=>label.firstChild?.textContent?.trim()===text)?.querySelector('input,select') as HTMLInputElement|HTMLSelectElement|undefined;
  const fill=(element:HTMLInputElement|HTMLSelectElement,value:string)=>{const prototype=element instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value')!.set!.call(element,value);element.dispatchEvent(new Event('input',{bubbles:true}));element.dispatchEvent(new Event('change',{bubbles:true}));};
  void(async()=>{
   const panel=await wait(()=>host.current?.querySelector<HTMLDetailsElement>('details.admin-workspace'));panel.open=true;
   if(state==='create'||state==='no-warmup'){
    fill(await wait(()=>field('Event title')),'The winter campaign');fill(await wait(()=>field('Main Event date and time')),kickoff);
    if(state==='no-warmup')fill(await wait(()=>field('Include warmup?')),'NO');
   }else if(state==='edit'||state==='preview'){
    (await wait(()=>button('Read Event setup'))).click();
    await wait(()=>field('Event title'));
    if(state==='preview'){
     fill(field('Event title')!,'The winter campaign · revised briefing');
     const warmup=host.current!.querySelectorAll('.admin-act-column')[1];
     const map=Array.from(warmup.querySelectorAll('label')).find(label=>label.firstChild?.textContent==='Location')!.querySelector('input')!;
     fill(map,'Arena');
     await new Promise(resolve=>setTimeout(resolve,50));
     (await wait(()=>button('Review Event changes'))).click();
     await wait(()=>host.current?.querySelector('[aria-label="Review Event changes"]'));
    }
   }else if(state.startsWith('pairing')){
    (await wait(()=>button('Preview necessary pairing adjustments'))).click();
    await wait(()=>button('Confirm necessary pairing adjustments'));
   }
   if(!cancelled)setReady('Ready · actual components, simulated local responses');
  })().catch(error=>{if(!cancelled)setReady(error.message);});
  return()=>{cancelled=true;document.removeEventListener('fixture-saved',saved);};
 },[]);
 return <main style={{maxWidth:1180,margin:'24px auto',padding:'0 16px 48px'}}>
  <aside style={{border:'1px solid #b58f4c',background:'#25231e',padding:16,marginBottom:20,color:'#e8dabd'}}>
   <strong>Local visual fixture · simulated administrator identity</strong>
   <p>No Firebase, hosted data, authentication acceptance, or recording/source eligibility is exercised here.</p>
   <nav aria-label="Local fixture states" style={{display:'flex',flexWrap:'wrap',gap:'8px 16px'}}>{states.map(value=><a key={value} href={'?state='+value} aria-current={state===value?'page':undefined}>{value}</a>)}</nav>
   <p role="status">{ready}</p>{notice&&<p>{notice}</p>}
  </aside>
  <div ref={host}>{state==='create'||state==='no-warmup'?<details className="admin-workspace" open><summary>Emperor · prepare a new Event</summary>{review?<section className="admin-confirmation"><h4>Local review witness</h4><p>{review.title} · {review.includeWarmup?'Warmup included':'No warmup'}</p><GameSettingsSummary config={review.gameConfig}/>{review.includeWarmup&&<GameSettingsSummary config={review.warmupGameConfig}/>}<button onClick={()=>setReview(null)}>Back to details</button><p>This review wrapper is local; creation command acceptance is tested separately.</p></section>:<EventEditor busy={false} onReview={async values=>setReview(values)}/>}</details>:<EventAdministration data={data} repository={repository} busy={false} onUpdated={()=>setNotice('Simulated local refresh requested; protected fixture history remains unchanged.')}/>}</div>
 </main>;
}
const root=createRoot(document.getElementById('root')!);
if(['journey','duel','registration','no-prelude','underway','provisional','verdict','single','empty','unavailable','ffa','regicide','hill','pairs'].includes(state)){
  import('./event-journey-fixture').then(({journey})=>journey(state).then(view=>root.render(view)));
}else root.render(<Fixture/>);

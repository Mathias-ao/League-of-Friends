import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {EventEditor} from '../src/ui/EventEditor';
import {EventAdministration} from '../src/ui/EventAdministration';
import {EmperorCampaignControls} from '../src/ui/EmperorCampaignControls';
import {defaultEventGame,defaultEventPlanning,type EventEditorValues,type EventManagementPreview} from '../src/domain/eventAdministration';
import {emptySnapshot,type EventDetail} from '../src/domain/league';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';

const legacy=():EventManagementPreview=>{
 const values:EventEditorValues={title:'Legacy campaign',description:'Original briefing',startsAt:'2099-06-10T18:00:23.456Z',timezone:null as unknown as string,includeWarmup:true,competitionStyle:'BIG_TEAM',gameConfig:defaultEventGame(),warmupGameConfig:null,planningConfig:defaultEventPlanning(),minParticipants:null,maxParticipants:null,waitingListEnabled:true,signupRosterVisibility:'VISIBLE',signupOpensAt:null,signupDeadlineAt:'2099-06-10T17:30:12.345Z',warmupOpensAt:'2099-06-03T18:00:23.456Z',warmupClosesAt:null,guestAcceptanceDeadlineAt:null,checkInOpensAt:'2099-06-10T17:30:23.456Z',checkInClosesAt:'2099-06-10T18:00:23.456Z'};
 return {eventId:'e',previewToken:'read',current:values,proposed:values,timingReferenceAt:'2026-11-28T12:00:00Z',timingOverrides:null,changedFields:[],affectedBattles:[],preservedBattles:[]};
};
async function mounted(node:React.ReactNode,inspect:()=>Promise<void>){
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('app')!);
 try{await act(async()=>root.render(node));await inspect();}finally{await act(async()=>root.unmount());dom.window.close();}
}
function field(name:string,scope:ParentNode=document){
 const label=[...scope.querySelectorAll('label')].find(label=>label.firstChild?.textContent===name);
 const input=label?.querySelector<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea');assert.ok(input,`field ${name}`);return input;
}
async function change(input:HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement,value:string){
 const prototype=input.tagName==='SELECT'?window.HTMLSelectElement.prototype:input.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;
 await act(async()=>{Object.getOwnPropertyDescriptor(prototype,'value')!.set!.call(input,value);input.dispatchEvent(new window.Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));});
}
async function click(name:string,scope:ParentNode=document){
 const button=[...scope.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent===name);assert.ok(button,`button ${name}`);assert.equal(button.disabled,false,`${name} enabled`);await act(async()=>button.click());
}
async function submit(){await act(async()=>document.querySelector('form')!.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));}

test('description-only legacy edit preserves null config, timezone, limits and exact historical instants',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  assert.ok(document.querySelector('.event-editor'));
  assert.equal(field('Minimum participants').value,'');assert.equal(field('Participant limit').value,'');
  assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent==='Additional game settings · Warmup'),false);
  await change(field('Campaign briefing'),'Updated briefing');await submit();
  assert.equal(reviews.length,1);assert.equal(reviews[0].description,'Updated briefing');
  for(const key of ['warmupGameConfig','timezone','minParticipants','maxParticipants','startsAt','signupDeadlineAt','warmupOpensAt','warmupClosesAt','checkInOpensAt','checkInClosesAt'] as const)assert.deepEqual(reviews[0][key],initial.current[key],key);
 });
});

test('pre-release planning and opaque announced settings remain exact on a descriptive edit',async()=>{
 const initial=legacy(),reviews:EventEditorValues[]=[];
 initial.current.planningConfig={pairingMode:'RANDOM',prioritizeLargestTeams:true,preferredTeamSize:4,allowAsymmetricTeams:true} as EventEditorValues['planningConfig'];
 initial.current.gameConfig.additionalSettings={originalLobbyOption:'LEGACY'};initial.current.gameConfig.diplomacyEnabled=true;
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Campaign briefing'),'Only this briefing changes');await submit();assert.equal(reviews.length,1);
  assert.deepEqual(Object.keys(reviews[0]).filter(key=>JSON.stringify((reviews[0] as unknown as Record<string,unknown>)[key])!==JSON.stringify((initial.current as unknown as Record<string,unknown>)[key])),['description']);
  await change(field('Draw method'),'ELO_BALANCED');await submit();assert.equal(reviews.length,2);assert.equal(reviews[1].planningConfig.pairingMode,'ELO_BALANCED');assert.equal(reviews[1].planningConfig.philosophy,'BALANCED','explicit planning change uses the validated complete configuration');
 });
});

test('legacy warmup configuration requires explicit intent and no-warmup clears hidden settings and dates',async()=>{
 const initial=legacy();initial.current.signupDeadlineAt='2099-06-02T18:00:00Z';const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await click('Configure future warmups');assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent==='Additional game settings · Warmup'),true);
  await change(field('Include warmup?'),'NO');await submit();
  assert.equal(reviews.length,1);assert.equal(reviews[0].includeWarmup,false);
  for(const key of ['warmupGameConfig','warmupOpensAt','warmupClosesAt','guestAcceptanceDeadlineAt'] as const)assert.equal(reviews[0][key],null,key);
  assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent?.includes('Warmup timetable')),false);
 });
});

test('existing civilization and victory variants are labeled honestly and retained on ordinary edits',async()=>{
 const initial=legacy();initial.current.gameConfig.civilizations.mode='RANDOM';initial.current.gameConfig.victory={conquest:true,wonder:true,relic:false,customRuleCode:null};
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  assert.equal(field('Civilizations').value,'RANDOM');assert.equal((field('Civilizations') as HTMLSelectElement).selectedOptions[0].textContent,'Original: random');
  assert.equal(field('Victory condition').value,'ORIGINAL');assert.match((field('Victory condition') as HTMLSelectElement).selectedOptions[0].textContent??'',/Conquest, Wonder/);
  await change(field('Campaign briefing'),'Updated only');await submit();assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig,initial.current.gameConfig);
 });
});

test('creation keeps independent act settings, explicit overrides and reset-to-automatic values',async()=>{
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Event title'),'New campaign');await change(field('Main Event date and time'),'2099-06-10T20:00');
  const columns=document.querySelectorAll('.admin-act-column');
  assert.equal(document.querySelector('.admin-confirmation dl')!.querySelector(':scope > span'),null,'timing summary uses direct term/value grid children');
  await change(field('Location',columns[0]),'Arena');await change(field('Location',columns[1]),'Islands');
  await change(field('Warmup opens'),'2099-06-01T20:00');await change(field('Main Event date and time'),'2099-07-10T20:00');
  assert.equal(field('Warmup opens').value,'2099-06-01T20:00','kickoff change retains explicit input');
  await submit();assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig.maps.pool,['Arena']);assert.deepEqual(reviews[0].warmupGameConfig!.maps.pool,['Islands']);assert.equal(reviews[0].warmupOpensAt,'2099-06-01T18:00:00.000Z');assert.equal(reviews[0].warmupClosesAt,null);
  await click('Reset to automatic',field('Warmup opens').parentElement!);await submit();assert.equal(reviews[1].warmupOpensAt,null);
  await change(field('Main Event format'),'FFA');assert.equal(document.querySelector('fieldset')?.textContent?.includes('Team planning')??false,false);
  await change(field('Include warmup?'),'NO');assert.equal([...document.querySelectorAll('summary')].some(s=>s.textContent==='Additional game settings · Warmup'),false);
 });
});

test('invalid custom timetables and incompatible settings stay local without invoking review',async()=>{
 let reviews=0;
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async()=>{reviews++;}}),async()=>{
  await change(field('Event title'),'Invalid campaign');await change(field('Main Event date and time'),'2027-03-28T02:30');
  assert.match(document.querySelector('[role="alert"]')?.textContent??'',/does not exist/);
  await submit();assert.equal(reviews,0);
  await change(field('Main Event date and time'),'2099-06-10T20:00');await change(field('Main check-in closes'),'2099-06-11T20:00');await submit();assert.equal(reviews,0);assert.match(document.body.textContent??'',/Main check-in must/);
  await click('Reset to automatic',field('Main check-in closes').parentElement!);
  const main=document.querySelector('.admin-act-column')!;await change(field('Starting age',main),'IMPERIAL_AGE');await change(field('Ending age',main),'DARK_AGE');await submit();assert.equal(reviews,0);assert.match(document.body.textContent??'',/Ending Age cannot precede/);
 });
});

test('create preview and back preserve details; creating is a separate explicit action',async()=>{
 const repository=new PreviewLeagueRepository(),created:Record<string,unknown>[]=[],opened:string[]=[];
 repository.createEvent=async values=>{created.push(values);return {eventId:'new'};};
 const props={snapshot:{...emptySnapshot(),viewer:{playerId:'admin',steamName:'Emperor',role:'ADMIN' as const}},repository,busy:false,preview:false,openEvent:(id:string)=>{opened.push(id);},openMatch:()=>{},openPlayer:()=>{},act:async(action:()=>Promise<void>)=>{await action();return true;},enter:()=>{},navigate:()=>{}};
 await mounted(React.createElement(EmperorCampaignControls,props),async()=>{
  await change(field('Event title'),'Reviewed campaign');await change(field('Main Event date and time'),'2099-06-10T20:00');await change(field('Include warmup?'),'NO');await submit();
  assert.equal(created.length,0);await click('Back to details');assert.equal(field('Event title').value,'Reviewed campaign');assert.equal(field('Include warmup?').value,'NO');await submit();await click('Create Event draft');
  assert.equal(created.length,1);assert.equal(created[0].includeWarmup,false);assert.equal(Object.hasOwn(created[0],'warmupPolicy'),false);assert.deepEqual(opened,['new']);
 });
});

test('admin edit review/back does not save and explicit no-warmup preview has no legacy warmup summary',async()=>{
 const initial=legacy();initial.current.includeWarmup=false;initial.current.warmupOpensAt=null;initial.current.warmupClosesAt=null;initial.current.guestAcceptanceDeadlineAt=null;
 const repository=new PreviewLeagueRepository(),calls:Array<{changes:unknown;confirm:unknown}>=[];
 repository.manageEvent=async(_id,changes,options)=>{calls.push({changes,confirm:options});return {...initial,previewToken:'review',proposed:{...initial.current,...changes},changedFields:Object.keys(changes).filter(key=>JSON.stringify((changes as Record<string,unknown>)[key])!==JSON.stringify((initial.current as unknown as Record<string,unknown>)[key]))};};
 const data={event:{eventId:'e',status:'PUBLISHED',warmupEnabled:false},viewer:{playerId:'admin',role:'ADMIN'},warmup:{configured:false}} as EventDetail;
 await mounted(React.createElement(EventAdministration,{data,repository,busy:false,onUpdated:()=>{}}),async()=>{
  assert.doesNotMatch(document.body.textContent??'',/Adjust warmup pairings/);
  await click('Read Event setup');await change(field('Campaign briefing'),'Changed details');await submit();
  const review=document.querySelector('[aria-label="Review Event changes"]');assert.ok(review);assert.match(review.textContent??'',/Changed fields: description/);assert.doesNotMatch(review.textContent??'',/original announced Battle orders/);assert.equal(calls.length,2);
  assert.equal(review.querySelector('dl')!.firstElementChild?.tagName,'DT');assert.equal(review.querySelector('dl')!.children.length,2,'before and after share a single definition value');
  await click('Back to details');assert.equal(field('Campaign briefing').value,'Changed details');assert.equal(calls.some(call=>call.confirm),false);
 });
});

test('native form submission preserves legacy unrestricted empty Locations and blocks empty selected-map modes',async()=>{
 const initial=legacy();initial.current.gameConfig.maps={selectionMode:'UNRESTRICTED',pool:[]};
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{initial,busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  const form=document.querySelector('form')!,main=document.querySelector('.admin-act-column')!;
  assert.equal((field('Location',main) as HTMLInputElement).required,false);assert.equal(form.checkValidity(),true);
  await change(field('Campaign briefing'),'Native-valid legacy edit');await click('Review Event changes');
  assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig.maps,{selectionMode:'UNRESTRICTED',pool:[]});
  await change(field('Map selection',main),'ADMIN');assert.equal((field('Location',main) as HTMLInputElement).required,true);
  assert.equal(form.checkValidity(),false);await click('Review Event changes');assert.equal(reviews.length,1,'native validation prevents empty announced Location');
  await change(field('Location',main),'Arena');assert.equal(form.checkValidity(),true);await click('Review Event changes');assert.equal(reviews.length,2);
 });
});
test('deliberately clearing an unrestricted Location persists an empty pool through the real review button',async()=>{
 const reviews:EventEditorValues[]=[];
 await mounted(React.createElement(EventEditor,{busy:false,onReview:async values=>{reviews.push(values);}}),async()=>{
  await change(field('Event title'),'Unrestricted campaign');await change(field('Main Event date and time'),'2099-06-10T20:00');await change(field('Include warmup?'),'NO');
  const main=document.querySelector('.admin-act-column')!;await change(field('Map selection',main),'UNRESTRICTED');await change(field('Location',main),'');
  assert.equal(document.querySelector('form')!.checkValidity(),true);await click('Review Event draft');
  assert.equal(reviews.length,1);assert.deepEqual(reviews[0].gameConfig.maps,{selectionMode:'UNRESTRICTED',pool:[]});
 });
});

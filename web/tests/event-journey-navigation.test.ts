import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {EventDetails} from '../src/ui/EventDetails';
import type {EventDetail,MatchRecord} from '../src/domain/league';

const hour=3600000;
async function setup(){
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('app')!);
 const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('Reviewer','','K7M4Q9');await repository.enterSeason();
 const opened:string[]=[],requests:string[]=[];
 const props={repository,snapshot:await repository.load(),preview:false,busy:false,openEvent:()=>{},openMatch:(id:string)=>opened.push(id),openPlayer:()=>{},navigate:()=>{},enter:()=>{},
  act:async(action:()=>Promise<unknown>)=>{await action();return true;},onUpdated:()=>{},
  roundoffState:{status:'loading' as const,request:()=>requests.push('roundoff'),retry:()=>{}}};
 const base=await repository.event('E001');
 const render=(data:EventDetail,extra={})=>act(async()=>root.render(React.createElement(EventDetails,{...props,...extra,data})));
 const close=async()=>{await act(async()=>root.unmount());dom.window.close();};
 return {root,repository,props,base,render,close,opened,requests};
}
/** An Event with every schedule boundary placed relative to now, so the visible phase is chosen by the existing dates. */
function scheduled(base:EventDetail,phase:'registration'|'warmup'|'checkin'|'underway'|'concluded',viewer:Partial<EventDetail['viewer']>={},matches:MatchRecord[]=[]):EventDetail{
 const now=Date.now(),offset={registration:0,warmup:30,checkin:49.5,underway:51,concluded:60}[phase];
 const at=(h:number)=>new Date(now+(h-offset)*hour).toISOString();
 return {...base,matches,viewer:{...base.viewer,...viewer},
  event:{...base.event,status:phase==='concluded'?'COMPLETED':'PUBLISHED',warmupEnabled:true,signupOpensAt:at(-1),signupDeadlineAt:at(49),
   warmupOpensAt:at(24),warmupClosesAt:at(48),checkInOpensAt:at(49),checkInClosesAt:at(50),startsAt:at(50),officialMatchIds:matches.map(m=>m.matchId),
   viewer:{...base.event.viewer,...viewer} as EventDetail['event']['viewer']}};
}
const tabs=()=>[...document.querySelectorAll<HTMLButtonElement>('[role=tab]')];
const tab=(label:string)=>tabs().find(t=>t.textContent===label)!;
const phases=()=>Object.fromEntries(tabs().map(t=>[t.textContent,t.dataset.phase]));
const selected=()=>document.querySelector('[role=tab][aria-selected=true]')?.textContent;
const nextStep=()=>document.querySelector<HTMLButtonElement>('.next-strip button');
const strip=()=>document.querySelector('.next-strip')?.textContent??'';
const registered={rsvp:'YES' as const,signupState:'CONFIRMED' as const,attendanceStatus:'NOT_CHECKED' as const};

test('primary Event tabs follow the journey and omit an unconfigured Warmup',async()=>{
 const ui=await setup();try{
  await ui.render(scheduled(ui.base,'registration'));
  assert.deepEqual(tabs().map(t=>t.textContent),['Call to Arms','Warmup','Main Battle','Command Post','Imperial Verdict']);
  assert.equal(document.querySelector('.war-fields'),null,'War Effort is no longer a parent tab');
  const noWarmup=scheduled(ui.base,'registration');
  await ui.render({...noWarmup,event:{...noWarmup.event,warmupEnabled:false}});
  assert.deepEqual(tabs().map(t=>t.textContent),['Call to Arms','Main Battle','Command Post','Imperial Verdict']);
 }finally{await ui.close();}
});

test('the Imperial Verdict stays sealed until the Event starts, then opens without reading early',async()=>{
 const ui=await setup();try{
  await ui.render(scheduled(ui.base,'checkin',registered));
  assert.equal(tab('Imperial Verdict').dataset.phase,'locked');
  assert.match(tab('Imperial Verdict').dataset.reason!,/^Opens when the Event starts, /);
  assert.match(document.getElementById(tab('Imperial Verdict').getAttribute('aria-describedby')!)!.textContent!,/Locked\. Opens when the Event starts/);
  await act(async()=>tab('Imperial Verdict').click());
  assert.equal(selected(),'Imperial Verdict');
  assert.match(document.querySelector('.verdict-sealed')!.textContent!,/^Glory is yet to be earned\.$/);
  assert.ok(document.querySelector('.verdict-sealed .imperial-seal'));
  assert.equal(document.querySelector('.event-roundoff,.podium,.event-points'),null,'no empty standings, podium or honours');
  assert.deepEqual(ui.requests,[],'a sealed Verdict requests no Roundoff');
  await ui.render(scheduled(ui.base,'underway',{...registered,attendanceStatus:'CHECKED_IN'}));
  assert.equal(document.querySelector('.verdict-sealed'),null);
  assert.notEqual(tab('Imperial Verdict').dataset.phase,'locked');
  await act(async()=>tab('Imperial Verdict').click());
  assert.deepEqual(ui.requests,['roundoff']);
 }finally{await ui.close();}
});

test('living navigation separates the current phase from the selected tab',async()=>{
 const ui=await setup();try{
  const expected={
   registration:{'Call to Arms':'active','Warmup':'upcoming','Main Battle':'upcoming','Imperial Verdict':'locked'},
   warmup:{'Call to Arms':'complete','Warmup':'active','Main Battle':'upcoming','Imperial Verdict':'locked'},
   checkin:{'Call to Arms':'complete','Warmup':'complete','Main Battle':'active','Imperial Verdict':'locked'},
   underway:{'Call to Arms':'complete','Warmup':'complete','Main Battle':'active','Imperial Verdict':'available'},
   concluded:{'Call to Arms':'complete','Warmup':'complete','Main Battle':'complete','Imperial Verdict':'active'},
  } as const;
  for(const [phase,marks] of Object.entries(expected)){
   await ui.render(scheduled(ui.base,phase as keyof typeof expected,registered));
   const shown=phases();for(const [label,state] of Object.entries(marks))assert.equal(shown[label],state,phase+' · '+label);
   assert.equal(selected(),'Call to Arms','the phase never moves the selected tab');
   assert.equal(tab('Call to Arms').dataset.mark,'complete','registration is the one finished step');assert.equal(tab('Warmup').dataset.mark,'none','a phase that is over is no step of this player');
   const active=tabs().find(t=>t.dataset.phase==='active')!;
   assert.match(document.getElementById(active.getAttribute('aria-describedby')!)?.textContent??'',/current phase/);
   assert.ok(tabs().every(t=>['none','locked','complete'].includes(t.dataset.mark!)));
  }
 }finally{await ui.close();}
});

test('contextual participation actions appear where the player is, without forcing navigation',async()=>{
 const ui=await setup();try{
  await ui.render(scheduled(ui.base,'warmup',registered));
  await act(async()=>tab('Command Post').click());
  assert.match(strip(),/^Registered.*Check-in opens/);assert.equal(nextStep(),null,'while waiting only the time is told');
  const challenge=scheduled(ui.base,'warmup',registered);
  await ui.render({...challenge,warmup:{...challenge.warmup!,mode:'RIGID',challengeOpen:true,challenges:[],eligibleOpponents:[{playerId:'other',steamName:'Other'}]}} as EventDetail);
  assert.equal(nextStep()?.textContent,'Challenge a player');
  await act(async()=>nextStep()!.click());assert.equal(selected(),'Warmup');assert.equal(nextStep(),null,'the table offers it itself');
  // Time passing into check-in does not switch tabs; Draw Steel is offered in place.
  await ui.render(scheduled(ui.base,'checkin',registered));
  assert.equal(selected(),'Warmup');assert.equal(nextStep()?.textContent,'Draw Steel · Check in');
  await act(async()=>tab('Main Battle').click());assert.equal(nextStep()?.textContent,'Draw Steel · Check in');
  await act(async()=>tab('Warmup').click());
  await ui.repository.rsvp('E001','YES');
  await act(async()=>nextStep()!.click());
  assert.equal((await ui.repository.event('E001')).viewer.attendanceStatus,'CHECKED_IN');
  assert.equal(selected(),'Warmup','no tab switches by itself');
  // Underway: the player's next Battle is one action away from other tabs.
  const battle={matchId:'M-next',eventId:'E001',format:'TWO_V_TWO',status:'READY',scoringAct:'MAIN',participants:[{playerId:ui.base.viewer.playerId,steamName:'You',team:1}]} as unknown as MatchRecord;
  await ui.render(scheduled(ui.base,'underway',{...registered,attendanceStatus:'CHECKED_IN'},[battle]));
  await act(async()=>tab('Main Battle').click());assert.equal(document.querySelector('.event-main-match .encounter-actions button'),null,'the strip carries the one action');
  await act(async()=>tab('Call to Arms').click());
  assert.equal(nextStep()?.textContent,'Enter Field of Battle');
  await act(async()=>nextStep()!.click());assert.deepEqual(ui.opened,['M-next']);
  // Completion during a visit never overrides the selected tab.
  await ui.render(scheduled(ui.base,'concluded',{...registered,attendanceStatus:'CHECKED_IN'}));
  assert.equal(selected(),'Call to Arms');assert.equal(document.querySelector('.next-strip'),null);
  await act(async()=>tab('Imperial Verdict').click());assert.equal(selected(),'Imperial Verdict');
 }finally{await ui.close();}
});

test('late registration raises the banner from any tab and is confirmed on the Call to Arms during the Warmup',async()=>{
 const ui=await setup();try{
  const late=scheduled(ui.base,'warmup',{rsvp:'UNANSWERED',signupState:'NONE',attendanceStatus:'NOT_CHECKED'});
  await ui.render(late);
  assert.equal([...document.querySelectorAll('button')].filter(b=>b.textContent==='Raise Banner · Register').length,1,'offered once');
  const raise=nextStep()!;
  await act(async()=>raise.click());
  assert.equal((await ui.repository.event('E001')).viewer.rsvp,'YES');
  assert.equal(selected(),'Call to Arms','the proof stands in the strip');
  await ui.repository.rsvp('E001','NO');
  await ui.render(late);await act(async()=>tab('Command Post').click());
  assert.equal(nextStep()?.textContent,'Raise Banner · Register');
  await act(async()=>nextStep()!.click());
  assert.equal(selected(),'Command Post','nobody is led away from where they are');
  const open=scheduled(ui.base,'checkin',{rsvp:'UNANSWERED',signupState:'NONE',attendanceStatus:'NOT_CHECKED'});
  await ui.render({...open,event:{...open.event,signupDeadlineAt:new Date(Date.now()+hour).toISOString()}});
  await act(async()=>tab('Warmup').click());
  assert.equal(nextStep()?.textContent,'Raise Banner · Register','late registration is offered on the Warmup tab too');
  const closed=scheduled(ui.base,'checkin',{rsvp:'UNANSWERED',signupState:'NONE',attendanceStatus:'NOT_CHECKED'});
  await ui.render({...closed,event:{...closed.event,signupDeadlineAt:new Date(Date.now()-60000).toISOString()}});
  assert.equal(nextStep(),null,'the registration deadline still applies');
 }finally{await ui.close();}
});
test('an outstanding signed Warmup stays available alongside Main Battle and Scouts links directly to the audit',async()=>{
 const ui=await setup();
 try{
  const p={playerId:ui.base.viewer.playerId,steamName:'You',team:1};
  const match:MatchRecord={matchId:'W1',format:'ONE_V_ONE',scoringAct:'WARMUP',status:'READY',participants:[p]};
  const data=scheduled(ui.base,'underway',registered,[match,{...match,matchId:'M1',scoringAct:'MAIN',status:'COMPLETED',officialWinningPlayerIds:[p.playerId]}]);
  const opened:unknown[]=[];
  await ui.render(data,{openMatch:(...args:unknown[])=>opened.push(args)});
  assert.equal(tab('Warmup').dataset.phase,'available');
  assert.equal(tab('Warmup').dataset.attention,'true');
  await act(async()=>tab('Warmup').click());
  await act(async()=>document.querySelector<HTMLButtonElement>('.bouts .event-pairing')!.click());
  await act(async()=>tab('Command Post').click());
  assert.ok(document.querySelector('[aria-label="The Council"]'));
  const book=[...document.querySelectorAll('button')].find(b=>b.textContent?.includes('My Chronicle'))!;
  await act(async()=>book.click());
  assert.ok(document.querySelector('dialog.relationship-chronicle-dialog'));
  await act(async()=>document.querySelector<HTMLButtonElement>('.chronicle-close')!.click());
  const report=document.querySelector('[aria-label="Scouts’ Report"]')!;
  assert.doesNotMatch(report.textContent!,/Treasury|Gold rewards/);
  assert.doesNotMatch(report.textContent!,/The Season Campaign|View result/);
  assert.equal(report.querySelectorAll('.dispatch button').length,1);
  assert.ok(report.querySelector('.scout-crier img'));
  assert.doesNotMatch(report.querySelector('.dispatch')!.textContent!,/Main Battle/);
  const audit=[...report.querySelectorAll('button')].find(button=>button.textContent?.includes('War Audit'))!;
  await act(async()=>audit.click());
  assert.deepEqual(opened,[['W1'],['M1',true]]);
 }finally{await ui.close();}
});

test('completed Event opens on the Verdict once and keeps explicit and manual choices',async()=>{
 const ui=await setup();try{
  const data=scheduled(ui.base,'concluded',registered);
  await ui.render(data);
  assert.equal(selected(),'Imperial Verdict');
  assert.equal(tab('Imperial Verdict').dataset.unlocked,'true');
  for(const button of tabs()){
   await act(async()=>button.click());await ui.render({...data});
   assert.equal(selected(),button.textContent);
   assert.equal(document.querySelector('.next-strip'),null);
   assert.doesNotMatch(document.querySelector('.event-details')!.textContent!,/Witness the Imperial Verdict/);
  }
  await ui.render(data,{selectedTab:'main'});assert.equal(selected(),'Main Battle');
  await ui.render({...data,event:{...data.event,eventId:'another'}},{key:'new'});
  assert.equal(selected(),'Imperial Verdict');
 }finally{await ui.close();}
});

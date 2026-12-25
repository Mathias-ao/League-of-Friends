import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {SeasonAdministration} from '../src/ui/SeasonAdministration';
import {seasonCreation} from '../src/domain/seasonAdministration';
import {emptySnapshot,type LeagueRepository} from '../src/domain/league';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
test('Season creation validates effective dates and retains the supplied retry identity',()=>{
 assert.throws(()=>seasonCreation('','2099-01-01','2099-02-01','id'),/name/);
 assert.throws(()=>seasonCreation('Next','2099-02-01','2099-01-01','id'),/after/);
 assert.equal(seasonCreation(' Next ','2099-01-01T00:00Z','2099-02-01T00:00Z','same-id').requestId,'same-id');
});
test('pre-Season admin UI reads setup, confirms separately, prevents double submission and disappears on role loss',async()=>{
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!);
 let uid='admin',reads=0;const calls:unknown[]=[];
 const repository:LeagueRepository=Object.assign(new PreviewLeagueRepository(),{
  currentAuthUid:()=>uid,seasonSetup:async()=>{reads++;return {schemaVersion:'AOF_SEASON_ADMINISTRATION_1',activeSeasonId:null,seasons:[{seasonId:'next',name:'Next campaign',status:'DRAFT',startsAt:'2099-01-01T00:00Z',endsAt:'2099-02-01T00:00Z'}]};},
  activateSeason:async(...args:unknown[])=>{calls.push(args);}
 });
 const snapshot={...emptySnapshot(),membership:'ACTIVE' as const,viewer:{playerId:'admin',steamName:'Emperor',role:'ADMIN'}};
 const props={snapshot,repository,preview:false,busy:false,authUid:'admin',act:async(action:()=>Promise<void>)=>{await action();return true;}};
 try{
  await act(async()=>root.render(React.createElement(SeasonAdministration,props)));
  assert.equal(reads,1);assert.match(document.body.textContent!,/No Season is currently active/);
  const button=(label:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===label)!;
  await act(async()=>button('Review activation').click());assert.equal(calls.length,0);
  await act(async()=>{const confirm=button('Confirm Season activation');confirm.click();confirm.click();});
  assert.equal(calls.length,1);assert.equal((calls[0] as string[])[0],'next');assert.ok((calls[0] as string[])[1]);
  await act(async()=>root.render(React.createElement(SeasonAdministration,{...props,snapshot:{...snapshot,viewer:{...snapshot.viewer,role:'PLAYER'}}})));
  assert.equal(document.querySelector('.season-administration'),null);
  uid='other';await act(async()=>root.render(React.createElement(SeasonAdministration,props)));
  assert.equal(document.querySelector('.season-administration'),null);
 }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('closing lists what is unfinished, then names the Champion; opening shows and sends the Gold approval',async()=>{
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!);
 const calls:unknown[][]=[];let blocked=true,active:string|null='one';
 const policy={policyId:'FINAL_EVENT_2',warmupCompletion:5,warmupVictoryCompletion:10,mainService:20,bye:10,imperialParticipation:10,victory:{PUNCHING_UP:30,EQUAL:20,PUNCHING_DOWN:10}};
 const repository:LeagueRepository=Object.assign(new PreviewLeagueRepository(),{currentAuthUid:()=>'admin',
  seasonSetup:async()=>({schemaVersion:'AOF_SEASON_ADMINISTRATION_1' as const,activeSeasonId:active,mayGovern:true,
   goldPolicy:{fingerprint:'gold-print',mainVictory:50,mainImperialVictory:10,policy},
   seasons:[{seasonId:'one',name:'The First',status:active?'ACTIVE':'COMPLETED',startsAt:null,endsAt:null},{seasonId:'two',name:'The Second',status:'DRAFT',startsAt:null,endsAt:null,plannedMainEvents:9}]}),
  seasonClosing:async()=>({seasonId:'one',name:'The First',mainEventsPlayed:8,plannedMainEvents:9,emperor:null,championPlayerIds:['p'],
   blockers:blocked?[{kind:'EVENT',eventId:'e',matchId:null,eventTitle:'Last muster',message:'This Event is still a draft. Hold it or cancel it.',cancellable:true},{kind:'RECKONING',eventId:'f',matchId:'m',eventTitle:'Great field',message:'The Reckoning is still collecting testimony.',endsAt:'2099-01-02T03:04:00Z'}]:[],
   notices:[{eventId:'g',eventTitle:'Quiet muster',message:'A Bye is not reviewed.'}],
   standings:[{rank:1,playerId:'p',steamName:'Halvar',leaguePoints:12,mainEventWins:2,warmupWins:0}]}),
  cancelEvent:async(...args:unknown[])=>{calls.push(['cancel',...args]);blocked=false;},closeSeason:async(...args:unknown[])=>{calls.push(['close',...args]);active=null;},
  activateSeason:async(...args:unknown[])=>{calls.push(['open',...args]);}});
 const snapshot={...emptySnapshot(),membership:'ACTIVE' as const,viewer:{playerId:'admin',steamName:'Emperor',role:'ADMIN'}};
 const button=(label:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===label) as HTMLButtonElement;
 const click=(label:string)=>act(async()=>{button(label).click();});
 try{
  await act(async()=>root.render(React.createElement(SeasonAdministration,{snapshot,repository,preview:false,busy:false,authUid:'admin',act:async(action:()=>Promise<void>)=>{await action();return true;}})));
  assert.equal(button('Review activation').disabled,true,'one Season at a time');
  await click('Review closing');
  assert.match(document.body.textContent!,/8 of 9 planned Main Events/);assert.match(document.body.textContent!,/Last muster/);
  assert.match(document.body.textContent!,/still collecting testimony\. It ends by itself on \w{3}, /);assert.match(document.body.textContent!,/Quiet muster — A Bye is not reviewed/);
  assert.doesNotMatch(document.body.textContent!,/Champion/);assert.equal(button('Close the Season').disabled,true);
  const reason=document.querySelector('textarea')!;
  await act(async()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(reason,'It will not be held.');reason.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
  await click('Cancel this Event');
  assert.match(document.body.textContent!,/Halvar · 12.*Champion of The First/);
  await click('Close the Season');assert.deepEqual(calls.map(call=>call.slice(0,2)),[['cancel','e'],['close','one']]);
  await click('Review activation');
  assert.match(document.body.textContent!,/you approve the policy FINAL_EVENT_2/);assert.match(document.body.textContent!,/Main Event victory50/);
  await click('Confirm Season activation');assert.deepEqual([calls[2][0],calls[2][1],calls[2][3]],['open','two','gold-print']);
 }finally{await act(async()=>root.unmount());dom.window.close();}
});

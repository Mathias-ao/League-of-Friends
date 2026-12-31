import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {CouncilRecord} from '../src/ui/CouncilRecord';
import {renderToStaticMarkup} from 'react-dom/server';
import {CouncilField} from '../src/ui/CouncilField';
import {visibleCouncil,councilEnabled,type CouncilView} from '../src/domain/council';
import type {MatchRecord} from '../src/domain/league';

const choices=['Honourable Conduct','Worthy Adversary'].map((name,i)=>({name,recipient:'b',revision:String(i)}));
const view:CouncilView={state:'OPEN',choices,eventId:'e',owner:'a',detailsAvailable:true,expiresAt:100,pending:false};
test('conditional actions are erased for veiled or expired views and foreign responses rejected',()=>{
 const env={VITE_AOF_COUNCIL:'private-e2e-v1',VITE_FIREBASE_PROJECT_ID:'age-of-friends-staging-eu',VITE_FIREBASE_REGION:'europe-west1'};
 assert.ok(councilEnabled(env));assert.ok(!councilEnabled({...env,VITE_USE_EMULATORS:'true'}));
 for(const k of Object.keys(env))assert.ok(!councilEnabled({...env,[k]:undefined}));
 assert.throws(()=>visibleCouncil(view,'b','e',true,1));
 assert.throws(()=>visibleCouncil(view,'a','other',true,1));
 for(const [open,at] of [[false,1],[true,100]] as const){
  assert.deepEqual(visibleCouncil(view,'a','e',open,at).choices,[choices[0]]);
  const hidden=visibleCouncil({...view,state:'SEALED',choices:[choices[1]]},'a','e',open,at);
  assert.equal(hidden.state,'HELD');assert.deepEqual(hidden.choices,[]);
  const stale={...view,state:'STALE' as const,choices:[]};
  assert.equal(visibleCouncil(stale,'a','e',open,at).state,'HELD');
  assert.equal(visibleCouncil({...stale,universalSeal:true},'a','e',open,at).state,'STALE');
  assert.equal(visibleCouncil({...view,state:'SEALED',choices:[choices[0]]},'a','e',open,at).state,'SEALED');
 }
 assert.equal(visibleCouncil(view,'a','e',true,1).choices.length,2);
});
test('select a shield, choose and confirm once. Teams, FFA and unavailable states stay distinct',async()=>{
 const dom=new JSDOM('<div id="root"></div>');
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 Object.assign(dom.window.HTMLDialogElement.prototype,{showModal(){this.open=true;},close(){this.open=false;}});
 const root=createRoot(document.getElementById('root')!),sealed:unknown[]=[];
 const m:MatchRecord={matchId:'m',format:'TWO_V_TWO',status:'COMPLETED',officialWinningPlayerIds:['a','c'],
  participants:['a','b','c','d'].map((playerId,i)=>({playerId,team:i%2+1,steamName:playerId}))};
 const render=(v:CouncilView,match=m)=>act(async()=>root.render(React.createElement(CouncilField,{matches:[match],owner:'a',view:v,seal:c=>sealed.push(c)})));
 const click=async(selector:string)=>act(async()=>document.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  await render(view);
  assert.equal(document.querySelectorAll('.team-standard').length,2);
  assert.equal(document.querySelectorAll('[data-fallen]').length,0);
  assert.equal(document.querySelectorAll('.council-seat:enabled').length,1);
  assert.ok(document.querySelector('[aria-label="More declarations available"]'));
  await click('.council-seat:enabled');assert.ok(document.querySelector('.council-seal:disabled'));
  await click('fieldset button:last-child');assert.deepEqual(sealed,[]);
  await click('.council-seal');assert.deepEqual(sealed,[choices[1]]);
  await render({...view,state:'SEALED',choices:[choices[1]]});
  assert.ok(document.querySelector('[aria-label="Your sealed choice"]'));
  assert.equal(document.querySelectorAll('.council-seat:enabled').length,0);
  await render({...view,state:'STALE',choices:[]},{...m,format:'FFA'});
  assert.equal(document.querySelectorAll('.team-standard,.council-seat:enabled,.council-arms>svg').length,0);
  const v={...view,audience:['a','b'],choices:[{name:'Broken Trust',revision:'r',recipient:'b',phrases:['I counted on support.'],battleId:'m',until:99}]};
  await render(v);await click('.council-seat:enabled');await click('fieldset button');
  assert.ok(document.querySelector('.council-seal:disabled'));
  await click('fieldset:last-of-type button');await click('.council-seal');
  assert.deepEqual(sealed[1],{name:'Broken Trust',recipient:'b',revision:'r',words:'I counted on support.'});
  assert.throws(()=>visibleCouncil(v,'a','e',true,100));
  const entry={author:'a',recipient:'b',name:'Broken Trust',words:'I counted on support.',battleId:'m',slot:'grievance' as const,at:1,corrected:true};
  const entries=[entry,{...entry,author:'b',recipient:'a',slot:'reply' as const,name:'Reply',words:'I understood differently.'}];
  await render({...v,entries,choices:[]});
  assert.equal(document.querySelector('.council-record'),null);
  assert.equal(document.querySelectorAll('.council-dispatch').length,1);
  await click('.council-seat:enabled');
  assert.match(document.querySelector('.council-record')!.textContent!,/I understood differently/);
  assert.equal(document.querySelector('.council-seal'),null);
  for(const owner of ['a','b','c']){
   const html=renderToStaticMarkup(React.createElement(CouncilRecord,{view:{...v,owner,entries},matches:[m]}));
   if(owner==='c')assert.equal(html,'');
   else {assert.match(html,/I counted on support/);assert.match(html,/I understood differently/);assert.match(html,/record corrected/);}
  }
 }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('the veil and expiry remove recorded choices while signed words remain attributed',()=>{
 const names=['Honourable Conduct','Worthy Adversary','Faithful Companion','Olive Branch','Broken Trust','Malice','Other grievance'];
 const speech={...view,audience:['a','b'],choices:names.map(name=>({name,recipient:'b',revision:name,until:80}))};
 const offered=(open:boolean,time:number)=>visibleCouncil(speech,'a','e',open,time).choices.map(c=>c.name);
 assert.deepEqual(offered(false,1),['Honourable Conduct']);
 assert.deepEqual(offered(true,1),names);
 assert.deepEqual(offered(true,80),[]);
 assert.throws(()=>offered(true,100));
});

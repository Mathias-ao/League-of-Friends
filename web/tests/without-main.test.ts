import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {renderToStaticMarkup} from 'react-dom/server';
import {serverAnswers} from './support/serverAnswers';
import {MainPairingControls} from '../src/ui/EmperorControls';
import {ImperialVerdict} from '../src/ui/ImperialVerdict';
import {nextStep} from '../src/domain/nextStep';
import type {EventDetail} from '../src/domain/league';

const now=Date.parse('2026-12-29T12:00:00Z');
test('an Event nobody can play a main Battle in is closed quietly, with a reason and its consequences',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!),calls:unknown[]=[];
  const data=serverAnswers('main-not-possible').emperor.eventEssential,button=(label:string)=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(row=>row.textContent===label);
  const render=(event:EventDetail)=>act(async()=>root.render(React.createElement(MainPairingControls,{data:event,now,busy:false,onUpdated:()=>{},act:async action=>{await action();return true;},
    repository:{markEventAttendance:async()=>{},concludeEventWithoutMain:async(...args:unknown[])=>{calls.push(args);}} as never})));
  try{
    await render(data);
    const way=button('Close without a main Battle')!;assert.equal(way.disabled,true,'a reason comes first');assert.doesNotMatch(way.className,/primary/);
    await act(async()=>{const field=document.querySelector('textarea')!;Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value')!.set!.call(field,'Only one came.');field.dispatchEvent(new window.Event('input',{bubbles:true}));});
    await act(async()=>way.click());assert.equal(calls.length,0);
    assert.match(document.querySelector('.admin-consequential')!.textContent!,/Warmup results and their points stay\..*Nobody wins the main Battle.*cannot be undone/);
    await act(async()=>button('Close the Event')!.click());
    assert.deepEqual(calls,[[data.event.eventId,data.finalisation!.revision,'Only one came.']]);
    const open=data.finalisation!.withoutMain!;assert.ok(!open.closed);
    await render({...data,finalisation:{...data.finalisation!,withoutMain:{...open,allowed:false,blockers:[{kind:'WARMUP_OPEN',message:'Warmups are still open.'}]}}});
    assert.equal(button('Close without a main Battle'),undefined);assert.match(document.body.textContent!,/becomes possible once this is settled: Warmups are still open\./);
    await render({...data,finalisation:{...data.finalisation!,withoutMain:{...open,present:2,allowed:false}}});
    assert.equal(document.querySelector('.close-without-main'),null,'two are there: the draw is the way');
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('its Verdict says plainly that the main Battle did not take place and crowns nobody',()=>{
  for(const viewer of ['player','member','emperor'] as const){
    const {eventEssential:{event,matches},eventRoundoff:{roundoff}}=serverAnswers('closed-without-main')[viewer];
    const html=renderToStaticMarkup(React.createElement(ImperialVerdict,{roundoff,rows:roundoff.points,viewer:viewer==='player'?'id-ada':'id-cleo',players:new Map(),final:false,status:'',leaders:['X'],battles:matches,openMatch:()=>{},suspended:false}));
    assert.match(html,/The main Battle of this Event did not take place\./);assert.match(html,/ won</);
    assert.doesNotMatch(html,/podium|laurel|wins the Event|provisional|Only one player came/i,viewer);
    assert.equal(nextStep({event,battles:matches,viewerId:'id-ada'},now)!.text,'Closed without a main Battle');
  }
});

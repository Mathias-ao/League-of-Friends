import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import type {LeagueRepository} from '../src/domain/league';
import {retainerSummaryEnabled,summaryKinds} from '../src/domain/retainerSummary';
import {RetainerSummaryPanel} from '../src/ui/RetainerSummaryPanel';

test('default off; once on, all three summaries are asked for, before and after the opening',()=>{
  const env={VITE_USE_EMULATORS:'true',VITE_FIREBASE_PROJECT_ID:'demo-test'};
  assert.equal(retainerSummaryEnabled(env),false);
  assert.equal(retainerSummaryEnabled({...env,VITE_AOF_RETAINER_DISCLOSURE:'v1'}),true);
  assert.deepEqual(summaryKinds,['IDENTITY','PERSONALITY','REPUTATION']);
});

test('each summary reads alone: a sealed one stays local, pending reads Developing, nothing else is shown',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const asked:string[]=[];
  let failTransport=false;
  const repository={retainerSummary:async(playerId:string,kind:string)=>{
    asked.push(playerId+':'+kind);
    if(kind==='PERSONALITY')throw failTransport?Object.assign(Error('Timeout'),{code:'functions/deadline-exceeded'}):
      Object.assign(Error('That Retainer summary is not open.'),{code:'functions/failed-precondition'});
    if(kind==='REPUTATION')return {version:'v',playerId,summary:kind,state:'PENDING'};
    return {version:'v',playerId,summary:kind,state:'AVAILABLE',identity:{id:'i',name:'The Steadfast'}};
  }} as unknown as LeagueRepository;
  const root=createRoot(dom.window.document.getElementById('app')!);
  await act(async()=>root.render(React.createElement(RetainerSummaryPanel,{repository,playerId:'p'})));
  const text=dom.window.document.body.textContent!;
  assert.match(text,/The Steadfast/);
  assert.match(text,/Not open to you yet\. Retry/);
  assert.match(text,/Reputation.*Developing/);
  assert.doesNotMatch(text,/Rivalry|Bond|Chronicle/);
  failTransport=true;
  const retry=dom.window.document.querySelector<HTMLButtonElement>('[role=alert] button')!;
  await act(async()=>retry.click());
  assert.match(dom.window.document.body.textContent!,/Summary unavailable\. Retry/);
  await act(async()=>root.render(React.createElement(RetainerSummaryPanel,{repository,playerId:'q'})));
  assert.deepEqual(asked.filter(a=>a.startsWith('q:')).sort(),['q:IDENTITY','q:PERSONALITY','q:REPUTATION']);
  assert.doesNotMatch(dom.window.document.body.textContent!,/Rivalry|Bond|Chronicle/);
  await act(async()=>root.unmount());dom.window.close();
});

test('another player’s Personality reads as a direction, and as Developing without one',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const axis=(name:string,status:string,direction:string|null)=>({axis:name,labels:[name+' left',name+' right'],status,direction,maturity:'EMERGING',variable:false});
  const repository={retainerSummary:async(playerId:string,summary:string)=>summary==='PERSONALITY'?{version:'v',playerId,summary,state:'AVAILABLE',
    sliders:[axis('A','READY','LEFT'),axis('B','READY','BALANCED'),axis('C','READY','RIGHT'),axis('D','DEVELOPING',null)]}:{version:'v',playerId,summary,state:'PENDING'}} as unknown as LeagueRepository;
  const root=createRoot(dom.window.document.getElementById('app')!);
  await act(async()=>root.render(React.createElement(RetainerSummaryPanel,{repository,playerId:'p'})));
  assert.deepEqual([...dom.window.document.querySelectorAll('.summary-axis small')].map(row=>row.textContent),['Toward A left','Balanced','Toward C right','Developing']);
  await act(async()=>root.unmount());dom.window.close();
});

test('a neutral or pending public identity cannot add a second player title to the Emperor',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const repository={retainerSummary:async(playerId:string,summary:string)=>({version:'v',playerId,summary,
    ...(playerId==='pending'?{state:'PENDING'}:{state:'AVAILABLE',identity:playerId==='earned'?{id:'EAGLE_1',name:'Eagle'}:{id:'RETAINER',name:'Retainer'}})})} as unknown as LeagueRepository;
  const root=createRoot(document.getElementById('app')!);
  const show=async(playerId:string,emperor:boolean)=>{
    await act(async()=>root.render(React.createElement(RetainerSummaryPanel,{repository,playerId,part:'identity',emperor})));
    return document.body.textContent!;
  };
  try{
    for(const id of ['neutral','pending']){
      assert.match(await show(id,false),/Retainer/);
      assert.doesNotMatch(await show(id,true),/Retainer/);
    }
    assert.match(await show('earned',true),/Eagle/);
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {emptySnapshot,type LeagueRepository,type LeagueSnapshot} from '../src/domain/league';
import {RetainerGallery} from '../src/ui/RetainerGallery';
import {ReputationRelief} from '../src/ui/ReputationRelief';

function mount(){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,
    HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  return {dom,root:createRoot(dom.window.document.getElementById('app')!)};
}

test('gallery shows one Retainer at a time, in name order, and reads nothing concealed',async()=>{
  const {dom,root}=mount(),opened:string[]=[],touched:string[]=[];
  // Any repository access beyond the mode would be a read before the Grand Opening.
  const repository=new Proxy({mode:'live'},{get:(target,key)=>{touched.push(String(key));return Reflect.get(target,key);}}) as unknown as LeagueRepository;
  const snapshot={...emptySnapshot(),membership:'ACTIVE',viewer:{playerId:'b',steamName:'Brida'},
    players:[{playerId:'c',steamName:'Cedric'},{playerId:'a',steamName:'Aldric'},{playerId:'b',steamName:'Brida'}]} as unknown as LeagueSnapshot;
  await act(async()=>root.render(React.createElement(RetainerGallery,{snapshot,repository,openPlayer:id=>opened.push(id)})));
  const document=dom.window.document,rail=[...document.querySelectorAll<HTMLButtonElement>('.retainer-banner')];
  assert.deepEqual(rail.map(button=>button.querySelector('span:last-child')!.textContent),['Aldric','Brida','Cedric']);
  assert.equal(document.querySelector('.retainer-name')!.textContent,'Brida','the viewer holds the wall first');
  await act(async()=>rail[0].click());
  assert.equal(document.querySelector('.retainer-name')!.textContent,'Aldric');
  assert.equal(rail[0].getAttribute('aria-pressed'),'true');
  await act(async()=>document.querySelector<HTMLButtonElement>('.retainer-open')!.click());
  assert.deepEqual(opened,['a']);
  assert.doesNotMatch(document.body.innerHTML,/personality|reputation|relationship|gallantry|cruelty|chivalry|war room|grand opening/i);
  assert.deepEqual([...new Set(touched)].filter(key=>key!=='mode'),[]);
  await act(async()=>root.unmount());dom.window.close();
});

test('a relief keeps its central symbol at every stage; only the craftsmanship changes',async()=>{
  const {dom,root}=mount(),symbols=new Set<string>(),frames=new Set<string>();
  for(const stage of [null,0,1,2,3,4,5]){
    await act(async()=>root.render(React.createElement(ReputationRelief,{track:'cruelty',stage,label:'Cruelty'})));
    const svg=dom.window.document.querySelector('svg')!;
    symbols.add(svg.querySelector('.relief-symbol')!.innerHTML);
    frames.add(svg.innerHTML);
    assert.doesNotMatch(svg.textContent??'',/\d/);
  }
  assert.equal(symbols.size,1);
  assert.equal(frames.size,6,'stages I-V differ from the plain carving and from each other');
  await act(async()=>root.unmount());dom.window.close();
});

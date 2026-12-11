import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {emptySnapshot,type LeagueRepository,type LeagueSnapshot} from '../src/domain/league';
import {grandOpened,type RetainerStanding} from '../src/domain/retainerStanding';
import {LivingWarRoom} from '../src/ui/LivingWarRoom';

const env={VITE_AOF_RETAINER_REVELATION:'v1',VITE_USE_EMULATORS:'true',VITE_FIREBASE_PROJECT_ID:'demo-test'};
const snapshot={...emptySnapshot(),membership:'ACTIVE',revelation:{open:true,openedAt:null},
  viewer:{playerId:'b',steamName:'Brida'},emperor:{playerId:'e',steamName:'Emma'},
  players:[{playerId:'d',steamName:'Duncan'},{playerId:'e',steamName:'Emma'},{playerId:'b',steamName:'Brida'},{playerId:'a',steamName:'Aldric'}]} as unknown as LeagueSnapshot;

test('the War Room opens only on the server opening, an enabled build and an active viewer',()=>{
  assert.equal(grandOpened(snapshot,env),true);
  assert.equal(grandOpened(snapshot,{}),false);
  assert.equal(grandOpened({...snapshot,revelation:undefined},env),false);
  assert.equal(grandOpened({...snapshot,revelation:{open:false,openedAt:null}},env),false);
  assert.equal(grandOpened({...snapshot,membership:'PENDING'},env),false);
});

test('four acts, then a Living War Room that shows only the viewer\'s own half of a history',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
    localStorage:dom.window.localStorage,requestAnimationFrame:(f:()=>void)=>setTimeout(f,0),IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  const standing:RetainerStanding={version:'AOF_RETAINER_STANDING_V1',ownerPlayerId:'b',complete:true,
    reputation:[{track:'GALLANTRY',state:'ESTABLISHED',stage:2}],
    relationships:[{track:'BOND',direction:'INCOMING',otherPlayerId:'a',state:'ESTABLISHED',stage:3}]};
  let reads=0;
  const repository={mode:'live',onAuthChange:()=>()=>{},currentAuthUid:()=>'u',
    myRetainerStanding:async()=>{reads++;return standing;},myLivingHistory:async()=>{throw Error('unread');}} as unknown as LeagueRepository;
  const root=createRoot(dom.window.document.getElementById('app')!),document=dom.window.document;
  await act(async()=>root.render(React.createElement(LivingWarRoom,{snapshot,repository,openPlayer:()=>{},openMatch:()=>{}})));
  const button=(label:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===label)!;
  const titles=[];
  for(let step=0;step<3;step++){titles.push(document.querySelector('.grand-opening h2')!.textContent);await act(async()=>button('Continue').click());}
  titles.push(document.querySelector('.grand-opening h2')!.textContent);
  assert.deepEqual(titles,['The Opening of the Doors','The Nature of the Retainer','The Company They Keep','Unfinished Business']);
  await act(async()=>button('Enter the War Room').click());
  assert.equal(document.querySelector('.grand-opening'),null);
  assert.ok(button('Revisit the Grand Opening'),'revelation stays revisitable');
  const columns=[...document.querySelectorAll('.war-column')].map(c=>[...c.querySelectorAll('.war-name')].map(b=>b.textContent));
  assert.deepEqual(columns,[['Brida'],['Aldric','Duncan']]);
  assert.equal(document.querySelector('.war-table')?.children.length,3,'there are three architectural bays at rest');
  assert.equal(document.querySelector('.war-parchment'),null,'no permanent relationship panel');
  assert.equal(document.querySelectorAll('.war-trophies strong').length,0,'production has no fabricated trophy holders');
  const chosen=document.querySelector<HTMLButtonElement>('[data-retainer="a"]')!;
  await act(async()=>chosen.click());
  const panel=document.querySelector('.war-parchment')!.textContent!;
  assert.match(panel,/Bond · theirs toward youFealty/);
  assert.doesNotMatch(panel,/Gallantry|Recognised/);
  assert.equal(reads,1,'the room and the ceremony share one standing read');
  await act(async()=>document.querySelector('button[aria-label="Close shared history"]')!.dispatchEvent(
    new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  assert.equal(document.querySelector('.war-parchment'),null);
  assert.equal(document.activeElement,chosen);
  assert.equal(document.querySelector('#war-challenges'),null);
  await act(async()=>chosen.click());
  await act(async()=>button('View challenges').click());
  assert.match(document.querySelector('dialog.war-ledger-drawer[open] .modal-heading')!.textContent!,/Challenges with Aldric/);
  await act(async()=>document.querySelector<HTMLButtonElement>('.war-ledger-drawer button[aria-label="Close dialog"]')!.click());
  assert.ok(document.querySelector('.war-parchment'),'closing the pair ledger returns to the same selection');
  await act(async()=>button('Challenge ledger').click());
  assert.ok(document.querySelector('dialog.war-ledger-drawer[open] #war-challenges'));
  await act(async()=>document.querySelector<HTMLButtonElement>('.war-ledger-drawer button[aria-label="Close dialog"]')!.click());
  assert.equal(document.querySelector('#war-challenges'),null);
  await act(async()=>root.unmount());dom.window.close();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import type {LeagueRepository,PlayerRecord} from '../src/domain/league';
import type {RetainerStanding} from '../src/domain/retainerStanding';
import {RevealedRetainer} from '../src/ui/RevealedRetainer';

const players=[{playerId:'b',steamName:'Brida'},{playerId:'a',steamName:'Aldric'}] as unknown as PlayerRecord[];
const living={version:'AOF_LIVING_HISTORY_PLAYER_V1',ownerPlayerId:'b',selectedIdentityId:'RETAINER',identities:[],
  personality:{status:'REVEALED',sliders:[{axis:'CAUTIOUS_DARING',labels:['Cautious','Daring'],status:'READY',value:70,
    maturity:'EMERGING',tendency:'LEANING_RIGHT',comparableBattles:6,variable:false}]}};
const standing=(relationships:RetainerStanding['relationships']):RetainerStanding=>({version:'AOF_RETAINER_STANDING_V1',
  ownerPlayerId:'b',complete:true,reputation:[{track:'GALLANTRY',state:'ESTABLISHED',stage:2}],relationships});

async function render(value:RetainerStanding,part?:'nature'|'company'){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const repository={mode:'live',onAuthChange:()=>()=>{},currentAuthUid:()=>'u',
    myLivingHistory:async()=>living,myRetainerStanding:async()=>value} as unknown as LeagueRepository;
  const root=createRoot(dom.window.document.getElementById('app')!);
  await act(async()=>root.render(React.createElement(RevealedRetainer,{repository,ownerId:'b',players,part})));
  const text=dom.window.document.body.textContent!;
  await act(async()=>root.unmount());dom.window.close();
  return text;
}

test('before the opening the own profile shows Personality and Reputation and nothing of Relationships (design 00 §4)',async()=>{
  const text=await render(standing(null));
  assert.match(text,/Personality.*Cautious.*Daring/);
  assert.match(text,/Reputation.*Gallantry.*Recognised/);
  assert.doesNotMatch(text,/company you keep|No rivalry|Aldric|Rivalry|Bond/,'veiled is never shown as "none"');
  assert.match(await render(standing(null),'company'),/Not yet revealed\./);
});

test('after the opening the same composition is joined by the Relationships',async()=>{
  const text=await render(standing([{track:'BOND',direction:'INCOMING',otherPlayerId:'a',state:'ESTABLISHED',stage:3}]));
  assert.match(text,/Reputation.*Gallantry/);
  assert.match(text,/The company you keep.*Aldric.*Bond · Aldric’s toward you.*Fealty/);
});

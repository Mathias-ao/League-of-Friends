import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {PersonalLeaf} from '../src/ui/PersonalLeaf';
import type {LeagueRepository,PlayerProfile} from '../src/domain/league';

function setup(){
  const dom=new JSDOM('<div id="root"></div>');
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  return createRoot(dom.window.document.getElementById('root')!);
}
const record=(code:string)=>({code,unit:'APM',value:1});
const profile=(over:Partial<PlayerProfile>={}):PlayerProfile=>({
  player:{playerId:'a',steamName:'Aldric'},lifetime:{competition:null,recordsHeld:['ONE','TWO','THREE','FOUR'].map(record)},
  activeSeason:null,achievements:[],achievementCollection:[],chronicleShowcase:{selectedRecords:[]},opponents:[],teammates:[],...over} as PlayerProfile);
const click=async(label:string)=>act(async()=>{(document.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement).click();});
const shown=()=>[...document.querySelectorAll('.personal-leaf-shown strong')].map(node=>node.textContent);

test('nothing is promoted automatically; the owner keeps up to three and may remove them',async()=>{
  const saved:string[][]=[],root=setup();
  const repository={setShowcasedRecords:async(codes:string[])=>{saved.push(codes);return {codes};}} as unknown as LeagueRepository;
  await act(async()=>root.render(React.createElement(PersonalLeaf,{repository,profile:profile(),freshAwards:new Set<string>()})));
  assert.deepEqual(shown(),[]);
  for(const name of ['One','Two','Three'])await click(`Keep ${name} on your leaf`);
  assert.deepEqual(shown(),['One','Two','Three']);
  await click('Keep Four on your leaf');
  assert.equal(saved.length,3,'a fourth is not sent');
  assert.match(document.body.textContent!,/Remove one first/);
  await click('Remove Two from your leaf');
  assert.deepEqual(saved.at(-1),['ONE','THREE']);
  assert.deepEqual(shown(),['One','Three']);
  await act(async()=>root.unmount());
});

test('a failed save keeps the leaf as it was and says so; a record no longer held is not shown',async()=>{
  const root=setup();
  const repository={setShowcasedRecords:async()=>{throw new Error('You do not currently hold that record.');}} as unknown as LeagueRepository;
  await act(async()=>root.render(React.createElement(PersonalLeaf,{repository,freshAwards:new Set<string>(),
    profile:profile({chronicleShowcase:{selectedRecords:[record('ONE'),record('LOST')]}})})));
  assert.deepEqual(shown(),['One']);
  await click('Keep Two on your leaf');
  assert.deepEqual(shown(),['One']);
  assert.match(document.querySelector('[role="alert"]')!.textContent!,/do not currently hold/);
  await act(async()=>root.unmount());
});

test('honours read oldest first with their dates, and none is invented',async()=>{
  const root=setup(),repository={} as LeagueRepository;
  const award=(awardId:string,name:string,firstAwardedAt:string)=>({awardId,name,description:'',firstAwardedAt});
  await act(async()=>root.render(React.createElement(PersonalLeaf,{repository,freshAwards:new Set<string>(),profile:profile({
    achievementCollection:[award('2','Later','2026-05-01T00:00:00Z'),award('1','Earlier','2026-01-01T00:00:00Z')]})})));
  assert.deepEqual([...document.querySelectorAll('.chronicle-honours strong')].map(n=>n.textContent),['Earlier','Later']);
  assert.equal(document.querySelectorAll('.personal-leaf-ledger button').length,0,'read-only without a write service');
  await act(async()=>root.render(React.createElement(PersonalLeaf,{key:'empty',repository,freshAwards:new Set<string>(),profile:profile()})));
  assert.match(document.querySelector('.chronicle-honours')!.textContent!,/No honour has yet been entered/);
  await act(async()=>root.unmount());
});

test('a High Distinction of several Battles is one entry with its count and where',async()=>{
  const root=setup(),award={awardId:'H',name:'The Seal of Prosperity',description:'',firstAwardedAt:'2026-12-25T10:00:00Z'};
  const show=async(battles:{matchId:string;title:string}[])=>act(async()=>root.render(React.createElement(PersonalLeaf,{repository:{} as LeagueRepository,freshAwards:new Set<string>(),
    profile:profile({achievementCollection:[{...award,battles}]})})));
  const text=()=>document.querySelector('.chronicle-honours li')!.textContent!;
  await show([{matchId:'1',title:'First'}]);assert.match(text(),/The Seal of ProsperityEarned in First\./);
  await show([{matchId:'1',title:'First'},{matchId:'2',title:'First'},{matchId:'3',title:'Second'}]);assert.match(text(),/The Seal of Prosperity ×3Earned in First \(2\), Second\./);
  assert.equal(document.querySelectorAll('.chronicle-honours li').length,1);
  await act(async()=>root.unmount());
});

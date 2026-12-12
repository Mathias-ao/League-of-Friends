import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {createRoot} from 'react-dom/client';
import {PlayerChronicleBook} from '../src/ui/PlayerChronicleBook';
import {PersonalLeaf} from '../src/ui/PersonalLeaf';
import {emptySnapshot,type LeagueRepository,type PlayerProfile,type PlayerChronicleResponse} from '../src/domain/league';

const profile:PlayerProfile={player:{playerId:'owner',steamName:'Retainer'},lifetime:{competition:null},
  activeSeason:null,achievements:[],opponents:[],teammates:[]};
const season={seasonId:'S02',name:'Silver March',status:'ACTIVE'};
type Remembrance=NonNullable<PlayerChronicleResponse['unbroken']>;
const available:Remembrance={version:'AOF_UNBROKEN_REMEMBRANCE_V1',state:'AVAILABLE',remembrances:[
  {id:'AR2_EPITHET_UNBROKEN:S01',seasonId:'S01',status:'ENDED_BY_DEFEAT',streak:5,active:false},
  {id:'AR2_EPITHET_UNBROKEN:S02',seasonId:'S02',status:'DEVELOPING',streak:4,active:true},
]};
function personalLeaf(remembrance?:Remembrance){
  const html=renderToStaticMarkup(React.createElement(PersonalLeaf,{repository:{} as LeagueRepository,
    profile,season,remembrance,freshAwards:new Set()}));
  return new JSDOM(html).window.document;
}

test('the Personal Leaf remembers completed Seasons and updates from current authorized history',()=>{
  let page=personalLeaf(available);
  const section=()=>page.querySelector('[aria-label="The Unbroken remembrance"]')!;
  assert.equal(section().querySelectorAll('li').length,2);
  assert.match(section().textContent!,/S01Unbroken for 5 Games before a defeat/);
  assert.match(section().textContent!,/Silver MarchUnbroken for 4 Games so far/);
  assert.doesNotMatch(page.querySelector('.chronicle-honours')!.textContent!,/The Unbroken/);
  page=personalLeaf({...available,remembrances:[{...available.remembrances[1],status:'CONCLUDED_UNDEFEATED',streak:6,active:false}]});
  assert.equal(section().querySelectorAll('li').length,1);
  assert.match(section().textContent!,/Unbroken for 6 Games as the Season concluded/);
  assert.doesNotMatch(section().textContent!,/S01|before a defeat|so far/);
});

test('missing or empty remembrance shows no ornament, and Pending preserves settled rows',()=>{
  for(const payload of [undefined,{...available,remembrances:[]},{...available,version:'unknown'}]){
    assert.equal(personalLeaf(payload).querySelector('.personal-leaf-remembrance'),null);
  }
  const unresolved=personalLeaf({...available,state:'PENDING',remembrances:[]});
  const unresolvedSection=unresolved.querySelector('.personal-leaf-remembrance')!;
  assert.match(unresolvedSection.querySelector('[role=status]')!.textContent!,/Campaign history is pending/);
  assert.equal(unresolvedSection.querySelectorAll('li').length,0);

  const pending=personalLeaf({...available,state:'PENDING',remembrances:[
    available.remembrances[0],{...available.remembrances[1],streak:null}
  ]});
  const section=pending.querySelector('.personal-leaf-remembrance')!;
  assert.match(section.textContent!,/Unbroken for 5 Games before a defeat/);
  assert.match(section.textContent!,/The verified streak is pending/);
  assert.match(section.querySelector('[role=status]')!.textContent!,/Campaign history is pending/);
  assert.doesNotMatch(section.textContent!,/Unbroken for (null|0) Games/);
});

test('a legacy Chronicle response cannot render a remembrance even on the owner’s bookmark',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
    HTMLDialogElement:dom.window.HTMLDialogElement,localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
  const root=createRoot(document.getElementById('app')!);
  const other={playerId:'other',steamName:'Counterpart'};
  const snapshot={...emptySnapshot(),membership:'ACTIVE' as const,enteredSeason:true,viewer:profile.player,
    players:[profile.player,other],season};
  let reads=0;
  const repository={mode:'live',currentAuthUid:()=> 'signed-in-owner',playerChronicle:async()=>{
    reads++;
    return {success:true,status:'AVAILABLE',chronicle:{ownerPlayerId:profile.player.playerId,pages:[]},names:{},unbroken:available};
  }} as unknown as LeagueRepository;
  try{
    await act(async()=>root.render(React.createElement(PlayerChronicleBook,{repository,sourceProfile:profile,snapshot,
      authUid:'signed-in-owner',initialPagePlayerId:profile.player.playerId,onClose:()=>{}})));
    assert.equal(reads,1);
    assert.ok(document.querySelector('.chronicle-self-page'));
    assert.equal(document.querySelector('.personal-leaf-remembrance'),null);
    await act(async()=>document.querySelector<HTMLButtonElement>('.bookmark-player')!.click());
    assert.ok(document.querySelector('.chronicle-relationship-page'));
    assert.equal(document.querySelector('.personal-leaf-remembrance'),null);
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

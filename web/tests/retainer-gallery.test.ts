import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {emptySnapshot,type LeagueSnapshot} from '../src/domain/league';
import {RetainerGallery} from '../src/ui/RetainerGallery';
import {ProfileHonours} from '../src/ui/ProfileHonours';
import {ReputationRelief} from '../src/ui/ReputationRelief';

function mount(){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,
    HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  return {dom,root:createRoot(dom.window.document.getElementById('app')!)};
}

test('one row, the Emperor first and then by name; choosing a portrait shows that profile below',async()=>{
  const {dom,root}=mount(),shown:string[]=[];
  const snapshot={...emptySnapshot(),membership:'ACTIVE',viewer:{playerId:'b',steamName:'Brida'},emperor:{playerId:'c',steamName:'Cedric'},
    players:[{playerId:'d',steamName:'Duncan'},{playerId:'c',steamName:'Cedric'},{playerId:'a',steamName:'Aldric'},{playerId:'b',steamName:'Brida'}]} as unknown as LeagueSnapshot;
  const profile=(id:string,choose:(id:string)=>void)=>{shown.push(id);return React.createElement('button',{id:'inside',onClick:()=>choose('a')},id);};
  await act(async()=>root.render(React.createElement(RetainerGallery,{snapshot,profile})));
  const document=dom.window.document,row=[...document.querySelectorAll<HTMLButtonElement>('.retainer-niche')];
  assert.deepEqual(row.map(niche=>niche.querySelector('.retainer-niche-name')!.textContent),['Cedric','Aldric','Brida','Duncan']);
  assert.deepEqual(row.map(niche=>niche.querySelector('small')!.textContent),['Emperor','Retainer','Retainer','Retainer']);
  assert.equal(shown.at(-1),'b','the viewer comes first');
  await act(async()=>row[3].click());
  assert.equal(shown.at(-1),'d');assert.deepEqual(row.map(niche=>niche.getAttribute('aria-pressed')),['false','false','false','true']);
  await act(async()=>document.querySelector<HTMLButtonElement>('#inside')!.click());
  assert.equal(shown.at(-1),'a','a Retainer named inside a profile opens in the same place');
  assert.doesNotMatch(document.body.innerHTML,/troph|personality|reputation|relationship|gallantry|cruelty|chivalry|war room|grand opening/i);
  await act(async()=>root.unmount());dom.window.close();
});

test('the trophy box appears with the first holder, keeps the other trophy nameless and goes at the opening',async()=>{
  const {dom,root}=mount(),document=dom.window.document;
  const base={...emptySnapshot(),membership:'ACTIVE',viewer:{playerId:'a',steamName:'Aldric'},players:[{playerId:'a',steamName:'Aldric'}]} as unknown as LeagueSnapshot;
  const show=(more:Partial<LeagueSnapshot>)=>act(async()=>root.render(React.createElement(RetainerGallery,{snapshot:{...base,...more},profile:()=>null})));
  const box=()=>document.querySelector('.trophy-case');
  await show({});assert.equal(box(),null);assert.doesNotMatch(document.body.innerHTML,/troph/i);
  const castle={name:'Fast Castle',holder:'Aldric',record:'Castle Age at 16:05'};
  await show({trophies:{held:[castle],unclaimed:1}});
  assert.match(box()!.textContent!,/Fast Castle Trophy\s*Aldric\s*Castle Age at 16:05/);
  assert.equal(document.querySelectorAll('.trophy-sealed').length,1);assert.doesNotMatch(box()!.innerHTML,/wonder/i);
  await show({trophies:{held:[castle,{name:'Wonder',holder:'Aldric',record:'Wonder victories: 1'}],unclaimed:0}});
  assert.equal(document.querySelector('.trophy-sealed'),null);
  await show({trophies:{held:[castle],unclaimed:1},revelation:{open:true,openedAt:null}});assert.equal(box(),null);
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

test('a profile shows every earned honour by its weight, tells on request what it was for, and never what is missing',async()=>{
  const {dom,root}=mount(),document=dom.window.document,texts=(selector:string)=>[...document.querySelectorAll(selector)].map(node=>node.textContent);
  const rank=(name:string,rank:number)=>({kind:'DISTINCTION' as const,awardId:name,name:name+' · R',description:'Proof of '+name,rank});
  const show=(honours:Parameters<typeof ProfileHonours>[0]['honours'])=>act(async()=>root.render(React.createElement(ProfileHonours,{honours})));
  await show([{kind:'HIGH_DISTINCTION',awardId:'h',name:'Seal',description:'How.',battles:[{matchId:'a',title:'Muster'},{matchId:'b',title:'Muster'}]},{kind:'TROPHY',awardId:'t',name:'Fast Castle Trophy',description:'16:05'},
    rank('Drush',4),rank('Walls',3),rank('Boom',2),rank('Raids Performed',1),{awardId:'x',name:'Without a kind',description:''}]);
  assert.deepEqual(texts('.honour-frames strong'),['Seal ×2','Fast Castle Trophy']);
  assert.deepEqual([...document.querySelectorAll('section[data-rank]')].map(node=>[node.getAttribute('data-rank'),node.querySelector('h4')!.textContent,node.querySelector('button')!.textContent,!!node.closest('details')]),
    [['4','◆◆◆◆Elite','Drush',false],['3','◆◆◆Expert','Walls',false],['2','◆◆Practiced','Boom',true],['1','◆Initiate','Raids Performed',true]]);
  assert.doesNotMatch(document.body.textContent!,/Without a kind|locked|%|of 38/i);
  const seal=document.querySelector<HTMLButtonElement>('.honour-frames button')!;
  await act(async()=>seal.click());assert.deepEqual(texts('.honour-story'),['Seal How. Earned in Muster (2).']);
  await act(async()=>seal.click());assert.deepEqual(texts('.honour-story'),[]);
  await show([rank('Boom',2)]);assert.equal(document.querySelector('details'),null,'lower ranks stand open when they are all there is');
  await show([]);assert.equal(document.querySelector('.profile-honours')!.textContent,'No honours yet');
  await act(async()=>root.unmount());dom.window.close();
});

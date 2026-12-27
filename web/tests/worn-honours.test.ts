import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {SeasonLadder} from '../src/ui/SeasonLadder';
import {BattleFront} from '../src/ui/BattleFront';
import {honourKey} from '../src/ui/CourtArt';
import type {AchievementSummary,PlayerRecord,WornChoice} from '../src/domain/league';
import {WornControl} from '../src/ui/WornControl';

const player=(playerId:string,worn?:PlayerRecord['worn']):PlayerRecord=>({playerId,steamName:playerId,rank:1,leaguePoints:3,worn});
const render=(node:React.ReactElement)=>new JSDOM(renderToStaticMarkup(node)).window.document;
const pictures=(scope:ParentNode)=>[...scope.querySelectorAll('.worn img')].map(image=>image.getAttribute('src')!.split('/').at(-1));
const all={title:'The Unbroken',medals:[{name:'The Last Standard',rank:2},{name:'Holy Cross'},{name:'A third'}],trophies:['Fast Castle Trophy']};

test('the standing shows what a Retainer wears, and nothing where nothing is worn',()=>{
  const doc=render(React.createElement(SeasonLadder,{rows:[player('Ada',all),player('Bo'),player('Cy',{title:null,medals:[],trophies:[]})],openPlayer:()=>{}}));
  const [ada,bo,cy]=doc.querySelectorAll('tbody tr');
  assert.equal(ada.querySelector('.worn-title')!.textContent,'The Unbroken');
  assert.deepEqual(pictures(ada),[honourKey('Fast Castle Trophy')+'.webp',honourKey('The Last Standard')+'-2.webp',honourKey('Holy Cross')+'.webp'],'the trophy first and never more than two medals');
  assert.match(ada.querySelector('.worn')!.textContent!,/Fast Castle Trophy The Last Standard Holy Cross/,'named for a screen reader');
  for(const row of [bo,cy])assert.equal(row.querySelector('.worn,.worn-title'),null);
});

test('a Battle shows it on the line of the name',()=>{
  const front=(count:number)=>render(React.createElement(BattleFront,{players:[player('P0',all)],preview:false,openPlayer:()=>{},data:{match:{matchId:'m',status:'SCHEDULED',format:'1v1',participants:[]},viewer:{playerId:'x',isParticipant:false},games:[{}]},
    game:{gameId:'g',gameNumber:1,status:'SCHEDULED',players:Array.from({length:count},(_,i)=>({...player('P'+i),team:null}))}} as never));
  const duel=front(2);
  assert.equal(pictures(duel.querySelector('.front-player strong')!).length,3);assert.equal(duel.querySelector('.front-player button')!.getAttribute('aria-label'),'Profile · P0 · The Unbroken, Fast Castle Trophy, The Last Standard, Holy Cross');assert.equal(duel.querySelectorAll('.worn-title').length,1);
});

test('a player chooses what stands beside their name, sees it at once, and keeps the old choice when saving fails',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'}),document=dom.window.document;
  Object.assign(globalThis,{window:dom.window,document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const row=(kind:AchievementSummary['kind'],name:string,day:number):AchievementSummary=>({kind,awardId:kind==='EPITHET'?name:'id '+name,name,description:'',rank:null,firstAwardedAt:'2026-01-0'+day});
  const honours=[row('HIGH_DISTINCTION','Old',1),row('HIGH_DISTINCTION','Mid',2),row('HIGH_DISTINCTION','New',3),row('TROPHY','Fast Castle Trophy',1),row('EPITHET','The Unbroken',1)];
  const sent:unknown[]=[];let fail=true;
  const save=async(choice:Partial<WornChoice>)=>{sent.push(choice);if(fail)throw Error('Offline.');return {worn:{},choice:choice as WornChoice};};
  const root=createRoot(document.getElementById('app')!);
  await act(async()=>root.render(React.createElement(WornControl,{player:player('Ada'),honours,choice:{title:'NEWEST',medals:'NEWEST'},save})));
  const line=()=>[...document.querySelectorAll('.worn-line .worn .visually-hidden')].map(node=>node.textContent!.trim()),button=(name:string)=>[...document.querySelectorAll('button')].find(node=>node.textContent===name)!;
  const press=(name:string)=>act(async()=>button(name).click());
  assert.deepEqual(line(),['Fast Castle Trophy','New','Mid'],'the newest two, and the trophy always');
  await press('Change');assert.match(document.body.textContent!,/A trophy you hold always shows/);
  await press('Old');assert.deepEqual(line(),['Fast Castle Trophy','Old']);
  await press('New');assert.deepEqual(line(),['Fast Castle Trophy','Old','New'],'in the order chosen');assert.ok(button('Mid').disabled,'never a third');
  await press('No title');assert.equal(document.querySelector('.worn-title'),null);
  await press('Save');assert.equal(document.querySelector('[role=alert]')!.textContent,'Offline.');
  assert.deepEqual(sent,[{title:'NONE',medals:[{awardId:'id Old'},{awardId:'id New'}]}]);
  await press('Cancel');assert.deepEqual(line(),['Fast Castle Trophy','New','Mid'],'nothing was kept');
  fail=false;await press('Change');await press('None');await press('Save');
  assert.deepEqual(line(),['Fast Castle Trophy']);assert.equal(document.querySelector('[role=status]')!.textContent,'Saved.');
  await act(async()=>root.render(React.createElement(WornControl,{key:'nothing',player:player('Bo'),honours:[honours[3]],choice:{title:'NEWEST',medals:'NEWEST'},save})));
  assert.equal(document.querySelector('.worn-control'),null,'nothing to choose');
  await act(async()=>root.unmount());dom.window.close();
});

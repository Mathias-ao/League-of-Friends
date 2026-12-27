import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {SeasonLadder} from '../src/ui/SeasonLadder';
import {BattleFront} from '../src/ui/BattleFront';
import {honourKey} from '../src/ui/CourtArt';
import type {PlayerRecord} from '../src/domain/league';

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

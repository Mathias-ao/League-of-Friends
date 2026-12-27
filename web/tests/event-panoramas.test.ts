import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import type {LeagueSnapshot} from '../src/domain/league';
import {EventPanoramas} from '../src/ui/EventPanoramas';

const event=(eventId:string,status:string,startsAt:string|null,more={})=>({eventId,title:'Title '+eventId,status,startsAt,competitionStyle:'FFA',...more});
const render=(snapshot:object)=>new JSDOM(renderToStaticMarkup(React.createElement(EventPanoramas,{snapshot:{viewer:null,matches:[],events:[],...snapshot} as unknown as LeagueSnapshot,openEvent:()=>{},empty:React.createElement('p',null,'nothing')}))).window.document;

test('the next Event stands first, then what lies ahead, and the past from its latest',()=>{
  const page=render({seasonPlan:{number:1,plannedMainEvents:8},teasers:[{icon:'ship',title:'The Salt Road'},{icon:'flame',title:null}],events:[
    event('a','COMPLETED','2026-01-01T00:00:00Z'),event('b','COMPLETED','2026-02-01T00:00:00Z'),
    event('n','PUBLISHED','2099-01-01T00:00:00Z',{motto:'One battlefield.',bannerUrl:'/n.jpg',confirmedCount:3,maxParticipants:8}),
    event('l','PUBLISHED','2099-02-01T00:00:00Z'),event('x','CANCELLED','2099-03-01T00:00:00Z')]});
  assert.deepEqual([...page.querySelectorAll('strong')].map(title=>title.textContent),
    ['Title n','Title l','The Salt Road','A secret of the Emperor','The heralds have not yet ridden','Beyond the horizon','Title b','Title a','Title x']);
  assert.match(page.querySelector('.next')!.textContent!,/^Event III · Free-for-allTitle nOne battlefield\.In .*Main Battle · .*Enter the Event$/);
  assert.equal(page.querySelector('.next [role=img]')!.getAttribute('aria-label'),'3 of 8 banners raised');
  assert.equal(page.querySelector('.next img')!.getAttribute('src'),'/n.jpg');
  assert.equal(page.querySelectorAll('em').length,1,'a sentence only where the Emperor wrote one');
  assert.equal(page.querySelectorAll('.undisclosed').length,2);
  assert.equal(page.querySelector('.campaign-record')!.textContent,'The Campaign RecordEvents concluded');
  assert.equal(page.querySelector('.campaign-record')!.nextElementSibling!.querySelector('strong')!.textContent,'Title b','the record follows its inscription');
  assert.equal(page.querySelectorAll('button :is(button,a,[role=button],[tabindex])').length,0,'one surface, nothing nested');
  assert.equal(page.querySelectorAll('.teased button, button.teased').length,0,'a teased Event opens nothing');
  assert.match(page.querySelector('.past')!.lastElementChild!.textContent!,/^Free-for-all.*Cancelled/);
});

test('a draft shows no picture, and a Season without Events says so once',()=>{
  const draft=render({events:[event('d','DRAFT',null,{bannerUrl:'/secret.jpg'})]});
  assert.equal(draft.querySelector('img'),null);assert.match(draft.body.textContent!,/Draft · Date to be announced/);
  const fresh=render({seasonPlan:{number:1,plannedMainEvents:4}});
  assert.equal(fresh.querySelectorAll('.undisclosed').length,4);assert.equal(fresh.querySelector('.campaign-record'),null);assert.equal(fresh.querySelector('button'),null);
  assert.equal(render({}).body.textContent,'nothing');
});

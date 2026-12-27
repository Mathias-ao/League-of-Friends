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
    ['Title n','Title l','The Salt Road','A secret of the Emperor','Title b','Title a','Title x']);
  assert.match(page.querySelector('.next')!.textContent!,/^Event III · Free-for-all · .*Title nOne battlefield\.In .*Enter the Event$/);
  assert.equal(page.querySelector('.next [role=img]')!.getAttribute('aria-label'),'3 of 8 banners raised');
  assert.equal(page.querySelector('.next img')!.getAttribute('src'),'/n.jpg');
  assert.equal(page.querySelectorAll('em').length,1,'a sentence only where the Emperor wrote one');
  assert.match(page.querySelector('.panorama-unknown')!.textContent!,/2 more Events are yet to be announced/);
  assert.equal(page.querySelectorAll('.teased button, button.teased').length,0,'a teased Event opens nothing');
  assert.match(page.querySelector('ul')!.lastElementChild!.textContent!,/^Free-for-all.*Cancelled/);
});

test('a draft shows no picture, and a Season without Events says so once',()=>{
  const draft=render({events:[event('d','DRAFT',null,{bannerUrl:'/secret.jpg'})]});
  assert.equal(draft.querySelector('img'),null);assert.match(draft.body.textContent!,/Draft · Date to be announced/);
  assert.match(render({seasonPlan:{number:1,plannedMainEvents:4}}).body.textContent!,/^\?4 Events are yet to be announced$/);
  assert.equal(render({}).body.textContent,'nothing');
});

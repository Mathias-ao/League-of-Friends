import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {emptySnapshot,type LeagueRepository,type LeagueSnapshot} from '../src/domain/league';
import {mainEventProgress,numeral,type PastSeason,type SeasonHonours} from '../src/domain/pastSeasons';
import {SeasonView} from '../src/ui/Views';

const row=(playerId:string,rank:number,leaguePoints:number)=>({playerId,rank,steamName:playerId.toUpperCase(),leaguePoints,mainEventWins:2,warmupWins:1,wins:3,losses:1});
const past=(number:number,name:string,champions:string[],more:Partial<PastSeason>={}):PastSeason=>({seasonId:'S'+number,number,name,closedAt:'2026-02-20T12:00:00Z',mainEventsPlayed:9,plannedMainEvents:9,
  championPlayerIds:champions,standings:[row('ada',1,9),row('bo',champions.length>1?1:2,champions.length>1?9:4)],emperor:row('eve',0,5),correction:null,beingCorrected:false,...more});
async function show(snapshot:Partial<LeagueSnapshot>,repository:Partial<LeagueRepository>){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const root=createRoot(dom.window.document.getElementById('app')!),opened:string[]=[];let administered=0;
  const props={repository:repository as LeagueRepository,snapshot:{...emptySnapshot(),membership:'ACTIVE',viewer:{playerId:'bo',steamName:'BO',role:'PLAYER'},...snapshot} as LeagueSnapshot,preview:false,busy:false,
    openEvent:()=>{},openMatch:(id:string)=>opened.push('match '+id),openPlayer:(id:string)=>opened.push(id),act:async()=>true,enter:()=>{},navigate:()=>{},onRules:()=>{},onAdminister:()=>{administered++;}};
  await act(async()=>root.render(React.createElement(SeasonView,props)));
  const document=dom.window.document,press=async(match:RegExp)=>{const button=[...document.querySelectorAll('button')].find(entry=>match.test(entry.textContent!));assert.ok(button,String(match));await act(async()=>button.click());};
  return {document,text:()=>document.body.textContent!,press,opened,administered:()=>administered,close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}

test('the break names the Champion, keeps the standings when the honours fail, and lets a player look back',async()=>{
  const reads:string[]=[];let fail=true;
  const honours=async(seasonId:string):Promise<SeasonHonours>=>{reads.push(seasonId);if(fail)throw Error('offline');
    return {seasonId,settling:false,trophies:[{name:'Fast Castle',holder:'ADA',record:'Castle Age at 15:42'}],records:[{code:'c',name:'Fastest Castle Age',tab:'x',unit:'seconds',value:942,holders:[{playerId:'ada',name:'ADA',matchId:'m1'}]}]};};
  const page=await show({pastSeasons:[past(2,'The Second',['ada','bo'],{correction:{championChanged:true,standingsChanged:true}}),past(1,'The First',['ada'])]},{mode:'live',seasonHonours:honours});
  assert.match(page.text(),/Between two Seasons/);assert.match(page.text(),/ADA and BO share the title Champion of The Second/);
  assert.match(page.text(),/A correction changed the Champion and the standings/);
  assert.match(page.text(),/could not be loaded/);assert.equal(page.document.querySelectorAll('.archive-ledger tbody tr').length,2);
  assert.doesNotMatch(page.text(),/Season administration|relationship|rivalry|bond|hostility|grand opening/i);
  fail=false;await page.press(/^Retry$/);
  assert.match(page.text(),/Fast Castle Trophy.*Castle Age at 15:42/);assert.doesNotMatch(page.text(),/wonder/i);
  await page.press(/Champion of Season I$/);
  assert.match(page.text(),/ADA is Champion of The First/);assert.doesNotMatch(page.text(),/A correction changed/);
  assert.deepEqual(reads,['S2','S2','S1']);
  await page.press(/^15:42$/);await page.press(/^EVE$/);assert.deepEqual(page.opened,['match m1','eve']);
  await page.close();
});

test('the Emperor reaches the administration from the break, also before the first Season',async()=>{
  const page=await show({viewer:{playerId:'eve',steamName:'EVE',role:'ADMIN'} as never,pastSeasons:[]},{mode:'live'});
  assert.match(page.text(),/The next Season is being prepared/);assert.doesNotMatch(page.text(),/has ended|carry over/);
  await page.press(/Season administration/);assert.equal(page.administered(),1);
  await page.close();
});

test('the open Season shows its number and progress; the plan is not a limit',()=>{
  assert.deepEqual([1,4,9,14,49].map(numeral),['I','IV','IX','XIV','XLIX']);
  const event=(eventId:string,status:string)=>({eventId,status}) as never,match=(eventId:string,scoringAct='MAIN',status='COMPLETED')=>({eventId,scoringAct,status}) as never;
  const plan={number:1,plannedMainEvents:3},done=['a','b'].map(id=>event(id,'COMPLETED'));
  // An Event without a completed Main Battle does not count.
  assert.equal(mainEventProgress(plan,[...done,event('c','PUBLISHED')],[match('a'),match('b','WARMUP')]),'Main Event 2 of 3');
  assert.equal(mainEventProgress(plan,done,[match('a'),match('b')]),'2 of 3 planned Main Events played');
  assert.equal(mainEventProgress({...plan,plannedMainEvents:2},[...done,event('c','ACTIVE')],[match('a'),match('b')]),'2 of 2 planned Main Events played');
});

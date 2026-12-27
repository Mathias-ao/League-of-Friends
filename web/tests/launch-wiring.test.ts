import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import type {LeagueRepository,PlayerRecord} from '../src/domain/league';
import {warRoomDuelEnabled,duelTurn,duelFeeText,type DuelRow} from '../src/domain/warRoomDuel';
import {recognitionEnabled,unbrokenText} from '../src/domain/recognition';
import {confirmableEvents,type OpeningReadiness} from '../src/domain/grandOpeningAdmin';
import {WarRoomDuels} from '../src/ui/WarRoomDuels';
import {GrandOpeningAdmin} from '../src/ui/GrandOpeningAdmin';
import {RecognitionShelf} from '../src/ui/RecognitionShelf';

const players=[{playerId:'a',steamName:'Aldric'},{playerId:'b',steamName:'Brida'}] as unknown as PlayerRecord[];
const row=(over:Partial<DuelRow>={}):DuelRow=>({contractId:'DUEL_1',revision:1,status:'INVITED',issuerPlayerId:'a',opponentPlayerId:'b',
  terms:{map:'Arabia',civilizations:'Any',victory:'CONQUEST'},offeredTimes:[Date.now()+86_400_000],agreedAtMs:null,rescheduleBy:null,
  cancelBy:null,fee:60,reservation:'HELD',feeReview:null,completeByMs:null,matchId:null,outcome:null,expiresAtMs:null,
  independentReviewer:true,...over});
function mount(){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT:true});
  return {dom,document:dom.window.document,root:createRoot(dom.window.document.getElementById('app')!)};
}
const button=(document:Document,label:RegExp)=>[...document.querySelectorAll('button')].find(b=>label.test(b.textContent??''))!;

test('flags are default off and need the isolated project; turns are the viewer\'s own',()=>{
  const env={VITE_USE_EMULATORS:'true',VITE_FIREBASE_PROJECT_ID:'demo-test'};
  assert.equal(warRoomDuelEnabled(env),false);
  assert.equal(warRoomDuelEnabled({...env,VITE_AOF_WAR_ROOM_DUEL:'v1'}),true);
  assert.equal(warRoomDuelEnabled({VITE_AOF_WAR_ROOM_DUEL:'v1',VITE_FIREBASE_PROJECT_ID:'production'}),false);
  assert.equal(recognitionEnabled({...env,VITE_AOF_RECOGNITION_V1:'v1'}),true);
  assert.deepEqual([duelTurn(row(),'a'),duelTurn(row(),'b'),duelTurn(row({status:'COUNTERED'}),'a'),duelTurn(row({status:'ARRANGED'}),'b')],
    ['WAIT','ANSWER','ANSWER','PLAY']);
  assert.deepEqual([row(),row({reservation:'SPENT'}),row({reservation:'RELEASED'}),row({feeReview:'SHORTFALL'})].map(duelFeeText),
    ['60 Gold reserved','60 Gold spent','60 Gold returned','60 Gold held for review']);
});

test('a challenge is issued once with a stable request id; a refusal is local and a retry reuses the id',async()=>{
  const {dom,document,root}=mount();
  const issued:Array<{requestId:string;opponentPlayerId:string}>=[];
  let fail=true;
  const repository={myWarRoomDuels:async()=>({version:'v',fee:60,availableGold:100,duels:[]}),
    issueWarRoomDuel:async(input:{requestId:string;opponentPlayerId:string})=>{issued.push(input);if(fail)throw Error('no');return {contractId:'D',status:'INVITED'};}
  } as unknown as LeagueRepository;
  await act(async()=>root.render(React.createElement(WarRoomDuels,{repository,viewerId:'a',players,opponentId:'b'})));
  const input=document.querySelector<HTMLInputElement>('input[type=datetime-local]')!;
  // react-dom was imported before this DOM existed, so drive the controlled input through its own handler.
  const set=(value:string)=>{const key=Object.keys(input).find(name=>name.startsWith('__reactProps$'))!;
    (input as unknown as Record<string,{onChange:(event:unknown)=>void}>)[key].onChange({target:{value}});};
  const future=new Date(Date.now()+2*86_400_000).toISOString().slice(0,16);
  await act(async()=>set(future));
  await act(async()=>button(document,/Issue challenge/).click());
  assert.match(document.querySelector('[role=alert]')!.textContent!,/not currently available/);
  fail=false;
  await act(async()=>button(document,/Issue challenge/).click());
  assert.equal(issued.length,2);assert.equal(issued[0].requestId,issued[1].requestId,'the retry cannot reserve twice');
  await act(async()=>root.unmount());dom.window.close();
});

test('the opponent answers on their turn; Gold, shortfall and review gaps are stated, not hidden',async()=>{
  const {dom,document,root}=mount();
  const answered:unknown[]=[];
  const rows=[row(),row({contractId:'DUEL_2',status:'ARRANGED',reservation:'HELD',feeReview:'SHORTFALL',issuerPlayerId:'b',opponentPlayerId:'a',
    independentReviewer:false,agreedAtMs:Date.now()+1e6,completeByMs:Date.now()+2e6}),
    row({contractId:'DUEL_3',status:'RESOLVED',reservation:'SPENT',outcome:{winningPlayerIds:['a']}})];
  const repository={myWarRoomDuels:async()=>({version:'v',fee:60,availableGold:10,duels:rows}),
    answerWarRoomDuel:async(...args:unknown[])=>{answered.push(args);return {contractId:'x',status:'ARRANGED'};}} as unknown as LeagueRepository;
  await act(async()=>root.render(React.createElement(WarRoomDuels,{repository,viewerId:'b',players})));
  const text=document.body.textContent!;
  assert.match(text,/held for review; your play stands/);
  assert.match(text,/No independent reviewer is available/);
  assert.match(text,/Aldric · resolved · 60 Gold spent · won by Aldric/);
  await act(async()=>button(document,/^Accept /).click());
  assert.deepEqual((answered[0] as unknown[]).slice(0,2),['DUEL_1',1]);
  assert.equal(((answered[0] as unknown[])[2] as {action:string}).action,'ACCEPT');
  await act(async()=>root.unmount());dom.window.close();
});

test('the Emperor opens only a current readiness with at least two confirmed Events that have their own coverage',async()=>{
  const {dom,document,root}=mount();
  const readiness:OpeningReadiness={open:false,revision:'rev-1',blockers:[],countedEventIds:['e1','e2','t'],
    eventCoverage:[{eventId:'e1',qualifiedGames:2},{eventId:'e2',qualifiedGames:1},{eventId:'t',qualifiedGames:0}],
    coverage:{settledEvents:3,battles:3,games:3,gamesWithCurrentSource:3,qualifiedGames:3,pendingGames:0,unreadableRetainers:0},diagnostics:null};
  assert.deepEqual(confirmableEvents(readiness),['e1','e2']);
  const sent:unknown[]=[];
  const repository={adminGrandOpeningReadiness:async()=>readiness,
    adminOpenWarRoom:async(...args:unknown[])=>{sent.push(args);return {open:true,alreadyOpen:false};}} as unknown as LeagueRepository;
  await act(async()=>root.render(React.createElement(GrandOpeningAdmin,{repository})));
  assert.equal(document.querySelector('.grand-opening-admin button.primary'),null,'nothing is read or offered until asked');
  await act(async()=>button(document,/Check readiness/).click());
  const boxes=[...document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
  assert.equal(boxes[2].disabled,true,'an Event with no qualified coverage cannot be confirmed');
  const open=()=>button(document,/Open the War Room/) as HTMLButtonElement;
  assert.equal(open().disabled,true);
  await act(async()=>boxes[0].click());
  assert.equal(open().disabled,true,'one Event is not enough');
  await act(async()=>boxes[1].click());
  assert.equal(open().disabled,false);
  await act(async()=>open().click());
  assert.deepEqual(sent[0],['rev-1',['e1','e2']]);
  assert.match(document.body.textContent!,/The War Room is open/);
  await act(async()=>root.unmount());dom.window.close();
});

test('a blocked readiness names its blockers and cannot be opened; recognition reads fail independently',async()=>{
  const {dom,document,root}=mount();
  const readiness={open:false,revision:'r',blockers:['NO_QUALIFIED_SOURCE_COVERAGE'],countedEventIds:['e1','e2'],
    eventCoverage:[{eventId:'e1',qualifiedGames:0},{eventId:'e2',qualifiedGames:0}],
    coverage:{settledEvents:2,battles:2,games:2,gamesWithCurrentSource:2,qualifiedGames:0,pendingGames:2,unreadableRetainers:1},diagnostics:null};
  const repository={adminGrandOpeningReadiness:async()=>readiness} as unknown as LeagueRepository;
  await act(async()=>root.render(React.createElement(GrandOpeningAdmin,{repository})));
  await act(async()=>button(document,/Check readiness/).click());
  assert.match(document.body.textContent!,/No qualified source coverage belongs to the counted Events/);
  assert.equal((button(document,/Open the War Room/) as HTMLButtonElement).disabled,true);
  await act(async()=>root.unmount());

  const shelf=mount();
  const unbroken={id:'AR2_EPITHET_UNBROKEN',name:'The Unbroken',required:4,
    current:{seasonId:'s2',active:true,state:'PENDING',wins:4,pendingGames:1,eligible:false,commemoration:null},
    commemorations:[{seasonId:'s1',active:false,state:'ENDED',wins:5,pendingGames:0,eligible:false,
      commemoration:{streak:5,status:'ENDED_BY_DEFEAT'}}]};
  const mixed={myHighDistinctions:async()=>{throw Error('slow');},myUnbroken:async()=>unbroken} as unknown as LeagueRepository;
  await act(async()=>shelf.root.render(React.createElement(RecognitionShelf,{repository:mixed})));
  const text=shelf.document.body.textContent!;
  assert.match(text,/Unavailable\. Retry/,'the failed read is local');
  assert.match(text,/Developing: some Games are not yet decided/);
  assert.match(text,/s1: Unbroken for 5 Games before a defeat/);
  assert.equal(unbrokenText(unbroken.current as never,4),'Developing: some Games are not yet decided.');
  const defeated={...unbroken,current:{...unbroken.current,state:'PENDING_ORDER',wins:3}};
  const defeatedRepository={...mixed,myUnbroken:async()=>defeated} as unknown as LeagueRepository;
  await act(async()=>shelf.root.render(React.createElement(RecognitionShelf,{key:'defeated',repository:defeatedRepository})));
  assert.ok(shelf.document.body.textContent!.includes('This Season’s campaign ended in defeat. Earlier qualification is pending.'));
  assert.doesNotMatch(shelf.document.body.textContent!,/Developing/);
  const graded=(grade:number)=>({...mixed,myHighDistinctions:async()=>({distinctions:[{id:'AR2_HIGH_LAST_STANDARD',name:'The Last Standard',grade,victories:grade?2:0,nextGradeAt:4,milestones:[]}],pendingBattles:0})}) as unknown as LeagueRepository;
  const medals=()=>[...shelf.document.querySelectorAll('.honour-picture')].map(image=>image.getAttribute('src'));
  await act(async()=>shelf.root.render(React.createElement(RecognitionShelf,{key:'graded',repository:graded(2)})));
  assert.equal(medals().length,1);assert.match(medals()[0]!,/-2\.webp$/);
  await act(async()=>shelf.root.render(React.createElement(RecognitionShelf,{key:'none',repository:graded(0)})));
  assert.deepEqual(medals(),[],'no medal before the first grade');
  await act(async()=>shelf.root.unmount());shelf.dom.window.close();dom.window.close();
});

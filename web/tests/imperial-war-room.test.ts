import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {disclosedPairs,mayManageGrandOpening,mayReadImperialRoom,mayReadRecognition,mayReadRetainerSummary,mayUseFormalDuels} from '../src/domain/warRoomPresentation';
import type {LeagueRepository,LeagueSnapshot} from '../src/domain/league';
import type {RetainerStanding} from '../src/domain/retainerStanding';
import type {DuelRow} from '../src/domain/warRoomDuel';
import {WarRoomDuels} from '../src/ui/WarRoomDuels';

const env={VITE_USE_EMULATORS:'true',VITE_FIREBASE_PROJECT_ID:'demo-war-room',
  VITE_AOF_RETAINER_REVELATION:'v1',VITE_AOF_WAR_ROOM_DUEL:'v1',VITE_AOF_RECOGNITION_V1:'v1',VITE_AOF_RETAINER_DISCLOSURE:'v1'};
const players=[{playerId:'owner',steamName:'Owner'},{playerId:'a',steamName:'Aldric'},{playerId:'b',steamName:'Brida'}];
const snapshot={players,membership:'ACTIVE',enteredSeason:true,viewer:{playerId:'owner',role:'ADMIN'},
  emperor:{playerId:'owner'},revelation:{open:true}} as LeagueSnapshot;

test('the room requires the accepted build, current authenticated member and actual opening',()=>{
  let actor='current';
  const repo={mode:'live',currentAuthUid:()=>actor} as LeagueRepository;
  assert.equal(mayReadImperialRoom(snapshot,repo,'current',env),true);
  assert.equal(mayUseFormalDuels(snapshot,repo,'current',{...env,VITE_AOF_WAR_ROOM_DUEL:undefined}),false);
  assert.equal(mayUseFormalDuels(snapshot,repo,'current',env),true);
  assert.equal(mayReadImperialRoom(snapshot,repo,'current',{}),false);
  assert.equal(mayReadImperialRoom(snapshot,repo,'current',{...env,VITE_FIREBASE_PROJECT_ID:'production'}),false);
  assert.equal(mayReadImperialRoom({...snapshot,revelation:undefined},repo,'current',env),false);
  assert.equal(mayReadImperialRoom({...snapshot,enteredSeason:false,hasLeagueHistory:false},repo,'current',env),false);
  assert.equal(mayReadImperialRoom(snapshot,{...repo,mode:'preview'},'current',env),false);
  assert.equal(mayReadRecognition(snapshot,repo,'current','other',env),false);
  assert.equal(mayReadRecognition(snapshot,repo,'current','owner',env),true);
  assert.equal(mayManageGrandOpening(snapshot,repo,'current',env),true);
  assert.equal(mayManageGrandOpening({...snapshot,emperor:null},repo,'current',env),false);
  assert.equal(mayReadRetainerSummary(snapshot,repo,'current','a',env),true);
  assert.equal(mayReadRetainerSummary({...snapshot,revelation:undefined},repo,'current','a',env),true);
  assert.equal(mayReadRetainerSummary(snapshot,repo,'current','owner',env),false);
  assert.equal(mayReadRetainerSummary(snapshot,repo,'current','other',env),false);
  assert.equal(mayReadRetainerSummary(snapshot,repo,'current','a',{...env,VITE_AOF_RETAINER_DISCLOSURE:undefined}),false);
  actor='replacement';
  assert.equal(mayReadImperialRoom(snapshot,repo,'current',env),false);
  assert.equal(mayReadRecognition(snapshot,repo,'current','owner',env),false);
  assert.equal(mayReadRetainerSummary(snapshot,repo,'current','a',env),false);
  assert.equal(mayManageGrandOpening(snapshot,repo,'current',env),false);
});

test('All has only viewer-disclosed established directions and never invents Hostility or another pair',()=>{
  const standing:RetainerStanding={version:'AOF_RETAINER_STANDING_V1',ownerPlayerId:'owner',complete:false,reputation:[],
    relationships:[
      {otherPlayerId:'a',track:'BOND',direction:'OUTGOING',state:'ESTABLISHED',stage:3},
      {otherPlayerId:'a',track:'RIVALRY',direction:'INCOMING',state:'ESTABLISHED',stage:4},
      {otherPlayerId:'a',track:'BOND',direction:'INCOMING',state:'ESTABLISHED',stage:1},
      {otherPlayerId:'b',track:'BOND',direction:'OUTGOING',state:'PENDING',stage:null},
      {otherPlayerId:'unknown',track:'BOND',direction:'OUTGOING',state:'ESTABLISHED',stage:5},
      {otherPlayerId:'b',track:'HOSTILITY' as never,direction:'OUTGOING',state:'ESTABLISHED',stage:5},
    ]};
  const roster=new Set(players.map(player=>player.playerId));
  assert.deepEqual(disclosedPairs(standing,'owner',roster),[{ids:['owner','a'],marks:[
    {track:'bond',direction:'OUTGOING',stage:3},{track:'rivalry',direction:'INCOMING',stage:4},
    {track:'bond',direction:'INCOMING',stage:1},
  ]}]);
  assert.deepEqual(disclosedPairs(standing,'a',roster),[]);
  assert.deepEqual(disclosedPairs({...standing,version:'other' as never},'owner',roster),[]);
});

test('the contextual parchment uses the selected contract revision and current authorization',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT:true});
  const root=createRoot(document.getElementById('app')!);
  const offered=Date.now()+86_400_000;
  const row:DuelRow={contractId:'gauntlet',revision:7,status:'INVITED',issuerPlayerId:'a',opponentPlayerId:'owner',
    terms:{map:'Arabia',civilizations:'Any',victory:'CONQUEST'},offeredTimes:[offered],agreedAtMs:null,rescheduleBy:null,
    cancelBy:null,fee:60,reservation:'HELD',feeReview:null,completeByMs:null,matchId:null,outcome:null,expiresAtMs:null,
    independentReviewer:true};
  const value={version:'AOF_FORMAL_DUEL_V1',fee:60,availableGold:100,
    duels:[row,{...row,contractId:'another',issuerPlayerId:'b'}]};
  const attempts:unknown[][]=[];
  let rereads=0, allowed=true;
  const repo={myWarRoomDuels:async()=>{throw Error('Context must reuse the bound read.');},
    answerWarRoomDuel:async(...args:unknown[])=>{attempts.push(args);}} as unknown as LeagueRepository;
  try{
    await act(async()=>root.render(React.createElement(WarRoomDuels,{repository:repo,viewerId:'owner',players,
      contextual:true,contractId:'gauntlet',authorized:()=>allowed,sharedRead:{value,loading:false,error:false,retry:async()=>{rereads++;}}})));
    const paper=document.querySelector('.ico-invitation-paper')!;
    assert.match(paper.textContent!,/Aldric.*60 Gold reserved.*1v1.*Arabia/);
    assert.doesNotMatch(document.body.textContent!,/Brida/);
    const accept=[...paper.querySelectorAll('button')].find(button=>button.textContent?.startsWith('Accept'))!;
    allowed=false;
    await act(async()=>accept.click());
    assert.deepEqual(attempts,[]);
    allowed=true;
    await act(async()=>accept.click());
    assert.deepEqual(attempts,[['gauntlet',7,{action:'ACCEPT',time:offered}]]);
    assert.equal(rereads,1);
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

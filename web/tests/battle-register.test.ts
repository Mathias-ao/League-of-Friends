import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {awaitingBattles,battleSides,battleState,pastBattles} from '../src/domain/battleRegister';
import type {LeagueSnapshot,MatchRecord} from '../src/domain/league';
import {BattleRegister} from '../src/ui/BattleRegister';

const now=Date.parse('2026-06-10T00:00:00Z');
const fighters=(...teams:(string[]|string)[])=>teams.flatMap((team,i)=>Array.isArray(team)?team.map(id=>({playerId:id,steamName:id.toUpperCase(),team:i+1})):[{playerId:team,steamName:team.toUpperCase(),team:null}]);
const battle=(matchId:string,status:string,participants:object[],more={})=>({matchId,status,format:'ONE_V_ONE',participants,...more}) as unknown as MatchRecord;

test('a result shows only when it is official, and never eliminates anyone',()=>{
  const teams=fighters(['a','b'],['c','d']),result={winningPlayerIds:['c','d'],revision:1};
  const settled=battleSides(battle('m','COMPLETED',teams,{format:'TWO_V_TWO',result}));
  assert.equal(settled.shape,'teams');assert.deepEqual(settled.sides.map(side=>[side.team,side.won]),[[1,false],[2,true]]);
  for(const open of [battle('m','DISPUTED',teams,{format:'TWO_V_TWO',result}),battle('m','COMPLETED',teams,{format:'TWO_V_TWO',result:null}),
    battle('m','COMPLETED',teams,{format:'TWO_V_TWO',result:{winningPlayerIds:['stranger']}}),battle('m','COMPLETED',teams,{format:'TWO_V_TWO',result,replacementMatchId:'n'})])
    assert.ok(battleSides(open).sides.every(side=>side.won===null));
  assert.equal(battleState(battle('m','COMPLETED',teams),now).label,'Result pending');
  assert.equal(battleState(battle('m','READY',teams,{playOpensAt:'2026-06-11T00:00:00Z'}),now).state,'opens');
});

test('an open Battle follows its recording, on every page alike',()=>{
  const recording=(state:string,code:string|null='MAP_MISMATCH',more={})=>({gameId:'g',gameNumber:1,state,reason:code&&{code,...(code==='MAP_MISMATCH'?{expectedMaps:['Four Lakes'],recordedMap:'Arena'}:{})},...more});
  const read=(recordings:unknown,status='READY')=>battleState(battle('m',status,fighters('a','b'),{recordings}),now);
  assert.deepEqual(read(undefined),{state:'ready',label:'Ready to play'});
  assert.deepEqual(read([recording('AWAITING_REVIEW')]),{state:'review',label:'Awaiting the Emperor’s review',detail:'Announced: Four Lakes · Recorded: Arena'});
  assert.deepEqual(read([recording('PROCESSING',null)]),{state:'reading',label:'The recording is being read'});
  assert.equal(read([recording('NAMES_NEED_REVIEW','NAMES_UNRESOLVED')]).label,'Recording names need review');
  assert.equal(read([recording('FAILED','INVALID_FILE')]).state,'failed');
  assert.equal(read([recording('AWAITING_REVIEW','SOMETHING_NEW')]).detail,'The Emperor checks this recording.');
  assert.equal(read([recording('FAILED','INVALID_FILE'),recording('AWAITING_REVIEW','TIMING',{gameNumber:2})]).state,'review');
  assert.equal(read(null).state,'unread');assert.doesNotMatch(read(null).label,/play/);
  assert.equal(read([recording('AWAITING_REVIEW')],'DISPUTED').state,'disputed','a dispute speaks for itself');
});
test('a free-for-all has no invented teams, and a duel stands man against man',()=>{
  const ffa=battleSides(battle('m','READY',fighters('a','b','c'),{format:'FFA'}));
  assert.equal(ffa.shape,'assembly');assert.equal(ffa.sides.length,3);
  assert.equal(battleSides(battle('m','READY',fighters(['a'],['b'],['c']),{format:'FFA'})).shape,'assembly');
  assert.equal(battleSides(battle('m','READY',fighters(['a','b'],['c'],['d','e']),{format:'ASYMMETRIC_TEAM'})).sides.length,3);
  assert.equal(battleSides(battle('m','READY',fighters(['a'],['b']))).shape,'duel');
});

test('the viewer’s most pressing Battle comes first, the rest by date; a dispute still awaits',()=>{
  const rows=[battle('late','READY',fighters(['me'],['b']),{playClosesAt:'2026-06-20T00:00:00Z'}),battle('confirm','AWAITING_CONFIRMATION',fighters(['me'],['c']),{playClosesAt:'2026-06-25T00:00:00Z'}),
    battle('other','READY',fighters(['b'],['c']),{playClosesAt:'2026-06-12T00:00:00Z'}),battle('dispute','DISPUTED',fighters(['b'],['d']),{playClosesAt:'2026-06-01T00:00:00Z'}),
    battle('old','COMPLETED',fighters(['b'],['d']),{completedAt:'2026-05-01T00:00:00Z'}),battle('new','COMPLETED',fighters(['b'],['d']),{completedAt:'2026-06-01T00:00:00Z'})];
  const waiting=awaitingBattles({matches:rows,viewer:{playerId:'me',steamName:'ME'}},now);
  assert.equal(waiting.featured?.matchId,'confirm');assert.deepEqual(waiting.others.map(row=>row.matchId),['dispute','other','late']);
  assert.equal(awaitingBattles({matches:rows,viewer:{playerId:'x',steamName:'X'}},now).featured,null);
  assert.deepEqual(pastBattles(rows).map(row=>row.matchId),['new','old']);assert.deepEqual(pastBattles(rows,true).map(row=>row.matchId),['old','new']);
});

test('each entry is one button that names its Event, and the banners say nothing',()=>{
  const snapshot={viewer:{playerId:'a'},season:{},events:[{eventId:'e',title:'The Ford',status:'COMPLETED',competitionStyle:'ONE_V_ONE',tileIcon:'moon'}],
    matches:[battle('m','COMPLETED',fighters(['a'],['b']),{eventId:'e',scoringAct:'WARMUP',completedAt:'2026-06-01T00:00:00Z',result:{winningPlayerIds:['b']}}),battle('n','READY',fighters(['a'],['c']))]} as unknown as LeagueSnapshot;
  const page=new JSDOM(renderToStaticMarkup(React.createElement(BattleRegister,{snapshot,openMatch:()=>{}}))).window.document;
  const [next,past]=page.querySelectorAll('.register-entry');
  assert.match(next.textContent!,/Beyond the Events.*Ready to play.*Enter the Field of Battle/);
  assert.match(past.textContent!,/^The FordEvent I · Warmup.*Victory.*1v1Completed/);
  assert.equal(past.querySelector('[data-victor]')!.textContent,'BVictory');
  assert.equal(page.querySelectorAll('button :is(button,a,[tabindex])').length,0);
  assert.ok([...page.querySelectorAll('.war-banner')].every(banner=>banner.getAttribute('aria-hidden')==='true'));
});

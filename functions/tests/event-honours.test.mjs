import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDistinctions} from '../lib/engines/distinctions.js';
import {buildEventHonours} from '../lib/engines/eventHonours.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {trophiesTaken} from '../lib/engines/trophies.js';
import {known,played} from './support/honour-games.mjs';

const FARMS='AR2_ACH_FARMS_AT_20',bars=RECOGNITION.distinctions[FARMS].farms;
/** Farms by 20:00 enough for a rank. */
const game=(id,atMs,eventId,rank)=>played({id,atMs,facts:{farmsBy20:known(bars[rank-1])},game:{eventId}});
const farms=(games,versions=[RECOGNITION])=>buildDistinctions(games,versions).get('a').find(row=>row.awardId===FARMS);
const announced=(games,versions)=>[...buildEventHonours(games,new Map(),new Map(),new Map([['a',[farms(games,versions)]]]))].map(([eventId,rows])=>[eventId,...rows.map(row=>[row.rank,row.name.split(' · ')[1],...row.matchIds])]);

test('an Event announces the highest rank reached in it, also after a later Event brought a higher one',()=>{
  const games=[game('m1',1,'e1',1),game('m2',2,'e1',2),game('m3',3,'e2',2),game('m4',4,'e3',4),game('m5',5,'e4',3)];
  assert.deepEqual(farms(games).rises.map(row=>[row.rank,row.matchId]),[[1,'m1'],[2,'m2'],[4,'m4']]);
  assert.deepEqual(announced(games),[['e1',[2,'Practiced','m2']],['e3',[4,'Elite','m4']]],'the same or a lower rank is no news');
  games[1].game.eligible=false;
  assert.deepEqual(announced(games),[['e1',[1,'Initiate','m1']],['e2',[2,'Practiced','m3']],['e3',[4,'Elite','m4']]],'a correction moves it to the next Battle');
});
test('a lower bar that grants a rank earlier leaves one rising line',()=>{
  const lower={...RECOGNITION,version:'V2',from:'2027-01-01',distinctions:{...RECOGNITION.distinctions,[FARMS]:{farms:[1,bars[0],bars[2],bars[3]]}}};
  const games=[game('m1',1,'e1',1),game('m2',2,'e2',2)];
  assert.deepEqual(farms(games,[RECOGNITION,lower]).rises.map(row=>[row.rank,row.matchId]),[[2,'m1']]);
  assert.deepEqual([farms(games,[RECOGNITION,lower]).rank,farms(games,[RECOGNITION,lower]).configuration],[2,RECOGNITION.version],'the award itself keeps its first source');
});
test('only what everyone may see is announced, each in the Event of its Battle',()=>{
  const games=[game('m1',1,'e1',1),game('m2',2,'e2',1),game('duel',3,null,1)],battle=(eventId,matchId)=>({eventId,matchId});
  const high=new Map([['a',[{name:'Seal',description:'d',tab:'High Distinctions',status:'ACTIVE',battles:[battle('e1','m1'),battle('e2','m2'),battle(null,'duel')]}]]]);
  const schools=new Map([['a',[{name:'Rare',description:'how',matchId:'m2',leagueWide:true},{name:'Title',description:'x',matchId:'m2',ownerOnly:true},{name:'Contest',description:'x',matchId:'duel',leagueWide:true}]]]);
  const rows=buildEventHonours(games,high,schools,new Map());
  assert.deepEqual([...rows].map(([id,list])=>[id,...list.map(row=>[row.kind,row.name,row.description,...row.matchIds])]),[['e1',['HIGH_DISTINCTION','Seal','d','m1']],['e2',['HIGH_DISTINCTION','Seal','d','m2'],['RARE','Rare','how','m2']]]);
});
test('who takes a trophy twice in one Event is named once, with the better deed',()=>{
  const taken=(playerId,matchId,fromMs,score)=>({playerId,matchId,gameId:'g',atMs:fromMs,fromMs,score});
  const trophies=[{trophyId:'AR2_TROPHY_SWIFT_ASCENT',name:'Fast Castle Trophy',possessions:[taken('a','m1',1,-970_000),taken('b','m2',2,-960_000),taken('a','m3',3,-950_000),taken('b','later',9,-940_000)]}];
  const named=(...ids)=>trophiesTaken(trophies,5,new Set(ids)).map(row=>[row.playerId,row.description,...row.matchIds]);
  assert.deepEqual(named('m1','m2','m3','later'),[['b','Castle Age at 16:00','m2'],['a','Castle Age at 15:50','m3']]);
  assert.deepEqual(named('m1'),[['a','Castle Age at 16:10','m1']],'another Event keeps its own');
});

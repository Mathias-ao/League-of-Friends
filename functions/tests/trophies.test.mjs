import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFastCastleTrophy,buildWonderTrophy,holderAt} from '../lib/engines/trophies.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {trophyEmblems} from '../lib/queries/getWarRoom.js';
import {at,idleNumbers,known,played} from './support/honour-games.mjs';

const DAY=86_400_000;
/** One Game with the Castle Age times of its players, `day` days after the first. */
const game=(id,day,times,{model='v1',...game}={},conditions={},handicap=100)=>{
  const facts=time=>({handicapPercent:handicap,ages:known(time?{castle:{startsAtMs:time-160_000,arrivalAtMs:time,reached:true}}:{})});
  const entry=played({id,atMs:1+day*DAY,facts:facts(times.a),others:Object.fromEntries(['ally','foe','foe2'].map(name=>[name,facts(times[name])])),game,conditions});
  entry.facts.methods={HONOUR:model,OPENING:'v1',PLACEMENTS:'v1',REQUESTS:'v1'};entry.facts.usualVillagers={};
  return entry;
};
const slow={a:at(20),ally:at(20),foe:at(20),foe2:at(20)};
/** Five Battles of four players. The fifth is played on day 7, when the trophy opens. */
const season=(...first)=>[game('m1',0,first[0]??slow),game('m2',1,first[1]??slow),game('m3',2,first[2]??slow),game('m4',3,slow),game('m5',7,slow)];
const held=(games,balance=RECOGNITION)=>buildFastCastleTrophy(games,balance).possessions.map(row=>[row.playerId,-row.score,(row.fromMs-1)/DAY,row.matchId]);

test('the Fast Castle Trophy opens with enough competition and goes to the fastest until then',()=>{
  const games=season({...slow,a:at(16)},{...slow,foe:at(15,30)});
  assert.deepEqual(held(games),[['foe',at(15,30),7,'m2']]);
  assert.deepEqual(held(games.slice(0,4)),[],'four Battles');
  assert.deepEqual(held([...games.slice(0,4),game('m5',4,slow)]),[['foe',at(15,30),7,'m2']],'claimed on the seventh day, not with the fifth Battle');
  assert.deepEqual(held(games.map(entry=>{const own=structuredClone(entry);own.facts.players=own.facts.players.filter(row=>row.playerId!=='foe2');return own;})),[],'three Retainers');
  assert.deepEqual(held([games[0],...games.slice(1).map(entry=>({...entry,game:{...entry.game,matchId:'m1',gameId:entry.game.matchId}}))]),[],'one series is one Battle');
  assert.deepEqual(held(season({...slow,a:at(17)})),[['a',at(17),7,'m1']]);assert.deepEqual(held(season({...slow,a:at(17)+1})),[]);
});
test('nobody comes to hold it after the Season closed',()=>{
  const games=[...season({...slow,a:at(16)}),game('m6',9,{...slow,foe:at(15)})],closed=day=>buildFastCastleTrophy(games,RECOGNITION,1+day*DAY).possessions.map(row=>row.playerId);
  assert.deepEqual([closed(6.9),closed(7),closed(8.9),closed(9)],[[],['a'],['a'],['a','foe']]);
});
test('it changes hands only for a faster time',()=>{
  const games=[...season({...slow,a:at(16)}),game('m6',8,{...slow,foe:at(16)}),game('m7',9,{...slow,foe:at(15,59)}),game('m8',10,{...slow,foe:at(15,40)}),game('m9',11,{...slow,a:at(15,45)})];
  assert.deepEqual(held(games),[['a',at(16),7,'m1'],['foe',at(15,40),9,'m8']],'an equal time takes nothing, a better one of the holder keeps the day');
  // Equal from the start: nobody, until somebody is faster than both.
  const tie=season({...slow,a:at(16)},{...slow,foe:at(16)});
  assert.deepEqual(held(tie),[]);assert.deepEqual(held([...tie,game('m6',8,{...slow,ally:at(16)})]),[]);assert.deepEqual(held([...tie,game('m6',8,{...slow,foe:at(15,59)})]),[['foe',at(15,59),8,'m6']]);
  const trophy=buildFastCastleTrophy(games,RECOGNITION),day=n=>1+n*DAY;
  assert.deepEqual([day(7)-1,day(7),day(9)-1,day(9)].map(ms=>holderAt(trophy,ms)?.playerId),[undefined,'a','a','foe']);
  // A withdrawn Game gives it back.
  games[6].game.eligible=games[7].game.eligible=false;assert.deepEqual(held(games).map(row=>row[0]),['a']);
});
test('only comparable times count',()=>{
  const first={...slow,a:at(15)};
  for(const [conditions,handicap] of [[{resources:2},100],[{startingAge:1},100],[{},110]])assert.deepEqual(held([game('m0',0,first,{},conditions,handicap),...season()]),[]);
  assert.deepEqual(held([game('m0',0,first,{},{waterPercent:80,waterPercentMax:80}),...season()]).map(row=>row[0]),['a'],'water maps count too');
  assert.deepEqual(held([game('m0',0,first,{model:'v0'}),...season()]),[],'another measuring method');
});

const deed=(playerId,atMs,over={})=>({playerId,matchId:'m'+atMs,gameId:'g',atMs,completed:true,victory:'PERSONAL',race:false,...over});
const wonders=(rows,balance=RECOGNITION)=>buildWonderTrophy(rows,balance).possessions.map(row=>[row.playerId,row.score,row.fromMs]);
test('the Wonder Trophy counts personal victories first, then points',()=>{
  assert.deepEqual(wonders([]),[]);
  assert.deepEqual(wonders([deed('a',1,{victory:null}),deed('a',2,{victory:'ALLIED'})]),[],'never without a personal victory');
  assert.deepEqual(wonders([deed('a',1),deed('foe',2)]),[['a',1e6+5,1]],'equal takes nothing');
  assert.deepEqual(wonders([deed('a',1),deed('foe',2),deed('foe',3,{victory:null})]),[['a',1e6+5,1],['foe',1e6+6,3]]);
  assert.deepEqual(wonders([deed('a',1,{race:true}),deed('a',2,{victory:'ALLIED'}),deed('foe',3),deed('foe',4)]),[['a',1e6+14,1],['foe',2e6+10,4]],'two victories beat any points');
  // Both in one Game: nobody stands alone.
  assert.deepEqual(wonders([deed('a',1),deed('foe',1)]),[]);
});
test('every number of the trophies changes a result, and the War Room names the holder of the moment',()=>{
  const games=[season({...slow,a:at(17)}),[...season({...slow,a:at(16)}).slice(0,4),game('m5',4,slow)],[...season({...slow,a:at(16)}),game('m6',9,{...slow,foe:at(15)})]],late=season({...slow,a:at(16),foe2:null}).map((entry,i)=>i<4?game(entry.game.matchId,i,{...slow,a:at(16),foe2:null}):entry);
  games.push([...late.slice(0,4),game('m5',8,{...slow,a:at(16),foe2:null}),game('m6',9,slow)]);
  const deeds=[deed('a',1,{race:true}),deed('a',2,{victory:'ALLIED'})];
  assert.deepEqual(idleNumbers(RECOGNITION,balance=>balance.trophies,balance=>JSON.stringify([games.map(list=>held(list,balance)),wonders(deeds,balance)])),[]);
  const rows=[buildFastCastleTrophy(season({...slow,a:at(16,5)+900}),RECOGNITION),buildWonderTrophy([],RECOGNITION)],emblems=ms=>trophyEmblems(rows,id=>id.toUpperCase(),ms);
  assert.deepEqual(emblems(1+7*DAY),{'Fast Castle':{holder:'A',record:'Castle Age at 16:05'}});assert.deepEqual(emblems(7*DAY),{});
});

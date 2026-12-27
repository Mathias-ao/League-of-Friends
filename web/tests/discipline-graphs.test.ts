import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {armyMix,mapReach,percentages,raidHours,villagerGrowth} from '../src/domain/disciplineGraphs';
import {SEASON_CATEGORIES,SeasonStatisticsExperience} from '../src/domain/seasonStatistics';
import {ledgerColumns,type LedgerColumn} from '../src/domain/statisticsReading';
import type {GameStatistics} from '../src/domain/statistics';
import {DisciplineGraph} from '../src/ui/DisciplineGraph';

const MIN=60_000;
function game(id:string,minutes:number,extra:Record<string,unknown>={},raids:number[]=[]):GameStatistics{
  const values={unitRequests:10,raidsOut:raids.length,villagerRequests:50,enemySide:20,apm:40};
  return {matchId:id,gameId:'G1',revision:1,sourceHash:id,eligible:true,affectsSeason:true,exclusionReason:null,orderAtMs:1,durationMs:minutes*MIN,evidenceTruncated:false,
    episodes:raids.map((minute,index)=>({id:`r${index}`,kind:'raid',atMs:minute*MIN,endMs:minute*MIN,actors:['a'],targets:['b'],label:''})),
    players:[{playerId:'a',name:'Ada',team:null,values,unavailable:{},models:Object.fromEntries(Object.keys(values).map(key=>[key,'m'])),responseTimes:[],composition:null,...extra}]} as unknown as GameStatistics;
}
const read=(games:GameStatistics[])=>{const engine=new SeasonStatisticsExperience(games);return {engine,columns:ledgerColumns(engine.aggregate(),[],null)};};
const with1=<T,>(games:GameStatistics[],measure:(games:GameStatistics[],column:LedgerColumn)=>T)=>{const {engine,columns}=read(games);return measure(engine.games,columns[0]);};

test('raids are counted per Game that lasted, and a window few Games reached is unknown, not zero',()=>{
  const games=[game('1',12,{},[6,7]),game('2',12,{},[6]),game('3',44,{},[40])];
  assert.deepEqual(with1(games,raidHours),[0,1,0],'one long Game of three does not stand for all');
  assert.equal(with1([{...games[0],evidenceTruncated:true}],raidHours),null,'a shortened list of raids proves no count');
});

test('Villagers are averaged over the Games still running, and Games without minute evidence take no part',()=>{
  const games=[game('1',2,{villagersByMinute:[3,5,8]}),game('2',4,{villagersByMinute:[3,7,10,12,14]}),game('3',9)];
  assert.deepEqual(with1(games,villagerGrowth),{line:[3,6,9,12,14],games:2});
  assert.equal(with1([games[2]],villagerGrowth),null);
});

test('army and map weigh every Game alike, and shares are whole and complete',()=>{
  const games=[game('1',30,{composition:{cavalry:10},mapOrders:{home:90,neutral:10,enemy:0,cells:[[0,0,90],[.5,0,10]]}}),game('2',30,{composition:{archers:500,unknown:500},mapOrders:{home:500,neutral:0,enemy:500,cells:[[0,0,500],[1,0,500]]}}),game('3',30)];
  assert.deepEqual(percentages(with1(games,armyMix)!.share),[50,25,0,0,0,0,25],'units nobody identified stay visible');
  const reach=with1(games,mapReach)!;
  assert.deepEqual(percentages([reach.home,reach.neutral,reach.enemy]),[70,5,25]);
  assert.equal(reach.cells.find(cell=>cell[0]===0)![2],.7);
  assert.deepEqual(percentages([1/3,1/3,1/3]),[34,33,33]);
});

test('a discipline without evidence has no graph, and one with evidence names its limits',()=>{
  const draw=(games:GameStatistics[])=>{const {engine,columns}=read(games);return Object.fromEntries(SEASON_CATEGORIES.map(category=>[category,renderToStaticMarkup(React.createElement(DisciplineGraph,{category,columns,engine}))]));};
  const bare=draw([game('1',30,{},[6])]);
  assert.equal(bare.Opening+bare.Economy+bare['Map Presence'],'');
  assert.match(bare.Military,/Raids begun in each five minutes/);assert.match(bare.Execution,/Average APM of a Game/);
  assert.doesNotMatch(bare.Execution,/answer a raid/);
  const full=draw([game('1',30,{villagersByMinute:[3,4],mapOrders:{home:3,neutral:1,enemy:0,cells:[[0,0,3],[.5,0,1]]}})]);
  assert.match(full.Economy,/lost Villagers are not subtracted/);
  assert.match(full['Map Presence'],/75%.*Home.*25%.*Neutral.*0%.*Enemy/);
});

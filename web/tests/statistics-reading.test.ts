import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonMetric,type SeasonAggregateValue} from '../src/domain/seasonStatistics';
import {bestGame,bestWord,ledgerColumns,readDifference,recordOf,scaleTicks,sharedStatus,writeFigure,type LedgerColumn} from '../src/domain/statisticsReading';
import type {GameStatistics} from '../src/domain/statistics';

const value=(figure:number|null,extra:Partial<SeasonAggregateValue>={}):SeasonAggregateValue=>({value:figure,text:null,sharePercent:null,samples:4,eligibleGames:4,models:['m'],selectedModel:'m',completeBattles:4,eligibleBattles:4,observedGames:4,...extra});
const column=(playerId:string,id:string,sample:SeasonAggregateValue,viewer=false):LedgerColumn=>({playerId,name:playerId,viewer,emperor:false,row:{playerId,name:playerId,games:4,battles:4,values:{[id]:sample}}});
const game=(id:string,figures:Record<string,number>,model='m',eligible=true)=>({matchId:id,gameId:'G1',eligible,players:Object.entries(figures).map(([playerId,feudal])=>({playerId,name:playerId,team:null,values:{villagers20:feudal,feudal},unavailable:{},models:{villagers20:model,feudal:model}}))}) as unknown as GameStatistics;

test('a difference is stated only between figures measured in full by the same method, and as the table shows them',()=>{
  const feudal=seasonMetric('feudal'),read=(a:SeasonAggregateValue,b:SeasonAggregateValue)=>readDifference(feudal,'perBattle',column('Ada','feudal',a,true),column('Bo','feudal',b),[]);
  assert.equal(read(value(566000),value(539000)),'Your median is 27 seconds later.');
  assert.equal(read(value(566000),value(476000)),'Your median is 1 min 30 s later.');
  assert.equal(read(value(566100),value(566300)),'The same median.','no difference that the table does not show');
  assert.equal(read(value(566000,{completeBattles:1}),value(539000)),'Not measured in every Battle, so not yet compared.');
  assert.equal(read(value(566000),value(539000,{selectedModel:'other'})),'Measured in two different ways, so not compared.');
  assert.equal(read(value(null),value(539000)),'Measured for Bo only.');
  assert.equal(read(value(null),value(null)),'');
  const idle=seasonMetric('tcIdle');
  assert.equal(readDifference(idle,'perBattle',column('Ada','tcIdle',value(12000)),column('Bo','tcIdle',value(20000)),[]),'Ada’s median is 8 seconds shorter.','a span is shorter, not earlier');
});

test('the best Game needs an accepted result and one method, and "best" needs a direction the league holds to be better',()=>{
  const metric=seasonMetric('villagers20'),games=[game('a',{Ada:50}),game('b',{Ada:61}),game('c',{Ada:90},'m',false)];
  assert.equal(bestGame(games,'Ada',metric)?.value,61,'a Game without an accepted result is no best');
  assert.equal(bestGame([...games,game('d',{Ada:70},'other')],'Ada',metric),null);
  assert.deepEqual(['villagers20','marketSales','horseCollar','battleTime','apm'].map(id=>bestWord(seasonMetric(id))),['Best','Most','Earliest','Longest','Highest']);
});

test('columns begin with the viewer and the Emperor, follow the standing, and end with whoever has no Battles',()=>{
  const person=(playerId:string,rank?:number)=>({playerId,steamName:playerId,rank}) as Parameters<typeof ledgerColumns>[1][number];
  const rows=['e','b','c','guest'].map(id=>column(id,'x',value(1)).row!);
  const columns=ledgerColumns(rows,[person('a',1),person('b',2),person('c',3)],person('e'),'c');
  assert.deepEqual(columns.map(item=>item.playerId),['c','e','b','guest','a']);
  assert.equal(columns[1].rank,undefined);
});

test('a provisional notice shared by most figures is said once and exceptions keep their own',()=>{
  const metric=seasonMetric('feudal'),none={ids:[],qualifiedPlayers:0,model:null};
  const three=[4,4,1].map((completeBattles,index)=>column('p'+index,'feudal',value(1,{completeBattles})));
  assert.equal(sharedStatus([metric],three,{feudal:none}),'Provisional · 4/5 Battles');
  assert.equal(sharedStatus([metric],three.slice(1),{feudal:none}),null);
});

test('scales use round marks that enclose every figure, and large figures carry a separator',()=>{
  assert.deepEqual(scaleTicks(500000,640000,seasonMetric('feudal')).map(tick=>writeFigure(tick,seasonMetric('feudal'))),['8:00','9:00','10:00','11:00']);
  for(const [low,high] of [[0,.4],[0,7],[0,41.5],[0,48250],[0,0]]){
    const ticks=scaleTicks(low,high,seasonMetric('total'));
    assert.ok(ticks[0]<=low&&ticks.at(-1)!>=high&&ticks.length>=2&&ticks.length<=6,`${low}-${high}: ${ticks}`);
  }
  assert.equal(writeFigure(44612.2,seasonMetric('total')),'44,612');
});

test('only the very figure of a record carries its mark, and only for its holder',()=>{
  const records=[{code:'AR2_REC_FEUDAL',name:'Fastest Feudal Age',tab:'Opening',unit:'seconds',value:445,holders:[{playerId:'a',name:'Ada',matchId:'m'}]},
    {code:'AR2_REC_APM',name:'APM',tab:'Execution',unit:'APM',value:null,holders:[]}],feudal=seasonMetric('feudal');
  assert.equal(recordOf(records,'a',feudal,445200)?.code,'AR2_REC_FEUDAL');
  assert.equal(recordOf(records,'a',feudal,460000),null,'a Game under other settings is not the record');
  assert.equal(recordOf(records,'b',feudal,445000),null);
  assert.equal(recordOf(records,'a',seasonMetric('apm'),50),null);
  assert.equal(recordOf(undefined,'a',feudal,445000),null);
});

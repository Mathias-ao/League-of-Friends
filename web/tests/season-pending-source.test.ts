import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {SeasonStatisticsExperience} from '../src/domain/seasonStatistics';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {SeasonStatisticsView} from '../src/ui/StatisticsDashboard';
import type {GameStatistics} from '../src/domain/statistics';

function pending():GameStatistics{
  return{version:'controlled',matchId:'Pending Battle',gameId:'G1',seasonId:'s',eventId:null,
    format:'ONE_V_ONE',contextKey:'ordinary',orderAtMs:0,revision:1,sourceHash:'a'.repeat(64),
    eligible:false,exclusionReason:'Official Game result pending',sourceMeasurementsEligible:true,
    knownGameIds:['G1'],gameManifestComplete:true,affectsSeason:true,affectsLifetime:true,durationMs:1800000,
    players:[{playerId:'runner',name:'Runner',team:null,civilization:'Franks',opening:null,mainUnit:null,
      values:{apm:42},models:{apm:'controlled-execution-v1'},unavailable:{},composition:null,responseTimes:[],byAge:{},details:[]}],
    episodes:[],evidenceTruncated:false,warnings:[]};
}
test('controlled pending source measurements enter Season aggregation',()=>{
  const game=pending(),engine=new SeasonStatisticsExperience([game]);
  assert.equal(engine.aggregate()[0].values.apm.value,42);
  game.gameManifestComplete=false;
  assert.equal(new SeasonStatisticsExperience([game]).aggregate()[0].values.apm.completeBattles,0);
  game.sourceMeasurementsEligible=false;
  assert.deepEqual(new SeasonStatisticsExperience([game]).aggregate(),[]);
  game.sourceMeasurementsEligible=true;game.exclusionReason='Result disputed';
  assert.deepEqual(new SeasonStatisticsExperience([game]).aggregate(),[]);
});
test('accepted source projection takes precedence over its pending duplicate in either input or chronology order',()=>{
  for(const acceptedFirst of [false,true])for(const pendingEarlier of [false,true]){
    const waiting=pending();waiting.matchId='pending-duplicate';waiting.orderAtMs=pendingEarlier?0:2000;
    const accepted={...pending(),matchId:'accepted-source',orderAtMs:1000,eligible:true,
      exclusionReason:null,sourceMeasurementsEligible:false};
    const engine=new SeasonStatisticsExperience(acceptedFirst?[accepted,waiting]:[waiting,accepted]);
    assert.equal(engine.games.length,1,'one original source never becomes two historical samples');
    assert.equal(engine.games[0].matchId,'accepted-source');
    assert.equal(engine.aggregate()[0].values.apm.samples,1);
  }
});
test('controlled Season UI shows pending measurement, current source and honest chronology without claiming its record',async()=>{
  const dom=new JSDOM('<main id="app"></main>',{url:'http://localhost/#statistics'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
    localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
  localStorage.setItem('aof-statistics-category','Execution');
  const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!);
  const repo=new PreviewLeagueRepository();await repo.signIn();await repo.requestMembership('Tester','','K7M4Q9');
  const snapshot=await repo.load(),game=pending();
  repo.statisticsExperience=async()=>({version:'controlled',games:[game],unavailableGames:0});
  const render=async()=>act(async()=>{root.render(React.createElement(SeasonStatisticsView,{
    repository:repo,snapshot,preview:false,openMatch:()=>{},openPlayer:()=>{}
  }));await new Promise(resolve=>setTimeout(resolve,0));});
  try{
    await render();
    assert.equal(document.querySelector('.ledger-table'),null,'a Game under review is compared with nothing by itself');
    assert.match(document.querySelector('.office-review')!.textContent!,/1 Game under review/);
    await act(async()=>document.querySelector<HTMLInputElement>('.office-review input')!.click());
    const metric=[...document.querySelectorAll<HTMLButtonElement>('.ledger-table .ledger-value')]
      .find(button=>button.getAttribute('aria-label')?.includes('Runner, Raw APM: 42'));
    assert.ok(metric,'the reader may include it');
    assert.equal(document.querySelectorAll('button.season-record,.value-record').length,0,'pending measurement cannot claim a provisional record');
    assert.equal(document.querySelectorAll('.value-best').length,0,'pending measurement cannot become the private best presentation');
    await act(async()=>metric.click());
    const docket=document.querySelector('[aria-label="Statistic evidence"]');
    assert.match(docket?.textContent??'',/Under review · Included in displayed Per Battle result/);
    assert.match(docket?.textContent??'',/Battle date pending/);assert.doesNotMatch(docket?.textContent??'',/1970/);
    game.comparison='OTHER_MAP';game.playedMap={name:'Arena',announced:['Four Lakes'],kind:'OTHER'};
    repo.statisticsExperience=async()=>({version:'controlled',games:[{...game}],unavailableGames:0});
    await act(async()=>{root.unmount();});
    const again=createRoot(document.getElementById('app')!);
    await act(async()=>{again.render(React.createElement(SeasonStatisticsView,{repository:repo,snapshot,preview:false,openMatch:()=>{},openPlayer:()=>{}}));await new Promise(resolve=>setTimeout(resolve,0));});
    assert.match(document.querySelector('.office-review')!.textContent!,/Arena · under review · Four Lakes required/);
    assert.equal(document.querySelector('.office-review input'),null,'another map cannot be included');
    await act(async()=>again.unmount());
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

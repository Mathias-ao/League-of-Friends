import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {SeasonStatisticsView} from '../src/ui/StatisticsDashboard';

test('the stored records stay the same under every filter while the ledger shows the best Battle beneath aggregate results',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/#statistics'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,localStorage:dom.window.localStorage,MutationObserver:dom.window.MutationObserver,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.HTMLElement.prototype.scrollIntoView=()=>{};
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(document.getElementById('app')!);
  const repo=new PreviewLeagueRepository();
  await repo.signIn();await repo.requestMembership('Tester','','K7M4Q9');const snapshot=await repo.load();
  const dataset=await repo.statisticsExperience({seasonId:snapshot.season?.seasonId??'unavailable'});
  const change=async(element:Element,value:string)=>{await act(async()=>{const select=element as HTMLSelectElement;select.value=value;select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await Promise.resolve();});};
  const click=async(element:Element|null)=>{assert.ok(element);await act(async()=>{(element as HTMLElement).click();await Promise.resolve();});};
  try{
    await act(async()=>{root.render(React.createElement(SeasonStatisticsView,{repository:repo,snapshot,preview:true,openMatch:()=>{},openPlayer:()=>{}}));await new Promise(resolve=>setTimeout(resolve,0));});
    const filters=[...document.querySelectorAll('.office-filters select')];assert.equal(filters.length,2);
    const format=filters[0] as HTMLSelectElement,comparison=filters[1] as HTMLSelectElement;
    assert.ok(document.querySelector('.office-records'));
    assert.match(document.querySelector('.records-heading')?.textContent??'',/Season Records.*Official Games/);
    const leagueRecords=document.querySelector('.season-record-grid')?.textContent??'';
    assert.match(leagueRecords,/Fastest Feudal Age.*9:44/);
    assert.equal(document.querySelectorAll('.season-record').length,3,'three featured records in each category');

    assert.ok(comparison.options.length>1,'preview should expose more than one approved comparison context');
    await change(comparison,comparison.options[1].value);
    assert.equal(document.querySelector('.season-record-grid')?.textContent??'',leagueRecords,'Comparison must not narrow League records');

    await click([...document.querySelectorAll('.office-scope button')].find(button=>button.textContent==='Season total')??null);
    assert.equal(document.querySelector('.season-record-grid')?.textContent??'',leagueRecords,'Per Battle / Season total must not alter single-Battle records');

    await change(comparison,'all');
    await click([...document.querySelectorAll('.office-disciplines button')].find(button=>button.textContent==='Military')??null);
    const stored=dataset.records!.season.filter(record=>record.tab==='Military');
    assert.deepEqual([...document.querySelectorAll('.season-record')].map(card=>[card.querySelector('strong')?.textContent,card.querySelector('b')?.textContent,card.querySelector('em')?.textContent]),
      stored.map(record=>[record.name,`${record.value} ${record.unit}`,record.holders[0].name]),'the page shows the stored records and works nothing out');

    const bestNotes=[...document.querySelectorAll<HTMLElement>('.ledger-table .value-best')];
    assert.ok(bestNotes.length>0,'qualified numeric table results should expose their best Battle underneath');
    assert.ok(bestNotes.every(note=>/^(Best|Most|Highest|Longest|Earliest) .+$/.test(note.textContent??'')),'the best Game is named beneath the result, and called best only where the league holds one direction to be better');

    await click([...document.querySelectorAll('.office-disciplines button')].find(button=>button.textContent==='Opening')??null);
    const measure=document.querySelector<HTMLElement>('.ledger-measure');assert.ok(measure);
    assert.equal(measure.getAttribute('aria-expanded'),'false');
    await click(measure);
    assert.equal(measure.getAttribute('aria-expanded'),'true');
    const reading=document.getElementById(measure.getAttribute('aria-controls')!);
    assert.match(reading?.textContent??'',/Median inferred Feudal age-up timing across eligible Battles/,'an opened row explains its method without hovering');
    await click(measure);assert.equal(document.querySelector('.ledger-reading'),null);

    await change(format,'TWO_V_TWO');
    assert.equal(document.querySelector('.season-record-grid')?.textContent??'',leagueRecords,'a record has one holder across all formats');
    assert.match(document.querySelector('.record-benchmark')?.textContent??'',/Also the league record/);
    const updatedFilters=[...document.querySelectorAll('.office-filters select')];
    assert.equal((updatedFilters[1] as HTMLSelectElement).value,'all','changing Format should reset only the ledger Comparison scope');
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('a record nobody holds is Unclaimed, a tie is named, and missing records leave the Statistics standing',async()=>{
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/#statistics'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,localStorage:dom.window.localStorage,MutationObserver:dom.window.MutationObserver,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.HTMLElement.prototype.scrollIntoView=()=>{};
  const {createRoot}=await import('react-dom/client');
  const repo=new PreviewLeagueRepository();await repo.signIn();await repo.requestMembership('Tester','','K7M4Q9');const snapshot=await repo.load();
  const base=await repo.statisticsExperience({seasonId:snapshot.season?.seasonId??'unavailable'});
  const row=(code:string,value:number|null,...names:string[])=>({code,name:code,tab:'Opening',unit:'seconds',value,holders:names.map(name=>({playerId:name,name,matchId:'m'}))});
  const show=async(records:typeof base.records)=>{
    repo.statisticsExperience=async()=>({...base,records});
    const root=createRoot(document.getElementById('app')!);
    await act(async()=>{root.render(React.createElement(SeasonStatisticsView,{repository:repo,snapshot,preview:true,openMatch:()=>{},openPlayer:()=>{}}));await new Promise(resolve=>setTimeout(resolve,0));});
    const text=document.querySelector('.office-records')?.textContent??'',table=!!document.querySelector('.ledger-table');
    await act(async()=>root.unmount());return {text,table};
  };
  try{
    const {text}=await show({season:[row('A',null),row('B',600,'Ada','Bo')],league:[row('A',500,'Cy'),row('B',600,'Ada','Bo')]});
    assert.match(text,/AUnclaimed—League record 8:20 · Cy/);assert.match(text,/BAda · 2 tied10:00/);
    assert.deepEqual(await show(undefined).then(({text,table})=>[/could not be loaded/.test(text),table]),[true,true]);
  }finally{dom.window.close();}
});

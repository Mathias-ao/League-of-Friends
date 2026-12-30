import {EventRules} from '../src/ui/EventField';
import {renderToStaticMarkup} from 'react-dom/server';
import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {eventDesignPreview} from '../src/data/eventDesignPreview';
import {EventDialogWithStatistics} from '../src/ui/StatisticsExperience';
import {hasAvailableRoundoff} from '../src/ui/EventDetails';

test('Event details retain all pairings, personal navigation and evidence-driven roundoff availability',async()=>{
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const {createRoot}=await import('react-dom/client');
 const root=createRoot(document.getElementById('app')!);
 const repo=new PreviewLeagueRepository();
 await repo.signIn();await repo.requestMembership('Reviewer','','K7M4Q9');await repo.enterSeason();
 const snapshot=await repo.load(),original=await repo.event('E001'),visited:string[]=[];
 let aggregateFetches=0;
 repo.statisticsExperience=async()=>{aggregateFetches++;throw new Error('Unexpected Event aggregate request');};
 const props={repository:repo,snapshot,preview:false,busy:false,openEvent:()=>{},openMatch:(id:string)=>visited.push(id),openPlayer:()=>{},act:async()=>true,enter:()=>{},navigate:()=>{},onUpdated:()=>{}};
 const click=async(selector:string)=>{const button=document.querySelector(selector) as HTMLButtonElement;assert.ok(button,selector);await act(async()=>button.click());};
 try{
  const preparing=eventDesignPreview(original,snapshot,'preparing');
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:preparing})));
  assert.equal(document.querySelector('.event-design-controls'),null,'live data cannot select synthetic states');
  await click('[role=tab]:nth-child(2)');
  assert.equal(document.querySelector('[role=tab][aria-selected=true]')?.textContent,'Warmup');
  assert.equal(document.querySelectorAll('.event-pairing').length,3,'the own result stands once, beside the table');
  assert.match(document.querySelector('.own-result')!.textContent!,/^Your Warmup.+ wonView resultWar Audit$/);
  assert.equal(document.querySelectorAll('.bouts .round-table-banner').length,6);
  assert.equal(document.querySelector('.event-main-match'),null);
  await click('.own-result button');assert.equal(visited.pop(),'E001-design-W1');
  await click('[role=tab]:nth-child(3)');
  assert.equal(document.querySelector('[role=tab][aria-selected=true]')?.textContent,'Main Battle');
  await click('.event-main-match button');assert.equal(visited.pop(),'E001-design-M1');
  await click('[role="tab"]:last-child');
  assert.equal(document.querySelector('.season-gain[data-available=true]'),null,'completed play alone does not invent roundoff data');
  assert.match(document.querySelector('.event-roundoff')!.textContent!,/Points appear here as Battle results settle/);
  assert.equal(aggregateFetches,0,'opening Event details never eagerly loads cumulative Event statistics');

  const released=eventDesignPreview(original,snapshot,'released');
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:released})));
  await click('.season-gain button');
  assert.equal(document.querySelector('.event-points'),null);assert.equal(document.querySelectorAll('.podium li').length,8);
  assert.deepEqual([...document.querySelectorAll('.podium li')].map(li=>li.getAttribute('data-rank')),['1','1','3','3','5','5','7','7']);
  assert.equal(document.querySelectorAll('.podium .medallist').length,4,'shared third place stays on the podium');
  assert.equal(document.querySelectorAll('.podium .lucide-crown').length,0,'provisional leaders have no crowns');
  assert.match(document.querySelector('.points-lines')!.textContent!,/Total\+11/);
  await click('.season-gain button');
  assert.equal(document.querySelectorAll('.medals .medal-action').length,5);
  assert.equal(document.querySelectorAll('.medals .decoration').length,5);
  const groups=[...document.querySelectorAll('.medals>li')];
  assert.deepEqual(groups.map(li=>li.querySelectorAll('.medal-action').length),[2,1,1,1]);
  assert.equal(groups[0].querySelectorAll('h4').length,1);
  assert.doesNotMatch(document.querySelector('.medals')!.textContent!,/Notable|Exceptional|Extraordinary/);
  const ranks=released.roundoff!.showcase!.map(item=>item.rank);assert.deepEqual(ranks,[...ranks].sort((a,b)=>a-b));
  assert.equal(document.querySelector('.medals .decoration')?.getAttribute('data-emblem'),'crown');
  const first=released.roundoff!.showcase![0];
  assert.ok(!document.querySelector('.medals')!.textContent!.includes(first.detail));
  const medal=document.querySelector<HTMLButtonElement>('.medal-action')!;
  const fifth=[...document.querySelectorAll<HTMLButtonElement>('.medal-action')].find(button=>button.getAttribute('aria-label')?.startsWith(released.roundoff!.showcase![4].title))!;
  const boundary=(target:HTMLElement,type:string,relatedTarget:HTMLElement|null)=>{
    const event=new dom.window.MouseEvent(type,{bubbles:true,relatedTarget});
    if(type.startsWith('pointer'))Object.defineProperty(event,'pointerType',{value:'mouse'});
    target.dispatchEvent(event);
  };
  await act(async()=>boundary(fifth,'pointerover',null));
  assert.ok(document.querySelector('.verdict-detail')!.textContent!.includes(released.roundoff!.showcase![4].detail));
  // A direct sweep delivers pointer transitions before compatibility mouse events.
  await act(async()=>{
    boundary(fifth,'pointerout',medal);
    boundary(medal,'pointerover',fifth);
    boundary(fifth,'mouseout',medal);
    boundary(medal,'mouseover',fifth);
  });
  assert.ok(document.querySelector('.verdict-detail')?.textContent?.includes(first.detail),
    'moving straight from medal five to medal one keeps the new evidence visible');
  assert.equal(visited.length,0);
  await act(async()=>{document.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  assert.equal(document.querySelector('.verdict-detail'),null);
  await act(async()=>medal.focus());
  assert.ok(document.getElementById(medal.getAttribute('aria-describedby')!)!.textContent!.includes(first.value));
  await click('.medal-action');
  assert.equal(visited.length,0,'click pins without leaving the Event');
  assert.ok(document.querySelector('.verdict-detail')!.textContent!.includes(first.detail));
  assert.equal(document.querySelector('.verdict-detail small')!.textContent,first.tier==='SPECIAL'?'Special distinction':first.tier[0]+first.tier.slice(1).toLowerCase());
  await click('.verdict-detail button');assert.equal(visited.pop(),'E001-design-W1');
  await click('.medal-audit');assert.equal(visited.pop(),'E001-design-W1');
  await click('.medal-action');
  assert.equal(document.querySelector('.verdict-detail'),null);

  assert.equal(hasAvailableRoundoff({...released,roundoff:{...released.roundoff!,revision:2}}),false);
  assert.equal(hasAvailableRoundoff({...released,event:{...released.event,resultsRelease:{state:'READY',revision:1}}}),true);
  const treasury={total:10,entries:[{matchId:'E001-design-W1',component:'MATCH_COMPLETION' as const,amount:10}]};
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...released,roundoff:{...released.roundoff!,viewerTreasury:treasury}}})));
  assert.equal(document.querySelectorAll('.podium .verdict-gold').length,0);
  assert.equal(document.querySelectorAll('.season-gain .verdict-gold').length,1);
  await click('.verdict-gold button');
  assert.match(document.querySelector('.reward-list')?.textContent??'',/10 Gold/);
  await click('.reward-list button');assert.equal(visited.pop(),'E001-design-W1');

  const active={...released,event:{...released.event,status:'ACTIVE',resultsRelease:undefined}};
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:active})));
  assert.ok(document.querySelector('.season-gain[data-available=true]'),'validated roundoff appears during play without release metadata');
  assert.equal(document.querySelectorAll('.decoration').length,5);
  assert.equal(hasAvailableRoundoff({...active,roundoff:{...active.roundoff!,revision:0}}),false);
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...released,roundoff:{...released.roundoff!,showcase:undefined}}})));
  assert.ok(document.querySelector('.season-gain[data-available=true]'),'legacy released points remain readable');
  assert.match(document.querySelector('.event-showcase')!.textContent!,/not yet been included/);
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...released,roundoff:{...released.roundoff!,showcase:[]}}})));
  assert.match(document.querySelector('.event-showcase')!.textContent!,/No accomplishments have qualified/);
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...released,roundoff:{...released.roundoff!,revision:2}}})));
  assert.equal(document.querySelector('.season-gain[data-available=true]'),null,'stale roundoff revisions stay closed');

  await click('[role="tab"]:nth-child(1)');
  const briefingTab=document.querySelector('[role="tab"]') as HTMLButtonElement;
  await act(async()=>briefingTab.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true})));
  assert.match(document.querySelector('[role="tab"][aria-selected=true]')?.textContent??'',/^Warmup/);
  assert.equal(document.activeElement,document.querySelector('[role="tab"]:nth-child(2)'));

  const observer={...preparing,viewer:{...preparing.viewer,playerId:'unrelated-player'}};
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:observer})));
  await click('[role="tab"]:nth-child(1)');
  assert.equal(document.querySelector('.event-personal-battles'),null,'an observer is never assigned another player’s duel');
  assert.equal(aggregateFetches,0);
  assert.equal(document.querySelectorAll('.field-rules section').length,2);
  assert.equal(document.querySelector('.event-announced-settings'),null);
  const main=eventDesignPreview(original,snapshot,'main');
  const disabled={...main,event:{...main.event,warmupEnabled:false},matches:main.matches.filter(m=>m.scoringAct==='MAIN')};
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:disabled})));
  assert.equal(document.querySelectorAll('.field-rules section').length,1);
  assert.deepEqual([...document.querySelectorAll('[role=tab]')].map(tab=>tab.textContent),['Call to Arms','Main Battle','Command Post','Imperial Verdict'],'Warmup is omitted when not configured');
  await click('[role=tab]:nth-child(2)');
  assert.match(document.querySelector('.next-strip')!.textContent!,/Enter Field of Battle/);
  for(const [modelVersion,diplomacyEnabled,points] of [['AOF_SEASON_POINTS_V1',true,'4 participation points · 6 victory points shared'],['AOF_SEASON_POINTS_V1',false,'4 participation points · 6 for victory'],
    ['AOF_SEASON_POINTS_V2',true,'4 participation points · 9 victory points shared'],['AOF_SEASON_POINTS_V2',false,'4 participation points · 9 for victory']] as const){
    const matches=disabled.matches.map(match=>({...match,status:'READY',format:'FFA',scoringRules:{modelVersion,diplomacyEnabled}}));
    await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...disabled,matches} as never})));
    assert.ok([...document.querySelectorAll('.event-main-match small')].some(node=>node.textContent===points),points);
  }
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:disabled})));
  await click('.next-strip button');
  assert.equal(visited.pop(),'E001-design-M1');
  await click('[role=tab]:nth-last-child(2)');
  assert.equal(document.querySelectorAll('.event-pairing').length,1);
 }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('preview phase Battles resolve through the repository and preserve their displayed status',async()=>{
 const repo=new PreviewLeagueRepository();await repo.signIn();await repo.requestMembership('Reviewer','','K7M4Q9');
 const snapshot=await repo.load(),original=await repo.event('E001');
 for(const event of snapshot.events){const detail=await repo.event(event.eventId);assert.equal(detail.signup.confirmedCount,detail.signup.confirmed?.length,'preview muster counts match the visible roster');}
 for(const state of ['pairings','main','preparing','released'] as const){
  repo.setEventDesignState('E001',state);
  const detail=eventDesignPreview(original,snapshot,state);
  for(const match of detail.matches){const opened=await repo.match(match.matchId);assert.equal(opened.match.status,match.status);assert.equal(opened.match.participants.length,match.participants.length);}
  if(state==='released')for(const item of detail.roundoff!.showcase!){for(const source of item.sources){if(!source.gameId)continue;const dataset=await repo.statisticsExperience({matchId:source.matchId});assert.equal(dataset.games.length,1);assert.equal(dataset.games[0].sourceHash,source.sourceHash);assert.equal(dataset.games[0].revision,source.revision);assert.ok(dataset.games[0].players.some(p=>item.playerIds.includes(p.playerId)));}}
 }
 repo.setEventDesignState('E001','current');
 await assert.rejects(repo.match('E001-design-M1'),/Battle not found/);
});

test('participation actions continue through the existing service and refresh the Event',async()=>{
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('app')!);
 const repo=new PreviewLeagueRepository();await repo.signIn();await repo.requestMembership('Reviewer','','K7M4Q9');await repo.enterSeason();
 let updates=0;const snapshot=await repo.load();
 const props={repository:repo,snapshot,preview:true,busy:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},act:async(action:()=>Promise<unknown>)=>{await action();return true;},enter:()=>{},navigate:()=>{},onUpdated:()=>{updates++;}};
 try{
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:await repo.event('E001')})));
  await act(async()=>{(document.querySelector('.next-strip .primary') as HTMLButtonElement).click();});
  assert.equal((await repo.event('E001')).viewer.rsvp,'YES');assert.equal(updates,1);
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,snapshot:await repo.load(),data:await repo.event('E001')})));
  const button=(text:string)=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent===text);
  assert.equal(button('Decline'),undefined,'an answered call is withdrawn, not declined');
  await act(async()=>button('Withdraw')!.click());
  assert.match(document.querySelector('.battle-overlay h2')!.textContent!,/^Withdraw from .+\?$/);
  await act(async()=>button('Keep my place')!.click());
  assert.equal((await repo.event('E001')).viewer.rsvp,'YES','keeping the place changes nothing');
  await act(async()=>button('Withdraw')!.click());
  await act(async()=>document.querySelector<HTMLButtonElement>('.battle-overlay .actions .text-button')!.click());
  assert.equal((await repo.event('E001')).viewer.rsvp,'NO');assert.equal(updates,2);
 }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('extra-warmup selection hangs on the Event hero, opens a parchment receipt, and follows refreshed selections',async()=>{
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!);
 const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('Reviewer','','K7M4Q9');await repository.enterSeason();
 const snapshot=await repository.load(),original=await repository.event('E001'),data=eventDesignPreview(original,snapshot,'counted'),visited:string[]=[];
 const props={repository,snapshot,preview:false,busy:false,openEvent:()=>{},openMatch:(id:string)=>visited.push(id),openPlayer:()=>{},act:async()=>true,enter:()=>{},navigate:()=>{},onUpdated:()=>{}};
 const click=async(selector:string)=>{const button=document.querySelector(selector) as HTMLButtonElement;assert.ok(button,selector);await act(async()=>{button.focus();button.click();});};
 try{
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:original})));assert.equal(document.querySelector('.event-warmup-marker'),null);
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data})));
  const marker=document.querySelector('.event-briefing-hero .event-warmup-marker')!;assert.match(marker.textContent!,/\+3/);
  await click('[role="tab"]:nth-child(2)');assert.ok(document.querySelector('.event-warmup-marker'),'marker stays across tabs');
  await click('.event-warmup-marker');const note=document.querySelector('dialog[open]')!;
  assert.ok(note.querySelector('.chronicle-parchment'));assert.match(note.textContent!,/automatically selected/);assert.match(note.textContent!,/\+3 Event points/);assert.match(note.textContent!,/Season leaderboard/);
  const fallback={...data,roundoff:{...data.roundoff!,viewerWarmupSelection:{...data.roundoff!.viewerWarmupSelection!,matchId:data.matches[0].matchId,points:1,win:false,sourceHash:'fallback'}}};
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:fallback})));
  assert.match(note.textContent!,/\+1 Event points/);assert.match(note.textContent!,/Participation/);
  await act(async()=>note.dispatchEvent(new dom.window.Event('cancel',{cancelable:true})));
  assert.equal(document.querySelector('dialog[open]'),null);assert.equal(document.activeElement,marker);
  await click('.event-warmup-marker');await click('.event-warmup-open-battle');assert.deepEqual(visited,[data.matches[0].matchId]);assert.equal(document.querySelector('dialog[open]'),null);
  await click('.event-warmup-marker');await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...fallback,roundoff:{...fallback.roundoff!,viewerWarmupSelection:null}}})));
  assert.equal(document.querySelector('.event-warmup-marker'),null);assert.equal(document.querySelector('dialog[open]'),null,'withdrawal removes the stale receipt');
  await act(async()=>root.render(React.createElement(EventDialogWithStatistics,{...props,data:{...data,viewer:{...data.viewer,playerId:'another-player'}}})));
  assert.equal(document.querySelector('.event-warmup-marker'),null,'receipt belongs to the viewer');
 }finally{await act(async()=>root.unmount());dom.window.close();}
});

test('each Battle states its complete rules even for identical settings',()=>{
  const config=(map:string)=>({maps:{pool:[map],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED'},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}});
  const page=(warmup:string,main:string)=>new JSDOM(renderToStaticMarkup(React.createElement(EventRules,{data:{event:{warmupGameConfig:config(warmup),gameConfig:config(main)}} as never}))).window.document;
  const two=page('Four Lakes','Arabia');
  assert.deepEqual([...two.querySelectorAll('section')].map(row=>row.textContent!.trim()),['WarmupFour LakesConquestAll civilizationsDiplomacy off','Main BattleArabiaConquestAll civilizationsDiplomacy off']);
  assert.deepEqual([...page('Arabia','Arabia').querySelectorAll('section h4')].map(row=>row.textContent),['Warmup','Main Battle']);
});

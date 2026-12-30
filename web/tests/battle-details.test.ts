import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {BattleDetails} from '../src/ui/BattleDetails';
import {BattleStatistics} from '../src/ui/BattleStatistics';
import {NativeBattleRecordViewer} from '../src/ui/NativeBattleRecordViewer';

async function setup(){
 const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,File:dom.window.File,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!);
 const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('Tester','','K7M4Q9');
 const snapshot=await repository.load(),data=await repository.match('sample-duel');data.viewer.isParticipant=true;
 const props={repository,snapshot,preview:true,busy:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},enter:()=>{},navigate:()=>{},onUpdated:()=>{},act:async(action:()=>Promise<unknown>)=>{await action();return true;}};
 const click=async(label:string)=>{const button=[...document.querySelectorAll('button')].find(row=>row.textContent===label);assert.ok(button,label);await act(async()=>{button.focus();button.click();});return button;};
 return {dom,root,repository,data,props,click,close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}

test('visible statistics identify the current source and revision; preview and source replacement remain distinguishable',async()=>{
 const ctx=await setup();
 try{
  const dataset=await ctx.repository.statisticsExperience({matchId:ctx.data.match.matchId});
  const game=dataset.games[0];assert.ok(game);
  const render=async(value:typeof game,preview:boolean)=>{await act(async()=>ctx.root.render(React.createElement(BattleStatistics,{game:value,preview,provisional:true,openPlayer:()=>{}})));return document.querySelector('.battle-ledger')!;};
  let ledger=await render(game,true);
  assert.equal(ledger.getAttribute('data-aof-preview'),'true');
  assert.equal(ledger.getAttribute('data-aof-source'),game.sourceHash);
  const revised={...game,sourceHash:'f'.repeat(64),revision:game.revision+1};
  ledger=await render(revised,false);
  assert.equal(ledger.getAttribute('data-aof-preview'),'false');
  assert.equal(ledger.getAttribute('data-aof-match-id'),game.matchId);
  assert.equal(ledger.getAttribute('data-aof-game-id'),game.gameId);
  assert.equal(ledger.getAttribute('data-aof-source'),revised.sourceHash);
  assert.equal(ledger.getAttribute('data-aof-revision'),String(revised.revision));
  assert.ok(ledger.querySelector('.battle-ledger-table'));
 }finally{await ctx.close();}
});

test('Battle view is compact, opposing players gain recording readings, and statistics/timeline open in an overlay',async()=>{
 const ctx=await setup();const {data,props,root,click}=ctx;
 const game=data.games[0];game.replay={statisticsState:'READY',statisticsId:'a'.repeat(64)};
 try{
  await act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));
  assert.equal(document.querySelectorAll('.battle-roster-side').length,2);
  assert.equal(document.querySelectorAll('.battle-player-reading').length,2);
  assert.equal(document.querySelector('.replay-conclusion'),null);
  assert.equal(document.querySelector('.battle-detail-tabs'),null);
  assert.equal(document.querySelector('.sx-highlights'),null,'empty highlights reserve no height');
  assert.equal(document.querySelector('.sx-timeline'),null,'timeline does not lengthen the Battle');
  assert.equal(document.querySelector('.br-review'),null,'record review is not a main section');
  assert.match(document.querySelector('.battle-command-actions')!.textContent!,/Recording processed/);
  await click('Open War Audit');
  const overlay=document.querySelector('dialog[open]')!;
  assert.match(overlay.getAttribute('aria-labelledby')!,/./);
  assert.ok(overlay.querySelector('.sx-timeline'));
  assert.equal(overlay.querySelectorAll('.sx-tabs button').length,5);
  assert.deepEqual([...overlay.querySelectorAll('.sx-tabs button')].map(b=>b.textContent),['Overview','Military','Economy','Opening','Execution']);
  assert.ok(overlay.querySelector('[aria-label="Overview statistics"]'));
  for(const category of ['Opening','Economy','Military','Execution']){
   await click(category);assert.equal(overlay.querySelector('.sx-timeline'),null);assert.equal(overlay.querySelectorAll('tbody tr[data-metric]').length,8,category+' has eight selected metrics');
  }
  await click('Economy');assert.ok(overlay.querySelector('[aria-label="Economy statistics"]'));
  assert.ok(overlay.querySelector('[data-metric="farmsPlaced"]'),'new Season measurements appear directly');
  assert.equal(overlay.querySelector('[data-metric="combatApm"]'),null);
  assert.equal(overlay.querySelector('.br-review'),null,'raw recording review is absent from player statistics');
  await act(async()=>overlay.dispatchEvent(new ctx.dom.window.Event('cancel',{cancelable:true})));
  assert.equal(document.querySelector('dialog[open]'),null);
  assert.equal(document.activeElement?.textContent,'Open War Audit');
 }finally{await ctx.close();}
});

test('unprocessed Games never borrow another Game’s statistics; recording selection and drop submit to that Game',async()=>{
 const ctx=await setup();const {data,props,root,repository}=ctx;
 const first=data.games[0];data.match.status='ACTIVE';first.replay={statisticsState:'READY',statisticsId:'a'.repeat(64)};
 data.games.push({...first,gameId:'G2',gameNumber:2,status:'READY',result:null,replay:undefined});
 const submitted:Array<[string,string,string]>=[];
 repository.uploadReplay=async(matchId,gameId,file)=>{submitted.push([matchId,gameId,file.name]);return {} as any;};
 let updates=0;
 try{
  await act(async()=>root.render(React.createElement(BattleDetails,{...props,data,onUpdated:()=>{updates++;}})));
  const select=document.querySelector('.battle-game-picker select') as HTMLSelectElement;
  await act(async()=>{select.value='G2';select.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true}));});
  assert.equal(document.querySelector('.battle-player-reading'),null);
  assert.equal(document.querySelector('.battle-accomplishments'),null);
  const command=document.querySelector('.battle-command-actions')!;
  assert.deepEqual([...command.querySelectorAll('button:not(.battle-crown)')].map(row=>row.textContent),['Upload recording']);
  const input=document.querySelector('input[type=file]')!;
  Object.defineProperty(input,'files',{configurable:true,value:[new ctx.dom.window.File(['record'],'chosen.aoe2record')]});
  await act(async()=>input.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true})));
  assert.deepEqual(submitted[0],['sample-duel','G2','chosen.aoe2record']);
  const panel=document.querySelector('.game-panel')!,drop=new ctx.dom.window.Event('drop',{bubbles:true,cancelable:true});
  Object.defineProperty(drop,'dataTransfer',{value:{files:[new ctx.dom.window.File(['record'],'dropped.aoe2record')]}});
  await act(async()=>panel.dispatchEvent(drop));
  assert.deepEqual(submitted[1],['sample-duel','G2','dropped.aoe2record']);assert.equal(updates,2);
  const invalid=new ctx.dom.window.Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(invalid,'dataTransfer',{value:{files:[new ctx.dom.window.File(['x'],'wrong.txt')]}});
  await act(async()=>panel.dispatchEvent(invalid));assert.equal(submitted.length,2);assert.match(panel.querySelector('[role=alert]')!.textContent!,/non-empty .aoe2record/);
  const audit=document.querySelector<HTMLButtonElement>('.battle-statistics-entry .battle-audit-button')!;
  assert.equal(audit.disabled,true);audit.click();assert.equal(document.querySelector('dialog[open]'),null);
 }finally{await ctx.close();}
});

test('disputes use their own focus-contained window and keep failed submissions open for correction',async()=>{
 const ctx=await setup();const {data,props,root,click,repository}=ctx;
 let attempts=0,updates=0;repository.dispute=async()=>{if(++attempts===1)throw new Error('Correction service unavailable.');};
 try{
  await act(async()=>root.render(React.createElement(BattleDetails,{...props,data,onUpdated:()=>{updates++;}})));
  await click('Dispute result');
  const overlay=document.querySelector('dialog[open]')!;
  assert.ok(overlay.querySelector('.dispute-form'));assert.equal(document.querySelector('.game-panel>.dispute-form'),null);
  const reason=overlay.querySelector('textarea')!;
  const setter=Object.getOwnPropertyDescriptor(ctx.dom.window.HTMLTextAreaElement.prototype,'value')!.set!;
  await act(async()=>{setter.call(reason,'The wrong player was recorded as the winner.');reason.dispatchEvent(new ctx.dom.window.Event('input',{bubbles:true}));});
  await act(async()=>overlay.querySelector('form')!.dispatchEvent(new ctx.dom.window.Event('submit',{bubbles:true,cancelable:true})));
  assert.match(overlay.querySelector('[role=alert]')!.textContent!,/Correction service unavailable/);
  assert.equal(document.querySelectorAll('dialog[open]').length,1);assert.equal(updates,0);
  await act(async()=>overlay.querySelector('form')!.dispatchEvent(new ctx.dom.window.Event('submit',{bubbles:true,cancelable:true})));
  assert.equal(document.querySelector('dialog[open]'),null);assert.equal(updates,1);assert.equal(document.activeElement?.textContent,'Dispute result');
 }finally{await ctx.close();}
});

test('compact recording actions preserve unresolved replacement and Emperor-only disputed replacement',async()=>{
 const ctx=await setup();const {data,props,root}=ctx;
 const game=data.games[0];game.replay={statisticsState:'READY',statisticsId:'a'.repeat(64)};
 const player={...props,snapshot:{...props.snapshot,viewer:{...props.snapshot.viewer!,role:'PLAYER' as const}}};
 try{
  game.result=null;game.status='AWAITING_CONFIRMATION';
  await act(async()=>root.render(React.createElement(BattleDetails,{...player,data})));
  assert.match(document.querySelector('.battle-recording-action')!.textContent!,/Replace recording/);
  game.result={revision:1,winningPlayerIds:[data.match.participants[1].playerId]};game.status='COMPLETED';game.resultDisputeOpen=true;
  await act(async()=>root.render(React.createElement(BattleDetails,{...player,data})));
  assert.equal(document.querySelector('.battle-upload-button'),null,'participants cannot replace an official disputed result');
  assert.equal(document.querySelector('.battle-accomplishments'),null,'current dispute immediately suppresses old qualified cards');
  const admin={...props,snapshot:{...props.snapshot,viewer:{...props.snapshot.viewer!,role:'ADMIN' as const}}};
  await act(async()=>root.render(React.createElement(BattleDetails,{...admin,data})));
  assert.match(document.querySelector('.battle-recording-action')!.textContent!,/Replace disputed recording/);
  const crown=document.querySelector<HTMLButtonElement>('.battle-crown')!;
  assert.ok(crown);
  await act(async()=>crown.click());
  assert.match(document.querySelector('dialog[open]')!.textContent!,/Emperor.*Battle controls/);
 }finally{await ctx.close();}
});


test('a recording under review names both maps, asks nobody to play, and is replaced only after one look',async()=>{
 const ctx=await setup();const {data,props,root}=ctx;
 const game=data.games[0];game.replay={statisticsState:'READY',statisticsId:'a'.repeat(64)};game.result=null;game.status='READY';data.match.status='READY';data.match.result=null;
 game.recording={gameId:game.gameId,gameNumber:1,state:'AWAITING_REVIEW',reason:{code:'MAP_MISMATCH',expectedMaps:['Four Lakes'],recordedMap:'Arena'}};
 const player={...props,snapshot:{...props.snapshot,viewer:{...props.snapshot.viewer!,role:'PLAYER' as const}}};
 const text=()=>document.body.textContent!,button=(label:string)=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.textContent===label);
 try{
  await act(async()=>root.render(React.createElement(BattleDetails,{...player,data})));
  assert.match(text(),/Awaiting the Emperor’s review/);assert.match(text(),/Announced: Four Lakes · Recorded: Arena/);
  assert.doesNotMatch(text(),/Take the field|Drop one \.aoe2record|Upload recording|return with the recording/);
  await act(async()=>button('Replace recording')!.click());
  assert.match(document.querySelector('.battle-overlay')!.textContent!,/Announced: Four Lakes · Recorded: Arena.*stays until the new one has been received and read/);
  await act(async()=>button('Keep the current one')!.click());assert.equal(document.querySelector('.battle-overlay'),null);
  game.recording={gameId:game.gameId,gameNumber:1,state:'FAILED',reason:{code:'ROSTER_DIFFERS'}};game.replay=undefined;
  await act(async()=>root.render(React.createElement(BattleDetails,{...player,data:structuredClone(data)})));
  assert.match(text(),/another number of players/);assert.ok(button('Upload recording'),'a failed recording is simply sent again');
 }finally{await ctx.close();}
});

test('War Audit reads single-Game Season values, preserves unknowns and zeroes, and adapts allied metrics',async()=>{
 const ctx=await setup();const {root,repository}=ctx;
 const dataset=await repository.statisticsExperience({matchId:'sample-duel'}),game=dataset.games[0];
 const player=game.players[0];player.values.farmsPlaced=0;delete player.values.villagers20;player.unavailable.villagers20='Recording stopped before 20:00.';
 player.values.total=12345;player.values.apm=NaN;
 try{
  await act(async()=>root.render(React.createElement(BattleStatistics,{game,preview:false,provisional:true,openPlayer:()=>{}})));
  assert.match(document.querySelector('.sx-notice')!.textContent!,/Under review/);
  await ctx.click('Economy');
  const cells=(id:string)=>[...document.querySelectorAll(`[data-metric="${id}"] td button`)];
  const names=[...document.querySelectorAll('thead th button')].map(button=>button.textContent);
  const index=names.indexOf(player.name);
  assert.equal(cells('total')[index].textContent,'12345','uses the selected Game value without aggregation');
  assert.equal(cells('farmsPlaced')[index].textContent,'0','observed zero is preserved');
  assert.equal(cells('villagers20')[index].textContent,'—','absent value stays unavailable');
  await act(async()=>{(cells('villagers20')[index] as HTMLButtonElement).focus();(cells('villagers20')[index] as HTMLButtonElement).click();});
  assert.match(document.querySelector('[aria-label="Statistic evidence"]')!.textContent!,/Recording stopped before 20:00/);
  assert.equal(document.activeElement,document.querySelector('[aria-label="Statistic evidence"]'));
  await ctx.click('Military');
  assert.equal(document.querySelector('[data-metric="cooperation"]'),null,'duels do not present team-only rows');
  await ctx.click('Execution');assert.equal(cells('apm')[index].textContent,'—','nonfinite values stay unavailable');
  game.players[1].team=game.players[0].team;player.values.assistsOut=3;
  await act(async()=>root.render(React.createElement(BattleStatistics,{game,preview:false,provisional:false,openPlayer:()=>{}})));
  await ctx.click('Military');assert.equal(document.querySelectorAll('tbody tr[data-metric]').length,8);
  assert.ok(document.querySelector('[data-metric="cooperation"]'));assert.ok(document.querySelector('[data-metric="assistsOut"]'));
  assert.equal(document.querySelector('[data-metric="castles"]'),null);
 }finally{await ctx.close();}
});


test('War Audit accepts the legacy default revision only for a matching READY legacy source',async()=>{
 const ctx=await setup();
 const {data,props,root,repository}=ctx;
 try{
  const dataset=await repository.statisticsExperience({matchId:data.match.matchId});
  const hash='a'.repeat(64);
  const game=data.games[0];
  const projected={...dataset.games[0],gameId:game.gameId,sourceHash:hash,revision:1};
  repository.statisticsExperience=async()=>({...dataset,games:[projected]});
  const check=async(delivery:'LEGACY'|'NATIVE_BOUNDED_V1',revision:number|null,enabled:boolean,id=hash)=>{
   game.replay={statisticsState:'READY',statisticsId:id,statisticsRevision:revision,statisticsDelivery:delivery};
   await act(async()=>root.render(React.createElement(BattleDetails,{...props,preview:false,data})));
   assert.equal(document.querySelector<HTMLButtonElement>('.battle-audit-button')!.disabled,!enabled);
  };
  await check('LEGACY',null,true);
  await check('LEGACY',null,false,'b'.repeat(64));
  await check('LEGACY',2,false);
  await check('NATIVE_BOUNDED_V1',null,false);
  await check('NATIVE_BOUNDED_V1',1,true);
  projected.revision=2;
  await check('LEGACY',null,false);
  await check('LEGACY',2,true);
 }finally{await ctx.close();}
});

test('ordinary War Audit keeps restricted evidence diagnostics out of the player experience',async()=>{
 const ctx=await setup();const {data,props,root,repository,click}=ctx;
 const game=data.games[0];game.replay={
   statisticsState:'READY',statisticsId:'a'.repeat(64),statisticsRevision:2,
   statisticsDelivery:'NATIVE_BOUNDED_V1',nativeSocialRecordAvailable:true,
   nativePlayerMapping:[{playerId:game.players[0].playerId,replaySlot:1},
     {playerId:game.players[1].playerId,replaySlot:2}],
 };
 const calls:any[]=[];
 Object.assign(repository,{activeNativeBattleDetail:async (query:import('../src/domain/league').ActiveNativeDetailRequest)=>{
   calls.push(query);
   return {success:true,delivery:'NATIVE_BOUNDED_V1',state:'READY',artifactSha256:'e'.repeat(64),
     mode:'list',matchId:query.matchId,gameId:query.gameId,statisticsId:'a'.repeat(64),
     replaySlot:query.replaySlot,group:query.group,total:1,offset:0,
     entries:[{reference:'battles/0',id:'battle-one',startedAtMs:60000,endedAtMs:90000}],
     nextOffset:null};
 }});
 try{
   await act(async()=>root.render(React.createElement(BattleDetails,{...props,preview:false,data})));
   await click('Open War Audit');
   const panel=document.querySelector('[aria-label="Recorded Events Battle detail"]');
   assert.equal(panel,null);
   assert.equal(document.querySelector('.native-record'),null);
   await act(async()=>{await Promise.resolve();});
   assert.deepEqual(calls,[]);
   game.resultDisputeOpen=true;
   await act(async()=>root.render(React.createElement(BattleDetails,{...props,preview:false,data})));
   assert.equal(document.querySelector('[aria-label="Recorded Events Battle detail"]'),null);
   assert.equal(document.querySelector('.native-record'),null,'disputed social record is unavailable');
   game.resultDisputeOpen=false;
   game.replay.statisticsDelivery='LEGACY';
   await act(async()=>root.render(React.createElement(BattleDetails,{...props,preview:false,data})));
   assert.equal(document.querySelector('[aria-label="Recorded Events Battle detail"]'),null);
 }finally{await ctx.close();}
});


test('native Battle record opens lazily, lists qualified social evidence and never reads a validation candidate',async()=>{
 const ctx=await setup();const {data,root,repository,dom}=ctx;
 const game=data.games[0],calls:any[]=[];
 const artifact='e'.repeat(64),reviewRevision='f'.repeat(64);
 Object.assign(repository,{activeNativeBattleRecord:async(query:import('../src/domain/league').ActiveNativeBattleRecordQuery)=>{
   calls.push(query);
   if(query.mode==='overview')return {
     success:true,state:'READY',delivery:'NATIVE_BOUNDED_V1',version:'AOF_NATIVE_BATTLE_RECORD_READER_V1',
     matchId:query.matchId,gameId:query.gameId,statisticsId:'a'.repeat(64),artifactSha256:artifact,reviewRevision,mode:'overview',
     matchFacts:{modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',mapName:'Lombardia',
       observedDurationMs:60000,rules:{lockTeams:false}},
     officialOutcome:{qualification:'OFFICIAL',winnerPlayerIds:[game.players[0].playerId],resultRevision:3},
     social:{status:'REVIEW_AVAILABLE',neutralObservations:7,neutralIncidents:4,
       socialIncidents:2,decisions:2,deeds:0,productionScoringEnabled:false},
     diplomacy:{status:'REVIEW_AVAILABLE',commandCount:3,unknownPairSegmentCount:1},
   };
   if(query.mode==='page')return {
     success:true,state:'READY',delivery:'NATIVE_BOUNDED_V1',version:'AOF_NATIVE_BATTLE_RECORD_READER_V1',
     matchId:query.matchId,gameId:query.gameId,statisticsId:'a'.repeat(64),artifactSha256:artifact,
     mode:'page',section:query.section,reviewRevision,total:4,offset:0,
     entries:[{index:0,id:'neutral-1',category:'DIRECTED_PRESSURE',atMs:4000,pairPlayerIds:[1,2]}],
     nextOffset:null,
   };
   throw new Error('Unexpected full-record fragment read');
 }});
 try{
   await act(async()=>root.render(React.createElement(NativeBattleRecordViewer,{
     repository,matchId:'m',gameId:'g',players:game.players,
     mapping:game.players.map((p,i)=>({playerId:p.playerId,replaySlot:i+1})),
   })));
   assert.equal(calls.length,0,'closed native record causes no new evidence download');
   await act(async()=>{
     const details=document.querySelector('.native-record') as HTMLDetailsElement;
     details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));
   });
   await act(async()=>{await Promise.resolve();});
   assert.equal(calls[0]?.mode,'overview');
   assert.equal(calls[1]?.mode,'page');
   assert.equal(calls[1]?.expectedArtifactSha256,artifact);
   assert.equal(calls[1]?.expectedReviewRevision,reviewRevision);
   assert.equal(calls.some(q=>'candidateId' in q),false);
   assert.match(document.body.textContent??'',/Lombardia/);
   assert.match(document.body.textContent??'',/7 observations/);
   assert.match(document.body.textContent??'',/4 neutral incidents/);
   assert.match(document.body.textContent??'',/shadow decisions/);
   assert.match(document.body.textContent??'',/Orders do not prove effective alliances/);
   assert.match(document.body.textContent??'',/neutral-1/);
   assert.match(document.body.textContent??'',/result revision 3/);
   assert.equal(document.querySelector('.native-record .br-source')?.textContent?.includes(artifact),true);
 }finally{await ctx.close();}
});
test('native Battle record reports unavailable social evidence rather than zero deeds',async()=>{
 const ctx=await setup();const {data,root,repository,dom}=ctx;
 Object.assign(repository,{activeNativeBattleRecord:async(query:import('../src/domain/league').ActiveNativeBattleRecordQuery)=>{
   if(query.mode==='overview')return {
     success:true,state:'READY',delivery:'NATIVE_BOUNDED_V1',mode:'overview',
     version:'AOF_NATIVE_BATTLE_RECORD_READER_V1',matchId:'m',gameId:'g',
     statisticsId:'a'.repeat(64),artifactSha256:'b'.repeat(64),reviewRevision:'c'.repeat(64),
     matchFacts:{},officialOutcome:{qualification:'OFFICIAL'},
     social:{status:'UNAVAILABLE',reason:'neutral_source_incomplete'},
     diplomacy:{status:'UNAVAILABLE',reason:'effective_stance_unqualified'},
   };
   return {success:true,state:'READY',delivery:'NATIVE_BOUNDED_V1',mode:'page',
     version:'AOF_NATIVE_BATTLE_RECORD_READER_V1',matchId:'m',gameId:'g',
     statisticsId:'a'.repeat(64),artifactSha256:'b'.repeat(64),
     reviewRevision:'c'.repeat(64),total:0,entries:[],nextOffset:null};
 }});
 try{
   await act(async()=>root.render(React.createElement(NativeBattleRecordViewer,{
     repository,matchId:'m',gameId:'g',players:data.games[0].players,mapping:[],
   })));
   await act(async()=>{
     const details=document.querySelector('.native-record') as HTMLDetailsElement;
     details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));
   });
   await act(async()=>{await Promise.resolve();});
   assert.match(document.body.textContent??'',/Social review unavailable/);
   assert.match(document.body.textContent??'',/No zero-conduct conclusion/);
   assert.equal(document.body.textContent?.includes('0 shadow deeds'),false);
 }finally{await ctx.close();}
});
test('Field binds honours and viewer Gold to the selected official Battle and suppresses both under review',async()=>{
 const ctx=await setup();
 const {data,props,root}=ctx;
 try{
  props.snapshot.viewer!.role='PLAYER';
  const player=data.games[0].players[0].playerId;
  data.viewer.playerId=player;
  data.viewer.battleGold=[{matchId:data.match.matchId,component:'MAIN_VICTORY',amount:12},{matchId:'other',component:'MAIN_VICTORY',amount:90}];
  data.games[0].officialWinningPlayerIds=[player];
  data.match.scoringBreakdown=[{playerId:player,matchCompletion:4,matchWin:6,emperor:0,placement:0,placementState:'COMPLETE'}];
  const paint=()=>act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));
  await paint();
  assert.equal(document.querySelector('.battle-crown'),null);
  assert.equal(document.querySelectorAll('.battle-front [data-outcome=Victory]').length,1);
  assert.match(document.querySelector('.battle-front')!.textContent!,/12 Gold/);
  assert.match(document.querySelector('.front-points')!.textContent!,/10 Season pts/);
  data.games[0].resultDisputeOpen=true;
  await paint();
  assert.equal(document.querySelector('.battle-front [data-outcome=Victory],.front-points'),null);
  assert.doesNotMatch(document.querySelector('.battle-front')!.textContent!,/12 Gold/);
 }finally{await ctx.close();}
});

test('team laurels follow official results, individual cracks require matching reviewed survival',async()=>{
 const ctx=await setup();
 try{
  const {repository,root,props}=ctx;
  const data=await repository.match('sample-team');
  const game=data.games[0];
  const winners=game.players.filter(p=>p.team===game.players[0].team).map(p=>p.playerId);
  game.officialWinningPlayerIds=winners;
  const dataset=await repository.statisticsExperience({matchId:data.match.matchId});
  const evidence={method:'RECKONING_VICTIM_TESTIMONY_V1' as const,matchId:data.match.matchId,coverage:'PARTIAL' as const,
    eliminations:[],participants:game.players.map((p,i)=>({playerId:p.playerId,survival:i%2?'FALLEN' as const:'STANDING' as const}))};
  repository.statisticsExperience=async()=>({...dataset,reckoning:[evidence]});
  const paint=()=>act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));
  await paint();
  const sides=document.querySelectorAll('.battle-front .battle-roster-side');
  assert.equal(sides.length,2);
  assert.equal(sides[0].querySelectorAll('.team-standard .victor-laurel').length,1);
  assert.equal(sides[1].querySelectorAll('.victor-laurel').length,0);
  for(const side of sides){
    assert.equal(side.querySelectorAll('.front-player .victor-laurel').length,0);
    assert.deepEqual([...side.querySelectorAll('.bl-device')].map(n=>n.getAttribute('data-outcome')),['','Defeat']);
  }
  evidence.matchId='different-battle';
  await paint();
  assert.equal(document.querySelectorAll('.battle-front [data-outcome=Defeat]').length,0);
  game.resultDisputeOpen=true;
  await paint();
  assert.equal(document.querySelectorAll('.battle-front .victor-laurel').length,0);
 }finally{await ctx.close();}
});

test('processing disables submission and audit, binding remains available through the authorized crown',async()=>{
 const ctx=await setup();
 try{
  const {data,props,repository,root}=ctx;
  const game=data.games[0];
  game.status=data.match.status='READY';game.result=null;game.replay={statisticsState:'PENDING'};
  repository.recordingNames=async()=>{throw Error("not read before it is opened");};repository.bindReplayParticipants=async()=>{};
  repository.statisticsExperience=async()=>({version:'preview',unavailableGames:0,games:[]} as any);
  props.snapshot.viewer!.role='ADMIN';
  const paint=()=>act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));
  await paint();
  for(const selector of ['.battle-upload-button','.battle-audit-button'])assert.equal(document.querySelector<HTMLButtonElement>(selector)?.disabled,true);
  game.replay={statisticsState:'FAILED'};
  await paint();
  assert.equal(document.querySelector<HTMLButtonElement>('.battle-upload-button')?.disabled,false);
  assert.equal(document.querySelector<HTMLButtonElement>('.battle-audit-button')?.disabled,true);
  await act(async()=>document.querySelector<HTMLButtonElement>('.battle-crown')!.click());
  assert.match(document.querySelector('dialog[open]')!.textContent!,/Recording names/);
  props.snapshot.viewer!.role='PLAYER';
  await paint();
  assert.equal(document.querySelectorAll('.battle-crown,dialog[open]').length,0);
 }finally{await ctx.close();}
});

test('the Battle crown follows pending review, settlement and remaining recovery actions',async()=>{
 const ctx=await setup();
 try{
  const {data,props,repository,root}=ctx,game=data.games[0];
  props.snapshot.viewer!.role='ADMIN';
  Object.assign(repository,{reviewRecordingResult:async()=>{},retryResultProcessing:async()=>{}});
  const paint=()=>act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));
  game.replay={statisticsId:'a'.repeat(64),statisticsState:'READY'};
  game.status=data.match.status='READY';game.result=null;
  await paint();await act(async()=>document.querySelector<HTMLButtonElement>('.battle-crown')!.click());
  assert.match(document.querySelector('dialog[open]')!.textContent!,/Review or exception reason.*Accept reviewed recording result/);
  game.status=data.match.status='COMPLETED';game.result={revision:1,winningPlayerIds:[data.match.participants[0].playerId]};
  data.match.processingState='COMPLETE';await paint();
  assert.equal(document.querySelector('.battle-crown,dialog[open]'),null);
  assert.doesNotMatch(document.body.textContent!,/Review or exception reason/);
  data.match.processingState='PENDING';await paint();
  assert.ok(document.querySelector('.battle-crown'));
  if(!document.querySelector('dialog[open]'))await act(async()=>document.querySelector<HTMLButtonElement>('.battle-crown')!.click());
  assert.match(document.body.textContent!,/Retry pending result processing/);
 }finally{await ctx.close();}
});

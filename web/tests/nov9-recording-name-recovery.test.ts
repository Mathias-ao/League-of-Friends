import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {PreviewLeagueRepository} from '../src/data/PreviewLeagueRepository';
import {BattleDetails} from '../src/ui/BattleDetails';
import {EmperorBattleControls} from '../src/ui/EmperorControls';

async function setup(){
  const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,
    File:dom.window.File,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('app')!);
  const repository=new PreviewLeagueRepository();await repository.signIn();await repository.requestMembership('Tester','','K7M4Q9');
  const snapshot=await repository.load(),data=await repository.match('sample-duel');
  data.match.status='ACTIVE';data.viewer.isParticipant=true;
  data.games[0]={...data.games[0],status:'READY',result:null,replay:undefined};
  const props={repository,snapshot,preview:true,busy:false,openEvent:()=>{},openMatch:()=>{},openPlayer:()=>{},enter:()=>{},navigate:()=>{},onUpdated:()=>{},act:async(action:()=>Promise<unknown>)=>{await action();return true;}};
  return {dom,root,repository,data,props,close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}

test('unknown-name upload gives the administrator recovery route and retains the same original for retry; other errors retain their own meaning',async()=>{
  const ctx=await setup();const {data,root,repository,props}=ctx;
  let attempts=0;const files:File[]=[];
  repository.uploadReplay=async(_matchId,_gameId,file)=>{
    files.push(file);if(++attempts===1)throw new Error("Replay identity 'Original Red' cannot be bound uniquely to this Game.");
    if(attempts===3)throw new Error('Replay worker is unavailable.');return {} as any;
  };
  try{
    await act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));
    const input=document.querySelector('input[type=file]') as HTMLInputElement;
    const original=new ctx.dom.window.File(['unchanged source'],'original.aoe2record');
    Object.defineProperty(input,'files',{configurable:true,value:[original]});
    await act(async()=>input.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true})));
    const alert=document.querySelector('[role=alert]')!.textContent!;
    assert.match(alert,/Original Red/);assert.match(alert,/administrator to verify the recording names/);
    assert.match(alert,/same original recording again/);
    assert.match(document.querySelector('.battle-recording-action')!.textContent!,/original.aoe2record/);
    await act(async()=>input.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true})));
    assert.equal(files[1],files[0],'retry submits the unchanged File instead of renaming or altering source');
    assert.equal(document.querySelector('[role=alert]'),null);
    await act(async()=>input.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true})));
    assert.equal(document.querySelector('[role=alert]')!.textContent,'Replay worker is unavailable.');
  }finally{await ctx.close();}
});

const type=(element:Element,value:string)=>act(async()=>{
  const proto=element.tagName==='SELECT'?window.HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto,'value')!.set!.call(element,value);element.dispatchEvent(new window.Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));});
const button=(label:string)=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(row=>row.textContent===label);
const press=async(label:string)=>{const found=button(label);assert.ok(found,label);assert.equal(found.disabled,false,label);await act(async()=>found.click());};

test('the Emperor sees the saved names before any field, and one confirmation about names alone',async()=>{
  const ctx=await setup();const {data,root,repository}=ctx;const calls:any[]=[];
  const [first,second]=data.games[0].players,starters=(names:(string|null)[])=>[first,second].map((player,i)=>({playerId:player.playerId,name:player.steamName,confirmedName:names[i],olderBattles:0,
    seen:i?[]:[{name:'Old Red',matchId:'m',gameId:'g',eventId:null,playedAt:null,confirmedByHand:true}]}));
  let saved:(string|null)[]=['Original Red',null],answer={success:true,revision:2,readingAgain:true},fail:unknown=null;
  repository.recordingNames=async()=>({revision:1,editable:true,review:{reviewedBy:{playerId:'e',name:'Emperor'},reviewedAt:null,reason:'Checked with both.'},starters:starters(saved),
    recording:{fileName:'duel.aoe2record',names:['Original Red','Señor Blue'].map((recordingName,replaySlot)=>({replaySlot,recordingName,playerId:null}))}});
  repository.bindReplayParticipants=async(...args)=>{if(fail)throw fail;calls.push(args);saved=args[2].map((row:{sourceName:string})=>row.sourceName);return answer;};
  try{
    await act(async()=>root.render(React.createElement(EmperorBattleControls,{data,gameId:data.games[0].gameId,repository,onUpdated:()=>{}})));
    const panel=document.querySelector<HTMLDetailsElement>('.recording-names')!;
    await act(async()=>{panel.open=true;panel.dispatchEvent(new window.Event('toggle'));await new Promise(done=>setTimeout(done,0));});
    const fields=()=>[...panel.querySelectorAll('select')];
    assert.match(panel.textContent!,/Confirmed by Emperor.*Checked with both.*duel\.aoe2record/);assert.match(panel.textContent!,/Seen in other Games: Old Red \(confirmed by hand\)/);
    assert.deepEqual(fields().map(field=>field.value),['Original Red',''],'a name seen elsewhere is never filled in');
    await type(fields()[1],'Original Red');assert.match(panel.textContent!,/same name cannot belong to two players/);
    await type(fields()[1],'Señor Blue');await type(panel.querySelector('textarea')!,'Both players confirmed it.');
    await press('Review the names');
    const confirmation=panel.querySelector('[aria-label="Confirm the recording names"]')!.textContent!;
    assert.match(confirmation,/Señor Blue/);assert.match(confirmation,/For this Game only/);assert.doesNotMatch(confirmation,/winner|result/i);assert.equal(calls.length,0);
    fail=Object.assign(Error('changed'),{code:'functions/aborted'});await press('Save these names');
    assert.match(panel.textContent!,/changed meanwhile/);fail=null;
    await type(fields()[1],'Señor Blue');await press('Review the names');await press('Save these names');
    assert.deepEqual(calls,[[data.match.matchId,data.games[0].gameId,[{playerId:first.playerId,sourceName:'Original Red'},{playerId:second.playerId,sourceName:'Señor Blue'}],'Both players confirmed it.',1]]);
    assert.match(panel.textContent!,/being read again/);assert.doesNotMatch(panel.textContent!,/upload the same original/);
  }finally{await ctx.close();}
});

test('a proven other map is replaced, or accepted only as the exception that was shown',async()=>{
  const ctx=await setup();const {data,root,repository}=ctx;const calls:any[]=[];let replaced=0;
  const game=data.games[0],hash='a'.repeat(64);game.players=game.players.map((player,i)=>({...player,team:i+1}));data.match.format='ONE_V_ONE';
  game.replay={statisticsState:'READY',statisticsId:hash};
  game.recordingReview={sourceHash:hash,mapKind:'OTHER',announcedMaps:['Four Lakes'],recordedMap:'Arena',reasons:['MAP_MISMATCH','TIMING'],provenWinnerTeam:2,mapExceptionRequired:true};
  repository.reviewRecordingResult=async(...args)=>{calls.push(args);};
  const render=()=>act(async()=>root.render(React.createElement(EmperorBattleControls,{data:structuredClone(data),gameId:game.gameId,repository,onUpdated:()=>{},onReplace:()=>{replaced++;}})));
  try{
    await render();
    assert.match(document.querySelector('.map-comparison')!.textContent!,/AnnouncedFour LakesRecordedArena/);assert.match(document.body.textContent!,/after the Warmup window/);
    assert.equal(button('Accept reviewed recording result'),undefined);assert.doesNotMatch(document.body.textContent!,/announced settings/);
    await press('Replace recording');assert.equal(replaced,1);
    assert.equal(button('Accept as an exception')!.disabled,true);
    assert.equal(document.querySelector('select')!.value,'','no side is chosen in advance');assert.equal(document.querySelector<HTMLOptionElement>('option[value="1"]')!.disabled,true,'the recording proves the other side won');
    await type(document.querySelector('textarea')!,'Both agreed to keep it.');await act(async()=>document.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
    assert.equal(button('Accept as an exception')!.disabled,true,'reason and verification without a winner');
    await type(document.querySelector('select')!,'2');await press('Accept as an exception');
    const told=document.querySelector('.admin-consequential')!.textContent!,[lost,won]=game.players.map(player=>player.steamName);
    assert.ok(told.includes(`${won} wins against ${lost}.`));assert.match(told,/AnnouncedFour LakesRecordedArena/);
    assert.match(told,/counts although it was played on Arena instead of Four Lakes\./);assert.match(told,/Statistics list the Game under Arena\./);assert.match(told,/Both agreed to keep it\./);assert.equal(calls.length,0);
    await press('Confirm reviewed operation');
    assert.deepEqual(calls,[[data.match.matchId,game.gameId,hash,{winnerTeam:2},'Both agreed to keep it.',true,{announcedMaps:['Four Lakes'],recordedMap:'Arena',otherReasons:['TIMING']}]]);
    game.recordingReview={...game.recordingReview!,mapKind:'ANNOUNCED',reasons:['OUTCOME_UNPROVEN'],mapExceptionRequired:false};await render();
    assert.ok(button('Accept reviewed recording result'));assert.equal(document.querySelector('.map-comparison'),null);
  }finally{await ctx.close();}
});

test('one name stands once, in the spelling of the recording, whatever its capitals',async()=>{
  const ctx=await setup();const {data,root,repository}=ctx,[first,second]=data.games[0].players;
  const seen=(name:string,matchId:string)=>({name,matchId,gameId:'g',eventId:null,playedAt:null,confirmedByHand:false});
  repository.bindReplayParticipants=async()=>undefined as never;
  repository.recordingNames=async()=>({revision:1,editable:true,review:null,starters:[{playerId:first.playerId,name:first.steamName,confirmedName:'señor blue',olderBattles:0,seen:[seen('Old Red','a'),seen('OLD RED','b')]},
    {playerId:second.playerId,name:second.steamName,confirmedName:null,olderBattles:0,seen:[]}],recording:{fileName:null,names:['SEÑOR Blue','Other'].map((recordingName,replaySlot)=>({replaySlot,recordingName,playerId:null}))}});
  try{
    await act(async()=>root.render(React.createElement(EmperorBattleControls,{data,gameId:data.games[0].gameId,repository,onUpdated:()=>{}})));
    const panel=document.querySelector<HTMLDetailsElement>('.recording-names')!;
    await act(async()=>{panel.open=true;panel.dispatchEvent(new window.Event('toggle'));await new Promise(done=>setTimeout(done,0));});
    const field=panel.querySelector('select')!;
    assert.deepEqual([...field.options].map(option=>option.textContent),['Choose a name','SEÑOR Blue','Other']);assert.equal(field.value,'SEÑOR Blue');
    assert.match(panel.textContent!,/Seen in other Games: Old Red(?!,)/,'and once as a hint');
  }finally{await ctx.close();}
});

test('after a lost answer the receipt is unconfirmed, and only a clear answer allows sending again',async()=>{
  const ctx=await setup();const {data,root,repository,props}=ctx,clock=Date.now;let sent=0,ticks:(()=>void)[]=[],status:unknown=null,down=false;
  repository.uploadReplay=async()=>{sent++;throw Object.assign(new Error('lost'),{code:'functions/unavailable'});};
  const asked:unknown[]=[];repository.recordingUploadStatus=async(_match,file)=>{if(down)throw Error('offline');asked.push(file);return status as never;};
  window.setInterval=((run:()=>void)=>{ticks.push(run);return ticks.length;}) as never;window.clearInterval=(id=>{ticks[Number(id)-1]=()=>{};}) as never;
  const settle=()=>act(async()=>{await new Promise(done=>setTimeout(done,0));}),tick=async()=>{await act(async()=>ticks.forEach(run=>run()));await settle();};
  const action=()=>document.querySelector('.battle-recording-action')!.textContent!,upload=()=>document.querySelector<HTMLButtonElement>('.battle-upload-button')!;
  try{
    await act(async()=>root.render(React.createElement(BattleDetails,{...props,data})));await settle();
    const input=document.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input,'files',{configurable:true,value:[Object.assign(new ctx.dom.window.File(['x'],'first.aoe2record'),{arrayBuffer:async()=>new TextEncoder().encode('x').buffer})]});
    await act(async()=>input.dispatchEvent(new ctx.dom.window.Event('change',{bubbles:true})));await settle();
    assert.doesNotMatch(action(),/received/i,'nothing is called received before the league says so');
    const base=clock();Date.now=()=>base+11_000;await tick();
    assert.match(action(),/Receipt unconfirmed/);assert.match(action(),/first\.aoe2record/);assert.equal(upload().disabled,true,'no second upload while nobody knows');
    down=true;await press('Check status');await settle();assert.match(action(),/Receipt unconfirmed/);assert.match(action(),/could not be reached/);assert.equal(upload().disabled,true);
    down=false;await press('Check status');await settle();
    assert.match(action(),/Nothing has arrived/);assert.equal(upload().disabled,false);assert.ok(button('Retry same recording'));assert.equal(sent,1);
    assert.ok(asked.some(file=>(file as {sourceHash?:string})?.sourceHash==='2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881'),'asked for by its own fingerprint');
    // It did arrive after all, on a clock that is behind this one.
    status={success:true,uploadId:'u1',matchId:data.match.matchId,gameId:data.games[0].gameId,state:'PROCESSING',receivedAt:base-60_000,canCancel:false,message:null};await tick();
    assert.match(action(),/Processing recording/);assert.doesNotMatch(action(),/Nothing has arrived|unconfirmed/);assert.equal(sent,1);
  }finally{Date.now=clock;await ctx.close();}
});

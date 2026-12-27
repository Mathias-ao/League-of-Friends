import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import type {LeagueRepository,LeagueSnapshot} from '../src/domain/league';
import {App} from '../src/ui/App';

const env={VITE_USE_EMULATORS:'true',VITE_FIREBASE_PROJECT_ID:'demo-war-room',VITE_AOF_RETAINER_REVELATION:'v1'} as unknown as ImportMetaEnv;
const people=[{playerId:'e',steamName:'Emperor',role:'ADMIN'},{playerId:'p',steamName:'Player',role:'PLAYER'}];
const league=(viewer:number,open:boolean)=>({season:{seasonId:'S',name:'Season',status:'ACTIVE'},membership:'ACTIVE',enteredSeason:true,hasLeagueHistory:true,viewer:people[viewer],
  emperor:people[0],standings:[],players:people,events:[],matches:[],revelation:{open}}) as unknown as LeagueSnapshot;
async function mount(viewer:number,open:boolean,hash='#season'){
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'+hash,pretendToBeVisual:true}),{window}=dom;
  Object.assign(globalThis,{window,document:window.document,location:window.location,history:window.history,HTMLElement:window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true,
    requestAnimationFrame:(run:(time:number)=>void)=>{run(0);return 1;},cancelAnimationFrame(){},matchMedia:()=>({matches:true}),scrollTo(){},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window)});
  window.HTMLElement.prototype.scrollIntoView=()=>{};
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  let snapshot=league(viewer,open);const sent:unknown[]=[];
  const repository={mode:'live',load:async()=>structuredClone(snapshot),player:async()=>null,currentAuthUid:()=>'uid',onAuthChange:()=>()=>{},
    seasonSetup:async()=>({activeSeasonId:'S',seasons:[]}),
    adminGrandOpeningReadiness:async()=>({open:false,revision:'rev-1',blockers:[],countedEventIds:['e1','e2'],eventCoverage:[{eventId:'e1',qualifiedGames:2},{eventId:'e2',qualifiedGames:1}],
      coverage:{settledEvents:2,battles:2,games:2,gamesWithCurrentSource:2,qualifiedGames:3,pendingGames:0,unreadableRetainers:0},diagnostics:null}),
    adminOpenWarRoom:async(...args:unknown[])=>{sent.push(args);snapshot=league(viewer,true);return {open:true,alreadyOpen:false};}} as unknown as LeagueRepository;
  const root=createRoot(window.document.getElementById('root')!);
  const settle=()=>act(async()=>{await new Promise(done=>setTimeout(done,20));});
  await act(async()=>root.render(React.createElement(App,{repository,env})));await settle();
  const document=window.document,button=(label:RegExp)=>[...document.querySelectorAll('button')].find(node=>label.test(node.textContent??''));
  return {document,button,sent,settle,hash:()=>window.location.hash,steps:()=>window.history.length,tabs:()=>[...document.querySelectorAll('.main-nav .nav-item')].map(node=>node.textContent),
    current:()=>document.querySelector('.main-nav [aria-current=page]')?.textContent,press:async(label:RegExp)=>{const node=button(label);assert.ok(node,String(label));await act(async()=>node.click());await settle();},
    close:async()=>{await act(async()=>root.unmount());window.close();}};
}

test('before the opening there is no War Room in the navigation, and its address leads to Players',async()=>{
  for(const hash of ['#war-room','#players']){
    const app=await mount(1,false,hash);
    assert.deepEqual(app.tabs(),['Season','Events','Battles','Players','Statistics']);assert.equal(app.current(),'Players');
    assert.doesNotMatch(app.document.body.innerHTML,/war room/i);
    assert.equal(app.hash(),'#players');assert.equal(app.steps(),1,'the address is corrected, not added');await app.close();
  }
});
test('after the opening War Room stands alone in the same place, from either address',async()=>{
  for(const hash of ['#war-room','#players']){
    const app=await mount(1,true,hash);
    assert.deepEqual(app.tabs(),['Season','Events','Battles','War Room','Statistics']);assert.equal(app.current(),'War Room');
    assert.equal(app.hash(),'#war-room');assert.equal(app.steps(),1);await app.close();
  }
});
test('the Emperor reaches and completes the opening in Season administration, and it leads into the room',async()=>{
  const app=await mount(0,false);
  await app.press(/^Season administration$/);await app.press(/Check readiness/);
  const boxes=[...app.document.querySelectorAll<HTMLInputElement>('.grand-opening-admin input[type=checkbox]')];
  assert.equal((app.button(/Open the War Room/) as HTMLButtonElement).disabled,true);
  for(const box of boxes)await act(async()=>box.click());
  await app.press(/Open the War Room/);
  assert.deepEqual(app.sent,[['rev-1',['e1','e2']]]);
  assert.equal(app.current(),'War Room');assert.equal(app.document.querySelector('.grand-opening-admin'),null);await app.close();
});
test('a player finds neither Season administration nor the opening',async()=>{
  const app=await mount(1,false);
  assert.equal(app.button(/Season administration/),undefined);assert.equal(app.document.querySelector('.grand-opening-admin'),null);await app.close();
});
test('an administrator who is not the Emperor, or a build that may not reveal, never sees the opening',async()=>{
  const {mayManageGrandOpening}=await import('../src/domain/warRoomPresentation'),repository={mode:'live',currentAuthUid:()=>'uid'} as unknown as LeagueRepository;
  assert.equal(mayManageGrandOpening(league(0,false),repository,'uid',env),true);
  assert.equal(mayManageGrandOpening({...league(0,false),emperor:people[1]} as unknown as LeagueSnapshot,repository,'uid',env),false);
  assert.equal(mayManageGrandOpening(league(0,false),repository,'uid',{...env,VITE_AOF_RETAINER_REVELATION:undefined}),false);
});

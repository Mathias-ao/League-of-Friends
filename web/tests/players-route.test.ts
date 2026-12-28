import test from 'node:test';
import assert from 'node:assert/strict';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {emptySnapshot,type LeagueSnapshot} from '../src/domain/league';
import {RetainerGallery} from '../src/ui/RetainerGallery';
import {readPlayersRoute,type ChronicleRoute} from '../src/ui/playersRoute';

test('the address names the player and the open leaf, and nothing else is read from it',()=>{
  assert.deepEqual(readPlayersRoute('#players'),{player:undefined,leaf:undefined});
  assert.deepEqual(readPlayersRoute('#players/b'),{player:'b',leaf:undefined});
  assert.deepEqual(readPlayersRoute('#players/b/chronicle/c%2F1'),{player:'b',leaf:'c/1'});
  assert.deepEqual(readPlayersRoute('#players/b/chronicle'),{player:'b',leaf:'b'});
  assert.deepEqual(readPlayersRoute('#players/%E0%A4%A'),{player:undefined,leaf:undefined});
  assert.deepEqual(readPlayersRoute('#war-room/b'),{});
});

test('Back closes the Chronicle and keeps the player, Forward opens the same leaf again, a link closes in place',async()=>{
  const open=async(hash:string)=>{
    const dom=new JSDOM('<div id="app"></div>',{url:'http://localhost/#season'});
    Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
    dom.window.location.hash=hash;
    const snapshot={...emptySnapshot(),membership:'ACTIVE',viewer:{playerId:'a',steamName:'A'},players:['a','b','c'].map(id=>({playerId:id,steamName:id.toUpperCase()}))} as unknown as LeagueSnapshot;
    let shown='',book!:ChronicleRoute;
    const root=createRoot(dom.window.document.getElementById('app')!);
    await act(async()=>root.render(React.createElement(RetainerGallery,{snapshot,profile:(id,_choose,chronicle)=>{shown=id;book=chronicle;return null;}})));
    const step=async(run:()=>void)=>{await act(async()=>{run();await new Promise(done=>setTimeout(done,30));});};
    return {dom,step,see:()=>[shown,book.leaf,dom.window.location.hash],book:()=>book,length:()=>dom.window.history.length,
      niche:(name:string)=>[...dom.window.document.querySelectorAll<HTMLButtonElement>('.retainer-niche')].find(b=>b.textContent!.includes(name))!,
      close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
  };
  const ui=await open('#players'),before=ui.length();
  assert.deepEqual(ui.see(),['a',undefined,'#players']);
  await ui.step(()=>ui.niche('B').click());
  assert.deepEqual(ui.see(),['b',undefined,'#players/b']);assert.equal(ui.length(),before,'choosing a player is no step of its own');
  await ui.step(()=>ui.book().open());await ui.step(()=>ui.book().turn('c'));
  assert.deepEqual(ui.see(),['b','c','#players/b/chronicle/c']);assert.equal(ui.length(),before+1);
  await ui.step(()=>ui.dom.window.history.back());assert.deepEqual(ui.see(),['b',undefined,'#players/b']);
  await ui.step(()=>ui.dom.window.history.forward());assert.deepEqual(ui.see(),['b','c','#players/b/chronicle/c']);
  await ui.step(()=>ui.book().close());assert.deepEqual(ui.see(),['b',undefined,'#players/b']);assert.equal(ui.length(),before+1,'closing adds nothing');
  await ui.close();
  const link=await open('#players/c/chronicle/a');
  assert.deepEqual(link.see(),['c','a','#players/c/chronicle/a']);
  await link.step(()=>link.book().close());assert.deepEqual(link.see(),['c',undefined,'#players/c'],'nobody is sent away from the league');
  await link.close();
  const unknown=await open('#players/nobody');assert.equal(unknown.see()[0],'a');await unknown.close();
});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {keepSound,playEntrance,soundOn} from '../src/warRoomSound';

test('the entrance sound is kept on or off by the player, needs no file and stays silent where a browser cannot play it',async()=>{
  const kept=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>kept.get(key)??null,setItem:(key:string,value:string)=>void kept.set(key,value)}});
  assert.equal(soundOn(),true);keepSound(false);assert.equal(soundOn(),false);keepSound(true);assert.equal(soundOn(),true);
  await playEntrance();
  assert.doesNotMatch(readFileSync(new URL('../src/warRoomSound.ts',import.meta.url),'utf8'),/fetch|https?:|\.(mp3|ogg|wav|m4a)/);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('blocked');}});
  assert.equal(soundOn(),true);keepSound(false);
  delete (globalThis as {localStorage?:unknown}).localStorage;
});

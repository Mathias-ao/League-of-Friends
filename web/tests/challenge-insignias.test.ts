import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import Challenge,{challenges} from '../src/ui/courtReliefs';
import {BattleRegister} from '../src/ui/BattleRegister';

test('each of the twelve challenges has a relief and a simpler register version',()=>{
  const ids=Object.keys(challenges);assert.equal(ids.length,12);assert.equal(new Set(ids.map(id=>challenges[id].name)).size,12);
  for(const id of ids){
    const draw=(form:'ceremonial'|'register')=>renderToStaticMarkup(React.createElement(Challenge,{id,form,height:42,children:name=>name}));
    const relief=draw('ceremonial'),register=draw('register');
    for(const html of [relief,register]){
      assert.ok(html.endsWith(challenges[id].name));assert.doesNotMatch(html,/NaN|undefined/,id);
      const own=new Set([...html.matchAll(/ id="([^"]+)"/g)].map(found=>found[1]));
      for(const [,used] of html.matchAll(/url\(#([^)]+)\)/g))assert.ok(own.has(used),id+' lacks '+used);
    }
    assert.match(relief,/<filter/);assert.doesNotMatch(register,/<filter/);
    assert.ok(register.length<relief.length,id);
  }
  assert.equal(renderToStaticMarkup(React.createElement(Challenge,{id:'constructor',form:'register',height:42,children:name=>name??'none'})),'none');
});

test('names and drawings of the challenges stay in their own file, which only a shown challenge loads',()=>{
  const folder=new URL('../src/ui/',import.meta.url),users=readdirSync(folder).filter(name=>name.endsWith('.tsx')&&/from '\.\/courtReliefs'|import\('\.\/courtReliefs'\)/.test(readFileSync(new URL(name,folder),'utf8')));
  assert.deepEqual(users,['ChallengeInsignia.tsx']);
  assert.match(readFileSync(new URL('ChallengeInsignia.tsx',folder),'utf8'),/import type \{ChallengeProps\} from '\.\/courtReliefs'/);
});

test('a Battle row speaks of a challenge only when the server named one, and never for an Event Battle',()=>{
  const players=['a','b'].map(playerId=>({playerId,steamName:playerId}));
  const show=(match:object)=>renderToStaticMarkup(React.createElement(BattleRegister,{openMatch(){},snapshot:{viewer:players[0],season:{},events:[{eventId:'e',title:'The Ford',status:'PUBLISHED'}],
    matches:[{matchId:'m',format:'ONE_V_ONE',status:'READY',participants:players,...match}]} as never}));
  assert.match(show({eventId:null}),/Beyond the Events/);assert.doesNotMatch(show({eventId:null}),/War Room/);
  assert.match(show({eventId:null,challengeArchetype:'FORMAL_DUEL'}),/War Room challenge/);
  const event=show({eventId:'e',challengeArchetype:'FORMAL_DUEL'});assert.match(event,/The Ford/);assert.doesNotMatch(event,/War Room/);
});

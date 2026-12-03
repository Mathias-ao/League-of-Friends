import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {ReckoningCeremony} from '../src/ui/BattleReckoning';
import type {BattleReckoning} from '../src/domain/battleReckoning';
import type {MatchDetail} from '../src/domain/league';

const data={match:{participants:[{playerId:'a',steamName:'Amber'},{playerId:'b',steamName:'Beryl'},
  {playerId:'c',steamName:'Coral'}]},viewer:{playerId:'a',isParticipant:true}} as MatchDetail;
const view:BattleReckoning={matchId:'battle',phase:'REVEALED',cutoffAt:null,viewerPlayerId:'a',canSubmit:false,revision:'current',
  participants:[
    {playerId:'a',submitted:true,readiness:'SEALED',officialWinner:true,survival:'FALLEN',
      testimony:{kind:'ELIMINATED_BY',eliminatorPlayerId:'c'},attribution:'CREDITED',gold:15},
    {playerId:'b',submitted:false,readiness:'PENDING',officialWinner:true,survival:'STANDING'},
    {playerId:'c',submitted:true,readiness:'SEALED',officialWinner:false,survival:'STANDING',attribution:'REVIEW'},
  ]};
const render=(input:BattleReckoning)=>new JSDOM(renderToStaticMarkup(React.createElement(ReckoningCeremony,
  {view:input,data,busy:false,onSubmit:()=>{},onVerdict:()=>{}}))).window.document;

test('Grand Reveal shows independent coronation, survival and credited elimination',()=>{
  const doc=render(view);
  assert.equal(doc.querySelectorAll('.reckoning-crown').length,2);
  assert.equal(doc.querySelectorAll('.reckoning-seat.is-fallen .reckoning-crown').length,1);
  assert.equal(doc.querySelectorAll('.reckoning-arrows line').length,1);
  assert.match(doc.body.textContent??'',/Open The Imperial Verdict/);
});

test('sealed phase renders readiness even if a stale payload carries hidden fields',()=>{
  const doc=render({...view,phase:'COLLECTING'});
  assert.equal(doc.querySelectorAll('.reckoning-crown,.reckoning-arrows,.reckoning-seat.is-fallen').length,0);
  assert.match(doc.body.textContent??'',/Your testimony is sealed/);
  assert.match(doc.body.textContent??'',/2 of 3 Retainers ready/);
});

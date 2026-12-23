import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {GameSettingsEditor} from '../src/ui/GameSettingsEditor';
import {newWarmupPolicy,WarmupSettingsEditor} from '../src/ui/WarmupSettingsEditor';
import {defaultEventGame} from '../src/domain/eventAdministration';
import {OFFICIAL_MAPS} from '../../functions/src/domain/officialMaps';

const fields=(element:React.ReactElement)=>{
  const {document}=new JSDOM(renderToStaticMarkup(element)).window;
  return [...document.querySelectorAll('input[list]')].map(input=>
    [...document.getElementById(input.getAttribute('list')!)!.querySelectorAll('option')].map(o=>o.getAttribute('value')!));
};

test('Event and Warmup Locations suggest every official map by name',()=>{
  const names=Object.values(OFFICIAL_MAPS).sort((a,b)=>a.localeCompare(b,'en')),onChange=()=>{};
  assert.deepEqual(fields(React.createElement(GameSettingsEditor,{act:'Main Event',config:defaultEventGame(),onChange})),[names]);
  for(const mode of ['RIGID','SEMI_OPEN'] as const)
    assert.deepEqual(fields(React.createElement(WarmupSettingsEditor,{policy:newWarmupPolicy(mode),onChange})),[names]);
  const two={...defaultEventGame(),maps:{pool:['Arena','No'],selectionMode:'RANDOM' as const}};
  assert.ok(fields(React.createElement(GameSettingsEditor,{act:'Main Event',config:two,onChange}))[0].includes('Arena, Nomad'));
});

test('a Special Warmup keeps its free scenario name',()=>{
  assert.deepEqual(fields(React.createElement(WarmupSettingsEditor,{policy:newWarmupPolicy('SPECIAL'),onChange:()=>{}})),[]);
});

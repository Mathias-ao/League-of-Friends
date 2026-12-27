import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {COMPETITIVE_RECORDS,FEATURED_READINGS} from '../../functions/src/engines/recognitionCatalogue';
import {EVENT_SHOWCASE_CATALOGUE} from '../src/domain/eventRoundoffShowcase';
import {Decoration} from '../src/ui/VerdictArt';

const file=(path:string)=>new URL('../public'+path,import.meta.url);

test('every ranked accomplishment has its engraved emblem in the metal and marks of its tier',()=>{
  const used=new Set<string>();
  for(const item of EVENT_SHOWCASE_CATALOGUE){
    const image=new JSDOM(renderToStaticMarkup(React.createElement(Decoration,{item}))).window.document.querySelector('img')!,src=image.getAttribute('src')!;
    assert.ok(existsSync(file(src)),item.id+' '+src);used.add(src.split('/').at(-1)!);
    assert.equal(image.getAttribute('alt'),'','the title beside it says what it is');
  }
  assert.deepEqual(readdirSync(file('/court/commendations/')).sort(),[...used].sort(),'no unused drawing');
});

test('every record has a sign of its own or the numeral of its age',()=>{
  const hall=readFileSync(new URL('../src/ui/RecordHall.tsx',import.meta.url),'utf8');
  const signs=new Map([...hall.matchAll(/([A-Z_0-9]+):'([a-z]+)'/g)].map(([,code,sign])=>[code,sign]));
  for(const {id} of [...COMPETITIVE_RECORDS,...FEATURED_READINGS]){
    const code=id.replace('AR2_REC_','');
    if(['FEUDAL','CASTLE','IMPERIAL'].includes(code))continue;
    assert.ok(signs.has(code)&&existsSync(file('/court/records/'+signs.get(code)+'.webp')),id);
  }
});

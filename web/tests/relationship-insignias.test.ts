import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import Relationship,{reliefs} from '../src/ui/relationshipReliefs';
import {lightOf,RelationshipMarks,RelationshipSlide} from '../src/ui/WarRoomRelationships';

test('three tracks have four distinct milestone reliefs, and a fifth stage looks like the fourth',()=>{
  const seen=new Set<string>();
  for(const track of ['bond','rivalry','hostility'] as const){
    assert.equal(reliefs[track].length,4);
    const draw=(stage:number,form:'relief'|'mark'='relief')=>renderToStaticMarkup(React.createElement(Relationship,{track,stage,form,height:60}));
    for(const stage of [1,2,3,4]){
      const html=draw(stage);assert.doesNotMatch(html,/NaN|undefined/);
      const own=new Set([...html.matchAll(/ id="([^"]+)"/g)].map(found=>found[1]));
      for(const [,used] of html.matchAll(/url\(#([^)]+)\)/g))assert.ok(own.has(used),track+stage+' lacks '+used);
      seen.add(html);
    }
    assert.equal(draw(5),draw(4));assert.equal(draw(5,'mark'),draw(4,'mark'));assert.doesNotMatch(draw(3,'mark'),/<filter/);
  }
  assert.equal(seen.size,12);
});

test('the relationship window tells each direction apart and never speaks of a fifth milestone unasked',()=>{
  const left={playerId:'a',steamName:'Aldric'} as never,right={playerId:'b',steamName:'Brida'} as never;
  const show=(marks:object[])=>renderToStaticMarkup(React.createElement(RelationshipSlide,{left,right,viewerId:'a',sharedAccounts:[],accountsPending:true,pair:{ids:['a','b'],marks} as never}));
  const html=show([{track:'rivalry',stage:3,direction:'OUTGOING'},{track:'rivalry',stage:1,direction:'INCOMING'}]);
  const steps=html.split('aria-label="Rivalry"')[1].split('</section>')[0].split('<li').slice(1);
  assert.equal(steps.length,4);
  assert.match(steps[0],/ico-holders.*Brida/);assert.doesNotMatch(steps[0],/Aldric/);
  assert.match(steps[2],/aria-current="step".*ico-holders.*Aldric/);assert.doesNotMatch(steps[2],/Brida/);
  assert.doesNotMatch(html,/Archrival|Blood Sworn|Internecine/);
  assert.match(show([{track:'rivalry',stage:5,direction:'OUTGOING'}]),/Archrival/);
});

test('equal standing both ways is told once, unequal standing twice; the most developed track lights the niche',()=>{
  const text=(marks:object[])=>renderToStaticMarkup(React.createElement(RelationshipMarks,{marks:marks as never})).replace(/<[^>]+>/g,'');
  assert.equal(text([{track:'bond',stage:3,direction:'INCOMING'},{track:'bond',stage:3,direction:'OUTGOING'}]),'Fealty· both ways');
  assert.equal(text([{track:'bond',stage:3,direction:'OUTGOING'},{track:'bond',stage:1,direction:'INCOMING'}]),'Fealty· yoursGoodwill· theirs');
  assert.deepEqual(lightOf([{track:'rivalry',stage:3},{track:'hostility',stage:4},{track:'bond',stage:2}]),['hostility','rivalry']);
});

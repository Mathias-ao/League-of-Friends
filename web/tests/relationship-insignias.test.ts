import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import Relationship,{reliefs} from '../src/ui/relationshipReliefs';
import {cordsOf,RelationshipMarks,RelationshipSlide} from '../src/ui/WarRoomRelationships';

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

const left={playerId:'a',steamName:'Aldric'} as never,right={playerId:'b',steamName:'Brida'} as never;
test('the relationship window tells each side apart and never speaks of a fifth milestone unasked',()=>{
  const show=(marks:object[])=>renderToStaticMarkup(React.createElement(RelationshipSlide,{left,right,viewerId:'a',sharedAccounts:[],accountsPending:true,pair:{ids:['a','b'],marks} as never}));
  const html=show([{track:'rivalry',stage:3,direction:'OUTGOING'},{track:'rivalry',stage:1,direction:'INCOMING'}]);
  const rivalry=html.split('aria-label="Rivalry"')[1].split('</section>')[0];
  assert.equal(rivalry.split('<li').length-1,4);assert.match(rivalry,/Rivalry, where they stand/);
  assert.match(rivalry,/Aldric<\/dt><dd>Rivalry<.*Brida<\/dt><dd>Friction</);
  assert.match(html.split('aria-label="Bond"')[1],/<strong>Unestablished/);
  assert.doesNotMatch(html,/Archrival|Blood Sworn|Internecine/);
  assert.match(show([{track:'rivalry',stage:5,direction:'OUTGOING'}]),/Archrival/);
});

test('one cord for each track: plaited when both hold it, single from the one who does, and never more than both have reached',()=>{
  const cords=(marks:object[])=>cordsOf({ids:['a','b'],marks} as never);
  assert.deepEqual(cords([{track:'bond',stage:3,direction:'OUTGOING'},{track:'bond',stage:3,direction:'INCOMING'}]),[{track:'bond',stage:3,top:3,holder:undefined,higher:undefined}]);
  assert.deepEqual(cords([{track:'rivalry',stage:4,direction:'INCOMING'},{track:'rivalry',stage:2,direction:'OUTGOING'}]),[{track:'rivalry',stage:2,top:4,holder:undefined,higher:1}]);
  assert.deepEqual(cords([{track:'hostility',stage:2,direction:'OUTGOING'}]),[{track:'hostility',stage:2,top:2,holder:0,higher:0}]);
  assert.deepEqual(cords([{track:'bond',stage:4}]),[{track:'bond',stage:4,top:4,holder:undefined,higher:undefined}]);
});

test('equal standing on both sides is told once, unequal standing with the name of each',()=>{
  const text=(marks:object[])=>renderToStaticMarkup(React.createElement(RelationshipMarks,{marks:marks as never,names:['Aldric','Brida']})).replace(/<[^>]+>/g,'');
  assert.equal(text([{track:'bond',stage:3,direction:'INCOMING'},{track:'bond',stage:3,direction:'OUTGOING'}]),'Fealty· mutual');
  assert.equal(text([{track:'bond',stage:3,direction:'OUTGOING'},{track:'bond',stage:1,direction:'INCOMING'}]),'Fealty· AldricGoodwill· Brida');
});

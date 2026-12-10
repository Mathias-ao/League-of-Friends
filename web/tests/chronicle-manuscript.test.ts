import test from 'node:test';
import assert from 'node:assert/strict';
import {chapterHeadings,leafEpigraph} from '../src/domain/chronicleManuscript';
import type {PlayerChronicleBookEntry} from '../src/domain/league';

const entry=(over:Partial<PlayerChronicleBookEntry>={}):PlayerChronicleBookEntry=>
  ({entryId:'e',battleId:'b',eventId:null,seasonId:null,playedAtMs:Date.UTC(2026,2,10),rubric:'',title:'',paragraphs:[],...over});
const many=(count:number,over:Partial<PlayerChronicleBookEntry>={})=>Array.from({length:count},()=>entry(over));

test('an epigraph claims only what the visible entries show',()=>{
  assert.equal(leafEpigraph([]),'No account has yet been written upon this leaf.');
  assert.match(leafEpigraph(many(1,{alignment:'OPPOSED'})),/little written/);
  assert.match(leafEpigraph(many(3,{alignment:'OPPOSED'})),/opposing banner/);
  assert.match(leafEpigraph([entry({alignment:'OPPOSED'}),entry({alignment:'TOGETHER'})]),/not been confined/);
  assert.match(leafEpigraph(many(12)),/Many campaigns/);
  assert.match(leafEpigraph(many(4,{alignment:null})),/recorded league encounters/,'unknown sides support no claim');
});

test('chapters open on a new Event or month, and unplaced Battles are not dated',()=>{
  const april=Date.UTC(2026,3,10);
  const headings=chapterHeadings([entry(),entry(),entry({eventId:'E',playedAtMs:april}),entry({eventId:'E',playedAtMs:april}),
    entry({playedAtMs:april}),entry({chronologyStatus:'UNRESOLVED'})],id=>id==='E'?'The War for Lombardia':undefined);
  assert.equal(headings[1],null);
  assert.equal(headings[2],'The War for Lombardia');
  assert.equal(headings[3],null);
  assert.match(headings[4]!,/2026/);
  assert.equal(headings[5],'Of uncertain date');
});

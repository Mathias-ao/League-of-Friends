import test from 'node:test';
import assert from 'node:assert/strict';
import {writeBattleNarrative} from '../lib/engines/playerChronicleNarrative.js';

const official=winningPlayerIds=>({qualification:'OFFICIAL',resultRevision:'r1',winningPlayerIds});
const write=(over={},first=false)=>writeBattleNarrative({
  group:{battleId:'battle-7',beats:[],contexts:['OPPOSED'],chronologyQualified:true,result:official(['a']),...over},
  first,ownerName:'Aldric',counterpartName:'William',ownerPlayerId:'a',counterpartPlayerId:'w'}).paragraphs[0];

test('an official result is attributed to the side, for both victor and defeated',()=>{
  assert.match(write(),/the side of Aldric prevailed\.$/);
  assert.match(write({result:official(['w'])}),/the side of William prevailed\.$/);
  assert.match(write({contexts:['LOCKED_TEAMMATES'],result:official(['a','w'])}),/their side prevailed\.$/);
  assert.match(write({contexts:['LOCKED_TEAMMATES'],result:official(['x'])}),/their side was defeated\.$/);
  assert.match(write({contexts:['OPEN_DIPLOMACY'],result:official(['x'])}),/neither was numbered among the victors\.$/);
});

test('a result that contradicts the alignment, or is unresolved, claims no victor',()=>{
  assert.doesNotMatch(write({result:official(['a','w'])}),/prevailed|victors/);
  assert.doesNotMatch(write({contexts:['LOCKED_TEAMMATES'],result:official(['a'])}),/prevailed|defeated/);
  assert.match(write({result:{qualification:'UNRESOLVED',winningPlayerIds:null}}),/official result is pending\.$/);
});

test('alignment that changed between Games is not flattened into one side',()=>{
  const line=write({contexts:['OPPOSED','LOCKED_TEAMMATES']});
  assert.match(line,/alignment differing between its Games/);
  assert.doesNotMatch(line,/opposing|same team|same banner|side of/);
});

test('a known alignment beside an unproven one claims neither a side nor a difference',()=>{
  for(const known of ['OPPOSED','LOCKED_TEAMMATES'])for(const contexts of [[known,'UNKNOWN'],['UNKNOWN',known]])
    for(const first of [false,true]){
      const line=write({contexts},first);
      assert.doesNotMatch(line,/differing|opposing|same team|same banner|same side|alongside|side of/);
      assert.match(line,/Aldric was numbered among the victors\.$/);
    }
});

test('quiet entries vary between Battles and never between readings of one Battle',()=>{
  const lines=Array.from({length:24},(_,i)=>write({battleId:'battle-'+i}));
  assert.deepEqual(lines,Array.from({length:24},(_,i)=>write({battleId:'battle-'+i})));
  assert.ok(new Set(lines).size>=3,'expected several constructions');
  assert.ok(lines.every(line=>line.split('. ').length===1),'one restrained sentence');
});

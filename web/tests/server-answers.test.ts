import test from 'node:test';
import assert from 'node:assert/strict';
import {serverAnswers,serverStates} from './support/serverAnswers';
import {battleSides,battleState} from '../src/domain/battleRegister';

/* The website against what the server really answers (contracts/website-reads), not against answers made up here. */
const expected={
  'open':['ready',null],'processing':['reading',null],'review-other-map':['review',null],'disputed':['disputed',null],
  'settled-points-outstanding':['completed','id-ben'],'settled':['completed','id-ben'],'settled-by-exception':['completed','id-ben'],'corrected':['completed','id-ada'],'revoked':['pending',null],'main-not-possible':['completed','id-ben'],'closed-without-main':['completed','id-ben'],
} satisfies Record<string,[string,string|null]>;

test('the lists read state and winner from the real answer, whoever asks',()=>{
  assert.deepEqual(serverStates().sort(),Object.keys(expected).sort());
  for(const [name,[state,winner]] of Object.entries(expected))for(const viewer of ['player','member','emperor'] as const){
    const {directory,bootstrap}=serverAnswers(name)[viewer],[match]=directory.matches,now=Date.parse(bootstrap.generatedAt);
    assert.equal(battleState(match,now).state,state,name+' for '+viewer);
    const {shape,sides}=battleSides(match);
    assert.equal(shape,'duel');
    assert.deepEqual(sides.map(side=>[side.players[0].playerId,side.won]),['id-ada','id-ben'].map(id=>[id,winner===null?null:id===winner]),name+' for '+viewer);
  }
});

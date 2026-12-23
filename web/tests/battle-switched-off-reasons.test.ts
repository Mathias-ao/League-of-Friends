import {standard as played} from '../../functions/tests/support/game-conditions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {battleMeasurement} from '../src/domain/battleStatistics';
import {seasonMetric} from '../src/domain/seasonStatistics';
import type {GameStatistics} from '../src/domain/statistics';

test('a switched-off measure names its setting, and only a missing ally asks for one',()=>{
  const player=(playerId:string)=>({playerId,name:playerId,team:null,values:{raidsOut:3,castle:900000,assistsOut:1},models:{},unavailable:{},responseTimes:[]});
  const game={gameConditions:played(),players:[player('a'),player('b')]} as unknown as GameStatistics;
  const read=(id:string)=>battleMeasurement(game,game.players[0],{...seasonMetric(id)} as Parameters<typeof battleMeasurement>[2]);
  assert.equal(read('raidsOut').value,3);
  assert.equal(read('assistsOut').unavailable,'Requires a same-team ally.');
  // Synthetic water map and later start.
  game.gameConditions!.sharedLandmass!.value=false;
  assert.deepEqual([read('raidsOut').value,read('raidsOut').unavailable],[null,'Switched off because of water map.']);
  game.gameConditions!.startingAge.value=1;
  assert.equal(read('castle').unavailable,'Switched off because of later starting age.');
  game.gameConditions!.startingAge.value=null;
  assert.equal(read('castle').unavailable,'The played start could not be confirmed.');
});

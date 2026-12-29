import test from 'node:test';
import assert from 'node:assert/strict';
import {serverAnswers,serverStates} from './support/serverAnswers';
import {officialWinners,battlePoints} from '../src/domain/league';
import {battleState} from '../src/domain/battleRegister';
import {nextStep} from '../src/domain/nextStep';
import {awaitingEmperor} from '../src/domain/outlook';
import {leagueBehind} from '../src/ui/detailNavigation';

const winner:Record<string,string|null>={open:null,processing:null,'review-other-map':null,'settled-points-outstanding':'id-ben',settled:'id-ben','settled-by-exception':'id-ben',disputed:null,corrected:'id-ada',revoked:null};
const known=serverStates().filter(state=>state in winner),viewers=['player','member','emperor'] as const;

test('in every real answer the list, the Event and the Battle name the same winner, or none',()=>{
  assert.ok(known.length>=8);
  for(const state of known)for(const viewer of viewers){
    const answers=serverAnswers(state)[viewer],{directory,eventEssential,match}=answers,expected=winner[state]?[winner[state]!]:null;
    const rows={list:directory.matches[0],event:eventEssential.matches[0],battle:match.match};
    for(const [where,row] of Object.entries(rows)){
      assert.deepEqual(officialWinners(row),expected,[state,viewer,where].join(' '));
      if(expected)assert.equal(battleState(row,0).label,'Completed');
    }
    assert.equal(leagueBehind(directory as never,eventEssential.matches),null,state+': the league does not ask twice for what it knows');
  }
});

test('the next step and the points follow from the real answers',()=>{
  const now=Date.parse('2026-12-29T12:00:00Z');
  const step=(state:string)=>{const {eventEssential:{event,matches,viewer,warmup},eventRoundoff,match}=serverAnswers(state).player,recordings=eventRoundoff.recordings??{};
    const points=battlePoints(match.match,viewer.playerId);
    return {...nextStep({event:{...event,viewer},battles:matches.map(row=>row.matchId in recordings?{...row,recordings:recordings[row.matchId]}:row),viewerId:viewer.playerId,warmup},now)!,points};};
  for(const state of ['settled','settled-by-exception','corrected']){
    const {text,act,points,time}=step(state);assert.equal(text,'Registered',state+': no way back to a finished Warmup');assert.equal(act,undefined);
    assert.equal(time!.label,'Check-in opens');assert.ok(points!>0,state);
  }
  assert.equal(step('settled-points-outstanding').points,null,'no invented zero');
  assert.equal(step('processing').text,'Processing recording');assert.match(step('review-other-map').text,/ recorded · .+ required$/);
  assert.equal(step('open').act?.label,'Open warmup');assert.equal(step('disputed').text,'Result disputed');
});

test('the Emperor has one entry for the Battle in review, and none once it is settled',()=>{
  const entries=(state:string)=>awaitingEmperor(serverAnswers(state).emperor.directory as never,Date.parse('2026-12-29T12:00:00Z')).map(item=>item.key.split(':')[0]);
  assert.deepEqual(entries('review-other-map'),['review']);assert.deepEqual(entries('disputed'),['dispute']);
  for(const state of ['open','processing','settled','settled-by-exception','corrected'])assert.deepEqual(entries(state),[],state);
});

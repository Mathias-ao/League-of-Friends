import test from 'node:test';
import assert from 'node:assert/strict';
import {eventTreasury} from '../lib/engines/eventTreasury.js';

test('Event Treasury reconciles signed historical awards within the authenticated owner and Event',()=>{
  const award={playerId:'owner',eventId:'event',matchId:'battle',component:'MATCH_COMPLETION',transactionType:'MATCH_REWARD',amount:3};
  const reversal={...award,amount:-3,correction:true};
  const changedVictory={...award,component:'MATCH_WIN',amount:7,correction:true};
  const challenge={...award,matchId:'warmup',component:'WARMUP_CHALLENGE_COMPLETION',amount:2};
  const unrelated=[
    {...award,playerId:'peer',amount:100}, {...award,eventId:'other-event',amount:100},
    {...award,matchId:'unrelated',amount:100}, {...award,transactionType:'SPEND',amount:100},
    {...award,component:'PROPOSED_BOUNTY',amount:100}, {...award,amount:Infinity},
  ];
  const entries=[award,challenge,changedVictory,reversal,...unrelated];
  const ids=new Set(['battle','warmup']);
  const expected={total:9,entries:[{matchId:'battle',component:'MATCH_WIN',amount:7},
    {matchId:'warmup',component:'WARMUP_CHALLENGE_COMPLETION',amount:2}]};
  assert.deepEqual(eventTreasury(entries,'event','owner',ids),expected);
  assert.deepEqual(eventTreasury(entries.toReversed(),'event','owner',ids),expected);
  assert.deepEqual(eventTreasury(entries,'event','unknown',ids),{total:0,entries:[]});
});

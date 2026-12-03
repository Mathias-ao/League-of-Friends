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

test('Event Treasury includes signed new ledger awards and protects Event and Battle scopes',()=>{
  const base={eventId:'event',playerId:'owner',transactionType:'EVENT_ECONOMY_PROPOSAL'};
  const ledger=[
    {...base,component:'MAIN_SERVICE',amount:20},
    {...base,component:'MAIN_VICTORY',matchId:'Main',amount:40},
    {...base,component:'FFA_ELIMINATION',matchId:'Main',amount:20},
    {...base,component:'FFA_ELIMINATION',matchId:'Main',amount:-20},
    {...base,component:'BYE',amount:10},
    {...base,component:'MAIN_SERVICE',matchId:'Main',amount:999},
    {...base,component:'MAIN_VICTORY',matchId:'Other',amount:999},
    {...base,component:'BYE',playerId:'peer',amount:999},
    {...base,component:'MAIN_VICTORY',matchId:'Main',transactionType:'MATCH_REWARD',amount:999},
  ];
  assert.deepEqual(eventTreasury(ledger,'event','owner',new Set(['Main'])),{total:70,entries:[
    {matchId:null,component:'MAIN_SERVICE',amount:20},
    {matchId:null,component:'BYE',amount:10},
    {matchId:'Main',component:'MAIN_VICTORY',amount:40},
  ]});
});

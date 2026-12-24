import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { loadEventEconomyBalance, prepareEventEconomyBalance, verifyEventEconomyBalanceSnapshot }
  from '../lib/engines/eventEconomyBalance.js';
import { FINAL_EVENT_1_FINGERPRINT, finalEvent1, finalEvent1Values } from './support/final-event-1.mjs';
import { proposeOrdinaryWarmupAwards, quoteOrdinaryWarmup } from '../lib/engines/eventEconomy.js';

const raw = () => JSON.parse(readFileSync(new URL('../config/economy-balance.json', import.meta.url), 'utf8'));

test('public file fingerprints are canonical and snapshots are immutable and verifiable', () => {
  const values = raw();
  const balance = loadEventEconomyBalance();
  assert.equal(balance.version, values.policy.policyId);
  assert.equal(balance.mainVictory, values.mainVictory);
  assert.equal(balance.policy.imperialParticipation, values.policy.imperialParticipation);
  assert.match(balance.fingerprint, /^[a-f0-9]{64}$/);
  assert.ok(Object.isFrozen(balance.policy.streak) && Object.isFrozen(balance.elimination));
  const reordered = Object.fromEntries(Object.entries(values).reverse());
  reordered.policy.victory = Object.fromEntries(Object.entries(reordered.policy.victory).reverse());
  reordered.$comment = 'An editorial change';
  assert.equal(prepareEventEconomyBalance(reordered).fingerprint, balance.fingerprint);
  const stored = JSON.parse(JSON.stringify(balance));
  assert.deepEqual(verifyEventEconomyBalanceSnapshot(stored), balance);
  stored.mainVictory = balance.mainVictory ? 0 : 1;
  assert.throws(() => verifyEventEconomyBalanceSnapshot(stored), /changed/);
});

test('unsupported fields, states, percentages, numbers, thresholds and reward orders fail validation', () => {
  for (const [update, expected] of [
    [input => { input.active = true; }, /unsupported/],
    [input => { input.policy.status = 'ACTIVE'; }, /proposed/],
    [input => { input.policy.cutoff = 0; }, /Invalid/],
    [input => { input.mainVictory = NaN; }, /whole number/],
    [input => { input.mainImperialVictory = -1; }, /whole number/],
    [input => { input.policy.warmupCompletion = '10'; }, /whole number/],
    [input => { input.policy.streak = [{ minimumWins: 3, gold: 5 }, { minimumWins: 3, gold: 8 }]; }, /Invalid/],
    [input => { input.policy.streak = [{ minimumWins: 2, gold: 5 }, { minimumWins: 3, gold: 4 }]; }, /Invalid/],
    [input => { input.elimination.PUNCHING_UP = 0; input.elimination.EQUAL = 1; }, /descend/],
    [input => { input.policy.victory.NEUTRAL = input.policy.victory.EQUAL === 0 ? 1 : 0; }, /neutral/],
    [input => { input.handicapPrices['130'] = 1; }, /unsupported/],
    [input => { input.handicapPrices['120'] = input.handicapPrices['110']; }, /increase/],
  ]) {
    const input = raw();
    update(input);
    assert.throws(() => prepareEventEconomyBalance(input), expected);
  }
});

test('config-only change affects later quotes and keeps signed historical payout terms intact', () => {
  const first = loadEventEconomyBalance();
  const revised = raw();
  revised.policy.policyId = 'CONTROLLED_REVISION';
  revised.policy.warmupCompletion = first.policy.warmupCompletion ? 0 : 1;
  const second = prepareEventEconomyBalance(revised);
  assert.notEqual(first.fingerprint, second.fingerprint);
  const generation = 'a'.repeat(64);
  const input = { eventId: 'event', matchId: 'battle', pairingRevision: 'agreement', ratingGeneration: generation,
    emperorPlayerId: null, players: [{ playerId: 'a', rating: null }, { playerId: 'b', rating: null }] };
  const oldTerms = JSON.parse(JSON.stringify(quoteOrdinaryWarmup({ ...input, policy: first.policy })));
  const newTerms = quoteOrdinaryWarmup({ ...input, pairingRevision: 'new-agreement', policy: second.policy });
  assert.equal(newTerms.players[0].completionGold, revised.policy.warmupCompletion);
  const result = { eventId: 'event', matchId: 'battle', participants: ['a', 'b'], winnerId: 'a',
    sourceHash: 'b'.repeat(64), resultRevision: 2 };
  const paid = proposeOrdinaryWarmupAwards(oldTerms, result).filter(row => row.component === 'WARMUP_COMPLETION');
  assert.deepEqual(paid.map(row => [row.playerId, row.gold]), [['a', 10], ['b', 5]]);
});

test('final Event balance keeps the accepted historical policy fingerprint reproducible', () => {
  const historic = raw();
  historic.policy.policyId = 'ORGANISER_BASELINE_2';
  historic.policy.warmupCompletion = 10;
  delete historic.policy.warmupVictoryCompletion;
  historic.policy.imperialParticipation = 5;
  historic.mainVictory = 40;
  delete historic.ffaPlacement;
  delete historic.finalEventRewards;
  assert.equal(prepareEventEconomyBalance(historic).fingerprint,
    '2ce3ad5715324fff5767ebfc6e7cb5d22f509476afd2597cd2f7819f9a3a9df8');
  const invalid = raw();
  invalid.policy.warmupVictoryCompletion = 4;
  assert.throws(() => prepareEventEconomyBalance(invalid), /Invalid/);
  invalid.policy.warmupVictoryCompletion = 10;
  invalid.finalEventRewards.ffaImperial = -1;
  assert.throws(() => prepareEventEconomyBalance(invalid), /whole number/);
});


test('team streak multiplier is explicit and preserves whole Gold accounting',()=>{
  const balance=loadEventEconomyBalance();
  assert.equal(balance.teamStreakPayoutMultiplier,0.5);
  const {version,fingerprint,...raw}=balance;
  assert.throws(()=>prepareEventEconomyBalance({...raw,teamStreakPayoutMultiplier:0.6}),/0.5/);
  const streak=raw.policy.streak.map((row,index)=>index===0?{...row,gold:row.gold+1}:row);
  assert.throws(()=>prepareEventEconomyBalance({...raw,policy:{...raw.policy,streak}}),/even whole-Gold/);
  const legacy={...raw};delete legacy.teamStreakPayoutMultiplier;
  const legacyBalance=prepareEventEconomyBalance(legacy);
  assert.equal(verifyEventEconomyBalanceSnapshot(legacyBalance).fingerprint,legacyBalance.fingerprint);
});

test('an Event that froze FINAL_EVENT_1 keeps its exact snapshot and fingerprint, and cannot gain the newer reward', () => {
  const frozen = finalEvent1();
  assert.equal(frozen.fingerprint, FINAL_EVENT_1_FINGERPRINT);
  assert.equal(Object.hasOwn(frozen.finalEventRewards, 'soleFfaVictory'), false);
  const stored = JSON.parse(JSON.stringify(frozen));
  assert.deepEqual(verifyEventEconomyBalanceSnapshot(stored), frozen);
  stored.finalEventRewards.soleFfaVictory = { minimumStarters: 3, warmup: 40, mainEvent: 70 };
  assert.throws(() => verifyEventEconomyBalanceSnapshot(stored), /changed/);
});

test('the current policy differs from FINAL_EVENT_1 only by its name, the two sole FFA victories and the FFA places', () => {
  const { $comment, ...current } = raw();
  assert.equal(typeof $comment, 'string');
  const expected = finalEvent1Values();
  expected.policy.policyId = 'FINAL_EVENT_2';
  expected.finalEventRewards.soleFfaVictory = { minimumStarters: 3, warmup: 40, mainEvent: 70 };
  const place = (minimumStarters, gold) => ({ minimumStarters, gold });
  expected.ffaPlacement = { warmup: { second: place(3, 20), third: place(5, 10) }, mainEvent: { second: place(3, 35), third: place(5, 15) } };
  assert.deepEqual(current, expected);
  const balance = loadEventEconomyBalance();
  assert.notEqual(balance.fingerprint, FINAL_EVENT_1_FINGERPRINT);
  const stored = JSON.parse(JSON.stringify(balance));
  assert.deepEqual(verifyEventEconomyBalanceSnapshot(stored), balance);
  const withoutSole = structuredClone(stored);
  delete withoutSole.finalEventRewards.soleFfaVictory;
  assert.throws(() => verifyEventEconomyBalanceSnapshot(withoutSole), /changed/);
  const reduced = structuredClone(stored);
  delete reduced.ffaPlacement;
  assert.throws(() => verifyEventEconomyBalanceSnapshot(reduced), /changed/);
  for (const [update, expectedError] of [
    [places => { places.warmup.second.gold = 1.5; }, /whole number/], [places => { delete places.mainEvent; }, /missing/],
    [places => { places.warmup.fourth = places.warmup.third; }, /unsupported/], [places => { places.warmup.third.gold = 21; }, /more than second/],
    [places => { places.mainEvent.third.minimumStarters = 2; }, /starters/], [places => { places.mainEvent.second.minimumStarters = 9; }, /starters/],
  ]) {
    const invalid = raw();
    update(invalid.ffaPlacement);
    assert.throws(() => prepareEventEconomyBalance(invalid), expectedError);
  }
  for (const [change, expectedError] of [[{ warmup: -1 }, /whole number/], [{ warmup: '40' }, /whole number/], [{ mainEvent: null }, /whole number/],
    [{ warmup: 19 }, /cannot pay less/], [{ mainEvent: 49 }, /cannot pay less/], [{ minimumStarters: 1 }, /starters/],
    [{ minimumStarters: 9 }, /starters/], [{ minimumStarters: 2.5 }, /whole number/], [{ extra: 1 }, /unsupported/]]) {
    const invalid = raw();
    Object.assign(invalid.finalEventRewards.soleFfaVictory, change);
    assert.throws(() => prepareEventEconomyBalance(invalid), expectedError);
  }
  const missing = raw();
  delete missing.finalEventRewards.soleFfaVictory.minimumStarters;
  assert.throws(() => prepareEventEconomyBalance(missing), /missing/);
});

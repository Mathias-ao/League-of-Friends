import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { loadEventEconomyBalance, prepareEventEconomyBalance, verifyEventEconomyBalanceSnapshot }
  from '../lib/engines/eventEconomyBalance.js';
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
  assert.equal(proposeOrdinaryWarmupAwards(oldTerms, result)[0].gold, first.policy.warmupCompletion);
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

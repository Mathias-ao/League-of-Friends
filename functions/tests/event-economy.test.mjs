import assert from 'node:assert/strict';
import test from 'node:test';
import {
  prepareEventEconomyProposal, quoteOrdinaryWarmup,
  proposeOrdinaryWarmupAwards, proposeStreakBreakAwards, proposeEventServiceOrBye,
} from '../lib/engines/eventEconomy.js';
import { planEventGoldReconciliation, summarizeEventGold } from '../lib/engines/eventGoldReconciliation.js';

const policy = prepareEventEconomyProposal({
  contract: 'AOF_EVENT_ECONOMY_PROPOSAL_V1', policyId: 'CONTROLLED_BASELINE', status: 'PROPOSED', cutoff: 100,
  warmupCompletion: 10, victory: { PUNCHING_UP: 30, EQUAL: 20, PUNCHING_DOWN: 10, NEUTRAL: 20 },
  streak: [{ minimumWins: 3, gold: 10 }, { minimumWins: 5, gold: 20 }, { minimumWins: 7, gold: 30 }],
  imperialParticipation: 5, mainService: 20, bye: 10,
});
const generation = 'a'.repeat(64);
const sourceHash = 'b'.repeat(64);
const rating = (value, provisional = false) => ({ generation, value, provisional });
const quote = ({
  a = rating(1400), b = rating(1500), matchId = 'M1', eventId = 'E1',
  left = 'anna', right = 'bert', emperorPlayerId = null, proposal = policy,
} = {}) => quoteOrdinaryWarmup({
  eventId, matchId, pairingRevision: 'PAIR1', ratingGeneration: generation, emperorPlayerId,
  players: [{ playerId: left, rating: a }, { playerId: right, rating: b }], policy: proposal,
});
const duel = (terms, winnerId, resultRevision = 1) => ({
  eventId: terms.eventId, matchId: terms.matchId, participants: terms.players.map(player => player.playerId),
  sourceHash, resultRevision, winnerId,
});
const reconcile = (sourceRevision, desired, previous = null, committed = [], legacyWarmupEntitlement = 'ABSENT') =>
  planEventGoldReconciliation({ scopeId: 'V1-STREAK-AND-EVENTS', sourceRevision, desired, previous, committed, legacyWarmupEntitlement });

test('proposed strength tiers use two exact boundaries and treat both sides of provisional pairings as neutral', () => {
  for (const [gap, expected] of [[-101, 'PUNCHING_DOWN'], [-100, 'PUNCHING_DOWN'], [-99.5, 'EQUAL'],
    [0, 'EQUAL'], [99.5, 'EQUAL'], [100, 'PUNCHING_UP'], [101, 'PUNCHING_UP']]) {
    assert.equal(quote({ a: rating(1500), b: rating(1500 + gap) }).players[0].tier, expected);
  }
  for (const b of [null, rating(1500, true)]) {
    assert.deepEqual(quote({ b }).players.map(player => player.tier), ['NEUTRAL', 'NEUTRAL']);
  }
  assert.throws(() => quote({ b: { ...rating(1500), generation: 'c'.repeat(64) } }), /generation/);
  assert.throws(() => quote({ b: rating(Infinity) }), /generation/);
  assert.throws(() => prepareEventEconomyProposal({ ...policy, status: 'ACTIVE' }), /Invalid/);
  assert.throws(() => prepareEventEconomyProposal({ ...policy, streak: [{ minimumWins: 3, gold: NaN }] }), /Invalid/);
});

test('persistable terms bind policy, ratings, pairing and the victory-only Emperor bounty', () => {
  const proposal = structuredClone(policy);
  const a = rating(1400);
  const terms = quote({ a, emperorPlayerId: 'bert', proposal });
  a.value = 1800;
  proposal.warmupCompletion = 100;
  const persisted = JSON.parse(JSON.stringify(terms));
  const result = duel(terms, 'anna');
  const awards = proposeOrdinaryWarmupAwards(persisted, result);
  assert.deepEqual(awards.map(item => [item.playerId, item.component, item.gold]), [
    ['anna', 'WARMUP_COMPLETION', 10], ['anna', 'WARMUP_VICTORY', 30],
    ['anna', 'IMPERIAL_PARTICIPATION', 5], ['bert', 'WARMUP_COMPLETION', 10],
  ]);
  const losses = proposeOrdinaryWarmupAwards(persisted, duel(terms, 'bert'));
  assert.ok(losses.every(item => item.component !== 'IMPERIAL_PARTICIPATION'));
  assert.ok(awards.every(item => item.matchId === result.matchId));
  persisted.players[0].completionGold = 100;
  assert.throws(() => proposeOrdinaryWarmupAwards(persisted, result), /agreed bounty quote/);
  assert.throws(() => proposeOrdinaryWarmupAwards(terms, { ...result, winnerId: 'guest' }), /canonical/);
  assert.throws(() => proposeOrdinaryWarmupAwards(terms, { ...result, matchId: 'M2' }), /agreed bounty terms/);
});

test('a streak pays the highest qualifying level once and rejects partial or ambiguous history', () => {
  const history = Array.from({ length: 7 }, (_, index) => {
    const terms = quote({ matchId: `WIN${index}` });
    return { ...duel(terms, 'anna'), order: index + 1, terms: null };
  });
  const breakTerms = quote({ matchId: 'BREAK', eventId: 'E3', right: 'carl' });
  const ending = { ...duel(breakTerms, 'carl'), order: 8, terms: breakTerms };
  const low = proposeStreakBreakAwards({ coverage: 'COMPLETE', battles: [...history.slice(0, 3), ending] });
  const awards = proposeStreakBreakAwards({ coverage: 'COMPLETE', battles: [ending, ...history] });
  assert.equal(low[0].gold, 10);
  assert.equal(low[0].key, awards[0].key);
  assert.deepEqual(awards.map(item => [item.eventId, item.playerId, item.gold]), [['E3', 'carl', 30]]);
  assert.throws(() => reconcile(1, [...awards, ...low]), /Duplicate or invalid Event Gold entitlement/);
  assert.throws(() => proposeStreakBreakAwards({ coverage: 'PENDING', battles: [ending] }), /complete canonical/);
  assert.throws(() => proposeStreakBreakAwards({ coverage: 'COMPLETE', battles: [
    history[0], { ...ending, order: 1 },
  ] }), /unambiguous canonical order/);
});

test('full-scope reconciliation emits append-only deltas and is deterministic across correction, retry and recomputation', () => {
  const terms = quote();
  const original = proposeOrdinaryWarmupAwards(terms, duel(terms, 'anna'));
  const first = reconcile(1, original);
  assert.deepEqual(first, reconcile(1, [...original].reverse()));
  assert.equal(reconcile(1, original, first.revision, first.entries).entries.length, 0);
  const updated = proposeOrdinaryWarmupAwards(terms, duel(terms, 'bert', 2));
  const correction = reconcile(2, updated, first.revision, first.entries);
  assert.deepEqual(correction.entries.map(entry => [entry.playerId, entry.amount, entry.correction]).sort(),
    [['anna', -30, true], ['bert', 10, true]]);
  const committed = [...first.entries, ...correction.entries];
  assert.equal(reconcile(2, updated, correction.revision, committed).entries.length, 0);
  assert.equal(reconcile(3, updated, correction.revision, committed).entries.length, 0);
  assert.deepEqual(summarizeEventGold(committed, 'E1', 'bert'), { WARMUP_COMPLETION: 10, WARMUP_VICTORY: 10 });
  assert.throws(() => reconcile(1, original, correction.revision, committed), /stale or conflicts/);
  assert.throws(() => reconcile(2, original, correction.revision, committed), /stale or conflicts/);
  assert.throws(() => reconcile(2, updated, correction.revision, first.entries), /incomplete/);
  assert.throws(() => reconcile(3, updated, correction.revision, [...committed, committed[0]]), /inconsistent/);
  assert.equal(reconcile(3, [], correction.revision, committed).entries.reduce((sum, entry) => sum + entry.amount, 0), -30);
});

test('Main service and Bye are once per Event and competing Warmup earnings are rejected', () => {
  const receipt = { eventId: 'E1', playerId: 'anna', evidence: sourceHash, policy };
  const main = proposeEventServiceOrBye({ ...receipt, eligibility: 'VERIFIED_MAIN_SERVICE' });
  const bye = proposeEventServiceOrBye({ ...receipt, eligibility: 'VERIFIED_BYE_WITHOUT_WARMUP' });
  const laterMain = proposeEventServiceOrBye({ ...receipt, evidence: generation, eligibility: 'VERIFIED_MAIN_SERVICE' });
  assert.equal(laterMain.key, main.key);
  assert.equal(main.gold, 20);
  assert.equal(bye.gold, 10);
  assert.equal(reconcile(1, [main, bye]).entries.length, 2);
  assert.throws(() => reconcile(1, [main, laterMain]), /Duplicate/);
  const terms = quote();
  const ordinary = proposeOrdinaryWarmupAwards(terms, duel(terms, 'anna'));
  assert.throws(() => reconcile(1, [bye, ...ordinary]), /competing/);
  assert.throws(() => reconcile(1, ordinary, null, [], 'PRESENT'), /competing/);
  assert.throws(() => reconcile(1, [bye], null, [], 'PRESENT'), /competing/);
  assert.equal(reconcile(1, [main], null, [], 'PRESENT').entries.length, 1);
  const previouslySettled = reconcile(1, [main, bye]);
  assert.throws(() => reconcile(2, [main, bye], previouslySettled.revision, previouslySettled.entries, 'PRESENT'), /competing/);
  const corrected = reconcile(2, [main], previouslySettled.revision, previouslySettled.entries, 'PRESENT');
  assert.deepEqual(corrected.entries.map(row => [row.component, row.amount]), [['BYE', -10]]);
  const ledger = [...previouslySettled.entries, ...corrected.entries];
  assert.deepEqual(reconcile(2, [main], corrected.revision, ledger, 'PRESENT').entries, []);
  assert.deepEqual(summarizeEventGold(ledger, 'E1', 'anna'), { MAIN_SERVICE: 20, BYE: 0 });
});

test('a later revision rejects missing or altered prior ledger rows, even with no desired change', () => {
  const terms = quote();
  const desired = proposeOrdinaryWarmupAwards(terms, duel(terms, 'anna'));
  const first = reconcile(1, desired);
  assert.throws(() => reconcile(2, desired, first.revision, []), /incomplete or altered/);
  assert.throws(() => reconcile(2, desired, first.revision, first.entries.slice(1)), /incomplete or altered/);
  const changed = first.entries.map((entry, index) => index === 0 ? { ...entry, amount: entry.amount + 1 } : entry);
  assert.throws(() => reconcile(2, desired, first.revision, changed), /incomplete or altered/);
  assert.deepEqual(reconcile(2, desired, first.revision, first.entries),
    reconcile(2, [...desired].reverse(), first.revision, [...first.entries].reverse()));
});

test('arbitrary keys cannot introduce a second single-slot Event entitlement', () => {
  const terms = quote({ emperorPlayerId: 'bert' });
  const receipts = ['VERIFIED_MAIN_SERVICE', 'VERIFIED_BYE_WITHOUT_WARMUP'].map(eligibility =>
    proposeEventServiceOrBye({ eventId: 'E1', playerId: 'anna', evidence: sourceHash, policy, eligibility }));
  for (const grant of [...proposeOrdinaryWarmupAwards(terms, duel(terms, 'anna')), ...receipts]) {
    const fabricated = { ...grant, key: 'f'.repeat(64) };
    assert.throws(() => reconcile(1, [grant, fabricated]), /Invalid Event Gold entitlement/);
    assert.throws(() => reconcile(1, [fabricated]), /Invalid Event Gold entitlement/);
  }
});

test('ordered and shuffled correction histories agree even when a temporary sum could overflow', () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  const grant = proposeEventServiceOrBye({
    eventId: 'E1', playerId: 'anna', evidence: sourceHash, policy: { ...policy, mainService: maximum },
    eligibility: 'VERIFIED_MAIN_SERVICE',
  });
  const first = reconcile(1, [grant]);
  const undo = reconcile(2, [], first.revision, first.entries);
  const restore = reconcile(3, [grant], undo.revision, [...first.entries, ...undo.entries]);
  const chronological = [...first.entries, ...undo.entries, ...restore.entries];
  const shuffled = [...first.entries, ...restore.entries, ...undo.entries];
  assert.deepEqual(reconcile(4, [grant], restore.revision, chronological), reconcile(4, [grant], restore.revision, shuffled));
  assert.deepEqual(summarizeEventGold(shuffled, 'E1', 'anna'), { MAIN_SERVICE: maximum });
  assert.throws(() => reconcile(4, [grant], restore.revision, restore.entries), /incomplete or altered/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { series, progression, milestones, cluster } from '../src/domain/battleLedger';
import type { GameStatistics, PlayerMeasurement } from '../src/domain/statistics';
const player = {
  playerId: 'a',
  name: 'A',
  values: {
    army10: 0,
    army15: null,
    army20: 55,
    feudal: 520000,
    castle: null,
    imperial: null,
    secondTC: 901000,
    firstCastle: 902000,
  },
  details: [],
} as unknown as PlayerMeasurement;
const game = { durationMs: 1100000, players: [player], episodes: [] } as unknown as GameStatistics;
test('queue checkpoints preserve zero and omit absent and future samples', () => {
  assert.deepEqual(series(game, player, 'army'), [{ t: 600000, v: 0 }]);
  assert.deepEqual(series(game, player, 'villagers'), []);
  assert.deepEqual(series(game, player, 'raids'), []);
});
test('unavailable progression is not a full Dark Age and unknown continuation is marked', () => {
  assert.deepEqual(progression({ ...player, values: {} }, game.durationMs), []);
  assert.deepEqual(
    progression(player, game.durationMs).map((x) => [x.name, x.uncertain]),
    [
      ['Dark', false],
      ['Feudal', true],
    ],
  );
});
test('clustered placements retain both distinct command times and provenance', () => {
  const groups = cluster(milestones(game, player), 2000);
  assert.equal(groups.length, 1);
  assert.deepEqual(
    groups[0].map((m) => m.start),
    [901000, 902000],
  );
  for (const mark of groups[0]) assert.match(mark.detail, /Placement request/);
});
test('raid graph counts actors only and stops at retained coverage', () => {
  const partial = {
    ...game,
    evidenceTruncated: true,
    episodes: [
      { id: 'one', kind: 'raid' as const, atMs: 100, endMs: 200, actors: ['a'], targets: ['b'], label: 'Raid' },
    ],
  };
  assert.deepEqual(series(partial, player, 'raids').at(-1), { t: 100, v: 1 });
  assert.deepEqual(series(partial, { ...player, playerId: 'b' }, 'raids'), []);
});

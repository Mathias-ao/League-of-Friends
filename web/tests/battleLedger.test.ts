import test from 'node:test';
import assert from 'node:assert/strict';
import {
  preferredPlot,
  initialTime,
  rosterGroups,
  series,
  progression,
  milestones,
  cluster,
} from '../src/domain/battleLedger';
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
test('team lists preserve all eight identities without inferring alliances for FFA', () => {
  for (const [size, count] of [
    [4, 2],
    [6, 2],
    [8, 2],
    [8, 4],
    [8, 0],
  ]) {
    const players = Array.from({ length: size }, (_, i) => ({
      ...player,
      playerId: String(i),
      team: count ? (i % count) + 1 : null,
    }));
    const groups = rosterGroups(players);
    assert.equal(groups.length, count || 1);
    for (const g of groups)
      assert.deepEqual(
        g.members,
        players.filter((p) => p.team === g.team),
      );
    if (!count) assert.equal(groups[0].team, null);
  }
});
test('initial graph prefers a common queue checkpoint over identical engagement histories', () => {
  const b = { ...player, playerId: 'b', values: { army10: 21, army15: 40 } };
  const g = {
    ...game,
    episodes: [
      {
        id: 'one',
        kind: 'skirmish' as const,
        atMs: 110,
        endMs: 220,
        actors: ['a', 'b'],
        targets: [],
        label: 'Skirmish',
      },
    ],
  };
  assert.equal(preferredPlot(g, [player, b]), 'army');
  assert.equal(initialTime(g, [player, b], 'army'), 600000);
  assert.equal(
    preferredPlot(
      { ...g, episodes: [...g.episodes, { ...g.episodes[0], id: 'two', actors: ['a'], atMs: 300, endMs: 340 }] },
      [player, b],
    ),
    'activity',
  );
});
test('Great Battle retains its timestamp and a single selectable cluster through zoom', () => {
  const m = milestones(game, player)[0];
  const marks = [
    { ...m, start: 50 },
    { ...m, start: 80, kind: 'greatBattle' },
    { ...m, start: 100 },
  ];
  const groups = cluster(marks, 40);
  assert.equal(groups.length, 1);
  assert.equal(groups[0][0].start, 80);
  assert.equal(cluster(marks, 10).length, 3);
  assert.equal(cluster(marks, 10, 100).length, 1);
});

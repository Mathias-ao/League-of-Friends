import assert from 'node:assert/strict';
import test from 'node:test';

import {
  EXPERIENCE_VERSION,
  METRICS,
  StatisticsExperience,
  projectStatistics,
} from '../lib/engines/statisticsExperience.js';

const metricIds = new Set(METRICS.map(metric => metric.id));

function player(playerId, team, overrides = {}) {
  const values = Object.fromEntries(METRICS.map(metric => [metric.id, null]));
  const models = Object.fromEntries(METRICS.map(metric => [metric.id, 'TEST_MODEL_V1']));
  Object.assign(values, overrides);
  return {
    playerId,
    name: playerId,
    team,
    civilization: null,
    opening: null,
    mainUnit: null,
    values,
    unavailable: {},
    models,
    composition: null,
    responseTimes: [],
    byAge: {},
    details: [],
  };
}

function game(id, players) {
  return {
    version: EXPERIENCE_VERSION,
    matchId: id,
    gameId: 'g1',
    seasonId: 's1',
    eventId: null,
    format: players.length === 2 ? 'ONE_V_ONE' : 'TWO_V_TWO',
    contextKey: 'standard',
    orderAtMs: Number(id.replace(/\D/g, '')) || 1,
    revision: 1,
    sourceHash: `hash-${id}`,
    eligible: true,
    exclusionReason: null,
    affectsSeason: true,
    affectsLifetime: true,
    durationMs: 2_000_000,
    players,
    episodes: [],
    evidenceTruncated: false,
    warnings: [],
  };
}

test('Season showcase catalogue exposes the requested metrics', () => {
  assert.equal(EXPERIENCE_VERSION, 'AOF_STATISTICS_EXPERIENCE_V3');
  for (const id of [
    'villagers10', 'darkAgeGap', 'firstMiningCamp', 'firstLumberCamp', 'commands5',
    'housesBuilt', 'tradeUnits', 'tributeSent', 'tributeReceived', 'militaryTechs',
    'contact', 'expansionTCs',
  ]) assert.ok(metricIds.has(id), `missing ${id}`);

  assert.equal(METRICS.find(metric => metric.id === 'tradeUnits')?.eligibility, 'team');
  assert.equal(METRICS.find(metric => metric.id === 'tributeSent')?.eligibility, 'all');
  assert.equal(METRICS.find(metric => metric.id === 'cooperation')?.eligibility, 'team');
  assert.equal(METRICS.find(metric => metric.id === 'assistsOut')?.eligibility, 'team');
  assert.equal(METRICS.find(metric => metric.id === 'tributeReceived')?.eligibility, 'all');
});

test('genuinely team-only averages exclude 1v1, while tribute requests include source-qualified 1v1/FFA', () => {
  const games = [
    game('m1', [player('p1', 1, {tradeUnits: 99, tributeSent: 999}), player('x1', 2)]),
    game('m2', [player('p1', 1, {tradeUnits: 10, tributeSent: 300}), player('ally-a', 1), player('x2', 2), player('x3', 2)]),
    game('m3', [player('p1', 1, {tradeUnits: 20, tributeSent: 500}), player('ally-b', 1), player('x4', 2), player('x5', 2)]),
  ];
  const row = new StatisticsExperience(games).aggregate('average').find(item => item.playerId === 'p1');
  assert.ok(row);
  assert.equal(row.games, 3);
  assert.deepEqual(row.values.tradeUnits, {value: 15, samples: 2, eligibleGames: 2, models: ['TEST_MODEL_V1'], contributingGameKeys: ['m2','m3'].map(id=>JSON.stringify([id,'g1']))});
  assert.deepEqual(row.values.tributeSent, {value: 1799/3, samples: 3, eligibleGames: 3, models: ['TEST_MODEL_V1'], contributingGameKeys: ['m1','m2','m3'].map(id=>JSON.stringify([id,'g1']))});
  assert.equal(row.values.tributeReceived.value,null,'absent receipt-request observation stays unavailable');
});

test('the lists behind the graphs are passed on whole or not at all', () => {
  const read = (economy, mapPresence, other = {}) => projectStatistics({scope: {observedUntilMs: 130_000}, participants: [
    {playerId: 1, replaySlot: 1, economy, mapPresence: {homeAnchor: {method: 'initial_town_center'}, ...mapPresence}},
    {playerId: 2, replaySlot: 2, mapPresence: {homeAnchor: {method: 'initial_town_center'}, ...other}}]},
  {matchId: 'm', gameId: 'g', roster: [{playerId: 'a'}, {playerId: 'b'}], mapping: [{replaySlot: 1, playerId: 'a'}, {replaySlot: 2, playerId: 'b'}]}).players;
  const orders = {status: 'ok', home: 3, neutral: 0, enemy: 1, cells: [[-5, 0, 3], [10, -1, 1]]};
  const [measured, older] = read({villagersByMinute: {counts: [3, 5, 8]}}, {mapOrders: orders});
  assert.deepEqual(measured.villagersByMinute, [3, 5, 8]);
  assert.deepEqual(measured.mapOrders, {home: 3, neutral: 0, enemy: 1, cells: [-0.5, 0, 3, 1, -0.1, 1]});
  assert.deepEqual([older.villagersByMinute, older.mapOrders], [null, null], 'a Game read before the worker sent them');
  for (const counts of [null, [], [3, null], [3, -1], 'x']) assert.equal(read({villagersByMinute: {counts}}, {})[0].villagersByMinute, null);
  for (const wrong of [{status: 'no_starting_town_center_anchor'}, {home: 4}, {cells: [[0, 0]]}, {cells: null}])
    assert.equal(read({}, {mapOrders: {...orders, ...wrong}})[0].mapOrders, null, JSON.stringify(wrong));
  const unread = {homeAnchor: {method: 'initial_owned_object_centroid'}};
  assert.equal(read({villagersByMinute: {counts: [3]}}, unread)[0].villagersByMinute, null);
  assert.equal(read({}, {mapOrders: orders}, unread)[0].mapOrders, null, 'an opponent whose Town Center was not read');
});

test('canonical projection maps successor Battle fields into Season measurements', () => {
  const projected = projectStatistics({
    statisticsProjectionVersion: 'AOF_CANONICAL_STATISTICS_V1',
    scope: {observedUntilMs: 2_000_000},
    participants: [{
      playerId: 1,
      replaySlot: 1,
      displayName: 'Replay Player',
      buildOrder: {label: 'Scout Rush'},
      opening: {modelVersion: 'AOF_OPENING_STATISTICS_V6', ageUp: {}},
      economy: {
        modelVersion: 'AOF_ECONOMY_STATISTICS_V5',
        villagersBy10Minutes: {count: 31},
        firstMiningCamp: {atMs: 420000},
        firstLumberCamp: {atMs: 160000},
        housesBuilt: {count: 15},
        tradeUnitsTrained: {count: 7},
        tributeSent: {resourceAmount: 350},
        tributeReceived: {resourceAmount: 200},
      },
      military: {
        modelVersion: 'AOF_MILITARY_STATISTICS_V5',
        militaryTechs: {count: 14},
        engagements: {},
        composition: {},
      },
      mapPresence: {
        modelVersion: 'AOF_MAP_PRESENCE_V7',
        enemyBaseContact: {atMs: 500000},
        expansionTownCenters: {count: 2},
      },
      execution: {
        modelVersion: 'AOF_EXECUTION_STATISTICS_V2',
        commandsFirstFiveMinutes: {count: 180},
        longestActionGapDarkAge: {valueMs: 17500},
      },
    }],
    warnings: [],
  }, {
    matchId: 'm1', gameId: 'g1', seasonId: 's1', eventId: null, format: 'ONE_V_ONE',
    contextKey: 'standard', orderAtMs: 1, revision: 1, sourceHash: 'hash', eligible: true,
    exclusionReason: null, affectsSeason: true, affectsLifetime: true,
    roster: [{playerId: 'league-p1', steamName: 'League Player', team: 1}],
    mapping: [{replaySlot: 1, playerId: 'league-p1'}],
  });
  const values = projected.players[0].values;
  assert.equal(values.villagers10, 31);
  assert.equal(values.darkAgeGap, 17500);
  assert.equal(values.firstMiningCamp, 420000);
  assert.equal(values.firstLumberCamp, 160000);
  assert.equal(values.commands5, 180);
  assert.equal(values.housesBuilt, 15);
  assert.equal(values.tradeUnits, 7);
  assert.equal(values.tributeSent, 350);
  assert.equal(values.tributeReceived, 200);
  assert.equal(values.militaryTechs, 14);
  assert.equal(values.contact, 500000);
  assert.equal(values.expansionTCs, 2);
});

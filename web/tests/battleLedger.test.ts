import {standard} from '../../functions/tests/support/game-conditions.mjs';
import { battleMetricsFor } from '../src/domain/battleStatistics';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  leaders,
  battleGroups,
  teamTrade,
  topQueues,
  rosterGroups,
  progression,
  milestones,
  cluster,
} from '../src/domain/battleLedger';
import type { GameStatistics, PlayerMeasurement } from '../src/domain/statistics';
const player = {
  playerId: 'a',
  name: 'A',
  values: {
    villagers10: 0,
    villagers15: null,
    villagers20: 55,
    feudal: 520000,
    castle: null,
    imperial: null,
    secondTC: 901000,
    firstCastle: 902000,
  },
  details: [],
  unavailable: {},
} as unknown as PlayerMeasurement;
const game = { durationMs: 1100000, players: [player], episodes: [] } as unknown as GameStatistics;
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
test('FFA remains individual while four teams each get one shared track', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({ ...player, team: (i % 4) + 1, playerId: String(i) }));
  assert.deepEqual(
    battleGroups(players, true).map((g) => g.members.map((p) => p.playerId)),
    [
      ['0', '4'],
      ['1', '5'],
      ['2', '6'],
      ['3', '7'],
    ],
  );
  assert.equal(
    battleGroups(
      players.map((p) => ({ ...p, team: null })),
      true,
    ).length,
    8,
  );
  assert.equal(battleGroups(players, false).length, 8);
});
test('trade totals require evidence for every member, including zero', () => {
  const p = { ...player, values: { marketSales: 0 } };
  assert.equal(teamTrade([p, player], 'marketSales'), null);
  assert.equal(teamTrade([p, { ...player, values: { marketSales: 4 } }], 'marketSales'), 4);
});
test('rank retained positive named unit queue rows only', () => {
  const details = ['Scout', 'Archer', 'Knight', 'Unit unknown', 'Pikeman'].map((label, i) => ({
    label,
    category: 'Military' as const,
    atMs: null,
    value: i + 1 + ' queue requests',
  }));
  assert.deepEqual(
    topQueues({ ...player, details }).map((d) => d.name),
    ['Pikeman', 'Knight', 'Archer'],
  );
  assert.deepEqual(topQueues(player), []);
});
import { example as audit } from '../src/data/recordingReviewExamples/ffa';
import { declarations, readDeclarations } from '../src/domain/ledgerDiplomacy';
import type { LeagueRepository, GameRecord } from '../src/domain/league';
import { statisticsBindingKey } from '../src/domain/statistics';
import { createHash } from 'node:crypto';
const mapping = Array.from({ length: 8 }, (_, n) => ({ replaySlot: n + 1, playerId: 'p' + (n + 1) }));
const ffa = {
  ...game,
  gameId: 'g',
  matchId: 'm',
  eligible: true,
  format: 'FFA',
  revision: 2,
  sourceHash: audit.source.replaySha256,
  bindingKey: statisticsBindingKey({ sourceHash: audit.source.replaySha256, mapping, roster: mapping }),
  durationMs: audit.recordingMatchFacts.game.observedDurationMs,
  players: mapping.map((m) => ({ ...player, playerId: m.playerId, name: m.playerId })),
};
test('audited FFA places all 143 orders on their declaring player with no effective stance claim', () => {
  const rows = declarations(ffa, audit.diplomacyReview, mapping, audit.source);
  assert.equal([...rows.values()].flat().length, 143);
  assert.equal(rows.get('p5')![0].start, 33864);
  assert.equal(rows.get('p5')![0].title, 'Ally declaration');
  assert.match(rows.get('p5')![0].detail, /p5 → p1/);
  assert.throws(() => declarations(ffa, audit.diplomacyReview, mapping.slice(1), audit.source));
  assert.throws(() =>
    declarations(ffa, audit.diplomacyReview, mapping, { ...audit.source, replaySha256: '0'.repeat(64) }),
  );
  assert.throws(() => declarations({ ...ffa, durationMs: 60000 }, audit.diplomacyReview, mapping, audit.source));
});
const swapped = mapping.map((m, i) => ({ ...m, playerId: mapping[7 - i].playerId }));
for (const delivery of ['LEGACY', 'NATIVE_BOUNDED_V1'] as const) {
  test(
    delivery + ' binds diplomacy to the displayed result, statistics revision, viewer and mapping',
    async () => {
      const native = delivery === 'NATIVE_BOUNDED_V1';
      const record = {
        gameId: 'g',
        status: 'COMPLETED',
        resultDisputeOpen: false,
        players: ffa.players,
        officialWinningPlayerIds: ['p1'],
        result: { revision: 7, winningPlayerIds: ['p1'] },
        replay: {
          statisticsState: 'READY',
          statisticsId: ffa.sourceHash,
          statisticsRevision: 2,
          statisticsDelivery: delivery,
          nativeSocialRecordAvailable: native,
          nativePlayerMapping: native ? mapping : null,
        },
      } as unknown as GameRecord;
      let fault = '';
      const officialOutcome = () => ({
        qualification: fault === 'unresolved' ? 'UNRESOLVED' : 'OFFICIAL',
        resultRevision: fault === 'result' ? 8 : 7,
        winnerPlayerIds: ['p1'],
      });
      const controller = new AbortController();
      const bytes = Buffer.from(JSON.stringify(audit.diplomacyReview));
      const sha = createHash('sha256').update(bytes).digest('hex');
      const base = {
        matchId: 'm',
        gameId: 'g',
        success: true,
        state: 'READY',
        delivery: 'NATIVE_BOUNDED_V1',
        statisticsId: ffa.sourceHash,
        reviewRevision: 'c'.repeat(64),
        artifactSha256: 'b'.repeat(64),
        version: 'AOF_NATIVE_BATTLE_RECORD_READER_V1',
      };
      let refreshes = 0;
      const repository = {
        match: async () => {
          refreshes++;
          if (fault === 'abort') controller.abort();
          return {
            viewer: { isParticipant: true, playerId: fault === 'viewer' ? 'p2' : 'p1' },
            match: { matchId: 'm', format: 'FFA', status: 'COMPLETED', scoringRules: { diplomacyEnabled: true } },
            games: [
              {
                ...record,
                resultDisputeOpen: fault === 'dispute',
                result: { ...record.result, revision: fault === 'lateResult' ? 8 : 7 },
                replay: {
                  ...record.replay,
                  statisticsRevision: fault === 'statistics' ? 3 : 2,
                  nativePlayerMapping: fault === 'mapping' ? swapped : record.replay?.nativePlayerMapping,
                },
              },
            ],
          };
        },
        replayStatistics: async () => {
          if (native) throw new Error('unexpected legacy read');
          return {
            success: true,
            officialOutcome: officialOutcome(),
            matchId: 'm',
            gameId: 'g',
            statisticsId: ffa.sourceHash,
            statistics: {
              matchFacts: {
                source: audit.source,
                players: mapping.map((m) => ({ playerId: m.replaySlot, replaySlot: 9 - m.replaySlot })),
              },
            },
            diplomacyReview: audit.diplomacyReview,
            playerMapping: fault === 'mapping' ? swapped : mapping,
          };
        },

        activeNativeBattleRecord: async ({
          mode,
          offset = 0,
          section,
        }: {
          mode: string;
          offset?: number;
          section?: string;
        }) => {
          if (mode === 'overview')
            return {
              ...base,
              mode,
              officialOutcome: officialOutcome(),
              source: audit.source,
              diplomacy: { status: 'REVIEW_AVAILABLE' },
            };
          const end = Math.min(bytes.length, offset + 32768);
          return {
            ...base,
            mode,
            section,
            offset,
            totalBytes: bytes.length,
            chunkBase64: bytes.subarray(offset, end).toString('base64'),
            contentSha256: fault === 'digest' ? '0'.repeat(64) : sha,
            reviewRevision: fault === 'remap' ? 'd'.repeat(64) : base.reviewRevision,
            complete: end === bytes.length,
            nextOffset: end === bytes.length ? null : end,
          };
        },
      } as unknown as LeagueRepository;

      const read = (r = record, g = ffa) => readDeclarations(repository, g, r, controller.signal, 'p1');
      const result = await read();
      assert.equal(result.size, 8);
      assert.equal(refreshes, 1);
      if (!native) {
        assert.equal(result.get('p4')![0].start, 33864);
        assert.match(result.get('p4')![0].detail, /p4 → p8/);
      }
      await assert.rejects(read({ ...record, resultDisputeOpen: true }));
      await assert.rejects(read(record, { ...ffa, bindingKey: '' }));
      await assert.rejects(
        read(record, {
          ...ffa,
          bindingKey: statisticsBindingKey({ sourceHash: ffa.sourceHash, mapping: swapped, roster: mapping }),
        }),
      );
      fault = 'result';
      await assert.rejects(read(), /Unverified declaration history/);
      assert.equal(refreshes, 1, 'reject the changed official reply before refreshing');
      for (fault of [
        'unresolved',
        'statistics',
        'mapping',
        'lateResult',
        'dispute',
        'viewer',
        ...(native ? ['remap', 'digest'] : []),
        'abort',
      ]) {
        await assert.rejects(read(), /Unverified declaration history/, fault);
      }
    },
  );
}
test('crowns follow recorded direction, ties and valid game time across the roster', () => {
  const g = {
    ...game,
    gameConditions: standard(5),
    players: [
      player,
      ...[520000, 540000, null, 1900000].map((feudal, i) => ({
        ...player,
        playerId: String(i),
        values: { feudal, villagers10: i === 2 ? null : i },
      })),
    ],
  };
  const rank = (id: string) => [
    ...leaders(
      g,
      battleMetricsFor('Opening', g).find((m) => m.id === id)!,
    ),
  ];
  assert.deepEqual(rank('feudal'), ['a', '0']);
  assert.deepEqual(rank('villagers10'), ['3']);
  assert.deepEqual(rank('castle'), []);
  assert.deepEqual(rank('firstMilitaryUnit'), []);
});
test('a shorter idle time wins even at zero and absent measurements never tie', () => {
  const g = {
    ...game,
    players: [
      player,
      { ...player, playerId: 'b', values: { tcIdle: 0 } },
      { ...player, playerId: 'c', values: { tcIdle: 1 } },
    ],
  };
  assert.deepEqual(
    [
      ...leaders(
        g,
        battleMetricsFor('Opening', g).find((m) => m.id === 'tcIdle')!,
      ),
    ],
    ['b'],
  );
});
test('no crown for missing or zero production or raids received', () => {
  const g = { ...game, players: [player, { ...player, playerId: 'b', values: { unitRequests: 0, raidsIn: 5 } }] };
  for (const id of ['unitRequests', 'raidsIn'])
    assert.equal(
      leaders(
        g,
        battleMetricsFor('Military', g).find((m) => m.id === id)!,
      ).size,
      0,
    );
});

import { declarations } from './src/domain/ledgerDiplomacy';
import { example as audit } from './src/data/recordingReviewExamples/ffa';
import '@fontsource/cinzel/500';
import '@fontsource/cinzel/600';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './src/styles.css';
import './src/aof-seal.css';
import './src/stone-shell.css';
import './src/season-gate.css';
import './src/league-entry.css';
import './src/first-inscription.css';
import './src/personal-leaf.css';
import './src/stone-content.css';
import './src/emperors-favor.css';
import './src/statistics-experience.css';
import './src/statistics-dashboard.css';
import './src/ui/BattleRecord.css';
import './src/statistics-hall.css';
import './src/statistics-hall-v2.css';
import './src/statistics-hall-v3.css';
import './src/statistics-hall-v4.css';
import './src/statistics-hall-v5.css';
import './src/statistics-background-reset.css';
import './src/statistics-hall-v6.css';
import './src/statistics-hall-v7.css';
import './src/statistics-hall-v8.css';
import './src/statistics-hall-v9.css';
import './src/statistics-hall-v10.css';
import './src/statistics-hall-v11.css';
import './src/statistics-hall-v12.css';
import './src/statistics-hall-v13.css';
import './src/statistics-hall-v14.css';
import './src/player-profile-refinement.css';
import './src/relationship-chronicle.css';
import './src/event-details.css';
import './src/front-page-notifications.css';
import './src/ruby-scrollbar.css';
import './src/battle-details.css';
import './src/war-room.css';
import './src/retainer.css';
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { illustrativeGame } from './src/data/statisticsFixtures';
import { BattleStatistics } from './src/ui/BattleStatistics';
import { BattleOverlay } from './src/ui/BattleOverlay';
import type { MatchDetail, MatchRecord, PlayerRecord } from './src/domain/league';
const scenarios = [
  'Duel · 1v1',
  '2v2',
  'FFA · 8 players',
  'Long Battle',
  'Partial evidence',
  '3v3',
  '4v4',
  '2v2v2v2',
  'FFA · Diplomacy',
];
function example(i: number) {
  const size = [2, 4, 8, 2, 2, 6, 8, 8, 8][i];
  const participants = ['Arden', 'Rowan', 'Isolde', 'Edric', 'Magnus', 'Hilda', 'Leofric', 'Bran']
    .slice(0, size)
    .map((steamName, n) => ({
      steamName,
      playerId: 'p' + [2, 1, 0, 3, 5, 6, 7, 4][n],
      team: i === 2 || i === 8 ? n + 1 : 1 + (n % (i === 7 ? 4 : 2)),
    }));
  const match = {
    participants,
    matchId: 'ledger-review',
    format: [
      'ONE_V_ONE',
      'TWO_V_TWO',
      'FFA',
      'ONE_V_ONE',
      'ONE_V_ONE',
      'THREE_V_THREE',
      'FOUR_V_FOUR',
      '2v2v2v2',
      'FFA',
    ][i],
    scoringRules: { diplomacyEnabled: i === 8 },
    status: 'COMPLETED',
    eventId: 'review',
  } as MatchRecord;
  const game = illustrativeGame(match, 0, participants as unknown as PlayerRecord[]);
  if (i === 2 || i === 8) game.players.forEach((p) => (p.team = null));
  game.players.forEach((p, n) => {
    const units =
      n % 2 ? ['Crossbowman', 'Pikeman', 'Knight', 'Mangonel'] : ['Knight', 'Pikeman', 'Crossbowman', 'Mangonel'];
    units.forEach((label, k) =>
      p.details.push({
        label,
        category: 'Military',
        atMs: null,
        value: (p.values.unitRequests! * [0.6, 0.2, 0.1, 0.1][k]).toFixed(0) + ' queue requests',
      }),
    );
  });
  if (i === 3) game.durationMs = 9200000;
  if (i === 4) {
    game.players[1] = {
      ...game.players[1],
      values: {},
      details: [],
      composition: null,
      opening: null,
      seasonText: {},
    } as (typeof game.players)[number];
    game.episodes = [];
    game.eligible = false;
  } else {
    for (let k = 0; k < (i === 3 ? 95 : 9); k++) {
      const atMs = 810000 + k * (i === 3 ? 85000 : 197000);
      const great = k === 6;
      game.episodes.push({
        id: 'battle' + k,
        atMs,
        endMs: atMs + (great ? 96000 : 28000),
        label: great ? 'Great Battle' : 'Skirmish',
        kind: great ? 'greatBattle' : 'skirmish',
        actors: game.players
          .filter((p, n) => size === 2 || great || n === k % size || n === (k + 1) % size)
          .map((p) => p.playerId),
        targets: [],
      });
    }
    for (const p of game.players) {
      p.values.greatBattles = 1;
      p.values.skirmishes = game.episodes.filter(
        (e) => e.kind === 'skirmish' && e.actors.includes(p.playerId),
      ).length;
    }
    if (i === 3)
      for (let k = 0; k < 6; k++)
        game.players[0].details.push({
          label: ['Forging', 'Fletching', 'Ballistics', 'Scale Barding Armor', 'Iron Casting', 'Chemistry'][k],
          atMs: 4210000 + k * 6500,
          category: 'Military',
          value: 'Research request',
        });
  }
  game.episodes.sort((a, b) => a.atMs - b.atMs);
  // Dedicated audit scene. No fictional outcome, economy, age, or combat
  // is attached to these genuine recorded declarations.
  if (i === 8) {
    game.eligible = false;
    game.durationMs = audit.recordingMatchFacts.game.observedDurationMs;
    game.episodes = [];
    game.players = game.players.map((p, n) => ({
      playerId: p.playerId,
      name: 'Player ' + (n + 1),
      team: null,
      opening: null,
      civilization: null,
      mainUnit: null,
      values: {},
      unavailable: {},
      models: {},
      details: [],
      byAge: {},
      responseTimes: [],
      composition: null,
    }));
  }
  const sample =
    i === 8
      ? declarations(
          game,
          audit.diplomacyReview,
          game.players.map((p, n) => ({ replaySlot: n + 1, playerId: p.playerId })),
          audit.source,
        )
      : undefined;
  const data = {
    match,
    games: [
      {
        gameId: game.gameId,
        gameNumber: 1,
        players: participants,
        status: 'COMPLETED',
        result:
          i === 8 ? null : { winningPlayerIds: participants.filter((p) => p.team === 1).map((p) => p.playerId) },
      },
    ],
    viewer: { playerId: 'p2', isParticipant: true },
  } as unknown as MatchDetail;
  return { game, data, sample };
}
const samples = scenarios.map((_, i) => example(i));
function Review() {
  const [i, set] = useState(0),
    [open, toggle] = useState(true);
  const { game, data, sample } = samples[i];
  return open ? (
    <BattleOverlay wide title="Battle Ledger · Game 1" onClose={() => toggle(false)}>
      <div className="battle-details battle-full-statistics">
        <label className="bl-sample">
          Preview{' '}
          <select value={i} onChange={(e) => set(+e.target.value)}>
            {scenarios.map((s, n) => (
              <option value={n} key={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <BattleStatistics
          key={i}
          game={game}
          data={data}
          diplomacySample={sample}
          viewerId={sample ? undefined : data.viewer.playerId}
          preview
          previewFallen={i === 6 ? [game.players[2].playerId] : undefined}
          provisional={i === 4}
          openPlayer={(id) =>
            alert(
              (sample ? 'Anonymised recording · ' : 'Fictional Retainer · ') +
                game.players.find((p) => p.playerId === id)?.name,
            )
          }
        />
      </div>
    </BattleOverlay>
  ) : (
    <button onClick={() => toggle(true)}>Open Battle Ledger</button>
  );
}
createRoot(document.getElementById('root')!).render(<Review />);

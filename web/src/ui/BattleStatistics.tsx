import { BattleLedgerCourse } from './BattleLedgerCourse';
import { BattleAccomplishments } from './BattleAccomplishments';
import type { MatchDetail } from '../domain/league';
import { FAMILY_LABELS } from '../domain/statistics';
import { rosterGroups } from '../domain/battleLedger';
import { Maximize, Minimize, Swords } from 'lucide-react';
import './BattleLedger.css';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { formatTime, type GameStatistics, type PlayerMeasurement } from '../domain/statistics';
import {
  BATTLE_CATEGORY_HELP,
  battleMetricsFor,
  battleMeasurement,
  type BattleMetricDefinition,
} from '../domain/battleStatistics';
import { ReckoningStatistics } from './ReckoningStatistics';
import type { ReckoningBattleStatistics } from '../../../functions/src/engines/reckoningStatistics';

const tabs = ['Overview', 'Military', 'Economy', 'Opening', 'Execution'] as const;
export function BattleStatistics({
  data,
  game,
  viewerId,
  preview,
  provisional,
  openPlayer,
  reckoning,
}: {
  data?: MatchDetail;
  game: GameStatistics;
  viewerId?: string;
  preview: boolean;
  provisional: boolean;
  openPlayer: (id: string) => void;
  reckoning?: ReckoningBattleStatistics[];
}) {
  const [category, setCategory] = useState<(typeof tabs)[number]>('Overview');
  const [inspect, setInspect] = useState<{ player: PlayerMeasurement; metric: BattleMetricDefinition } | null>(
    null,
  );
  const evidence = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement | null>(null);
  const overview = category === 'Overview';
  const roster = [...game.players].sort(
    (a, b) => (a.team ?? Infinity) - (b.team ?? Infinity) || a.name.localeCompare(b.name),
  );
  const [pair, pick] = useState<string[]>([]);
  const first = roster.find((p) => p.playerId === pair[0]) ?? roster[0];
  const second =
    roster.find((p) => p.playerId === pair[1] && p !== first) ??
    roster.find((p) => p.team !== first.team) ??
    roster[1];
  const players = [first, second].filter(Boolean);
  const record = data?.games.find((g) => g.gameId === game.gameId);
  const wins =
    !provisional && data?.match.status !== 'DISPUTED' && !record?.resultDisputeOpen
      ? (record?.officialWinningPlayerIds ?? (preview ? record?.result?.winningPlayerIds : null))
      : null;
  const metrics = overview
    ? (['Opening', 'Military', 'Economy'] as const)
        .flatMap((c) => battleMetricsFor(c, game))
        .filter((m) =>
          [
            'feudal',
            'castle',
            'imperial',
            'unitRequests',
            'villagerRequests',
            'militaryCommitment',
            'raidsOut',
            'farmsPlaced',
          ].includes(m.id),
        )
    : battleMetricsFor(category, game);
  const groups = rosterGroups(roster);
  const [expanded, expand] = useState(false);
  const format: Record<string, string> = {
    ONE_V_ONE: '1v1',
    TWO_V_TWO: '2v2',
    THREE_V_THREE: '3v3',
    FOUR_V_FOUR: '4v4',
    ASYMMETRIC_TEAM: 'Teams',
  };
  const teamLabel = (t: number | null) =>
    t == null ? (game.format === 'FFA' ? 'Free-for-all' : 'Unassigned') : 'Team ' + t;
  const allies = first?.team != null && first.team === second?.team;
  const great = game.episodes
    .filter((e) => e.kind === 'greatBattle' && e.endMs > e.atMs)
    .sort((a, b) => b.endMs - b.atMs - (a.endMs - a.atMs))[0];
  useEffect(() => {
    if (inspect) evidence.current?.focus();
  }, [inspect]);
  const close = () => {
    setInspect(null);
    trigger.current?.focus();
  };
  return (
    <div
      className="sx-panel battle-ledger"
      data-expanded={expanded}
      data-aof-match-id={game.matchId}
      data-aof-game-id={game.gameId}
      data-aof-source={game.sourceHash}
      data-aof-revision={game.revision}
      data-aof-preview={String(preview)}
    >
      <div className="sx-notice">
        <span>
          {preview ? 'Illustrative preview · ' : ''}
          {provisional
            ? 'Provisional recording · result pending or under review.'
            : preview
              ? 'Fictional recording'
              : 'Accepted recording.'}{' '}
          · — Unavailable
        </span>
        <button
          aria-pressed={expanded}
          aria-label={expanded ? 'Restore ledger' : 'Expand ledger'}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize size={15} /> : <Maximize size={15} />}
          {expanded ? 'Restore' : 'Expand'}
        </button>
      </div>
      <nav className="sx-tabs" aria-label="Statistics categories">
        {tabs.map((item) => (
          <button
            key={item}
            aria-pressed={category === item}
            onClick={() => {
              setCategory(item);
              setInspect(null);
            }}
          >
            {item}
          </button>
        ))}
      </nav>
      {roster.length > 2 && (
        <div className="bl-roster" role="list" aria-label="Battle roster">
          {groups.map(({ team, members }, n) => {
            const victory = team != null && members.every((p) => wins?.includes(p.playerId));
            return (
              <div key={String(team)} role="listitem" data-banner={n % 4}>
                <b>
                  {teamLabel(team)}
                  {victory ? ' · Victory' : ''}
                </b>
                <div>
                  {members.map((p) => (
                    <span key={p.playerId} data-slot={players.indexOf(p)}>
                      {p.name}
                      {!victory && wins?.includes(p.playerId) ? ' · Winner' : ''}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <section className="bl-forces" aria-label="The Opposing Forces">
        {players.map((p, i) => (
          <div key={p.playerId} className={'bl-side bl-p' + i}>
            <div className="bl-shield" aria-hidden="true">
              {p.name[0]}
            </div>
            <div>
              {roster.length > 2 ? (
                <select
                  aria-label={'Retainer ' + (i + 1)}
                  value={p.playerId}
                  onChange={(e) => {
                    pick(players.map((q, j) => (i === j ? e.target.value : q.playerId)));
                    setInspect(null);
                  }}
                >
                  {groups.map(({ team, members }) => (
                    <optgroup key={String(team)} label={teamLabel(team)}>
                      {members.map((q) => (
                        <option key={q.playerId} disabled={q === players[1 - i]} value={q.playerId}>
                          {q.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              ) : (
                <button onClick={() => openPlayer(p.playerId)}>{p.name}</button>
              )}
              <small>
                {p.civilization && <Sigil name={p.civilization} />}
                {roster.length > 2 && p.team != null ? teamLabel(p.team) + ' · ' : ''}
                {wins?.includes(p.playerId) ? 'Victory · ' : ''}
                {p.civilization || '—'}
              </small>
              <span>{p.opening || '—'}</span>
            </div>
          </div>
        ))}
        <div className="bl-versus">
          <Swords size={26} />
          <b>{game.durationMs > 0 ? formatTime(game.durationMs) : '—'}</b>
          {format[game.format] ?? game.format}
          {allies && <small>Allies</small>}
        </div>
      </section>
      <BattleLedgerCourse game={game} players={players} />
      {category === 'Military' && (
        <section>
          <h3>Military queue composition</h3>
          {players.map((p, i) => (
            <p key={p.playerId} className={'bl-p' + i}>
              {p.name} ·{' '}
              {p.composition
                ? Object.entries(p.composition)
                    .filter(([, n]) => n > 0)
                    .map(([k, n]) => (FAMILY_LABELS[k] ?? k) + ' ' + n)
                    .join(' · ') || '—'
                : '—'}
            </p>
          ))}
        </section>
      )}
      <section aria-label={`${category} statistics`}>
        {overview ? (
          <h3>Battle at a Glance</h3>
        ) : (
          <p className="battle-ledger-intro">{BATTLE_CATEGORY_HELP[category]}</p>
        )}
        <div className="sx-table-scroll" tabIndex={0} aria-label={`${category} player comparison`}>
          <table className="sx-table battle-ledger-table">
            <thead>
              <tr>
                <th scope="col">Statistic</th>
                {players.map((player) => (
                  <th
                    scope="col"
                    key={player.playerId}
                    className={player.playerId === viewerId ? 'battle-ledger-you' : ''}
                  >
                    <button onClick={() => openPlayer(player.playerId)}>{player.name}</button>
                    <small>
                      {player.playerId === viewerId ? 'YOU · ' : ''}
                      {teamLabel(player.team)}
                      {player.civilization ? ` · ${player.civilization}` : ''}
                    </small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map((metric) => (
                <tr key={metric.id} data-metric={metric.id}>
                  <th scope="row">
                    {metric.label}
                    <small>{metric.battleHint}</small>
                  </th>
                  {players.map((player) => {
                    const measure = battleMeasurement(game, player, metric);
                    return (
                      <td key={player.playerId}>
                        <button
                          className="sx-value-button"
                          aria-label={`${player.name}, ${metric.label}: ${measure.display}. View evidence.`}
                          onClick={(event) => {
                            trigger.current = event.currentTarget;
                            setInspect({ player, metric });
                          }}
                        >
                          {measure.display}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {overview && great && (
        <section className="bl-highlight">
          <h3>Battle Highlights</h3>Great Battle · {formatTime(great.atMs)} – {formatTime(great.endMs)} · Inferred
          from commands by{' '}
          {game.players
            .filter((p) => great.actors.includes(p.playerId))
            .map((p) => p.name)
            .join(', ')}
        </section>
      )}
      {overview && data && (
        <div className="bl-honours">
          <BattleAccomplishments ledger game={game} data={data} preview={preview} />
        </div>
      )}
      {category === 'Military' && reckoning && (
        <ReckoningStatistics
          battles={reckoning}
          names={new Map(players.map((player) => [player.playerId, player.name]))}
        />
      )}
      {inspect && (
        <section ref={evidence} tabIndex={-1} className="battle-ledger-evidence" aria-label="Statistic evidence">
          <header>
            <h3>
              {inspect.player.name} · {inspect.metric.label}
            </h3>
            <button aria-label="Close evidence" onClick={close}>
              <X size={18} />
            </button>
          </header>
          <p>
            <strong>{battleMeasurement(game, inspect.player, inspect.metric).display}</strong> ·{' '}
            {inspect.metric.battleHint}
          </p>
          {battleMeasurement(game, inspect.player, inspect.metric).display === '—' && (
            <p>{battleMeasurement(game, inspect.player, inspect.metric).unavailable}</p>
          )}
          <p className="battle-ledger-source">
            {game.matchId} / {game.gameId} · revision {game.revision} · {provisional ? 'Provisional' : 'Accepted'}
            <br />
            Source model: {inspect.player.models[inspect.metric.id] ?? 'Unavailable'}
            <br />
            Recording: {game.sourceHash ?? 'Unavailable'}
          </p>
          <MetricEpisodes game={game} player={inspect.player} metric={inspect.metric} />
        </section>
      )}
    </div>
  );
}
function MetricEpisodes({
  game,
  player,
  metric,
}: {
  game: GameStatistics;
  player: PlayerMeasurement;
  metric: BattleMetricDefinition;
}) {
  const kinds: Record<string, string> = {
    raidsOut: 'raid',
    raidsIn: 'raid',
    response: 'raid',
    assistsOut: 'assist',
    cooperation: 'cooperation',
    feudal: 'age',
    castle: 'age',
    imperial: 'age',
  };
  const kind = kinds[metric.id];
  if (!kind) return null;
  const episodes = game.episodes.filter(
    (episode) =>
      episode.kind === kind &&
      (['raidsIn', 'response'].includes(metric.id)
        ? episode.targets.includes(player.playerId)
        : episode.actors.includes(player.playerId)) &&
      (!['feudal', 'castle', 'imperial'].includes(metric.id) || episode.label.toLowerCase().startsWith(metric.id)),
  );
  return (
    <>
      {episodes.length ? (
        <ol className="battle-ledger-episodes">
          {episodes.map((episode) => (
            <li key={episode.id}>
              <time>{formatTime(episode.atMs)}</time> · {episode.label}
            </li>
          ))}
        </ol>
      ) : (
        <p>No corresponding detailed episodes retained.</p>
      )}
      {game.evidenceTruncated && (
        <p>Only the first 600 episodes are retained; measurements may cover more episodes.</p>
      )}
    </>
  );
}
// Original miniature devices. Use a letter seal when no device is available.
function Sigil({ name }: { name: string }) {
  const devices: Record<string, string> = {
    FRANKS:
      'M12 2Q5 9 11 15Q6 6 3 12Q2 16 7 17Q5 12 10 16L8 20L12 18L16 20L14 16Q19 12 17 17Q22 16 21 12Q18 6 13 15Q19 9 12 2',
    BRITONS: 'M5 4L19 18L16 18L20 21L21 16L19 17L6 3ZM4 5Q25 1 19 20L18 17Q21 5 7 6Z M4 5L19 20L3 7Z',
    TEUTONS: 'M8 3H16L14 10L21 8V16L14 14L16 21H8L10 14L3 16V8L10 10Z',
    BYZANTINES: 'M10 3H14V7H19V10H14V13H21V16H14V21H10V16H3V13H10V10H5V7H10Z',
  };
  const path = devices[name.toUpperCase()];
  return (
    <svg className="bl-sigil" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {path ? (
        <path d={path} />
      ) : (
        <text x="12" y="18" textAnchor="middle" fontSize="16">
          {name[0]}
        </text>
      )}
    </svg>
  );
}

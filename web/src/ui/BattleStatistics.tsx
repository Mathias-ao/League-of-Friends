import { Best } from './BattleLedgerArt';
import { leaders } from '../domain/battleLedger';
import { LedgerDiplomacy } from './LedgerDiplomacy';
import type { Declarations } from '../domain/ledgerDiplomacy';
import type { LeagueRepository } from '../domain/league';
import { orderFor, Field, Shield, bannerStyle, battlefield, resultFor, MusterTables } from './BattleLedgerMuster';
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
import { battleMetricsFor, battleMeasurement, type BattleMetricDefinition } from '../domain/battleStatistics';
import { ReckoningStatistics } from './ReckoningStatistics';
import type { ReckoningBattleStatistics } from '../../../functions/src/engines/reckoningStatistics';

const tabs = ['Overview', 'Military', 'Economy', 'Opening', 'Execution'] as const;
export function BattleStatistics({
  repository,
  diplomacySample,
  data,
  game,
  viewerId,
  preview,
  previewFallen,
  provisional,
  openPlayer,
  reckoning,
}: {
  repository?: LeagueRepository;
  diplomacySample?: Declarations;
  data?: MatchDetail;
  game: GameStatistics;
  viewerId?: string;
  preview: boolean;
  previewFallen?: string[];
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
  const [individual, setIndividual] = useState(false);
  const ffa = game.format === 'FFA';
  const multi = roster.length > 2 || ffa;
  const full = multi && !individual;
  const shown = full ? roster : players;
  const teams = !ffa && roster.some((p) => p.team != null && roster.some((q) => p !== q && p.team === q.team));
  const record = data?.games.find((g) => g.gameId === game.gameId);
  const official =
    !provisional && data?.match.status !== 'DISPUTED' && !record?.resultDisputeOpen
      ? (record?.officialWinningPlayerIds ?? (preview ? record?.result?.winningPlayerIds : null))
      : null;
  const wins = official?.every((id: string) => roster.some((p) => p.playerId === id)) ? official : null;

  const survival =
    data?.games.length === 1 && wins?.length
      ? reckoning?.find((b) => b.matchId === game.matchId && b.coverage !== 'PENDING')
      : undefined;
  const fallen = new Set(
    preview ? previewFallen : survival?.participants.filter((p) => p.survival === 'FALLEN').map((p) => p.playerId),
  );
  const metrics = overview ? [] : battleMetricsFor(category, game);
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
    t == null
      ? game.format === 'FFA'
        ? 'Free-for-all'
        : 'Unassigned'
      : teams
        ? orderFor(t).name
        : ffa
          ? 'Free-for-all'
          : 'Side ' + t;
  const allies = first?.team != null && first.team === second?.team;
  const diplomacy = ffa && data?.match.scoringRules?.diplomacyEnabled === true;
  const replay = record?.replay;
  const mayRead =
    diplomacy &&
    !preview &&
    !provisional &&
    game.eligible &&
    data?.viewer.isParticipant &&
    viewerId === data.viewer.playerId &&
    data.match.matchId === game.matchId &&
    data.match.status !== 'DISPUTED' &&
    record?.players.some((p) => p.playerId === viewerId) &&
    record.result &&
    !record.resultDisputeOpen &&
    replay?.statisticsState === 'READY' &&
    replay.statisticsId === game.sourceHash &&
    replay.statisticsRevision === game.revision &&
    (replay.statisticsDelivery === 'LEGACY' ||
      (replay.nativeSocialRecordAvailable === true && !!replay.nativePlayerMapping?.length));
  const binding = diplomacy
    ? JSON.stringify([
        viewerId,
        game.matchId,
        game.gameId,
        game.revision,
        game.sourceHash,
        game.bindingKey,
        record?.status,
        record?.officialWinningPlayerIds,
        record?.result?.winningPlayerIds,
        record?.result?.revision,
        !!mayRead,
        preview,
        replay?.statisticsDelivery,
        replay?.nativePlayerMapping,
      ])
    : 'standard';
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
          {preview ? (diplomacySample ? 'Audited FFA · ' : 'Illustrative preview · ') : ''}
          {provisional
            ? 'Under review. Nothing here counts until the result is official.'
            : preview
              ? diplomacySample
                ? 'Anonymised declarations only'
                : 'Fictional recording'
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
      {multi && (
        <div className="bl-view">
          <strong>
            {format[game.format] ?? game.format} · {game.durationMs > 0 ? formatTime(game.durationMs) : '—'}
          </strong>
          <button
            aria-pressed={full}
            onClick={() => {
              setIndividual(false);
              setInspect(null);
            }}
          >
            {teams ? 'All teams' : 'All players'}
          </button>
          <button
            aria-pressed={individual}
            onClick={() => {
              setIndividual(true);
              setInspect(null);
            }}
          >
            Two Retainers
          </button>
        </div>
      )}
      {full
        ? overview && <Field teams={teams} fallen={fallen} players={roster} wins={wins} openPlayer={openPlayer} />
        : (overview || multi) && (
            <section className="bl-forces" aria-label="The Opposing Forces" style={battlefield(players, teams)}>
              {players.map((p, i) => (
                <div key={p.playerId} style={bannerStyle(p)} className={'bl-side bl-p' + i}>
                  <Shield p={p} broken={teams && fallen.has(p.playerId)} wins={teams ? null : wins} />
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

                      {p.civilization || '—'}
                    </small>
                    <span>{p.opening || '—'}</span>
                    {resultFor(p, wins) && (
                      <em className="bl-result" data-outcome={resultFor(p, wins)}>
                        {teams ? 'Team · ' : ''}
                        {resultFor(p, wins)}
                      </em>
                    )}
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
          )}
      <div hidden={!overview} className="bl-course-wrap">
        <LedgerDiplomacy
          key={binding}
          viewerId={viewerId}
          enabled={diplomacy}
          sample={preview ? diplomacySample : undefined}
          game={game}
          repository={mayRead ? repository : undefined}
          record={record}
        >
          {(rows) => (
            <BattleLedgerCourse
              visible={overview}
              game={game}
              players={shown}
              grouped={full && teams}
              ffa={ffa}
              diplomacy={diplomacy}
              declarations={rows}
            />
          )}
        </LedgerDiplomacy>
      </div>
      {overview && data && (
        <div className="bl-honours">
          <BattleAccomplishments ledger game={game} data={data} preview={preview} />
        </div>
      )}
      {overview ? (
        <MusterTables
          teams={teams}
          game={game}
          players={shown}
          inspect={(e, player, metric) => {
            trigger.current = e.currentTarget;
            setInspect({ player, metric });
          }}
        />
      ) : (
        <section aria-label={`${category} statistics`}>
          <div className="sx-table-scroll" tabIndex={0} aria-label={`${category} player comparison`}>
            <table className={'sx-table battle-ledger-table' + (full ? ' bl-wide' : '')}>
              <thead>
                <tr>
                  <th scope="col">Statistic</th>
                  {shown.map((player) => (
                    <th
                      scope="col"
                      key={player.playerId}
                      style={{ ...bannerStyle(player), borderTop: '3px solid var(--tone)' }}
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
                {metrics.map((metric) => {
                  const best = leaders(game, metric);
                  return (
                    <tr key={metric.id} data-metric={metric.id}>
                      <th
                        scope="row"
                        tabIndex={0}
                        title={metric.battleHint}
                        aria-label={metric.label + '. ' + metric.battleHint}
                      >
                        {metric.label}
                      </th>
                      {shown.map((player) => {
                        const measure = battleMeasurement(game, player, metric);
                        return (
                          <td key={player.playerId} style={bannerStyle(player)}>
                            <button
                              title={metric.battleHint}
                              className="sx-value-button"
                              aria-label={`${player.name}, ${metric.label}: ${measure.display} ${best.has(player.playerId) ? 'Best recorded.' : ''} View evidence.`}
                              onClick={(event) => {
                                trigger.current = event.currentTarget;
                                setInspect({ player, metric });
                              }}
                            >
                              {best.has(player.playerId) && <Best />}
                              {measure.display}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {category === 'Military' && (
            <div className="sx-table-scroll">
              <table className="sx-table bl-composition">
                <caption>Military queue composition</caption>
                <thead>
                  <tr>
                    <th>Family</th>
                    {shown.map((p) => (
                      <th key={p.playerId}>{p.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...new Set(shown.flatMap((p) => Object.keys(p.composition ?? {})))]
                    .filter((k) => shown.some((p) => (p.composition?.[k] ?? 0) > 0))
                    .map((k) => (
                      <tr key={k}>
                        <th scope="row">{FAMILY_LABELS[k] ?? k}</th>
                        {shown.map((p) => (
                          <td key={p.playerId}>{p.composition?.[k] ?? '—'}</td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {category === 'Military' && reckoning && (
        <ReckoningStatistics
          battles={reckoning}
          names={new Map(roster.map((player) => [player.playerId, player.name]))}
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
            {game.matchId} / {game.gameId} · revision {game.revision} · {provisional ? 'Under review' : 'Accepted'}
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
export function Sigil({ name }: { name: string }) {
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

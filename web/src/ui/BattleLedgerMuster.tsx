import type { CSSProperties, MouseEvent } from 'react';
import { pigment } from '../domain/bannerColour';
import { battleGroups, topQueues, totals, teamTrade } from '../domain/battleLedger';
import type { PlayerMeasurement, GameStatistics } from '../domain/statistics';
import { battleMeasurement, battleMetricsFor, type BattleMetricDefinition } from '../domain/battleStatistics';
import { Laurels } from './VerdictArt';

export function bannerStyle(p: PlayerMeasurement) {
  const [deep, tone] = pigment(p.playerId);
  return { '--deep': deep, '--tone': tone } as CSSProperties;
}
export function battlefield(players: PlayerMeasurement[]) {
  const stops = players.map(
    (p, i) =>
      pigment(p.playerId)[0] +
      (players.length === 2 ? 'ae' : 'bd') +
      ' ' +
      (players.length === 1 ? 50 : (i * 100) / (players.length - 1)) +
      '%',
  );
  return {
    '--field':
      stops.length > 1 ? 'linear-gradient(90deg,' + stops.join(',') + ')' : 'linear-gradient(#2c1816aa,#2c1816aa)',
  } as CSSProperties;
}
export function resultFor(p: PlayerMeasurement, wins?: string[] | null) {
  return wins?.length ? (wins.includes(p.playerId) ? 'Victory' : 'Defeat') : '';
}
export function Shield({ p, wins }: { p: PlayerMeasurement; wins?: string[] | null }) {
  const result = resultFor(p, wins);
  return (
    <div className="bl-device" style={bannerStyle(p)} data-outcome={result} aria-hidden="true">
      <div className="bl-shield">{/^Player [1-8]$/.test(p.name) ? p.name.at(-1) : p.name[0]}</div>
      {result === 'Victory' && <Laurels />}
      {result === 'Defeat' && (
        <svg viewBox="0 0 72 88">
          <path
            d="M47 0L34 23L42 26L26 44L39 49L28 63L31 66L20 86M27 44L12 42L7 35L1 36"
            stroke="#241511"
            fill="none"
            strokeWidth="4"
          />
          <path d="M48 1L36 22L44 25L29 44L41 49L30 63" stroke="#c5b194" fill="none" />
        </svg>
      )}
    </div>
  );
}
export function Field({
  players,
  wins,
  openPlayer,
}: {
  players: PlayerMeasurement[];
  wins?: string[] | null;
  openPlayer: (id: string) => void;
}) {
  const groups = battleGroups(players, true);
  const teams = groups.some((g) => g.members.length > 1);
  return (
    <section
      className={'bl-muster ' + (teams ? '' : 'individuals')}
      aria-label="The Opposing Forces"
      style={battlefield(players)}
    >
      {groups.map(({ team, members }) => (
        <div key={members[0].playerId}>
          {teams && <h4>{team == null ? 'Unassigned' : 'Team ' + team}</h4>}
          <div className="bl-company">
            {members.map((p) => (
              <button key={p.playerId} onClick={() => openPlayer(p.playerId)} style={bannerStyle(p)}>
                <Shield p={p} wins={wins} />
                <b>{p.name}</b>
                <small>{p.civilization || '—'}</small>
                <span>{p.opening || '—'}</span>
                <em>{resultFor(p, wins)}</em>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

const tradeFields = [
  ['marketSales', 'Sales'],
  ['marketPurchases', 'Buys'],
  ['tributeSent', 'Tribute sent'],
  ['tributeReceived', 'Received'],
  ['tradeUnits', 'Trade queued'],
];
export function TradeLine({ members }: { members: PlayerMeasurement[] }) {
  return (
    <div
      className="bl-trade"
      title="Game totals only. Market commands, requested tribute and trade unit queues. Missing member evidence leaves a dash."
    >
      <small>Trade</small>
      <span>Game totals</span>
      {tradeFields.map(([id, label]) => (
        <span key={id}>
          {label} <b>{teamTrade(members, id) ?? '—'}</b>
        </span>
      ))}
    </div>
  );
}

export function MusterTables({
  players,
  game,
  inspect,
}: {
  players: PlayerMeasurement[];
  game: GameStatistics;
  inspect: (e: MouseEvent<HTMLButtonElement>, player: PlayerMeasurement, metric: BattleMetricDefinition) => void;
}) {
  const metrics = [...battleMetricsFor('Economy', game), ...battleMetricsFor('Map Presence', game)];
  const rows = ['villagerRequests', 'farmsPlaced', 'expansions'].map((id) => metrics.find((m) => m.id === id)!);
  return (
    <section aria-label="Overview statistics" className="bl-register">
      <h3>Retainer records</h3>
      <p>
        Top three named military queues in the retained detail. Requests do not confirm training. Expansion zones
        include remote economic or territorial placements.
      </p>
      <div>
        {players.map((p) => {
          const units = topQueues(p);
          return (
            <table key={p.playerId} className="battle-ledger-table bl-record" style={bannerStyle(p)}>
              <caption>
                {p.team != null && players.length > 2 ? 'Team ' + p.team + ' · ' : ''}
                {p.name}
              </caption>
              <tbody>
                <tr>
                  <th colSpan={2}>Most queued</th>
                </tr>
                {units.length ? (
                  units.map((unit, i) => (
                    <tr key={i}>
                      <th scope="row">{unit.name}</th>
                      <td>{unit.count}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <th scope="row">Unit detail</th>
                    <td>—</td>
                  </tr>
                )}
                {rows.map((m) => (
                  <tr key={m.id}>
                    <th scope="row">{totals[m.id as keyof typeof totals]}</th>
                    <td>
                      <button
                        className="sx-value-button"
                        onClick={(e) => inspect(e, p, m)}
                        aria-label={p.name + ', ' + m.label + '. View evidence.'}
                      >
                        {battleMeasurement(game, p, m).display}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>
    </section>
  );
}

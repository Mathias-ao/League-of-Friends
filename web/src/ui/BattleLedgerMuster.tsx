import { Bird, Castle, TreePine, Mountain, Sun, Moon, Flame, Anchor } from 'lucide-react';
import { RecordIcon } from './BattleLedgerArt';
import type { ReactNode, CSSProperties, MouseEvent } from 'react';
import { pigment } from '../domain/bannerColour';
import { battleGroups, topQueues, totals, totalHints, teamTrade } from '../domain/battleLedger';
import type { PlayerMeasurement, GameStatistics } from '../domain/statistics';
import { battleMeasurement, battleMetricsFor, type BattleMetricDefinition } from '../domain/battleStatistics';
import { Laurels } from './VerdictArt';

export function bannerStyle(p: PlayerMeasurement) {
  const [deep, tone] = pigment(p.playerId);
  return { '--deep': deep, '--tone': tone } as CSSProperties;
}

// Presentation names only. Team identity remains the recorded numeric key.
const orders = [
  { name: 'Order of the Falcon', deep: '#214862', Icon: Bird },
  { name: 'Order of the Keep', deep: '#802926', Icon: Castle },
  { name: 'Order of the Pine', deep: '#225440', Icon: TreePine },
  { name: 'Order of the Peak', deep: '#573668', Icon: Mountain },
  { name: 'Order of the Sun', deep: '#885222', Icon: Sun },
  { name: 'Order of the Moon', deep: '#44466b', Icon: Moon },
  { name: 'Order of the Flame', deep: '#823c2a', Icon: Flame },
  { name: 'Order of the Tide', deep: '#21575c', Icon: Anchor },
];
export function orderFor(team: number) {
  return orders[(((team - 1) % orders.length) + orders.length) % orders.length];
}
export function battlefield(players: PlayerMeasurement[], teams = false) {
  const colours = teams
    ? [...new Set(players.map((p) => (p.team == null ? '#342521' : orderFor(p.team).deep)))]
    : players.length <= 2
      ? players.map((p) => pigment(p.playerId)[0])
      : [];
  const stops = colours.map((c, i) => c + 'b8 ' + (i * 100) / Math.max(1, colours.length - 1) + '%');
  const single = (colours[0] ?? '#2c1816') + 'aa';
  return {
    '--field':
      stops.length > 1
        ? 'linear-gradient(90deg,' + stops.join(',') + ')'
        : 'linear-gradient(' + single + ',' + single + ')',
  } as CSSProperties;
}
export function resultFor(p: PlayerMeasurement, wins?: string[] | null) {
  return wins?.length ? (wins.includes(p.playerId) ? 'Victory' : 'Defeat') : '';
}
export function Shield({ p, wins, broken }: { broken?: boolean; p: PlayerMeasurement; wins?: string[] | null }) {
  return (
    <Device result={broken ? 'Defeat' : resultFor(p, wins)} style={bannerStyle(p)}>
      {/^Player [1-8]$/.test(p.name) ? p.name.at(-1) : p.name[0]}
    </Device>
  );
}
export function Device({ result, style, children }: { result: string; style: CSSProperties; children: ReactNode }) {
  return (
    <div className="bl-device" style={style} data-outcome={result} aria-hidden="true">
      <div className="bl-shield">{children}</div>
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

function Standard({ team, result }: { team: number; result: string }) {
  const { name, deep, Icon } = orderFor(team);
  return (
    <header className="bl-standard">
      <Device result={result} style={{ '--deep': deep } as CSSProperties}>
        <Icon size="59%" />
      </Device>
      <h4>{name}</h4>
      {result && <em data-outcome={result}>{result}</em>}
    </header>
  );
}
export function Field({
  players,
  teams,
  fallen,
  wins,
  openPlayer,
}: {
  teams: boolean;
  fallen: Set<string>;
  players: PlayerMeasurement[];
  wins?: string[] | null;
  openPlayer: (id: string) => void;
}) {
  const groups = battleGroups(players, teams);
  return (
    <section
      className={'bl-muster ' + (teams ? '' : 'individuals')}
      aria-label="The Opposing Forces"
      style={battlefield(players, teams)}
    >
      {groups.map(({ team, members }) => (
        <div
          key={members[0].playerId}
          style={teams && team != null ? ({ '--order': orderFor(team).deep + 'aa' } as CSSProperties) : undefined}
        >
          {teams && team != null && (
            <Standard
              team={team}
              result={!wins?.length ? '' : members.some((p) => wins.includes(p.playerId)) ? 'Victory' : 'Defeat'}
            />
          )}
          <div className="bl-company">
            {members.map((p) => (
              <button key={p.playerId} onClick={() => openPlayer(p.playerId)} style={bannerStyle(p)}>
                <Shield p={p} broken={teams && fallen.has(p.playerId)} wins={teams ? null : wins} />
                <b>{p.name}</b>
                <small>{p.civilization || '—'}</small>
                <span>{p.opening || '—'}</span>

                {teams ? fallen.has(p.playerId) && <em>Eliminated</em> : <em>{resultFor(p, wins)}</em>}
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
  teams,
  game,
  inspect,
}: {
  teams: boolean;
  players: PlayerMeasurement[];
  game: GameStatistics;
  inspect: (e: MouseEvent<HTMLButtonElement>, player: PlayerMeasurement, metric: BattleMetricDefinition) => void;
}) {
  const metrics = [...battleMetricsFor('Economy', game), ...battleMetricsFor('Map Presence', game)];
  const rows = ['villagerRequests', 'farmsPlaced', 'expansions'].map((id) => metrics.find((m) => m.id === id)!);
  return (
    <section aria-label="Overview statistics" className="bl-register">
      <div>
        {players.map((p) => {
          const units = topQueues(p);
          return (
            <table key={p.playerId} className="battle-ledger-table bl-record" style={bannerStyle(p)}>
              <caption>
                {teams && p.team != null ? orderFor(p.team).name + ' · ' : ''}
                {p.name}
              </caption>

              <thead>
                <tr>
                  <th scope="col" title="Military units queued · top three named queues in retained detail">
                    Units · {p.values.unitRequests ?? '—'}
                  </th>
                  <th scope="col">Eco totals</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m, i) => {
                  const unit = units[i],
                    id = m.id as keyof typeof totals;
                  const display = battleMeasurement(game, p, m).display;
                  return (
                    <tr key={id}>
                      <td title="Military queue requests · retained detail only">
                        {unit ? (
                          <div className="bl-entry">
                            <RecordIcon name={unit.name} />
                            <span>{unit.name}</span>
                            <b>{unit.count}</b>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <button
                          className="sx-value-button bl-entry"
                          title={totalHints[id]}
                          onClick={(e) => inspect(e, p, m)}
                          aria-label={p.name + ', ' + m.label + ', ' + display + '. View evidence.'}
                        >
                          <RecordIcon name={id} />
                          <span>{totals[id]}</span>
                          <b>{display}</b>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          );
        })}
      </div>
    </section>
  );
}

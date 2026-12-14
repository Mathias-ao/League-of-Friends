import { battleMetricsFor } from '../domain/battleStatistics';
import { orderFor, TradeLine, bannerStyle } from './BattleLedgerMuster';
import { leaders, totalHints, numerals, battleGroups, totals, type Total } from '../domain/battleLedger';
import { memo, useState, useRef, useEffect, useMemo } from 'react';
import { AgeShield, Best, Miniature } from './BattleLedgerArt';
import { formatTime as clock, type GameStatistics, type PlayerMeasurement } from '../domain/statistics';
import { progression, cluster, milestones, type Mark } from '../domain/battleLedger';

const span = (m: Mark) => clock(m.start) + (m.end > m.start ? ' – ' + clock(m.end) : '');
export function BattleLedgerCourse({
  game,
  players,
  grouped,
  ffa,
  diplomacy,
  visible,
  declarations,
}: {
  game: GameStatistics;
  players: PlayerMeasurement[];
  grouped: boolean;
  ffa: boolean;
  diplomacy: boolean;
  visible: boolean;
  declarations?: import('../domain/ledgerDiplomacy').Declarations;
}) {
  const duration = game.durationMs;
  const ids = JSON.stringify(players.map((p) => p.playerId));

  const crowns = useMemo(
    () =>
      new Map(
        battleMetricsFor('Opening', game)
          .filter((m) => ['feudal', 'castle', 'imperial'].includes(m.id))
          .map((m) => [m.id, leaders(game, m)]),
      ),
    [game],
  );
  const [cardTop, place] = useState(0);
  function reveal(group: Mark[], el: HTMLElement) {
    place(el.getBoundingClientRect().bottom - (frame.current?.getBoundingClientRect().top ?? 0) + 4);
    show(group);
  }
  const [zoom, setZoom] = useState(1),
    [time, setTime] = useState(0),
    [hover, setHover] = useState<number>();
  const [start, setStart] = useState(0);
  const [selected, select] = useState<Mark>(),
    [card, show] = useState<Mark[]>();

  const frame = useRef<HTMLDivElement>(null),
    [width, resize] = useState(700);
  useEffect(() => {
    if (!frame.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [visible]);
  const tracks = useMemo(() => players.map((p) => ({ p, marks: milestones(game, p) })), [game, ids]);
  useEffect(() => {
    show(undefined);
    select(undefined);
  }, [ids]);
  const lanes = useMemo(
    () =>
      battleGroups(players, grouped).map(({ team, members }) => {
        const relevant = tracks
          .filter((t) => members.includes(t.p))
          .flatMap((t) => t.marks.filter((m) => !(grouped || ffa) || m.lane === 'Warfare'));
        if (diplomacy && declarations)
          for (const p of members) relevant.push(...(declarations.get(p.playerId) ?? []));
        const marks = [...new Map(relevant.map((m) => [JSON.stringify(m), m] as const)).values()].sort(
          (a, b) => a.start - b.start,
        );
        return { team, members, marks };
      }),
    [grouped, ffa, tracks, diplomacy, declarations],
  );
  const all = useMemo(
    () =>
      [...new Map(lanes.flatMap((t) => t.marks.map((m) => [JSON.stringify(m), m] as const))).values()].sort(
        (a, b) => a.start - b.start,
      ),
    [lanes],
  );
  const active = useMemo(
    () => selected && all.find((m) => JSON.stringify(m) === JSON.stringify(selected)),
    [all, selected],
  );
  if (!visible) return null;
  if (!Number.isFinite(duration) || duration <= 0) return <p>Game clock unavailable.</p>;
  const windowMs = duration / zoom,
    end = start + windowMs,
    cursor = hover ?? time;
  const x = (t: number) => ((t - start) / windowMs) * 100;
  const pos = (t: number) => x(t) + '%';
  const ticks = width < 480 ? 3 : 6;
  function focus(t: number, z = zoom) {
    setTime(t);
    setHover(undefined);
    setZoom(z);
    setStart(Math.max(0, Math.min(duration - duration / z, t - duration / z / 2)));
  }
  function choose(m: Mark) {
    select(m);
    show(undefined);
    setTime(m.start);
    setHover(undefined);
    if (m.start < start || m.start > end) focus(m.start);
  }
  const pointer = (clientX: number) => {
    const rect = frame.current!.getBoundingClientRect();
    return Math.round(start + windowMs * Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)));
  };
  const axis = (
    <div className="bl-axis">
      {Array.from({ length: ticks + 1 }, (_, i) => (
        <span key={i} style={{ left: (i / ticks) * 100 + '%' }}>
          {clock(start + (windowMs * i) / ticks)}
        </span>
      ))}
    </div>
  );
  return (
    <section className="bl-course sx-timeline" aria-label="Battle timeline">
      <div className="bl-tools">
        <h3>The Course of Battle</h3>
        <div>
          <button disabled={zoom === 1} aria-label="Zoom out" onClick={() => focus(time, zoom / 2)}>
            −
          </button>
          <button title="Show full battle" aria-label="Show full battle" onClick={() => focus(time, 1)}>
            {zoom}×
          </button>
          <button disabled={zoom >= 32} aria-label="Zoom in" onClick={() => focus(time, zoom * 2)}>
            +
          </button>
        </div>
      </div>
      <div
        className="bl-frame"
        ref={frame}
        style={{ backgroundSize: 100 / ticks + '% 100%' }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') setHover(pointer(e.clientX));
        }}
        onPointerLeave={() => {
          setHover(undefined);
          show(undefined);
        }}
        onClick={(e) => {
          if (!(e.target as Element).closest('button,select,label')) {
            setTime(pointer(e.clientX));
            select(undefined);
            show(undefined);
          }
        }}
      >
        {axis}
        {lanes.map(({ team, members, marks }) => (
          <div
            className={'bl-track ' + (grouped || ffa ? 'bl-stacked' : '')}
            key={members[0].playerId}
            style={bannerStyle(members[0])}
          >
            {grouped && <div className="bl-team-name">{team == null ? 'Unassigned' : orderFor(team).name}</div>}
            {members.map((p) => (
              <div key={p.playerId} className="bl-age-player" style={bannerStyle(p)}>
                <strong title={p.name}>{p.name}</strong>
                <div className="bl-ages">
                  {progression(p, duration).map((age) => {
                    const fastest = crowns.get(age.name.toLowerCase())?.has(p.playerId);
                    const label =
                      numerals[age.name] +
                      ' · ' +
                      age.name +
                      ' · ≈ ' +
                      clock(age.start) +
                      (fastest ? ' · Fastest recorded' : '') +
                      (age.uncertain ? ' · next age unavailable' : '');
                    const w = x(Math.min(end, age.end)) - x(Math.max(start, age.start));
                    return (
                      w > 0 && (
                        <button
                          key={age.name}
                          className={age.uncertain ? 'bl-unknown' : ''}
                          title={label}
                          aria-label={label}
                          onClick={(e) => {
                            focus(age.start);
                            select(undefined);
                            reveal(
                              [
                                {
                                  start: age.start,
                                  end: age.start,
                                  title: age.name + ' Age',
                                  detail:
                                    p.name +
                                    ' · ' +
                                    (age.start ? 'Estimated advancement' : 'Inferred starting age') +
                                    (age.uncertain ? ' · Next advancement unknown' : ''),
                                  kind: 'age',
                                  lane: 'Economy',
                                },
                              ],
                              e.currentTarget,
                            );
                          }}
                          onMouseLeave={() => show(undefined)}
                          onBlur={() => show(undefined)}
                          style={{ left: pos(Math.max(start, age.start)), width: w + '%' }}
                        >
                          {fastest && <Best />}
                          <AgeShield age={age.name} />
                          {w * width > 17200 ? age.name : ''}
                          {w * width > 12000 && age.start > 0 ? ' ≈ ' + clock(age.start) : ''}
                          {age.uncertain ? ' ?' : ''}
                        </button>
                      )
                    );
                  })}
                  {!progression(p, duration).length && 'Age progression unavailable'}
                </div>
              </div>
            ))}
            {(grouped || ffa
              ? diplomacy && declarations
                ? ['Warfare', 'Diplomacy']
                : ['Warfare']
              : ['Economy', 'Military', 'Warfare']
            ).map((lane) => {
              const row = marks.filter((m) => m.lane === lane && m.start <= end && m.end >= start);
              return (
                <div key={lane} className="bl-row">
                  <small>{lane}</small>
                  {!row.length && <span className="bl-empty-lane">—</span>}
                  {row.map(
                    (m, j) =>
                      m.end > m.start && (
                        <i
                          key={j}
                          className={m.kind}
                          style={{
                            left: pos(Math.max(start, m.start)),
                            width: x(Math.min(end, m.end)) - x(Math.max(start, m.start)) + '%',
                          }}
                        />
                      ),
                  )}
                  {cluster(row, (windowMs * 42) / width, start).map((group, j) => {
                    const m = group[0];
                    const idx = active ? group.findIndex((a) => JSON.stringify(a) === JSON.stringify(active)) : -1;
                    return (
                      <button
                        key={j}
                        className={'bl-mark ' + m.kind + (idx >= 0 ? ' chosen' : '')}
                        style={{ left: pos(Math.max(start, m.start)) }}
                        aria-label={group.map((a) => span(a) + ' ' + a.title + ' ' + a.detail).join(', ')}
                        onMouseEnter={(e) => reveal(group, e.currentTarget)}
                        onMouseLeave={() => show(undefined)}
                        onFocus={(e) => reveal(group, e.currentTarget)}
                        onBlur={() => show(undefined)}
                        onClick={(e) => {
                          const next = group[(idx + 1) % group.length];
                          choose(next);
                          reveal([next], e.currentTarget);
                        }}
                      >
                        {m.lane === 'Diplomacy' ? (
                          <span className="bl-order">
                            {m.kind === 'ALLY' ? 'A' : m.kind === 'ENEMY' ? 'E' : m.kind === 'NEUTRAL' ? 'N' : '?'}
                          </span>
                        ) : (
                          <Miniature kind={m.kind} />
                        )}
                        {group.length > 1 && <sup>{group.length}</sup>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {grouped && team != null && <TradeLine members={members} />}
            {diplomacy && !declarations && (
              <div className="bl-trade">
                <small>Diplomacy</small>
                <span>—</span>
              </div>
            )}
          </div>
        ))}
        {active && active.end > active.start && active.end >= start && active.start <= end && (
          <div
            className="bl-interval"
            style={{
              left: pos(Math.max(start, active.start)),
              width: Math.max(0, x(Math.min(end, active.end)) - x(Math.max(start, active.start))) + '%',
            }}
          />
        )}
        {cursor >= start && cursor <= end && (
          <div className="bl-cursor" style={{ left: pos(cursor) }}>
            <time
              style={{
                transform: x(cursor) < 10 ? 'none' : x(cursor) > 90 ? 'translateX(-100%)' : 'translateX(-50%)',
              }}
            >
              {clock(cursor)}
            </time>
          </div>
        )}
        {card && (
          <div
            role="tooltip"
            className="bl-card"
            style={{ top: cardTop, left: 'clamp(0px,' + pos(card[0].start) + ' - 105px,100% - min(220px,100%))' }}
          >
            {card.slice(0, 3).map((m, i) => (
              <div key={i}>
                <b>
                  {span(m)} · {m.title}
                </b>
                <br />
                {m.detail}
              </div>
            ))}
            {card.length > 1 && 'Select repeatedly to cycle through ' + card.length}
          </div>
        )}
      </div>

      {game.evidenceTruncated && <p>First 600 episodes only</p>}
      <div className="bl-key">
        {diplomacy && declarations && <span>A · Ally　E · Enemy　N · Neutral</span>}
        {Object.entries({
          ...(!grouped && !ffa ? { tech: 'Research', tc: 'Placement', unit: 'Queue' } : {}),
          raid: 'Raid',
          skirmish: 'Skirmish',
          greatBattle: 'Great Battle',
          assist: 'Allied action',
        }).map(([kind, label]) =>
          kind === 'assist' && !all.some((m) => m.kind === 'assist' || m.kind === 'cooperation') ? null : (
            <span key={kind}>
              <Miniature kind={kind} />
              {label}
            </span>
          ),
        )}
        <span>≈ Estimated age · ? Next age unknown</span>
      </div>
      {active && (
        <div className="bl-picked" aria-live="polite">
          <b>
            {span(active)} · {active.title}
          </b>{' '}
          {active.detail}{' '}
          {active.end > active.start && (
            <button
              onClick={() =>
                focus(
                  (active.start + active.end) / 2,
                  Math.max(
                    1,
                    Math.min(32, 2 ** Math.floor(Math.log2(duration / (active.end - active.start) / 1.4))),
                  ),
                )
              }
            >
              Focus interval
            </button>
          )}
        </div>
      )}

      <GameTotals players={players} />
    </section>
  );
}

const GameTotals = memo(function GameTotals({ players }: { players: PlayerMeasurement[] }) {
  return (
    <section className="bl-totals" aria-label="Game totals">
      <h4>Game totals</h4>
      <div className="bl-panels">
        {(Object.keys(totals) as Total[]).map((id) => {
          const rows = players.map((p) => {
            const v = p.values[id];
            return { p, value: v != null && Number.isFinite(v) && v >= 0 ? v : null };
          });
          const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
          return (
            <figure key={id} title={totalHints[id]}>
              <figcaption>{totals[id]}</figcaption>
              <div className="bl-columns">
                {rows.map(({ p, value }) => (
                  <div
                    key={p.playerId}
                    style={bannerStyle(p)}
                    title={p.name + ' · ' + totals[id] + ' · ' + (value ?? '—')}
                  >
                    <div>
                      <b>{value ?? '—'}</b>
                      <i style={{ height: (100 * (value ?? 0)) / max + '%' }} />
                    </div>
                    <span>{p.name}</span>
                  </div>
                ))}
              </div>
            </figure>
          );
        })}
      </div>
      <small>Villagers and Military count queue requests</small>
    </section>
  );
});

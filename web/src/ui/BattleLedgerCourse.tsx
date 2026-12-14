import { TradeLine, bannerStyle } from './BattleLedgerMuster';
import { numerals, battleGroups, totals, type Total } from '../domain/battleLedger';
import { useState, useRef, useEffect, useMemo } from 'react';
import { Miniature } from './BattleLedgerArt';
import { formatTime as clock, type GameStatistics, type PlayerMeasurement } from '../domain/statistics';
import {
  initialTime,
  preferredPlot,
  plots,
  progression,
  series,
  cluster,
  milestones,
  type Mark,
  type Plot,
} from '../domain/battleLedger';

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
  const suggested = useMemo(() => preferredPlot(game, players), [game, ids]);
  const [cardTop, place] = useState(0);
  function reveal(group: Mark[], el: HTMLElement) {
    place(el.getBoundingClientRect().bottom - (frame.current?.getBoundingClientRect().top ?? 0) + 4);
    show(group);
  }
  const [zoom, setZoom] = useState(1),
    [time, setTime] = useState(() => initialTime(game, players, suggested)),
    [hover, setHover] = useState<number>();
  const [start, setStart] = useState(0);
  const [selected, select] = useState<Mark>(),
    [card, show] = useState<Mark[]>();
  const [pickedPlot, change] = useState<Plot | Total>();
  const choice = pickedPlot ?? suggested;
  const whole = choice in totals;
  const plot = whole ? suggested : (choice as Plot);
  const frame = useRef<HTMLDivElement>(null),
    [width, resize] = useState(700);
  useEffect(() => {
    if (!frame.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [visible]);
  const tracks = useMemo(
    () => players.map((p) => ({ p, marks: milestones(game, p), points: series(game, p, plot) })),
    [game, ids, plot],
  );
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
  const values = tracks.flatMap((t) => t.points.map((p) => p.v));
  const floor = Math.min(0, ...values),
    scale = Math.max(1, ...values);
  const y = (v: number) => 100 - (100 * (v - floor)) / (scale - floor);
  const step = plot === 'activity' || plot === 'raids';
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
        className={'bl-frame' + (whole || players.length > 2 ? ' bl-with-bars' : '')}
        ref={frame}
        style={{ backgroundSize: 100 / ticks + '% 100%' }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse')
            setHover((e.target as Element).closest('.bl-graphhead') ? undefined : pointer(e.clientX));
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
            {grouped && <div className="bl-team-name">{team == null ? 'Unassigned' : 'Team ' + team}</div>}
            {members.map((p) => (
              <div key={p.playerId} className="bl-age-player" style={bannerStyle(p)}>
                <strong title={p.name}>{p.name}</strong>
                <div className="bl-ages">
                  {progression(p, duration).map((age) => {
                    const label =
                      numerals[age.name] +
                      ' · ' +
                      age.name +
                      ' · ≈ ' +
                      clock(age.start) +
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
                          <span className="bl-roman">{numerals[age.name]}</span>
                          {w * width > 14200 ? age.name : ''}
                          {w * width > 8700 && age.start > 0 ? ' ≈ ' + clock(age.start) : ''}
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
        <div className="bl-graphhead">
          <span className="bl-graph-title">Compare</span>
          <select
            aria-label="Compare measurement"
            value={choice}
            onChange={(e) => {
              change(e.target.value as Plot | Total);
              setHover(undefined);
            }}
          >
            {Object.entries(plots).map(([id, [label]]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
            <optgroup label="Game totals">
              {Object.entries(totals).map(([id, label]) => (
                <option key={id} value={id}>
                  {label} · full Game
                </option>
              ))}
            </optgroup>
          </select>
          {!whole &&
            players.length <= 2 &&
            tracks.map(({ p, points }, i) => {
              const point = step
                ? points.filter((q) => q.t <= cursor).at(-1)
                : points
                    .filter((q) => Math.abs(q.t - cursor) < windowMs * Math.max(0.015, 10 / width))
                    .sort((a, b) => Math.abs(a.t - cursor) - Math.abs(b.t - cursor))[0];
              return (
                <span key={p.playerId} className={'bl-p' + i} style={bannerStyle(p)}>
                  {p.name}{' '}
                  <b>
                    {point && (!step || cursor <= points.at(-1)!.t)
                      ? point.v + (step ? '' : ' @ ' + clock(point.t))
                      : '—'}
                  </b>
                </span>
              );
            })}
        </div>
        {whole || players.length > 2 ? (
          <RosterBars tracks={tracks} mode={choice} cursor={cursor} windowMs={windowMs} width={width} />
        ) : (
          <>
            <div className="bl-chart">
              <small>{scale}</small>
              <small style={{ top: 'auto', bottom: 0 }}>{floor}</small>
              {tracks.every((t) => !t.points.length) && <span>Measurement unavailable</span>}
              {!step &&
                values.length > 0 &&
                tracks.every((t) => !t.points.some((q) => q.t >= start && q.t <= end)) && (
                  <span>No checkpoints in view</span>
                )}
              {tracks.map(({ points, p }, i) => (
                <svg
                  key={p.playerId}
                  className={'bl-p' + i}
                  style={bannerStyle(p)}
                  viewBox="0 0 1000 100"
                  preserveAspectRatio="none"
                  aria-label={
                    p.name +
                    ' ' +
                    plots[plot][0] +
                    (!step ? ' ' + points.map((q) => clock(q.t) + ' · ' + q.v).join(', ') : '')
                  }
                >
                  {step && points.length > 0 && (
                    <path
                      d={
                        'M' +
                        x(0) * 10 +
                        ' 100' +
                        points.map((q) => ' H' + x(q.t) * 10 + ' V' + (100 - (100 * q.v) / scale)).join('')
                      }
                      strokeDasharray={i ? '6 4' : undefined}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  {!step &&
                    points
                      .filter((q) => q.t >= start && q.t <= end)
                      .map((q) => (
                        <rect
                          key={q.t}
                          onClick={(event) => {
                            event.stopPropagation();
                            setHover(undefined);
                            setTime(q.t);
                            select(undefined);
                          }}
                          x={Math.min(963, Math.max(0, x(q.t) * 10 - 18.5)) + (i ? 19 : 0)}
                          y={Math.min(y(0), y(q.v), 99)}
                          width="18"
                          height={Math.max(1, Math.abs(y(q.v) - y(0)))}
                          fill="currentColor"
                        >
                          <title>
                            {clock(q.t)} · {q.v}
                          </title>
                        </rect>
                      ))}
                </svg>
              ))}
            </div>
            {axis}
          </>
        )}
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
      <div className="bl-scrub" title="Seek across the full Game">
        <output>{clock(cursor)}</output>
        <input
          aria-label="Game time"
          type="range"
          min={0}
          max={duration}
          step="1"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              focus(Math.max(0, Math.min(duration, time + (e.key === 'ArrowRight' ? 1000 : -1000))));
              select(undefined);
            }
          }}
          aria-valuetext={clock(time)}
          value={time}
          onChange={(e) => {
            focus(+e.target.value);
            select(undefined);
          }}
        />
      </div>
      <p>
        {whole ? 'Full Game totals · independent of the selected time' : plots[plot][1]}{' '}
        {game.evidenceTruncated && ' · First 600 episodes only'}
      </p>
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
      <select
        aria-label="Inspect milestone"
        value={active ? all.indexOf(active) : ''}
        onChange={(e) => (e.target.value === '' ? select(undefined) : choose(all[+e.target.value]))}
      >
        <option value="">Inspect a milestone…</option>
        {all.map((m, i) => (
          <option value={i} key={i}>
            {span(m)} · {m.title} · {m.detail}
          </option>
        ))}
      </select>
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
    </section>
  );
}
function RosterBars({
  tracks,
  mode,
  cursor,
  windowMs,
  width,
}: {
  tracks: { p: PlayerMeasurement; points: { t: number; v: number }[] }[];
  mode: Total | Plot;
  cursor: number;
  windowMs: number;
  width: number;
}) {
  const rows = tracks.map(({ p, points }) => {
    const point =
      mode === 'villagers'
        ? points.find((q) => Math.abs(q.t - cursor) < windowMs * Math.max(0.015, 10 / width))
        : cursor <= (points.at(-1)?.t ?? -1)
          ? points.filter((q) => q.t <= cursor).at(-1)
          : undefined;
    const raw = mode in totals ? p.values[mode] : point?.v;
    return {
      p,
      value: raw != null && Number.isFinite(raw) ? raw : null,
      stamp: mode === 'villagers' && point ? ' @ ' + clock(point.t) : '',
    };
  });
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <div className="bl-bars" onPointerMove={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <b>{mode in totals ? 'Full Game' : clock(cursor)}</b>
      {rows.map(({ p, value, stamp }) => (
        <div key={p.playerId} style={bannerStyle(p)}>
          <span>{p.name}</span>
          <div>
            <i style={{ width: Math.max(0, ((value ?? 0) / max) * 100) + '%' }} />
          </div>
          <b>
            {value ?? '—'}
            {stamp}
          </b>
        </div>
      ))}
    </div>
  );
}

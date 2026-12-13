import { useState, useRef, useEffect, useMemo } from 'react';
import { Axe, Church, Pickaxe, Castle, Swords, Flame, Shield, Scroll, Handshake, Wheat } from 'lucide-react';
import { formatTime as clock, type GameStatistics, type PlayerMeasurement } from '../domain/statistics';
import { plots, progression, series, cluster, milestones, type Mark, type Plot } from '../domain/battleLedger';

const icons: Record<string, typeof Axe> = {
  wood: Axe,
  mine: Pickaxe,
  tc: Church,
  castle: Castle,
  unit: Shield,
  raid: Flame,
  assist: Handshake,
  cooperation: Handshake,
  tech: Scroll,
};
const span = (m: Mark) => clock(m.start) + (m.end > m.start ? ' – ' + clock(m.end) : '');
export function BattleLedgerCourse({ game, players }: { game: GameStatistics; players: PlayerMeasurement[] }) {
  const duration = game.durationMs;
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
  const [plot, change] = useState<Plot>(
    game.episodes.some((e) => e.kind === 'raid')
      ? 'raids'
      : game.episodes.some((e) => ['greatBattle', 'skirmish'].includes(e.kind))
        ? 'activity'
        : 'army',
  );
  const frame = useRef<HTMLDivElement>(null),
    [width, resize] = useState(700);
  useEffect(() => {
    if (!frame.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const ids = JSON.stringify(players.map((p) => p.playerId));
  const tracks = useMemo(
    () => players.map((p) => ({ p, marks: milestones(game, p), points: series(game, p, plot) })),
    [game, ids, plot],
  );
  useEffect(() => {
    show(undefined);
    select(undefined);
  }, [ids]);
  const all = useMemo(
    () =>
      [...new Map(tracks.flatMap((t) => t.marks.map((m) => [JSON.stringify(m), m] as const))).values()].sort(
        (a, b) => a.start - b.start,
      ),
    [tracks],
  );
  const active = useMemo(
    () => selected && all.find((m) => JSON.stringify(m) === JSON.stringify(selected)),
    [all, selected],
  );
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
          <button onClick={() => focus(time, 1)}>{zoom}×</button>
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
        {tracks.map(({ p, marks }, i) => (
          <div className={'bl-track bl-p' + i} key={p.playerId}>
            <strong>{p.name}</strong>
            <div className="bl-ages">
              {progression(p, duration).map((age) => {
                const label =
                  age.name + ' · ≈ ' + clock(age.start) + (age.uncertain ? ' · next age unavailable' : '');
                const w = x(Math.min(end, age.end)) - x(Math.max(start, age.start));
                return (
                  w > 0 && (
                    <button
                      key={age.name}
                      className={age.uncertain ? 'bl-unknown' : ''}
                      title={label}
                      aria-label={label}
                      onClick={() => focus(age.start)}
                      style={{ left: pos(Math.max(start, age.start)), width: w + '%' }}
                    >
                      {w * width > 5200 ? age.name : age.name[0]}
                      {w * width > 11800 && age.start > 0 ? ' ≈ ' + clock(age.start) : ''}
                      {age.uncertain ? ' ?' : ''}
                    </button>
                  )
                );
              })}
              {!progression(p, duration).length && 'Age progression unavailable'}
            </div>
            {(['Economy', 'Military', 'Warfare'] as const).map((lane) => {
              const row = marks.filter((m) => m.lane === lane && m.start <= end && m.end >= start);
              return (
                <div key={lane} className="bl-row">
                  <small>{lane}</small>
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
                  {cluster(row, (windowMs * 29) / width).map((group, j) => {
                    const m = group[0],
                      Icon = icons[m.kind] ?? Swords;
                    const idx = active ? group.findIndex((a) => JSON.stringify(a) === JSON.stringify(active)) : -1;
                    return (
                      <button
                        key={j}
                        className={'bl-mark ' + m.kind + (idx >= 0 ? ' chosen' : '')}
                        style={{ left: 'clamp(10px,' + pos(m.start) + ',100% - 10px)' }}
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
                        <Icon size={14} />
                        {group.length > 1 && <sup>{group.length}</sup>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        ))}
        <div className="bl-graphhead">
          <select aria-label="Compare measurement" value={plot} onChange={(e) => change(e.target.value as Plot)}>
            {Object.entries(plots).map(([id, [label]]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          {tracks.map(({ p, points }, i) => {
            const point = step
              ? points.filter((q) => q.t <= cursor).at(-1)
              : points
                  .filter((q) => Math.abs(q.t - cursor) < windowMs * Math.max(0.015, 10 / width))
                  .sort((a, b) => Math.abs(a.t - cursor) - Math.abs(b.t - cursor))[0];
            return (
              <span key={p.playerId} className={'bl-p' + i}>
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
              viewBox="0 0 1000 100"
              preserveAspectRatio="none"
              aria-label={p.name + ' ' + plots[plot][0]}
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
                      x={x(q.t) * 10 + (i ? 1 : -14)}
                      y={Math.min(y(0), y(q.v), 99)}
                      width="13"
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
        {active && active.end > active.start && active.end >= start && active.start <= end && (
          <div
            className="bl-interval"
            style={{
              left: pos(Math.max(start, active.start)),
              width: Math.max(0, x(Math.min(end, active.end)) - x(Math.max(start, active.start))) + '%',
            }}
          />
        )}
        {cursor >= start && cursor <= end && <div className="bl-cursor" style={{ left: pos(cursor) }} />}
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
      <div className="bl-scrub">
        <output>{clock(cursor)}</output>
        <input
          aria-label="Game time"
          type="range"
          min={0}
          max={duration}
          step={1000}
          aria-valuetext={clock(time)}
          value={time}
          onChange={(e) => {
            focus(+e.target.value);
            select(undefined);
          }}
        />
      </div>
      <p>
        {plots[plot][1]} · A dash means unavailable {game.evidenceTruncated && ' · First 600 episodes only'}
      </p>
      <div className="bl-key">
        <Wheat size={15} /> Research & placement requests <Shield size={14} /> Queue <Flame size={15} /> Raid{' '}
        <Swords size={15} /> Engagement · ≈ Estimated age · ? Next age unknown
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

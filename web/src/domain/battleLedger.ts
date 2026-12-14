import type { GameStatistics, PlayerMeasurement } from './statistics';
export type Mark = {
  evidenceId?: string;
  start: number;
  end: number;
  title: string;
  detail: string;
  lane: 'Economy' | 'Military' | 'Warfare' | 'Diplomacy';
  kind: string;
};
export const ages = ['Dark', 'Feudal', 'Castle', 'Imperial'];
export function progression(p: PlayerMeasurement, duration: number) {
  if (
    !ages.slice(1).some((a) => {
      const t = p.values[a.toLowerCase()];
      return t != null && t > 0 && t <= duration;
    })
  )
    return [];
  const times = ages.map((name, i) => (i ? p.values[name.toLowerCase()] : 0));
  return times.flatMap((start, i) => {
    if (start == null || !Number.isFinite(start) || start < 0 || start >= duration) return [];
    const end =
      times.slice(i + 1).find((t) => t != null && Number.isFinite(t) && t >= 0 && t <= duration) ?? duration;
    if (end <= start || times.slice(0, i).some((t) => t != null && t >= start)) return [];
    return [{ start, end, name: ages[i], uncertain: i < 3 && times[i + 1] !== end }];
  });
}
export function milestones(g: GameStatistics, p: PlayerMeasurement) {
  const marks: Mark[] = [];
  function add(
    start: number | null,
    title: string,
    lane: Mark['lane'],
    kind: string,
    detail: string,
    end = start,
    evidenceId?: string,
  ) {
    if (start == null || !Number.isFinite(start) || start < 0 || start > g.durationMs) return;
    marks.push({
      evidenceId,
      start,
      end: Math.min(g.durationMs, Math.max(start, end ?? start)),
      title,
      lane,
      kind,
      detail: lane === 'Warfare' ? detail : p.name + ' · ' + detail,
    });
  }
  const v = p.values;
  const first = (p as PlayerMeasurement & { seasonText?: Record<string, string> }).seasonText?.firstMilitaryUnit;
  add(v.firstMilitary, first || 'First military unit', 'Military', 'unit', 'First queue request');
  add(v.firstCastle, 'Castle', 'Military', 'castle', 'Placement request');
  add(v.secondTC, 'Additional Town Center', 'Economy', 'tc', 'Placement request');
  add(v.firstLumberCamp, 'Lumber Camp', 'Economy', 'wood', 'Placement request');
  add(v.firstMiningCamp, 'Mining Camp', 'Economy', 'mine', 'Placement request');
  add(v.loom, 'Loom', 'Economy', 'loom', 'Research request');
  add(v.horseCollar, 'Horse Collar', 'Economy', 'tech', 'Research request');
  for (const d of p.details ?? [])
    if (
      (d.category === 'Economy' || d.category === 'Military') &&
      d.value === 'Research request' &&
      !marks.some((m) => m.title === d.label && m.start === d.atMs)
    )
      add(d.atMs, d.label, d.category, 'tech', d.value);
  const names = (ids: string[]) =>
    ids.map((id) => g.players.find((q) => q.playerId === id)?.name ?? '—').join(' + ');
  for (const e of g.episodes)
    if (e.kind !== 'age' && (e.actors.includes(p.playerId) || e.targets.includes(p.playerId)))
      add(
        e.atMs,
        e.label,
        'Warfare',
        e.kind,
        'Inferred · ' + names(e.actors) + (e.targets.length ? ' → ' + names(e.targets) : ''),
        e.endMs,
        e.id,
      );
  return marks.sort((a, b) => a.start - b.start);
}
export const plots = {
  activity: ['Engagements', 'Cumulative inferred skirmishes and Great Battles in retained episodes'],
  raids: ['Raids', 'Cumulative inferred raids initiated in retained episodes'],
  villagers: ['Villager queues', 'Starting Villagers plus net requests at 10 and 20 minutes'],
} as const;
export type Plot = keyof typeof plots;
export type Point = { t: number; v: number };
export function series(g: GameStatistics, p: PlayerMeasurement, mode: Plot): Point[] {
  if (mode === 'villagers')
    return [10, 20].flatMap((min) => {
      const t = min * 60000,
        v = p.values[mode + min];
      return t <= g.durationMs && v != null && Number.isFinite(v) ? [{ t, v }] : [];
    });
  const events = g.episodes
    .filter(
      (e) =>
        (mode === 'raids' ? e.kind === 'raid' : ['skirmish', 'greatBattle'].includes(e.kind)) &&
        e.actors.includes(p.playerId) &&
        e.atMs >= 0 &&
        e.atMs <= g.durationMs,
    )
    .sort((a, b) => a.atMs - b.atMs);
  if (!events.length) return [];
  const end = g.evidenceTruncated
    ? Math.min(g.durationMs, Math.max(...g.episodes.map((e) => e.atMs)))
    : g.durationMs;
  return [{ t: 0, v: 0 }, ...events.map((e, i) => ({ t: e.atMs, v: i + 1 })), { t: end, v: events.length }];
}
// Keep a Great Battle at its own clock position, including when nearby marks
// need to share its button. Clip only the display anchor of spanning episodes.
export function cluster(marks: Mark[], gap: number, start = 0) {
  const groups: Mark[][] = [];
  const at = (m: Mark) => Math.max(start, m.start);
  for (const m of marks) {
    const last = groups.at(-1);
    if (!last || at(m) - at(last[0]) >= gap) {
      groups.push([m]);
      continue;
    }
    if (m.kind === 'greatBattle' && last[0].kind !== 'greatBattle') last.unshift(m);
    else last.push(m);
  }
  return groups;
}
// Prefer a comparison with two measured series. A duel often has identical
// participation in every engagement, in which case show Villager checkpoints first.
export function preferredPlot(game: GameStatistics, players: PlayerMeasurement[]): Plot {
  const options: Plot[] = ['activity', 'villagers', 'raids'];
  const available = options.map((mode) => ({ mode, rows: players.map((p) => series(game, p, mode)) }));
  if (players.length > 2) return available.find(({ rows }) => rows.some((r) => r.length))?.mode ?? 'activity';
  const both = available.filter(
    ({ rows }) => rows.length === 2 && rows[0].some((a) => rows[1].some((b) => a.t === b.t)),
  );
  return (
    (
      both.find(({ mode, rows }) =>
        mode === 'activity' || mode === 'raids'
          ? JSON.stringify(rows[0]) !== JSON.stringify(rows[1])
          : rows[0].some((a) => rows[1].some((b) => b.t === a.t && b.v !== a.v)),
      ) ??
      both[0] ??
      available.find(({ rows }) => rows.some((r) => r.length))
    )?.mode ?? 'activity'
  );
}
export function rosterGroups(roster: PlayerMeasurement[]) {
  const teams = [...new Set(roster.map((p) => p.team))];
  return teams.map((team) => ({ team, members: roster.filter((p) => p.team === team) }));
}
export function initialTime(game: GameStatistics, players: PlayerMeasurement[], mode: Plot) {
  if (mode === 'activity' || mode === 'raids') return game.durationMs;
  const [a = [], b = []] = players.map((p) => series(game, p, mode));
  return a.filter((q) => b.some((r) => q.t === r.t)).at(-1)?.t ?? a.at(-1)?.t ?? b.at(-1)?.t ?? game.durationMs;
}
export const numerals: Record<string, string> = { Dark: 'I', Feudal: 'II', Castle: 'III', Imperial: 'IV' };
export function battleGroups(players: PlayerMeasurement[], grouped: boolean) {
  if (!grouped) return players.map((p) => ({ team: p.team, members: [p] }));
  return rosterGroups(players).flatMap<{ team: number | null; members: PlayerMeasurement[] }>(
    ({ team, members }) => (team == null ? members.map((p) => ({ team, members: [p] })) : [{ team, members }]),
  );
}
export function topQueues(p: PlayerMeasurement) {
  // Only named unit rows survive in the bounded detail list. Family totals
  // cannot supply missing unit names, and the list may have been capped.
  return (p.details ?? [])
    .flatMap((d) => {
      const count = /^(\d+) queue requests$/.exec(d.value);
      if (
        !count ||
        d.category !== 'Military' ||
        d.atMs !== null ||
        !d.label.trim() ||
        /^Unit (?:unknown|\d+)$/i.test(d.label) ||
        Number(count[1]) <= 0
      )
        return [];
      return [{ name: d.label, count: Number(count[1]) }];
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 3);
}
export function teamTrade(members: PlayerMeasurement[], id: string) {
  const values = members.map((p) => p.values[id]);
  return values.length && values.every((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    ? values.reduce((sum, v) => sum + v, 0)
    : null;
}
export const totals = {
  villagerRequests: 'Villagers queued',
  farmsPlaced: 'Farm placements',
  expansions: 'Expansion zones',
  unitRequests: 'Military queues',
};
export type Total = keyof typeof totals;

import { EVENT_ECONOMY_CONTRACT, eventEconomyDigest, eventGoldSlotKey, eventMainBattleGoldSlotKey, eventEliminationGoldSlotKey, type EventGoldComponent,
  type ProposedEventGold } from './eventEconomy.js';

const GOLD_COMPONENTS = ['WARMUP_COMPLETION', 'WARMUP_VICTORY', 'IMPERIAL_PARTICIPATION',
  'STREAK_BREAK', 'MAIN_SERVICE', 'BYE', 'MAIN_VICTORY', 'MAIN_IMPERIAL_VICTORY', 'FFA_ELIMINATION', 'FFA_IMPERIAL',
  'MERCENARY_SERVICE', 'WARMUP_PLACEMENT', 'MAIN_PLACEMENT'] as const;
const ORDINARY_COMPONENTS: readonly EventGoldComponent[] = ['WARMUP_COMPLETION', 'WARMUP_VICTORY',
  'IMPERIAL_PARTICIPATION', 'STREAK_BREAK', 'WARMUP_PLACEMENT'];
const identifier = (value: string): boolean => typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const digest = (value: string): boolean => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export interface EventGoldRevision {
  readonly sourceRevision: number;
  readonly digest: string;
  readonly ledgerDigest: string;
}

/** Suggested append-only goldLedger fields. This module has no storage adapter. */
export interface EventGoldLedgerEntry {
  readonly transactionType: 'EVENT_ECONOMY_PROPOSAL';
  readonly component: EventGoldComponent;
  readonly amount: number;
  readonly eventId: string;
  readonly playerId: string;
  readonly matchId?: string | null;
  readonly fallenPlayerId?: string | null;
  readonly sourceVersion: number;
  readonly correction: boolean;
  readonly idempotencyKey: string;
  readonly proposalScopeId: string;
  readonly entitlementKey: string;
  readonly evidence: string | null;
}

function ordered<T>(items: Map<string, T>): [string, T][] {
  return [...items].sort(([left], [right]) => left === right ? 0 : left < right ? -1 : 1);
}

function address(key: string, eventId: string, playerId: string, component: EventGoldComponent,
  matchId?: string | null, fallenPlayerId?: string | null): string {
  if (!digest(key) || !identifier(eventId) || !identifier(playerId) || !GOLD_COMPONENTS.includes(component) ||
    (matchId != null && !identifier(matchId)) || (fallenPlayerId != null && !identifier(fallenPlayerId))) {
    throw new Error('Invalid Event Gold entitlement.');
  }
  const elimination = component === 'FFA_ELIMINATION' || component === 'FFA_IMPERIAL';
  if (elimination) {
    if (!matchId || !fallenPlayerId || playerId === fallenPlayerId ||
      key !== eventEliminationGoldSlotKey(eventId, matchId, fallenPlayerId, component)) throw new Error('Invalid Event Gold entitlement.');
  } else if (component === 'MAIN_VICTORY' || component === 'MAIN_IMPERIAL_VICTORY' || component === 'MAIN_PLACEMENT') {
    if (!matchId || key !== eventMainBattleGoldSlotKey(eventId, matchId, playerId, component)) {
      throw new Error('Invalid Event Gold entitlement.');
    }
  } else if (component !== 'STREAK_BREAK' && key !== eventGoldSlotKey(eventId, playerId, component)) {
    throw new Error('Invalid Event Gold entitlement.');
  }
  if ((fallenPlayerId && !elimination) ||
    (component === 'MERCENARY_SERVICE' && !matchId) ||
    (matchId && (component === 'MAIN_SERVICE' || component === 'BYE'))) throw new Error('Invalid Event Gold entitlement.');
  return JSON.stringify([key, eventId, playerId, component, matchId ?? null, fallenPlayerId ?? null]);
}

function committedLedgerDigest(scopeId: string, entries: readonly EventGoldLedgerEntry[]): string {
  const rows = new Map(entries.map(entry => [entry.idempotencyKey, [entry.transactionType, entry.component,
    entry.amount, entry.eventId, entry.playerId, entry.sourceVersion, entry.correction, entry.proposalScopeId,
    entry.entitlementKey, entry.evidence, entry.matchId ?? null, entry.fallenPlayerId ?? null]]));
  return eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, ordered(rows)]);
}

function checkedAdd(left: number, right: number): number {
  const total = left + right;
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || !Number.isSafeInteger(total)) {
    throw new Error('Event Gold amount exceeds safe integer precision.');
  }
  return total;
}

/** Preview a complete correction. Future integration must own one complete scope,
 * verify canonical evidence, and condition the revision, its ledger digest and
 * wallet writes on one transaction. Historical policies stay outside the scope. */
export function planEventGoldReconciliation(input: {
  scopeId: string;
  sourceRevision: number;
  previous: EventGoldRevision | null;
  committed: readonly EventGoldLedgerEntry[];
  desired: readonly ProposedEventGold[];
  legacyWarmupEntitlement: 'ABSENT' | 'PRESENT';
}): { revision: EventGoldRevision; entries: EventGoldLedgerEntry[] } {
  const { scopeId, sourceRevision, previous, committed } = input;
  if (!identifier(scopeId) || !Number.isSafeInteger(sourceRevision) || sourceRevision < 1 ||
    (previous && (!Number.isSafeInteger(previous.sourceRevision) || previous.sourceRevision < 1 ||
      !digest(previous.digest) || !digest(previous.ledgerDigest))) ||
    (!previous && committed.length > 0) || !['ABSENT', 'PRESENT'].includes(input.legacyWarmupEntitlement)) {
    throw new Error('Event Gold requires an exact proposal scope and revision.');
  }
  const desired = new Map<string, ProposedEventGold>();
  const entitlements = new Set<string>();
  const ordinary = new Set<string>();
  const byes = new Set<string>();
  for (const proposal of input.desired) {
    const key = address(proposal.key, proposal.eventId, proposal.playerId, proposal.component, proposal.matchId, proposal.fallenPlayerId);
    const playerEvent = JSON.stringify([proposal.eventId, proposal.playerId]);
    if (entitlements.has(proposal.key) || !Number.isSafeInteger(proposal.gold) || proposal.gold < 0 || !digest(proposal.evidence)) {
      throw new Error('Duplicate or invalid Event Gold entitlement.');
    }
    entitlements.add(proposal.key);
    desired.set(key, proposal);
    if (ORDINARY_COMPONENTS.includes(proposal.component)) ordinary.add(playerEvent);
    if (proposal.component === 'BYE') byes.add(playerEvent);
  }
  const legacyWarmupConflict = input.legacyWarmupEntitlement === 'PRESENT' && (ordinary.size > 0 || byes.size > 0);
  if (legacyWarmupConflict || [...byes].some(key => ordinary.has(key))) {
    throw new Error('Event Gold scope contains competing Warmup entitlements.');
  }
  const desiredDigest = eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, sourceRevision,
    ordered(desired).map(([key, proposal]) => [key, proposal.gold, proposal.evidence]), input.legacyWarmupEntitlement]);
  if (previous && (sourceRevision < previous.sourceRevision ||
    (sourceRevision === previous.sourceRevision && desiredDigest !== previous.digest))) {
    throw new Error('Event Gold correction is stale or conflicts with the committed revision.');
  }

  const current = new Map<string, { amount: number; entry: EventGoldLedgerEntry }>();
  const usedIds = new Set<string>();
  const chronological = [...committed].sort((a, b) => a.sourceVersion - b.sourceVersion);
  for (const entry of chronological) {
    const key = address(entry.entitlementKey, entry.eventId, entry.playerId, entry.component, entry.matchId, entry.fallenPlayerId);
    const expectedId = eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, entry.sourceVersion, key]);
    if (entry.transactionType !== 'EVENT_ECONOMY_PROPOSAL' || entry.proposalScopeId !== scopeId ||
      entry.idempotencyKey !== expectedId || usedIds.has(entry.idempotencyKey) ||
      !Number.isSafeInteger(entry.sourceVersion) || entry.sourceVersion < 1 ||
      entry.sourceVersion > (previous?.sourceRevision ?? 0) || entry.amount === 0 ||
      typeof entry.correction !== 'boolean' || (entry.evidence !== null && !digest(entry.evidence))) {
      throw new Error('Committed Event Gold ledger is inconsistent with the proposal scope.');
    }
    usedIds.add(entry.idempotencyKey);
    current.set(key, { amount: checkedAdd(current.get(key)?.amount ?? 0, entry.amount), entry });
  }
  const priorLedgerDigest = committedLedgerDigest(scopeId, committed);
  if (previous && priorLedgerDigest !== previous.ledgerDigest) {
    throw new Error('Committed Event Gold ledger is incomplete or altered for the previous revision.');
  }
  const keys = [...new Set([...desired.keys(), ...current.keys()])].sort();
  const entries = keys.flatMap<EventGoldLedgerEntry>(key => {
    const proposal = desired.get(key);
    const existing = current.get(key);
    if (existing && existing.amount < 0) throw new Error('Negative committed Event Gold entitlement.');
    const amount = checkedAdd(proposal?.gold ?? 0, -(existing?.amount ?? 0));
    if (amount === 0) return [];
    if (previous?.sourceRevision === sourceRevision) throw new Error('Event Gold ledger is incomplete for the committed revision.');
    const { eventId, playerId, component, matchId, fallenPlayerId } = proposal ?? existing!.entry;
    return [{ transactionType: 'EVENT_ECONOMY_PROPOSAL', component, amount, eventId, playerId,
      ...(matchId ? {matchId} : {}), ...(fallenPlayerId ? {fallenPlayerId} : {}),
      sourceVersion: sourceRevision, correction: previous !== null,
      idempotencyKey: eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, sourceRevision, key]),
      proposalScopeId: scopeId, entitlementKey: proposal?.key ?? existing!.entry.entitlementKey,
      evidence: proposal?.evidence ?? null }];
  });
  return {
    revision: { sourceRevision, digest: desiredDigest,
      ledgerDigest: entries.length ? committedLedgerDigest(scopeId, [...committed, ...entries]) : priorLedgerDigest },
    entries,
  };
}

/** Read model for Treasury, using committed entries rather than quoted amounts. */
export function summarizeEventGold(entries: readonly EventGoldLedgerEntry[], eventId: string, playerId: string):
Partial<Record<EventGoldComponent, number>> {
  const totals = new Map<EventGoldComponent, bigint>();
  for (const entry of entries) {
    if (entry.eventId === eventId && entry.playerId === playerId) {
      if (!Number.isSafeInteger(entry.amount)) throw new Error('Invalid Event Gold ledger amount.');
      totals.set(entry.component, (totals.get(entry.component) ?? 0n) + BigInt(entry.amount));
    }
  }
  return Object.fromEntries(GOLD_COMPONENTS.flatMap(component => {
    const total = totals.get(component);
    return total === undefined ? [] : [[component, checkedAdd(Number(total), 0)]];
  }));
}

/** Vocabulary for future Warmup-only spending. No prices, reservation or wallet
 * mutation, evidence qualification or gameplay consequences are enabled here. */
export type WarmupHandicapSpendingIntent = Readonly<{
  eventId: string;
  warmupMatchId: string;
  pairingRevision: string;
  buyerPlayerId: string;
  beneficiaryPlayerId: string;
  handicapProfileId: string;
  reservationId: string;
}> & (
  | Readonly<{ action: 'RESERVE' | 'RELEASE'; evidence: null }>
  | Readonly<{ action: 'SETTLE' | 'REFUND' | 'CORRECT'; evidence: {
    readonly sourceHash: string;
    readonly resultRevision: number;
    readonly appliedPercent: number;
  } }>
);

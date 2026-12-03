import { EVENT_ECONOMY_CONTRACT, eventEconomyDigest, type EventGoldComponent, type ProposedEventGold } from './eventEconomy.js';

const GOLD_COMPONENTS = ['WARMUP_COMPLETION', 'WARMUP_VICTORY', 'IMPERIAL_PARTICIPATION',
  'STREAK_BREAK', 'MAIN_SERVICE', 'BYE'] as const;
const ORDINARY_COMPONENTS: readonly EventGoldComponent[] = ['WARMUP_COMPLETION', 'WARMUP_VICTORY',
  'IMPERIAL_PARTICIPATION', 'STREAK_BREAK'];
const identifier = (value: string): boolean => typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const digest = (value: string): boolean => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export interface EventGoldRevision {
  readonly sourceRevision: number;
  readonly digest: string;
}

/** Suggested append-only goldLedger fields. This module has no storage adapter. */
export interface EventGoldLedgerEntry {
  readonly transactionType: 'EVENT_ECONOMY_PROPOSAL';
  readonly component: EventGoldComponent;
  readonly amount: number;
  readonly eventId: string;
  readonly playerId: string;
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

function address(key: string, eventId: string, playerId: string, component: EventGoldComponent): string {
  if (!digest(key) || !identifier(eventId) || !identifier(playerId) || !GOLD_COMPONENTS.includes(component)) {
    throw new Error('Invalid Event Gold entitlement.');
  }
  return JSON.stringify([key, eventId, playerId, component]);
}

function checkedAdd(left: number, right: number): number {
  const total = left + right;
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || !Number.isSafeInteger(total)) {
    throw new Error('Event Gold amount exceeds safe integer precision.');
  }
  return total;
}

/** Preview a complete correction. Future integration must own one complete scope,
 * verify canonical evidence, and condition the revision, rows and wallet writes
 * on one transaction. Historical Gold from other policies stays outside the scope. */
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
    (previous && (!Number.isSafeInteger(previous.sourceRevision) || previous.sourceRevision < 1 || !digest(previous.digest))) ||
    (!previous && committed.length > 0) || !['ABSENT', 'PRESENT'].includes(input.legacyWarmupEntitlement)) {
    throw new Error('Event Gold requires an exact proposal scope and revision.');
  }
  const desired = new Map<string, ProposedEventGold>();
  const entitlements = new Set<string>();
  const ordinary = new Set<string>();
  const byes = new Set<string>();
  for (const proposal of input.desired) {
    const key = address(proposal.key, proposal.eventId, proposal.playerId, proposal.component);
    if (entitlements.has(proposal.key) || !Number.isSafeInteger(proposal.gold) || proposal.gold < 0 || !digest(proposal.evidence)) {
      throw new Error('Duplicate or invalid Event Gold entitlement.');
    }
    entitlements.add(proposal.key);
    desired.set(key, proposal);
    const playerEvent = JSON.stringify([proposal.eventId, proposal.playerId]);
    if (ORDINARY_COMPONENTS.includes(proposal.component)) ordinary.add(playerEvent);
    if (proposal.component === 'BYE') byes.add(playerEvent);
  }
  if ([...byes].some(key => ordinary.has(key)) || (ordinary.size && input.legacyWarmupEntitlement !== 'ABSENT')) {
    throw new Error('Event Gold scope contains competing Warmup entitlements.');
  }
  const revision = { sourceRevision, digest: eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, sourceRevision,
    ordered(desired).map(([key, proposal]) => [key, proposal.gold, proposal.evidence]), input.legacyWarmupEntitlement]) };
  if (previous && (sourceRevision < previous.sourceRevision ||
    (sourceRevision === previous.sourceRevision && revision.digest !== previous.digest))) {
    throw new Error('Event Gold correction is stale or conflicts with the committed revision.');
  }

  const current = new Map<string, { amount: number; entry: EventGoldLedgerEntry }>();
  const usedIds = new Set<string>();
  for (const entry of committed) {
    const key = address(entry.entitlementKey, entry.eventId, entry.playerId, entry.component);
    const expectedId = eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, entry.sourceVersion, key]);
    if (entry.transactionType !== 'EVENT_ECONOMY_PROPOSAL' || entry.proposalScopeId !== scopeId ||
      entry.idempotencyKey !== expectedId || usedIds.has(entry.idempotencyKey) ||
      !Number.isSafeInteger(entry.sourceVersion) || entry.sourceVersion < 1 ||
      entry.sourceVersion > (previous?.sourceRevision ?? 0) || entry.amount === 0) {
      throw new Error('Committed Event Gold ledger is inconsistent with the proposal scope.');
    }
    usedIds.add(entry.idempotencyKey);
    current.set(key, { amount: checkedAdd(current.get(key)?.amount ?? 0, entry.amount), entry });
  }
  const keys = [...new Set([...desired.keys(), ...current.keys()])].sort();
  const entries = keys.flatMap<EventGoldLedgerEntry>(key => {
    const proposal = desired.get(key);
    const existing = current.get(key);
    if (existing && existing.amount < 0) throw new Error('Negative committed Event Gold entitlement.');
    const amount = checkedAdd(proposal?.gold ?? 0, -(existing?.amount ?? 0));
    if (amount === 0) return [];
    if (previous?.sourceRevision === sourceRevision) throw new Error('Event Gold ledger is incomplete for the committed revision.');
    const { eventId, playerId, component } = proposal ?? existing!.entry;
    return [{ transactionType: 'EVENT_ECONOMY_PROPOSAL', component, amount, eventId, playerId,
      sourceVersion: sourceRevision, correction: previous !== null,
      idempotencyKey: eventEconomyDigest([EVENT_ECONOMY_CONTRACT, scopeId, sourceRevision, key]),
      proposalScopeId: scopeId, entitlementKey: proposal?.key ?? existing!.entry.entitlementKey,
      evidence: proposal?.evidence ?? null }];
  });
  return { revision, entries };
}

/** Read model for Treasury, using committed entries rather than quoted amounts. */
export function summarizeEventGold(entries: readonly EventGoldLedgerEntry[], eventId: string, playerId: string):
Partial<Record<EventGoldComponent, number>> {
  const totals: Partial<Record<EventGoldComponent, number>> = {};
  for (const entry of entries) {
    if (entry.eventId === eventId && entry.playerId === playerId) {
      totals[entry.component] = checkedAdd(totals[entry.component] ?? 0, entry.amount);
    }
  }
  return totals;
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

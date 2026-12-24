import { readFileSync } from 'node:fs';
import { EVENT_ECONOMY_CONTRACT, eventEconomyDigest, prepareEventEconomyProposal,
  type EventEconomyProposal, type StrengthTier } from './eventEconomy.js';

const balanceFields = ['policy', 'mainVictory', 'mainImperialVictory', 'elimination', 'handicapPrices'];
const optionalBalanceFields = ['teamStreakPayoutMultiplier', 'finalEventRewards', 'ffaPlacement'];
const tiers = ['PUNCHING_UP', 'EQUAL', 'PUNCHING_DOWN', 'NEUTRAL'];

type PlaceGold = Readonly<{ minimumStarters: number; gold: number }>;
export type FfaPlacementGold = Readonly<Record<'second' | 'third', PlaceGold>>;

export interface EventEconomyBalance {
  readonly version: string;
  readonly fingerprint: string;
  readonly policy: EventEconomyProposal;
  readonly teamStreakPayoutMultiplier?: 0.5;
  readonly finalEventRewards?: Readonly<{ multiplayerWarmupVictory: number; mercenaryService: number; ffaImperial: number;
    /** Absent from policies frozen before it existed; it must stay absent there to keep their fingerprint. */
    soleFfaVictory?: Readonly<{ minimumStarters: number; warmup: number; mainEvent: number }> }>;
  /** Absent from policies frozen before places paid Gold. */
  readonly ffaPlacement?: Readonly<Record<'warmup' | 'mainEvent', FfaPlacementGold>>;
  readonly mainVictory: number;
  readonly mainImperialVictory: number;
  readonly elimination: Readonly<Record<StrengthTier, number>>;
  readonly handicapPrices: Readonly<Record<'110' | '120', number>>;
}

/** Shared by the settings files: an object with exactly these fields. */
export function record(value: unknown, fields: readonly string[], label: string, optional: readonly string[] = []) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(label + ' must be an object.');
  }
  const row = value as Record<string, unknown>;
  if (fields.some(field => !Object.hasOwn(row, field)) ||
    Object.keys(row).some(key => !fields.includes(key) && !optional.includes(key))) {
    throw new Error(label + ' contains missing or unsupported fields.');
  }
  return row;
}

function amount(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(label + ' must be a nonnegative whole number.');
  }
  return value;
}

function rewards(value: unknown, label: string): Readonly<Record<StrengthTier, number>> {
  const values = record(value, tiers, label);
  const byTier = {
    PUNCHING_UP: amount(values.PUNCHING_UP, label + '.PUNCHING_UP'),
    EQUAL: amount(values.EQUAL, label + '.EQUAL'),
    PUNCHING_DOWN: amount(values.PUNCHING_DOWN, label + '.PUNCHING_DOWN'),
    NEUTRAL: amount(values.NEUTRAL, label + '.NEUTRAL'),
  };
  if (byTier.PUNCHING_UP < byTier.EQUAL || byTier.EQUAL < byTier.PUNCHING_DOWN || byTier.NEUTRAL !== byTier.EQUAL) {
    throw new Error(label + ' must descend by strength tier and pay the equal amount for neutral matchups.');
  }
  return Object.freeze(byTier);
}

function starters(value: unknown, minimum: number, label: string): number {
  const count = amount(value, label + ' starters');
  if (count < minimum || count > 8) throw new Error(label + ' needs between ' + minimum + ' and 8 starters.');
  return count;
}

function placementGold(value: unknown, label: string): FfaPlacementGold {
  const places = record(value, ['second', 'third'], label);
  const place = (name: 'second' | 'third', position: number): PlaceGold => {
    const row = record(places[name], ['minimumStarters', 'gold'], label + ' ' + name);
    const minimumStarters = starters(row.minimumStarters, position, label + ' ' + name);
    return Object.freeze({ minimumStarters, gold: amount(row.gold, label + ' ' + name) });
  };
  const second = place('second', 2), third = place('third', 3);
  if (third.gold > second.gold) throw new Error(label + ' cannot pay third place more than second.');
  return Object.freeze({ second, third });
}

export function prepareEventEconomyBalance(input: unknown): EventEconomyBalance {
  const raw = record(input, balanceFields, 'Economy balance', ['$comment', ...optionalBalanceFields]);
  if (Object.hasOwn(raw, '$comment') && typeof raw.$comment !== 'string') throw new Error('Economy balance comment must be text.');
  const proposal = record(raw.policy, ['contract', 'policyId', 'status', 'cutoff', 'warmupCompletion', 'victory',
    'streak', 'imperialParticipation', 'mainService', 'bye'], 'Economy policy', ['warmupVictoryCompletion']);
  if (proposal.contract !== EVENT_ECONOMY_CONTRACT || proposal.status !== 'PROPOSED' ||
    typeof proposal.policyId !== 'string' || !Array.isArray(proposal.streak)) {
    throw new Error('Expected a versioned proposed Event economy policy.');
  }
  const streak = proposal.streak.map((item, index) => {
    const row = record(item, ['minimumWins', 'gold'], 'Streak threshold ' + (index + 1));
    return { minimumWins: amount(row.minimumWins, 'Streak wins'), gold: amount(row.gold, 'Streak Gold') };
  });
  const policy = prepareEventEconomyProposal({
    contract: proposal.contract, status: proposal.status, policyId: proposal.policyId,
    cutoff: amount(proposal.cutoff, 'Rating cutoff'),
    warmupCompletion: amount(proposal.warmupCompletion, 'Warmup completion'),
    victory: rewards(proposal.victory, 'Warmup victory'),
    streak, imperialParticipation: amount(proposal.imperialParticipation, 'Warmup imperial victory'),
    mainService: amount(proposal.mainService, 'Main Event service'), bye: amount(proposal.bye, 'Bye compensation'),
    ...(Object.hasOwn(proposal, 'warmupVictoryCompletion')
      ? { warmupVictoryCompletion: amount(proposal.warmupVictoryCompletion, 'Warmup winner participation') } : {}),
  });
  const prices = record(raw.handicapPrices, ['110', '120'], 'Handicap prices');
  const handicapPrices = Object.freeze({ '110': amount(prices['110'], '110% handicap price'),
    '120': amount(prices['120'], '120% handicap price') });
  if (handicapPrices['110'] === 0 || handicapPrices['120'] <= handicapPrices['110']) {
    throw new Error('Handicap price placeholders must be positive and increase with the setting.');
  }

  const multiplier=raw.teamStreakPayoutMultiplier;
  if(Object.hasOwn(raw,'teamStreakPayoutMultiplier')&&(multiplier!==0.5||streak.some(row=>row.gold%2!==0))){
    throw new Error('Team streak payout requires a multiplier of 0.5 and even whole-Gold streak rewards.');
  }
  const finalRewards = Object.hasOwn(raw, 'finalEventRewards') ? record(raw.finalEventRewards,
    ['multiplayerWarmupVictory', 'mercenaryService', 'ffaImperial'], 'Final Event rewards', ['soleFfaVictory']) : null;
  if ((policy.warmupVictoryCompletion !== undefined) !== !!finalRewards) {
    throw new Error('Final Event rewards require both Warmup participation amounts.');
  }
  const sole = finalRewards && Object.hasOwn(finalRewards, 'soleFfaVictory')
    ? record(finalRewards.soleFfaVictory, ['minimumStarters', 'warmup', 'mainEvent'], 'Sole FFA victory') : null;
  const finalEventRewards = finalRewards ? Object.freeze({
    multiplayerWarmupVictory: amount(finalRewards.multiplayerWarmupVictory, 'Multiplayer Warmup victory'),
    mercenaryService: amount(finalRewards.mercenaryService, 'Mercenary service'),
    ffaImperial: amount(finalRewards.ffaImperial, 'FFA Imperial bounty'),
    ...(sole ? { soleFfaVictory: Object.freeze({ minimumStarters: starters(sole.minimumStarters, 2, 'Sole FFA victory'),
      warmup: amount(sole.warmup, 'Sole FFA Warmup victory'), mainEvent: amount(sole.mainEvent, 'Sole FFA Main Event victory') }) } : {}),
  }) : null;
  const mainVictory = amount(raw.mainVictory, 'Main Event victory');
  const lone = finalEventRewards?.soleFfaVictory;
  if (lone && (lone.warmup < finalEventRewards.multiplayerWarmupVictory || lone.mainEvent < mainVictory)) {
    throw new Error('A sole FFA victory cannot pay less than a shared one.');
  }
  const places = Object.hasOwn(raw, 'ffaPlacement') ? record(raw.ffaPlacement, ['warmup', 'mainEvent'], 'FFA places') : null;
  if (places && !finalEventRewards) throw new Error('FFA places require the Final Event rewards.');
  const ffaPlacement = places ? Object.freeze({ warmup: placementGold(places.warmup, 'Warmup place'),
    mainEvent: placementGold(places.mainEvent, 'Main Event place') }) : null;
  const balance = { version: policy.policyId, policy,
    ...(multiplier===0.5?{teamStreakPayoutMultiplier:0.5 as const}:{}),
    mainVictory,
    mainImperialVictory: amount(raw.mainImperialVictory, 'Main Event imperial victory'),
    elimination: rewards(raw.elimination, 'Elimination bounty'), handicapPrices,
    ...(finalEventRewards ? { finalEventRewards } : {}), ...(ffaPlacement ? { ffaPlacement } : {}) };
  return Object.freeze({ ...balance, fingerprint: eventEconomyDigest([balance]) });
}

export function verifyEventEconomyBalanceSnapshot(snapshot: unknown): EventEconomyBalance {
  const raw = record(snapshot, [...balanceFields, 'version', 'fingerprint'], 'Economy balance snapshot', optionalBalanceFields);
  const { version, fingerprint, ...values } = raw;
  const balance = prepareEventEconomyBalance(values);
  if (balance.version !== version || balance.fingerprint !== fingerprint) {
    throw new Error('Economy balance snapshot has been changed.');
  }
  return balance;
}

export function loadEventEconomyBalance(): EventEconomyBalance {
  const file = new URL('../../config/economy-balance.json', import.meta.url);
  return prepareEventEconomyBalance(JSON.parse(readFileSync(file, 'utf8')));
}

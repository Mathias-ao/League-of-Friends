import { createHash } from 'node:crypto';

/** Proposal resource. No default, active-policy resolver or runtime caller. */
export const EVENT_ECONOMY_CONTRACT = 'AOF_EVENT_ECONOMY_PROPOSAL_V1' as const;
export type StrengthTier = 'PUNCHING_UP' | 'EQUAL' | 'PUNCHING_DOWN' | 'NEUTRAL';

export interface EventEconomyProposal {
  readonly contract: typeof EVENT_ECONOMY_CONTRACT;
  readonly policyId: string;
  readonly status: 'PROPOSED';
  readonly cutoff: number;
  readonly warmupCompletion: number;
  readonly warmupVictoryCompletion?: number;
  readonly victory: Readonly<Record<StrengthTier, number>>;
  readonly streak: readonly Readonly<{ minimumWins: number; gold: number }>[];
  readonly imperialParticipation: number;
  readonly mainService: number;
  readonly bye: number;
}

const id = (value: string): boolean => typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const hash = (value: string): boolean => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const whole = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
const ratingNumber = (value: number): boolean => Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
export const eventEconomyDigest = (values: unknown[]): string =>
  createHash('sha256').update(JSON.stringify(values)).digest('hex');

export function prepareEventEconomyProposal(input: EventEconomyProposal): EventEconomyProposal {
  const { contract, policyId, status, cutoff, warmupCompletion, victory, streak,
    imperialParticipation, mainService, bye, warmupVictoryCompletion } = input;
  if (contract !== EVENT_ECONOMY_CONTRACT || status !== 'PROPOSED' || !id(policyId) || !whole(cutoff) || cutoff === 0 ||
    !victory || !Array.isArray(streak) ||
    ![warmupCompletion, victory.PUNCHING_UP, victory.EQUAL, victory.PUNCHING_DOWN, victory.NEUTRAL,
      imperialParticipation, mainService, bye].every(whole) ||
    (warmupVictoryCompletion !== undefined &&
      (!whole(warmupVictoryCompletion) || warmupVictoryCompletion < warmupCompletion)) ||
    victory.PUNCHING_UP < victory.EQUAL || victory.EQUAL < victory.PUNCHING_DOWN || victory.NEUTRAL !== victory.EQUAL ||
    streak.some((row, i) => !row || !whole(row.minimumWins) || row.minimumWins === 0 || !whole(row.gold) ||
      (i > 0 && (row.minimumWins <= streak[i - 1].minimumWins || row.gold < streak[i - 1].gold)))) {
    throw new Error('Invalid proposed Event economy policy.');
  }
  return Object.freeze({ contract, policyId, status, cutoff, warmupCompletion,
    victory: Object.freeze({ PUNCHING_UP: victory.PUNCHING_UP, EQUAL: victory.EQUAL,
      PUNCHING_DOWN: victory.PUNCHING_DOWN, NEUTRAL: victory.NEUTRAL }),
    streak: Object.freeze(streak.map(row => Object.freeze({ minimumWins: row.minimumWins, gold: row.gold }))),
    imperialParticipation, mainService, bye,
    ...(warmupVictoryCompletion === undefined ? {} : { warmupVictoryCompletion }) });
}

export interface RatingForBounty {
  readonly generation: string;
  readonly value: number;
  readonly provisional: boolean;
}

export function classifyEventStrength(player: RatingForBounty | null, opponent: RatingForBounty | null,
  cutoff: number): StrengthTier {
  if (!whole(cutoff) || cutoff === 0) throw new Error('Invalid rating cutoff.');
  if (!player || !opponent) return 'NEUTRAL';
  const gap = opponent.value - player.value;
  if (player.generation !== opponent.generation || !ratingNumber(player.value) ||
    !ratingNumber(opponent.value) || !ratingNumber(gap)) throw new Error('Invalid rating difference or generation.');
  if (player.provisional || opponent.provisional) return 'NEUTRAL';
  return gap >= cutoff ? 'PUNCHING_UP' : gap <= -cutoff ? 'PUNCHING_DOWN' : 'EQUAL';
}

export interface CompetitiveWarmupTerms {
  readonly contract: typeof EVENT_ECONOMY_CONTRACT;
  readonly status: 'PROPOSED';
  readonly eventId: string;
  readonly matchId: string;
  readonly pairingRevision: string;
  readonly ratingGeneration: string;
  readonly emperorPlayerId: string | null;
  readonly policy: EventEconomyProposal;
  readonly players: readonly [WarmupBountyQuote, WarmupBountyQuote];
  readonly digest: string;
}

export interface WarmupBountyQuote {
  readonly playerId: string;
  readonly rating: RatingForBounty | null;
  readonly tier: StrengthTier;
  readonly completionGold: number;
  readonly additionalVictoryGold: number;
  readonly imperialGold: number;
}

type WarmupPlayer = { readonly playerId: string; readonly rating: RatingForBounty | null };

/** Inputs belong to the server's locked pairing, using one committed rating generation. */
export function quoteOrdinaryWarmup(input: {
  eventId: string;
  matchId: string;
  pairingRevision: string;
  ratingGeneration: string;
  emperorPlayerId: string | null;
  players: readonly [WarmupPlayer, WarmupPlayer];
  policy: EventEconomyProposal;
}): CompetitiveWarmupTerms {
  const { eventId, matchId, pairingRevision, ratingGeneration, emperorPlayerId } = input;
  const policy = prepareEventEconomyProposal(input.policy);
  const pairs = [...input.players].sort((a, b) => a.playerId === b.playerId ? 0 : a.playerId < b.playerId ? -1 : 1);
  if (!id(eventId) || !id(matchId) || !id(pairingRevision) || !hash(ratingGeneration) ||
    (emperorPlayerId !== null && !id(emperorPlayerId)) || pairs.length !== 2 || pairs[0].playerId === pairs[1].playerId ||
    pairs.some(({ playerId, rating }) => !id(playerId) || (rating &&
      (rating.generation !== ratingGeneration || !ratingNumber(rating.value) || typeof rating.provisional !== 'boolean')))) {
    throw new Error('Warmup quote requires an exact pairing and settled rating generation.');
  }
  const quote = (player: WarmupPlayer, opponent: WarmupPlayer): WarmupBountyQuote => {
    const tier = classifyEventStrength(player.rating, opponent.rating, policy.cutoff);
    const rating = player.rating ? Object.freeze({ generation: ratingGeneration,
      value: player.rating.value, provisional: player.rating.provisional }) : null;
    return Object.freeze({ playerId: player.playerId, rating, tier,
      completionGold: policy.warmupCompletion, additionalVictoryGold: policy.victory[tier],
      imperialGold: opponent.playerId === emperorPlayerId ? policy.imperialParticipation : 0 });
  };
  const players = Object.freeze([quote(pairs[0], pairs[1]), quote(pairs[1], pairs[0])] as const);
  const digest = eventEconomyDigest([EVENT_ECONOMY_CONTRACT, eventId, matchId, pairingRevision, ratingGeneration,
    emperorPlayerId, policy, players]);
  return Object.freeze({ contract: EVENT_ECONOMY_CONTRACT, status: 'PROPOSED', eventId, matchId, pairingRevision,
    ratingGeneration, emperorPlayerId, policy, players, digest });
}

export type EventGoldComponent = 'WARMUP_COMPLETION' | 'WARMUP_VICTORY' | 'IMPERIAL_PARTICIPATION' |
  'STREAK_BREAK' | 'MAIN_SERVICE' | 'MAIN_VICTORY' | 'MAIN_IMPERIAL_VICTORY' | 'FFA_ELIMINATION' | 'FFA_IMPERIAL' | 'BYE' |
  'MERCENARY_SERVICE' | 'WARMUP_PLACEMENT' | 'MAIN_PLACEMENT';

export interface ProposedEventGold {
  readonly key: string;
  readonly eventId: string;
  readonly playerId: string;
  readonly component: EventGoldComponent;
  readonly gold: number;
  readonly evidence: string;
  readonly matchId?: string;
  readonly fallenPlayerId?: string;
}

export function eventGoldSlotKey(eventId: string, playerId: string,
  component: Exclude<EventGoldComponent, 'STREAK_BREAK'>): string {
  return eventEconomyDigest([EVENT_ECONOMY_CONTRACT, component, eventId, playerId]);
}

export function eventMainBattleGoldSlotKey(eventId: string, matchId: string, playerId: string,
  component: 'MAIN_VICTORY' | 'MAIN_IMPERIAL_VICTORY' | 'MAIN_PLACEMENT'): string {
  return eventEconomyDigest([EVENT_ECONOMY_CONTRACT, component, eventId, matchId, playerId]);
}

export function eventEliminationGoldSlotKey(eventId: string, matchId: string, fallenPlayerId: string,
  component: 'FFA_ELIMINATION' | 'FFA_IMPERIAL' = 'FFA_ELIMINATION'): string {
  return eventEconomyDigest([EVENT_ECONOMY_CONTRACT, component, eventId, matchId, fallenPlayerId]);
}

function award(eventId: string, playerId: string, component: EventGoldComponent, gold: number, evidence: string,
  matchId?: string, streakIdentity: readonly string[] = []): ProposedEventGold {
  const key = component === 'STREAK_BREAK'
    ? eventEconomyDigest([EVENT_ECONOMY_CONTRACT, component, ...streakIdentity])
    : eventGoldSlotKey(eventId, playerId, component);
  return Object.freeze({ key, eventId, playerId, component, gold, evidence, ...(matchId ? { matchId } : {}) });
}

export interface CanonicalDuel {
  readonly eventId: string;
  readonly matchId: string;
  readonly participants: readonly [string, string];
  readonly winnerId: string;
  readonly resultRevision: number;
  readonly sourceHash: string;
}

function validateDuel(duel: CanonicalDuel): void {
  if (![duel.eventId, duel.matchId, ...duel.participants].every(id) || duel.participants.length !== 2 ||
    duel.participants[0] === duel.participants[1] || !duel.participants.includes(duel.winnerId) ||
    !whole(duel.resultRevision) || duel.resultRevision === 0 || !hash(duel.sourceHash)) {
    throw new Error('Expected a current, source-qualified canonical duel.');
  }
}

function verifyTerms(terms: CompetitiveWarmupTerms, result: CanonicalDuel): CompetitiveWarmupTerms {
  if (terms.contract !== EVENT_ECONOMY_CONTRACT || terms.status !== 'PROPOSED' || terms.matchId !== result.matchId ||
    terms.eventId !== result.eventId || terms.players.some(p => !result.participants.includes(p.playerId))) {
    throw new Error('Warmup result does not match the agreed bounty terms.');
  }
  const verified = quoteOrdinaryWarmup(terms);
  if (terms.digest !== verified.digest || verified.players.some((player, index) => {
    const actual = terms.players[index];
    return actual.playerId !== player.playerId || actual.tier !== player.tier ||
      actual.completionGold !== player.completionGold || actual.additionalVictoryGold !== player.additionalVictoryGold ||
      actual.imperialGold !== player.imperialGold;
  })) throw new Error('Warmup terms differ from the agreed bounty quote.');
  return verified;
}

export function proposeOrdinaryWarmupAwards(terms: CompetitiveWarmupTerms, result: CanonicalDuel): ProposedEventGold[] {
  validateDuel(result);
  terms = verifyTerms(terms, result);
  const evidence = eventEconomyDigest([terms.digest, result.resultRevision, result.sourceHash]);
  return terms.players.flatMap(player => {
    const { playerId, completionGold, additionalVictoryGold, imperialGold } = player;
    const won = playerId === result.winnerId;
    const participation = won ? terms.policy.warmupVictoryCompletion ?? completionGold : completionGold;
    const completion = award(result.eventId, playerId, 'WARMUP_COMPLETION', participation, evidence, result.matchId);
    if (!won) return [completion];
    const victory = award(result.eventId, playerId, 'WARMUP_VICTORY', additionalVictoryGold, evidence, result.matchId);
    return imperialGold ? [completion, victory,
      award(result.eventId, playerId, 'IMPERIAL_PARTICIPATION', imperialGold, evidence, result.matchId)] : [completion, victory];
  });
}

export type VerifiedStreakRun = Readonly<{first:string;count:number;evidence:string}>;

export function extendVerifiedStreak(previous:VerifiedStreakRun|undefined,matchId:string,resultRevision:number,sourceHash:string):VerifiedStreakRun {
  return {
    first:previous?.first??matchId,
    count:(previous?.count??0)+1,
    evidence:eventEconomyDigest([previous?.evidence??null,matchId,resultRevision,sourceHash]),
  };
}

/** The caller supplies the source-current run ended by this canonical duel. */
export function proposeVerifiedDuelStreakBreak(terms:CompetitiveWarmupTerms,result:CanonicalDuel,ended:VerifiedStreakRun,
  breakerEvidence:string):ProposedEventGold|null {
  validateDuel(result);
  terms=verifyTerms(terms,result);
  if(!id(ended.first)||!whole(ended.count)||ended.count===0||!hash(ended.evidence)||!hash(breakerEvidence)){
    throw new Error('Expected a verified winning run and breaking Battle.');
  }
  const amount=terms.policy.streak.filter(row=>ended.count>=row.minimumWins).at(-1)?.gold??0;
  const loser=result.participants.find(playerId=>playerId!==result.winnerId)!;
  return amount?award(result.eventId,result.winnerId,'STREAK_BREAK',amount,
    eventEconomyDigest([ended.evidence,breakerEvidence,terms.digest]),result.matchId,[loser,ended.first]):null;
}

/** Price one ended individual streak under the breaking Event's frozen policy.
 * The accepted duel key stays stable. Team keys add the eligible recipient. */
export function priceCanonicalStreakBreak(input:{
  eventId:string; matchId:string; defeatedPlayerId:string; winningPlayerIds:readonly string[];
  run:VerifiedStreakRun; breakingEvidence:string; policy:EventEconomyProposal; teamMultiplier?:0.5;
}):ProposedEventGold[]{
  const {eventId,matchId,defeatedPlayerId,winningPlayerIds,run,breakingEvidence,teamMultiplier}=input;
  if(![eventId,matchId,defeatedPlayerId,run.first,...winningPlayerIds].every(id)||
    !winningPlayerIds.length||winningPlayerIds.includes(defeatedPlayerId)||
    new Set(winningPlayerIds).size!==winningPlayerIds.length||!whole(run.count)||run.count===0||
    !hash(run.evidence)||!hash(breakingEvidence)||(teamMultiplier!==undefined&&teamMultiplier!==0.5)||
    (teamMultiplier===undefined&&winningPlayerIds.length!==1))throw new Error('Invalid canonical streak break.');
  const policy=prepareEventEconomyProposal(input.policy);
  const gold=(policy.streak.filter(row=>run.count>=row.minimumWins).at(-1)?.gold??0)*(teamMultiplier??1);
  if(!whole(gold))throw new Error('Canonical streak break must pay whole Gold.');
  const proof=eventEconomyDigest([run.evidence,breakingEvidence,policy,teamMultiplier??1]);
  return gold?winningPlayerIds.map(winner=>award(eventId,winner,'STREAK_BREAK',gold,proof,matchId,
    teamMultiplier===undefined?[defeatedPlayerId,run.first]:[defeatedPlayerId,run.first,winner])):[];
}

/** Only complete, canonically ordered, source-qualified input is valid here. The
 * server owns cohort boundaries and gameplay eligibility; this accepts neither
 * a partial history nor chronology inferred from upload arrival. */
export function proposeStreakBreakAwards(input: {
  readonly coverage: 'COMPLETE' | 'PENDING';
  readonly battles: readonly (CanonicalDuel & { readonly order: number; readonly terms: CompetitiveWarmupTerms | null })[];
}): ProposedEventGold[] {
  if (input.coverage !== 'COMPLETE') throw new Error('Streak settlement requires complete canonical history.');
  const roster = new Map<string, VerifiedStreakRun>();
  const seen = new Set<string>();
  let priorOrder = -1;
  return [...input.battles].sort((a, b) => a.order - b.order).flatMap(battle => {
    validateDuel(battle);
    if (!whole(battle.order) || priorOrder >= battle.order || seen.has(battle.matchId)) {
      throw new Error('Streak settlement requires distinct Battles with unambiguous canonical order.');
    }
    priorOrder = battle.order;
    seen.add(battle.matchId);
    const loser = battle.participants.find(p => p !== battle.winnerId)!;
    const ended = roster.get(loser);
    const extended = extendVerifiedStreak(roster.get(battle.winnerId),battle.matchId,battle.resultRevision,battle.sourceHash);
    roster.delete(loser);
    roster.set(battle.winnerId,extended);
    if(!ended||!battle.terms){
      if(battle.terms)verifyTerms(battle.terms,battle);
      return [];
    }
    const proposed=proposeVerifiedDuelStreakBreak(battle.terms,battle,ended,extended.evidence);
    return proposed?[proposed]:[];
  });
}

/** Only evidence-qualified server receipts may create these proposals. Game and
 * Match counts are not used as payout multipliers. */
export function proposeEventServiceOrBye(input: {
  eventId: string;
  playerId: string;
  evidence: string;
  eligibility: 'VERIFIED_MAIN_SERVICE' | 'VERIFIED_BYE_WITHOUT_WARMUP';
  policy: EventEconomyProposal;
}): ProposedEventGold {
  if (!id(input.eventId) || !id(input.playerId) || !hash(input.evidence) ||
    !['VERIFIED_MAIN_SERVICE', 'VERIFIED_BYE_WITHOUT_WARMUP'].includes(input.eligibility)) {
    throw new Error('Expected a verified Event service or Bye receipt.');
  }
  const policy = prepareEventEconomyProposal(input.policy);
  const main = input.eligibility === 'VERIFIED_MAIN_SERVICE';
  return award(input.eventId, input.playerId, main ? 'MAIN_SERVICE' : 'BYE', main ? policy.mainService : policy.bye,
    eventEconomyDigest([input.evidence, policy]));
}

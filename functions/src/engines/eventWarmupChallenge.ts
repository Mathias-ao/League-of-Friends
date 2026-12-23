import {isDeepStrictEqual} from 'node:util';
import type {GameConfiguration, MatchParticipant, Player} from '../domain/types.js';
import {validateEventGameSettings} from './eventGameSettings.js';
import {DEFAULT_POWER_RATING_CONFIG} from './powerRatingBalance.js';

export const PLAYER_WARMUP_MODEL = 'AOF_PLAYER_WARMUPS_V1';
export const EXCLUSIVE_ORDINARY_WARMUP = 'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1';
export const BEST_WARMUP_POLICY = 'AOF_BEST_WARMUP_V1';
export type WarmupMode = 'RIGID' | 'SEMI_OPEN' | 'SPECIAL';
const fixedSizes = {ONE_V_ONE: 1, TWO_V_TWO: 2, THREE_V_THREE: 3, FOUR_V_FOUR: 4} as const;
export type WarmupFormat = keyof typeof fixedSizes | 'FFA';
interface WarmupOptionInput {
  label?: string;
  format?: WarmupFormat;
  gameConfig?: GameConfiguration;
}
export interface PlayerWarmupPolicyInput extends WarmupOptionInput {
  mode?: WarmupMode;
  pairingPolicy?: typeof EXCLUSIVE_ORDINARY_WARMUP;
  formats?: WarmupOptionInput[];
}
export interface WarmupOption {
  label: string;
  format: WarmupFormat;
  gameConfig: GameConfiguration;
}

export function resolvePlayerWarmupPolicy(input: PlayerWarmupPolicyInput) {
  const {mode, pairingPolicy} = input;
  if (pairingPolicy !== undefined && pairingPolicy !== EXCLUSIVE_ORDINARY_WARMUP) {
    throw Error('Unknown Warmup pairing policy.');
  }
  if (mode !== 'RIGID' && mode !== 'SEMI_OPEN' && mode !== 'SPECIAL') {
    throw Error('Choose a Warmup mode.');
  }
  const options = mode === 'SEMI_OPEN' ? input.formats : [input];
  if (!Array.isArray(options) || !options.length || options.length > 12) {
    throw Error('Announce between one and twelve playable options.');
  }
  const formats = options.map((option): WarmupOption => {
    const format = option?.format ?? 'ONE_V_ONE';
    const label = option?.label?.trim() || (mode === 'SEMI_OPEN' ? '' : mode === 'SPECIAL' ? 'Special Warmup' : 'Warmup');
    if ((!Object.hasOwn(fixedSizes, format) && format !== 'FFA') || !label || label.length > 80) {
      throw Error('Give each Warmup option a name and a supported format.');
    }
    const gameConfig = option.gameConfig;
    if (!gameConfig || gameConfig.civilizations?.mode === 'DRAFT') {
      throw Error('Choose a playable Warmup configuration. Civilization drafts are available for the Main Event.');
    }
    validateEventGameSettings(gameConfig, format === 'THREE_V_THREE' || format === 'FOUR_V_FOUR' ? 'BIG_TEAM' : format);
    if (mode === 'SPECIAL' && gameConfig.diplomacyEnabled) throw Error('Use the individually announced Special Warmup rules.');
    if (mode === 'SPECIAL' && !gameConfig.maps.pool.length) throw Error('Name the custom map or scenario.');
    return {label, format, gameConfig};
  });
  if (new Set(formats.map(option => option.label.toLocaleLowerCase('en-US'))).size !== formats.length) {
    throw Error('Each Warmup option needs a distinct name.');
  }
  return {modelVersion: PLAYER_WARMUP_MODEL, mode, scoringPolicy: BEST_WARMUP_POLICY, gameConfig: formats[0].gameConfig, formats};
}

export function exclusiveOrdinaryWarmup(event: {
  warmupPairingPolicy?: unknown;
  warmupPolicy?: {mode?: unknown};
}): boolean {
  return event.warmupPairingPolicy === EXCLUSIVE_ORDINARY_WARMUP &&
    (event.warmupPolicy?.mode === 'RIGID' || event.warmupPolicy?.mode === 'SEMI_OPEN');
}

export function projectWarmupChallengeStatus(
  challenge: {status?: string; pairingPolicy?: unknown; challengerPlayerId?: string; resolvedBy?: string},
  viewerId: string,
): string | undefined {
  if (challenge.pairingPolicy === EXCLUSIVE_ORDINARY_WARMUP && challenge.status === 'DECLINED' &&
    viewerId !== challenge.challengerPlayerId && viewerId !== challenge.resolvedBy) {
    return 'WITHDRAWN';
  }
  return challenge.status;
}

export function matchesAnnouncedWarmupTerms(
  policy: {mode?: WarmupMode; formats?: WarmupOption[]} | undefined,
  challenge: {mode?: unknown; formatIndex?: unknown; option?: unknown},
): boolean {
  const {formatIndex} = challenge;
  if (!policy?.mode || policy.mode !== challenge.mode ||
    typeof formatIndex !== 'number' || !Number.isInteger(formatIndex) || formatIndex < 0) return false;
  const option = policy.formats?.[formatIndex];
  return !!option && isDeepStrictEqual(option,challenge.option);
}

export function warmupParticipants(format: WarmupFormat, chooserId: string, opponentId: string,
  teammates: string[], otherOpponents: string[]): MatchParticipant[] {
  const ids = [chooserId, ...teammates, opponentId, ...otherOpponents];
  if (new Set(ids).size !== ids.length) throw Error('Choose different players for each place.');
  if (format === 'FFA') {
    if (teammates.length || ids.length > 8) throw Error('Free-for-all supports up to eight individual players.');
    return ids.map((playerId, index) => ({playerId, slot: index + 1, team: null}));
  }
  const sideSize = fixedSizes[format];
  if (teammates.length !== sideSize - 1 || otherOpponents.length !== sideSize - 1) {
    throw Error('Fill both sides for the chosen format.');
  }
  return ids.map((playerId, index) => ({playerId, slot: index + 1, team: index < sideSize ? 1 : 2}));
}

type Strength = Pick<Player, 'currentPowerRating' | 'provisionalRating' | 'powerRatingGames'> | undefined;

/** Snapshot at agreement. Each started 100 rating-point advantage earns one Gold,
 * capped at three. Provisional/unrated sides have no established advantage. */
export function strongerOpponentGold(players: Strength[], participants: MatchParticipant[]): number {
  if (players.some(player => !player || player.provisionalRating !== false ||
    player.powerRatingGames < DEFAULT_POWER_RATING_CONFIG.provisionalMatchCount ||
    typeof player.currentPowerRating !== 'number' || !Number.isFinite(player.currentPowerRating))) return 0;
  const chooserTeam = participants[0].team;
  const side = players.filter((_, index) => index === 0 || chooserTeam !== null && participants[index].team === chooserTeam);
  const opposition = players.filter((_, index) => index !== 0 && (chooserTeam === null || participants[index].team !== chooserTeam));
  const average = (roster: Strength[]) => roster.reduce((sum, player) => sum + player!.currentPowerRating!, 0) / roster.length;
  const gap = average(opposition) - average(side);
  return Math.min(3, Math.max(0, Math.ceil(gap / 100)));
}

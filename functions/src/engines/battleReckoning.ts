import {createHash} from 'node:crypto';

export const testimonyKinds = [
  'ELIMINATED_BY', 'SURVIVED', 'STANDING_DEFEAT', 'RESIGNED', 'DISCONNECTED', 'UNATTRIBUTED',
] as const;
export type TestimonyKind = typeof testimonyKinds[number];
export type ReckoningTestimony = Readonly<{kind: TestimonyKind; eliminatorPlayerId?: string}>;
export type SealedTestimony = Readonly<{playerId: string; testimony: ReckoningTestimony}>;
export type ReckoningAuthority = Readonly<{
  revision: string;
  winners: readonly string[];
  standingPlayerIds: readonly string[];
  fallenPlayerIds: readonly string[];
  /** Launch free-for-all requires standing winners and no standing nonwinners. */
  freeForAllRule?: true;
}>;

type Participant = {
  playerId: string;
  submitted: boolean;
  readiness: 'SEALED'|'VERIFIED_SURVIVOR'|'PENDING';
  officialWinner: boolean|null;
  survival: 'STANDING'|'FALLEN'|'UNKNOWN';
  testimony?: ReckoningTestimony;
  attribution?: 'PENDING'|'REVIEW'|'CREDITED'|'REJECTED';
  attributionDisputed?: boolean;
  gold?: number;
};

export type BattleReckoning = Readonly<{
  matchId: string;
  phase: 'COLLECTING'|'REVEALED'|'PENDING';
  cutoffAt: string|null;
  viewerPlayerId: string;
  canSubmit: boolean;
  participants: readonly Participant[];
  revision: string|null;
}>;

export function readReckoningTestimony(input: unknown, viewer: string, roster: readonly string[]): ReckoningTestimony|null {
  if (!input || typeof input !== 'object') return null;
  const {kind, eliminatorPlayerId} = input as Partial<ReckoningTestimony>;
  if (!kind || !testimonyKinds.includes(kind)) return null;
  if (kind === 'ELIMINATED_BY') {
    if (!eliminatorPlayerId || eliminatorPlayerId === viewer || !roster.includes(eliminatorPlayerId)) return null;
    return {kind, eliminatorPlayerId};
  }
  return eliminatorPlayerId == null ? {kind} : null;
}

export function contradictsReckoningAuthority(choice: ReckoningTestimony, winner: boolean|null, survival: Participant['survival'],
  freeForAllRule = false) {
  switch (choice.kind) {
    case 'SURVIVED':
      return survival === 'FALLEN' || freeForAllRule && winner === false;
    case 'STANDING_DEFEAT':
      return freeForAllRule || winner === true || survival === 'FALLEN';
    case 'ELIMINATED_BY':
    case 'RESIGNED':
    case 'DISCONNECTED':
      return survival === 'STANDING' || freeForAllRule && winner === true;
    default:
      return false;
  }
}

export function projectReckoning(input: {
  matchId: string;
  roster: readonly string[];
  viewerPlayerId: string;
  authority: ReckoningAuthority|null;
  sealed: readonly SealedTestimony[];
  disputedPlayerIds?: readonly string[];
  rejectedPlayerIds?: readonly string[];
  opened: boolean;
  revealed: boolean;
  cutoffMs: number|null;
  nowMs: number;
}): BattleReckoning {
  const submitted = new Map(input.sealed.map(row => [row.playerId, row.testimony]));
  const participants: Participant[] = input.roster.map(playerId => {
    const officialWinner = input.authority?.winners.includes(playerId) ?? null;
    const survival = input.authority?.standingPlayerIds.includes(playerId) ? 'STANDING' :
      input.authority?.fallenPlayerIds.includes(playerId) ? 'FALLEN' : 'UNKNOWN';
    return {
      playerId,
      submitted: submitted.has(playerId),
      readiness: officialWinner && survival === 'STANDING' ? 'VERIFIED_SURVIVOR' :
        submitted.has(playerId) ? 'SEALED' : 'PENDING',
      officialWinner,
      survival,
    };
  });
  const cutoffReached = input.cutoffMs != null && input.nowMs >= input.cutoffMs;
  const ready = participants.every(player => player.readiness !== 'PENDING');
  const revealed = !!input.authority && (input.revealed || ready || cutoffReached);
  const viewer = participants.find(player => player.playerId === input.viewerPlayerId);
  return {
    matchId: input.matchId,
    phase: revealed ? 'REVEALED' : input.revealed || !input.opened || cutoffReached ? 'PENDING' : 'COLLECTING',
    cutoffAt: input.cutoffMs == null ? null : new Date(input.cutoffMs).toISOString(),
    viewerPlayerId: input.viewerPlayerId,
    canSubmit: !!viewer && input.opened && !revealed && !input.revealed && !cutoffReached && viewer.readiness === 'PENDING',
    participants: participants.map(player => {
      if (!revealed) return {...player, officialWinner: null, survival: 'UNKNOWN'};
      const testimony = submitted.get(player.playerId);
      if (!testimony) return player.readiness === 'PENDING' ? {...player, attribution:'PENDING'} : player;
      const disputed = input.disputedPlayerIds?.includes(player.playerId) ?? false;
      const rejected = input.rejectedPlayerIds?.includes(player.playerId) ?? false;
      const conflict = contradictsReckoningAuthority(testimony,player.officialWinner,player.survival,input.authority?.freeForAllRule);
      const credit = !!input.authority?.freeForAllRule && !rejected && !disputed && !conflict && testimony.kind === 'ELIMINATED_BY';
      const review = disputed || conflict || testimony.kind === 'ELIMINATED_BY' && !credit;
      return {
        ...player, testimony, ...(credit ? {survival:'FALLEN' as const} : {}),
        ...(rejected ? {attribution:'REJECTED' as const} : review ? {attribution:'REVIEW' as const} : credit ? {attribution:'CREDITED' as const} : {}),
        ...(disputed ? {attributionDisputed:true} : {}),
      };
    }),
    revision: input.authority?.revision ?? null,
  };
}

export function acceptedReckoningEliminations(
  view: BattleReckoning,
  verified: readonly Readonly<{
    authorityRevision: string;
    fallenPlayerId: string;
    eliminatorPlayerId: string;
    evidenceId: string;
  }>[],
) {
  if (view.phase !== 'REVEALED' || !view.revision) return [];
  const participants = new Set(view.participants.map(player => player.playerId));
  return view.participants.flatMap(player => {
    const testimony = player.testimony;
    if (player.attributionDisputed || player.attribution === 'REJECTED' || player.survival !== 'FALLEN' ||
        testimony?.kind !== 'ELIMINATED_BY') return [];
    const candidates = verified.filter(fact => fact.authorityRevision === view.revision &&
      fact.fallenPlayerId === player.playerId && /^[a-f0-9]{64}$/.test(fact.evidenceId));
    const eliminator = testimony.eliminatorPlayerId;
    const victimTestimony = player.attribution === 'CREDITED';
    if (!eliminator || eliminator === player.playerId || !participants.has(eliminator) || !victimTestimony && !candidates.length ||
        candidates.some(fact => fact.eliminatorPlayerId !== eliminator)) return [];
    return [{
      matchId: view.matchId, fallenPlayerId: player.playerId, eliminatorPlayerId: eliminator,
      authorityRevision: view.revision!,
      evidenceId: createHash('sha256').update(JSON.stringify([
        view.matchId, view.revision, player.playerId, eliminator,
        ...(victimTestimony ? ['AUTHENTICATED_VICTIM_TESTIMONY_V1'] : []),
        [...new Set(candidates.map(fact => fact.evidenceId))].sort(),
      ])).digest('hex'),
    }];
  });
}

import type { GameRecord, LeagueRepository } from './league';
import type { GameStatistics } from './statistics';
import type { Mark } from './battleLedger';

type Slot = { replaySlot: number; playerId: string };
export type Declarations = Map<string, Mark[]>;
function requireEvidence(ok: unknown): asserts ok {
  if (!ok) throw new Error('Unverified declaration history');
}
function object(input: unknown): Record<string, unknown> {
  requireEvidence(input && typeof input === 'object' && !Array.isArray(input));
  return input as Record<string, unknown>;
}
// The two review models describe directed commands. Never infer effective
// alliance, changes of allegiance, or social events from the request.
export function declarations(
  game: GameStatistics,
  input: unknown,
  mapping: Slot[],
  source: unknown,
): Declarations {
  const review = object(input),
    history = object(review.declaredHistory);
  requireEvidence(
    review.modelVersion === 'AOF_RECORDING_DIPLOMACY_REVIEW_V2' &&
      review.status === 'REVIEW_AVAILABLE' &&
      review.effectiveCommandPromotionEnabled === false &&
      history.modelVersion === 'AOF_DECLARED_DIPLOMACY_HISTORY_V1' &&
      history.identityNamespace === 'CANONICAL_REPLAY_PLAYER_ID' &&
      history.claimLayer === 'RECONSTRUCTED_COMMAND_HISTORY',
  );
  const current = object(source),
    outer = object(review.source),
    inner = object(history.source);
  requireEvidence(typeof current.replaySha256 === 'string' && /^[a-f0-9]{64}$/.test(current.replaySha256));
  for (const key of ['replaySha256', 'canonicalManifestSha256', 'extractionRunId'])
    requireEvidence(outer[key] === current[key] && inner[key] === outer[key]);
  const slots = new Map(mapping.map((m) => [m.replaySlot, m.playerId]));
  const players = new Map(game.players.map((p) => [p.playerId, p.name]));
  requireEvidence(
    slots.size === players.size &&
      mapping.length === players.size &&
      new Set(slots.values()).size === players.size &&
      mapping.every((m) => Number.isSafeInteger(m.replaySlot) && players.has(m.playerId)),
  );
  const result: Declarations = new Map();
  requireEvidence(Array.isArray(history.turningPoints));
  for (const raw of history.turningPoints) {
    const beat = object(raw),
      moment = object(beat.moment),
      at = moment.atMs;
    const from = slots.get(beat.fromPlayerId as number),
      to = slots.get(beat.toPlayerId as number);
    const stance = beat.declarationAfter;
    requireEvidence(
      from &&
        to &&
        from !== to &&
        typeof at === 'number' &&
        Number.isFinite(at) &&
        at >= 0 &&
        at <= game.durationMs &&
        typeof stance === 'string' &&
        ['ALLY', 'ENEMY', 'NEUTRAL', 'UNKNOWN'].includes(stance),
    );
    const rows = result.get(from) ?? [];
    rows.push({
      evidenceId: typeof beat.beatId === 'string' ? beat.beatId : undefined,
      start: at,
      end: at,
      title:
        stance === 'UNKNOWN' ? 'Unclassified order' : stance[0] + stance.slice(1).toLowerCase() + ' declaration',
      kind: stance,
      lane: 'Diplomacy',
      detail: players.get(from) + ' → ' + players.get(to) + ' · Recorded order',
    });
    result.set(from, rows);
  }
  return result;
}

export async function readDeclarations(
  repository: LeagueRepository,
  game: GameStatistics,
  record: GameRecord,
  signal: AbortSignal,
) {
  const replay = record.replay;
  requireEvidence(
    game.eligible &&
      record.gameId === game.gameId &&
      !record.resultDisputeOpen &&
      record.result &&
      replay?.statisticsState === 'READY' &&
      replay.statisticsId === game.sourceHash &&
      replay.statisticsRevision === game.revision,
  );
  const ids = { matchId: game.matchId, gameId: game.gameId };
  if (replay.statisticsDelivery === 'LEGACY') {
    const result = await repository.replayStatistics(game.matchId, game.gameId);
    requireEvidence(
      !signal.aborted &&
        result.success &&
        result.matchId === game.matchId &&
        result.gameId === game.gameId &&
        result.statisticsId === game.sourceHash,
    );
    const facts = object(result.statistics.matchFacts);
    requireEvidence(
      Array.isArray(facts.players) &&
        result.playerMapping.length === facts.players.length &&
        new Set(result.playerMapping.map((m) => m.replaySlot)).size === facts.players.length,
    );
    const mapping = facts.players.map((raw) => {
      const row = object(raw),
        match = result.playerMapping.filter((m) => m.replaySlot === row.replaySlot);
      requireEvidence(match.length === 1 && typeof row.playerId === 'number');
      return { replaySlot: row.playerId, playerId: match[0].playerId };
    });
    return declarations(game, result.diplomacyReview, mapping, facts.source);
  }
  requireEvidence(
    replay.statisticsDelivery === 'NATIVE_BOUNDED_V1' &&
      replay.nativeSocialRecordAvailable &&
      replay.nativePlayerMapping &&
      repository.activeNativeBattleRecord,
  );
  const header = await repository.activeNativeBattleRecord({ ...ids, mode: 'overview' });
  const matches = (r: typeof header) =>
    !signal.aborted &&
    r.success &&
    r.state === 'READY' &&
    r.version === 'AOF_NATIVE_BATTLE_RECORD_READER_V1' &&
    r.delivery === 'NATIVE_BOUNDED_V1' &&
    r.matchId === game.matchId &&
    r.gameId === game.gameId &&
    r.statisticsId === game.sourceHash &&
    r.artifactSha256 === header.artifactSha256 &&
    r.reviewRevision === header.reviewRevision;
  requireEvidence(
    matches(header) &&
      header.mode === 'overview' &&
      header.diplomacy?.status === 'REVIEW_AVAILABLE' &&
      header.artifactSha256 &&
      header.reviewRevision,
  );
  let bytes: Uint8Array<ArrayBuffer> | undefined,
    digest: string | undefined,
    offset = 0;
  // Match the native viewer's inline cap, revision binding and integrity checks.
  for (let i = 0; i < 8; i++) {
    const part = await repository.activeNativeBattleRecord({
      ...ids,
      mode: 'fragment',
      section: 'diplomacyReview',
      offset,
      expectedArtifactSha256: header.artifactSha256,
      expectedReviewRevision: header.reviewRevision,
    });
    requireEvidence(
      matches(part) &&
        part.mode === 'fragment' &&
        part.section === 'diplomacyReview' &&
        part.offset === offset &&
        part.chunkBase64 &&
        part.contentSha256 &&
        part.totalBytes &&
        part.totalBytes <= 256 * 1024,
    );
    bytes ??= new Uint8Array(part.totalBytes);
    digest ??= part.contentSha256;
    requireEvidence(digest === part.contentSha256 && part.totalBytes === bytes.length);
    const chunk = Uint8Array.from(atob(part.chunkBase64), (c) => c.charCodeAt(0));
    bytes.set(chunk, offset);
    offset += chunk.length;
    if (part.complete) {
      requireEvidence(offset === bytes.length && part.nextOffset === null);
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      requireEvidence(
        !signal.aborted &&
          Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('') === digest,
      );
      return declarations(
        game,
        JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)),
        replay.nativePlayerMapping,
        header.source,
      );
    }
    requireEvidence(part.nextOffset === offset);
  }
  throw new Error('Incomplete declaration review');
}

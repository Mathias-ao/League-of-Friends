import {declare} from './evidenceWriter.js';
import {declarations,readEvidence} from './evidenceReader.js';
import {Timestamp, type DocumentSnapshot, type Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {eventEconomyDigest} from '../engines/eventEconomy.js';
import {acceptedReckoningEliminations, projectReckoning, type ReckoningAuthority} from '../engines/battleReckoning.js';
import {currentBoundGameOutcome, currentOfficialBattleWinners} from '../engines/recordingMatchFacts.js';
import type {ReckoningBattleStatistics} from '../engines/reckoningStatistics.js';

type Data = FirebaseFirestore.DocumentData;
export const isFfaReckoningFormat = (format: unknown) => format === 'FFA' || format === 'FFA_DIPLOMACY';

export function hasFinalReckoningPolicy(event: Data, battleId: string, match: Data) {
  const act = match.scoringSnapshot?.rules?.act;
  const ids = act === 'MAIN' ? event.officialMatchIds : act === 'WARMUP' ? event.warmupMatchIds : null;
  const terms=match.eventEconomyTerms;
  return !!event.eventEconomyBalance?.finalEventRewards && !!terms?.agreement?.balance?.finalEventRewards &&
    terms.policyFingerprint===event.eventEconomyBalance.fingerprint &&
    terms.agreement.balance.fingerprint===terms.policyFingerprint &&
    terms.agreement.matchId===battleId && terms.agreement.eventId===match.eventId &&
    terms.agreement.format===match.format && event.seasonId === match.seasonId &&
    isFfaReckoningFormat(match.format) && match.seriesRule?.maxGames === 1 && match.seriesRule?.gamesRequiredToWin === 1 &&
    match.warmupChallenge?.mode !== 'SPECIAL' && Array.isArray(ids) && ids.includes(battleId) &&
    Array.isArray(match.participants) && match.participants.every((player: Data) => player?.team == null) &&
    !match.replacementMatchId && !match.supersededAt && !match.supersededByMatchIds?.length;
}

export function reckoningDocument(matchId: string, match: Data, roster: readonly string[]) {
  return declarations.reckoning.collection(db).doc(eventEconomyDigest([matchId, match.eventId, match.seasonId, [...roster].sort()]));
}

export async function readReckoningAuthority(tx: Transaction, snapshot: DocumentSnapshot, finalRules: boolean): Promise<ReckoningAuthority | null> {
  const match = snapshot.data()!;
  if (match.status !== 'COMPLETED' || !match.canonicalResult || match.activeResultDisputeId) return null;
  const games = await tx.get(snapshot.ref.collection('games'));
  if (finalRules && (games.size !== 1 || games.docs[0].id !== match.canonicalResult.sourceGameId)) return null;
  const currentGames = await Promise.all(games.docs.map(async doc => {
    const game = doc.data();
    const boundHash = game.recordingResultBinding?.sourceHash ?? (finalRules ? game.activeReplayStatisticsId : null);
    let source = null;
    if (typeof boundHash === 'string' && boundHash === game.activeReplayStatisticsId) {
      const row = (await readEvidence(doc.ref,boundHash,tx)).source;
      if (row?.matchId === snapshot.id && row.gameId === doc.id) source = row;
    }
    return {gameId:doc.id, game, source, outcome:currentBoundGameOutcome(game,match,source)};
  }));
  if (finalRules) {
    const [{game,source}] = currentGames;
    const roster = match.participants.map((player: Data) => player.playerId).sort();
    const mapped = Array.isArray(source?.playerMapping) ? source.playerMapping.map((player: Data) => player.playerId).sort() : null;
    const gameIds = Array.isArray(game.players) ? game.players.map((player: Data) => player.playerId).sort() : null;
    if (source?.state !== 'READY' || source.sourceHash !== game.activeReplayStatisticsId ||
        game.replayStatisticsState !== 'READY' || JSON.stringify(roster) !== JSON.stringify(mapped) ||
        JSON.stringify(roster) !== JSON.stringify(gameIds)) return null;
  }
  const winners = currentOfficialBattleWinners(match,currentGames);
  if (!winners) return null;
  const diplomacy = match.format === 'FFA_DIPLOMACY' || match.gameConfigSnapshot?.diplomacyEnabled === true;
  if (finalRules && (winners.length === 1 ? match.canonicalResult.type !== 'PLAYER_WIN'
      : !diplomacy || match.canonicalResult.type !== 'COALITION_WIN')) return null;
  return {
    revision: eventEconomyDigest([snapshot.id,match.canonicalResult.revision,winners,currentGames.map(({gameId,game,outcome}) =>
      [gameId,game.canonicalResult?.revision,game.activeReplayStatisticsId,outcome.qualification]),
      ...(finalRules ? ['FINAL_EVENT_FFA'] : [])]),
    winners, standingPlayerIds:finalRules ? winners : [], fallenPlayerIds:[],
    ...(finalRules ? {freeForAllRule:true as const} : {}),
  };
}

export function reckoningCutoff(match: Data, finalRules: boolean) {
  const hours = finalRules ? 24 : match.reckoningPolicy?.cutoffHours;
  const completed = match.firstCompletedAt ?? match.completedAt;
  if (!Number.isSafeInteger(hours) || hours <= 0 || hours > 24 * 30 || !(completed instanceof Timestamp)) return null;
  return completed.toMillis() + hours * 3_600_000;
}

export function projectStoredReckoning(input: {
  matchId: string; roster: readonly string[]; viewerPlayerId: string; authority: ReckoningAuthority | null;
  opened: boolean; state?: Data; cutoffMs: number | null; nowMs: number;
}) {
  const {state, ...view} = input;
  const resolved: Data[] = (state?.reviewResolutions ?? []).filter((row: Data) =>
    row.authorityRevision === input.authority?.revision);
  const disputedPlayerIds = (state?.disputedPlayerIds ?? []).filter((id: string) =>
    !resolved.some(row => row.fallenPlayerId === id));
  return projectReckoning({
    ...view, sealed: state?.sealed ?? [], disputedPlayerIds, revealed: !!state?.revealedAt,
    rejectedPlayerIds:resolved.filter(row=>row.decision==='REJECT').map(row=>row.fallenPlayerId),
  });
}

/** Re-qualify the sealed record against current authority for every consumer. */
export async function readFinalReckoning(tx: Transaction, event: Data, battle: DocumentSnapshot, nowMs = Date.now()) {
  const match = battle.data();
  if (!match || !hasFinalReckoningPolicy(event,battle.id,match)) return null;
  const roster: string[] = (match.participants ?? []).map((player: Data) => player.playerId);
  if (roster.length < 3 || roster.length > 8 || roster.some(id => typeof id !== 'string' || !id) ||
      new Set(roster).size !== roster.length) return null;
  const ref = reckoningDocument(battle.id,match,roster);
  const [authority, document] = await Promise.all([readReckoningAuthority(tx,battle,true),tx.get(ref)]);
  const state = (await declarations.reckoning.verified(document,tx)).payload;
  const cutoffMs = reckoningCutoff(match,true);
  const view = projectStoredReckoning({matchId:battle.id, roster, viewerPlayerId:'', authority, state, opened:!!authority,
    cutoffMs, nowMs});
  const eliminations=acceptedReckoningEliminations(view,[]);
  // The sealed record and current Battle stay the single authority. Future
  // server-side history readers can use this binding without reading raw testimony.
  const qualifiedHistory=eliminations.map(credit=>{
    const sealed=state?.sealed?.find((row:Data)=>row.playerId===credit.fallenPlayerId);
    return {...credit,eventId:match.eventId,seasonId:match.seasonId,officialWinnerIds:authority!.winners,
      victimSurvival:'FALLEN' as const,qualification:'QUALIFIED' as const,testimonyMethod:'AUTHENTICATED_VICTIM_TESTIMONY_V1' as const,
      sealedAt:sealed?.sealedAt??null,testimonyRecordId:ref.id,termsDigest:match.eventEconomyTerms.agreement.digest,
      policyFingerprint:match.eventEconomyTerms.policyFingerprint};
  });
  return {view,eliminations,qualifiedHistory,ref,state,cutoffMs};
}

export async function advanceFinalReckoning(matchId: string, nowMs = Date.now(), queuedRef?: FirebaseFirestore.DocumentReference) {
  if (process.env.AOF_RECKONING_V1 !== 'enabled') return;
  return db.runTransaction(async tx => {
    const battle = await tx.get(db.collection('matches').doc(matchId));
    const match = battle.data();
    const event = match && isFfaReckoningFormat(match.format) && typeof match.eventId === 'string'
      ? (await tx.get(db.collection('events').doc(match.eventId))).data() : null;
    const ceremony = event && await readFinalReckoning(tx,event,battle,nowMs);
    if (queuedRef && queuedRef.path !== ceremony?.ref?.path) {
      const stale = await tx.get(queuedRef);
      if (stale.data()?.matchId === matchId) declare(tx,db,'reckoning',null,stale.data()).update(queuedRef,{pendingRevealAt:null});
    }
    if (!match || !ceremony) return;
    const {view,ref,state,cutoffMs} = ceremony;
    const revealNow = !state?.revealedAt && view.phase === 'REVEALED';
    const pending = view.phase !== 'REVEALED' && view.revision && cutoffMs !== null && cutoffMs > nowMs ? cutoffMs : null;
    if (!revealNow && (state?.pendingRevealAt?.toMillis() ?? null) === pending) return;
    declare(tx,db,'reckoning',null,state).set(ref,{matchId,eventId:match.eventId,pendingRevealAt:pending === null ? null : Timestamp.fromMillis(pending),
      cutoffAt:cutoffMs === null ? null : Timestamp.fromMillis(cutoffMs),
      revealedAt:state?.revealedAt ?? (revealNow ? Timestamp.fromMillis(nowMs) : null)},{merge:true});
  });
}

export async function collectReckoningStatistics(battles: readonly DocumentSnapshot[], tx: Transaction,
  requireSeasonEligibility: boolean): Promise<ReckoningBattleStatistics[]> {
  if (process.env.AOF_RECKONING_V1 !== 'enabled') return [];
  const events = new Map<string, Data | undefined>();
  const rows: ReckoningBattleStatistics[] = [];
  for (const battle of battles) {
    const match = battle.data();
    if (!match || !isFfaReckoningFormat(match.format) || typeof match.eventId !== 'string' ||
        !['COMPLETED','DISPUTED'].includes(match.status) ||
        requireSeasonEligibility && match.context?.affectsSeasonStats !== true) continue;
    if (!events.has(match.eventId)) {
      events.set(match.eventId,(await tx.get(db.collection('events').doc(match.eventId))).data());
    }
    const event = events.get(match.eventId);
    if (!event) continue;
    const ceremony = await readFinalReckoning(tx,event,battle);
    if (!ceremony) continue;
    const {view,eliminations} = ceremony;
    const revealed = view.phase === 'REVEALED';
    const complete = revealed && view.participants.every(player =>
      player.survival === 'STANDING' || (player.testimony != null && !player.attributionDisputed &&
        player.attribution !== 'REVIEW' && player.attribution !== 'REJECTED' && player.testimony.kind !== 'UNATTRIBUTED'));
    rows.push({matchId:battle.id, coverage:complete ? 'COMPLETE' : revealed ? 'PARTIAL' : 'PENDING',
      method:'RECKONING_VICTIM_TESTIMONY_V1', eliminations,
      participants:view.participants.map(({playerId,survival}) => ({playerId, survival}))});
  }
  return rows;
}

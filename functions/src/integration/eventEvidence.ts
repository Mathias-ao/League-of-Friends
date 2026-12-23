import {declarations,occurrenceRef} from '../services/evidenceReader.js';
import {standaloneBattle} from './battleOccurrence.js';
import {HttpsError} from 'firebase-functions/v2/https';
import type {DocumentSnapshot, Transaction} from 'firebase-admin/firestore';
import {readCurrentBattleOccurrenceInputs} from '../commands/results/battleOccurrence.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {classifyEventStrength,proposeOrdinaryWarmupAwards} from '../engines/eventEconomy.js';
import {verifyEventEconomyBalanceSnapshot} from '../engines/eventEconomyBalance.js';
import {assertMainBattleGoldAgreement} from '../engines/operationalEventGold.js';
import {PLAYER_WARMUP_MODEL} from '../engines/eventWarmupChallenge.js';
import {currentGoldAuthority} from '../services/operationalEventGold.js';
import {completeSet} from '../services/finishedProfile.js';
import {readFinalReckoning} from '../services/reckoningAuthority.js';
import {verifiedOccurrence, type OccurrenceBattle} from './battleOccurrence.js';
import {evaluateCompetitiveStreakHistory} from './competitiveStreakHistory.js';
import {scheduleTimestampMillis} from './socialScheduleOrder.js';
import {authorizedCompetitiveStreakScope} from '../services/operationalStreakGold.js';

export type QualifiedEventEvidence = {
  battleId: string; eventId: string; actorPlayerId: string; targetPlayerId: string; sourceRevision: string;
  kind: 'CHALLENGE_INITIATIVE' | 'VOLUNTARY_ACCEPTANCE' | 'MERCENARY_ASSISTANCE' | 'RECKONING_ELIMINATION';
  significance: 0.5 | 1; repeatedChallenge: boolean;
  gallantry?: 1 | 2;
};

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const activeEvent = new Set(['PUBLISHED', 'ACTIVE', 'COMPLETED', 'POSTPONED']);
const competitionFormats = new Set(['ONE_V_ONE', 'TWO_V_TWO', 'THREE_V_THREE', 'FOUR_V_FOUR', 'ASYMMETRIC_TEAM']);
const inactive = new Set(['PROPOSED', 'CANCELLED', 'VOID', 'SUPERSEDED']);
const exactIds = (value: unknown, expected: readonly string[]) =>
  Array.isArray(value) && value.length === expected.length && new Set(value).size === value.length &&
  value.every(id => expected.includes(id));

/** Re-read source-current consent, outcome and testimony in the caller's
 * transactional authority fence. Return only owner-pair facts safe for output. */
export async function readQualifiedEventEvidence(
  tx: Transaction, matches: readonly DocumentSnapshot[], owner: string,
  options: {occurrenceEnabled: boolean; reckoningEnabled: boolean; numericalContext?: boolean},
): Promise<QualifiedEventEvidence[]> {
  const rows: QualifiedEventEvidence[] = [];
  const challenges: Array<{row: QualifiedEventEvidence; choiceAt: number; stronger: boolean}> = [];
  const documents = new Map<string, Promise<DocumentSnapshot>>();
  const read = (ref: FirebaseFirestore.DocumentReference) => {
    let result = documents.get(ref.path);
    if (!result) { result = tx.get(ref); documents.set(ref.path, result); }
    return result;
  };
  const occurrenceInputs = new Map<string, Promise<OccurrenceBattle | null>>();
  const occurrence = (ref: FirebaseFirestore.DocumentReference) => {
    let pending = occurrenceInputs.get(ref.id);
    if (!pending) {
      pending = (async () => {
        try {
          const input = await readCurrentBattleOccurrenceInputs(tx, ref.id);
          input.occurrence = (await declarations.occurrence.checked(read(occurrenceRef(ref)),tx)).data() ?? null;
          return input;
        } catch (error) {
          if (error instanceof HttpsError && error.code === 'failed-precondition') return null;
          throw error;
        }
      })();
      occurrenceInputs.set(ref.id, pending);
    }
    return pending;
  };
  const inputById = new Map(matches.map(row => [row.id, row.ref]));
  for (const previous of matches) {
    const snapshot = previous;
    const match = snapshot.data();
    if (match?.status !== 'COMPLETED' || match.opponentKind === 'AI' || match.activeResultDisputeId ||
        match.replacementMatchId || !isId(match.eventId) || !isId(match.seasonId)) continue;
    const choiceId = match.warmupChallenge?.challengeId;
    if (!isId(choiceId) && !(options.reckoningEnabled && ['FFA', 'FFA_DIPLOMACY'].includes(match.format))) continue;
    const roster = match.participants?.map((row: FirebaseFirestore.DocumentData) => row.playerId);
    if (!Array.isArray(roster) || !roster.every(isId) || !roster.includes(owner) ||
        new Set(roster).size !== roster.length) continue;
    const eventRef = snapshot.ref.firestore.collection('events').doc(match.eventId);
    const event = (await read(eventRef)).data();
    const warmup = event?.warmupMatchIds?.includes(snapshot.id) === true;
    const main = event?.officialMatchIds?.includes(snapshot.id) === true;
    if (!event || event.seasonId !== match.seasonId || !activeEvent.has(event.status) || warmup === main) continue;
    const add = (kind: QualifiedEventEvidence['kind'], actorPlayerId: string, targetPlayerId: string,
      sourceRevision: string, significance: 0.5 | 1 = 0.5) => {
      if (actorPlayerId === targetPlayerId || !roster.includes(actorPlayerId) || !roster.includes(targetPlayerId) ||
          actorPlayerId !== owner && targetPlayerId !== owner) return null;
      const row: QualifiedEventEvidence = {battleId: snapshot.id, eventId: match.eventId, actorPlayerId, targetPlayerId, kind,
        significance, sourceRevision, repeatedChallenge: false};
      rows.push(row);
      return row;
    };
    if (options.reckoningEnabled && ['FFA', 'FFA_DIPLOMACY'].includes(match.format)) {
      const reckoning = await readFinalReckoning(tx, event, snapshot);
      // The stage may reach its cutoff during a read. Only a published reveal
      // can enter history, even if the pure view already considers it due.
      if (reckoning?.state?.revealedAt && reckoning.view.phase === 'REVEALED') {
        for (const credit of reckoning.qualifiedHistory)
          add('RECKONING_ELIMINATION', credit.eliminatorPlayerId, credit.fallenPlayerId,
            bindingDigest([credit.authorityRevision, credit.evidenceId]));
      }
    }
    if (!warmup || !isId(choiceId)) continue;
    const invitation = (await declarations.roundTable.verified(await read(declarations.roundTable.collection(eventRef).doc(choiceId)),tx)).payload;
    if (invitation?.modelVersion !== PLAYER_WARMUP_MODEL || invitation.status !== 'ACCEPTED' ||
        invitation.matchId !== snapshot.id || !exactIds(invitation.participantIds, roster) ||
        !exactIds(invitation.acceptedPlayerIds, roster) || invitation.option?.format !== match.format) continue;
    const actor = invitation.challengerPlayerId, opponent = invitation.guestPlayerId;
    if (!roster.includes(actor) || !roster.includes(opponent) || actor === opponent ||
        (actor !== owner && opponent !== owner) || match.mercenary && !invitation.mercenary) continue;
    const created = scheduleTimestampMillis(invitation.createdAt);
    const consent = roster.map(id => scheduleTimestampMillis(invitation.acceptedAtByPlayer?.[id]));
    const resolved = scheduleTimestampMillis(invitation.resolvedAt);
    if (created === null || resolved === null || consent.some(at => at === null || at < created || at > resolved)) continue;
    const authority = await currentGoldAuthority(tx, snapshot, match);
    if (!authority?.replayHash || !exactIds(authority.genuineParticipants, roster)) continue;
    const terms = match.eventEconomyTerms;
    const revision = bindingDigest([authority.sourceRevision, choiceId, created, resolved, consent, terms?.agreement?.digest ?? null]);
    if (invitation.mercenary) {
      const agreed = scheduleTimestampMillis(invitation.agreedAt);
      const legacyApproved = scheduleTimestampMillis(invitation.authorisedAt) !== null &&
        isId(invitation.authorisedBy) && invitation.authorisedBy === match.mercenary?.authorisedBy;
      const formalId = match.mercenary?.formalMatchId;
      if (!isId(formalId) || formalId === snapshot.id || formalId !== invitation.formalMatchId ||
          !event.warmupMatchIds.includes(formalId)) continue;
      const formal = await read(snapshot.ref.firestore.collection('matches').doc(formalId));
      const original = formal.data();
      if (!original || original.status !== 'COMPLETED' || original.eventId !== match.eventId ||
          original.seasonId !== match.seasonId || original.mercenary || original.opponentKind === 'AI' ||
          original.activeResultDisputeId || original.replacementMatchId ||
          original.scoringSnapshot?.rules?.act !== 'WARMUP' || original.warmupChallenge?.mode === 'SPECIAL') continue;
      const source = await currentGoldAuthority(tx, formal, original);
      if (!source?.replayHash || !source.genuineParticipants.includes(actor) ||
          source.replayHash !== match.mercenary.formalSourceHash ||
          original.canonicalResult?.revision !== match.mercenary.formalRevision) continue;
      if (match.mercenary?.mercenaryPlayerId === actor && match.mercenary?.assistedPlayerId === opponent &&
          terms?.kind === 'ORDINARY_WARMUP' && terms.agreement?.matchId === snapshot.id &&
          terms.agreement?.eventId === match.eventId && terms.agreement?.pairingRevision === choiceId &&
          terms.agreement?.digest === invitation.economyTerms?.agreement?.digest &&
          (agreed !== null && agreed === scheduleTimestampMillis(match.mercenary.agreedAt) || legacyApproved))
        add('MERCENARY_ASSISTANCE', actor, opponent, bindingDigest([revision, source.sourceRevision]), 1);
      continue;
    }
    if (match.warmupChallenge.chooserPlayerId !== actor) continue;
    const choice = add('CHALLENGE_INITIATIVE', actor, opponent, revision);
    const acceptance = add('VOLUNTARY_ACCEPTANCE', opponent, actor, revision);
    if (!choice) continue;
    let stronger = false;
    if (options.numericalContext !== false && terms?.agreement?.eventId === match.eventId &&
        terms?.agreement?.matchId === snapshot.id && terms?.policyFingerprint === event.eventEconomyBalance?.fingerprint) {
      try {
        if (terms.kind === 'ORDINARY_WARMUP' && roster.length === 2 && authority.winnerIds.length === 1 &&
            terms.agreement.pairingRevision === choiceId) {
          proposeOrdinaryWarmupAwards(terms.agreement, {eventId: match.eventId, matchId: snapshot.id,
            participants: [actor, opponent], winnerId: authority.winnerIds[0], resultRevision: match.canonicalResult.revision,
            sourceHash: authority.replayHash});
          stronger = terms.agreement.players.some((quote: FirebaseFirestore.DocumentData) =>
            quote.playerId === actor && quote.tier === 'PUNCHING_UP');
          const winner = authority.winnerIds[0];
          if (stronger) choice.gallantry = winner === actor ? 2 : 1;
          if (acceptance && terms.agreement.players.some((quote: FirebaseFirestore.DocumentData) =>
              quote.playerId === opponent && quote.tier === 'PUNCHING_UP'))
            acceptance.gallantry = winner === opponent ? 2 : 1;
        } else if (terms.kind === 'MULTIPLAYER_WARMUP') {
          const checked = assertMainBattleGoldAgreement(terms.agreement, roster, match.format);
          const rating = (id: string) => checked.players.find(player => player.playerId === id)?.rating ?? null;
          stronger = checked.balance.fingerprint === terms.policyFingerprint &&
            classifyEventStrength(rating(actor), rating(opponent), checked.balance.policy.cutoff) === 'PUNCHING_UP';
        }
      } catch {
        // A missing or unverified historical rating cannot elevate the challenge.
      }
    }
    if (stronger) choice.significance = 1;
    challenges.push({row: choice, choiceAt: created, stronger});
  }
  if (!options.occurrenceEnabled) return rows;
  const streakAuthorization = options.numericalContext === false ? null : authorizedCompetitiveStreakScope();
  const db = matches[0]?.ref.firestore;
  let cohort: Promise<DocumentSnapshot[]> | undefined;
  for (const challenge of challenges) {
    const {row, choiceAt} = challenge;
    const predecessors = challenges.filter(other => other.row.eventId !== row.eventId &&
      other.row.actorPlayerId === row.actorPlayerId && other.row.targetPlayerId === row.targetPlayerId &&
      other.choiceAt < choiceAt);
    for (const prior of predecessors) {
      const proof = await occurrence(inputById.get(prior.row.battleId)!);
      const verified = proof && verifiedOccurrence(proof);
      if (verified && verified.endMs < choiceAt) {
        row.repeatedChallenge = true;
        row.sourceRevision = bindingDigest([row.sourceRevision, prior.row.sourceRevision, verified.binding, verified.revision]);
        break;
      }
    }
    if (challenge.stronger || row.repeatedChallenge) { row.significance = 1; continue; }
    if (!streakAuthorization || !db) continue;
    const current = await occurrence(inputById.get(row.battleId)!);
    const storedBalance = current?.event?.eventEconomyBalance;
    if (!current || !storedBalance ||
        !streakAuthorization.scopes.has(current.match.seasonId + ':' + storedBalance.fingerprint)) continue;
    let minimum: number | undefined;
    try { minimum = verifyEventEconomyBalanceSnapshot(storedBalance).policy.streak[0]?.minimumWins; }
    catch { continue; }
    if (!minimum) continue;
    cohort ??= Promise.all(streakAuthorization.seasons.map(season => Promise.all([
      read(db.collection('seasons').doc(season)),
      tx.get(completeSet(db.collection('events'), 257, ['seasonId', season])),
      tx.get(completeSet(db.collection('matches'), 257, ['seasonId', season])),
    ]))).then(pages => {
      if (pages.some(([season, events, matches]) => !season.exists || events.size >= 257 || matches.size >= 257)) return [];
      const matches = pages.flatMap(([, , matches]) => matches.docs);
      const byId = new Map(matches.map(row => [row.id, row.data()]));
      return pages.every(([, events]) => events.docs.every(row => {
        const event = row.data();
        return [event.officialMatchIds ?? [], event.warmupMatchIds ?? []].every(ids =>
          Array.isArray(ids) && ids.every(id => byId.get(id)?.eventId === row.id));
      })) ? matches : [];
    });
    const relevant = (await cohort).filter(snapshot => snapshot.id !== row.battleId && (() => {
      const match = snapshot.data()!;
      return match.participants?.some((player: FirebaseFirestore.DocumentData) => player.playerId === row.targetPlayerId) &&
        competitionFormats.has(match.format) && !inactive.has(match.status) && match.opponentKind !== 'AI' &&
        !match.replacementMatchId && match.warmupChallenge?.mode !== 'SPECIAL' && !match.gameConfigSnapshot?.diplomacyEnabled &&
        (['WARMUP', 'MAIN'].includes(match.scoringSnapshot?.rules?.act) || standaloneBattle(match));
    })());
    const prior: OccurrenceBattle[] = [];
    let known = true;
    for (const snapshot of relevant) {
      const created = scheduleTimestampMillis(snapshot.data()?.createdAt);
      if (created !== null && created >= choiceAt) continue;
      const input = await occurrence(snapshot.ref);
      const verified = input && verifiedOccurrence(input);
      if (verified && verified.endMs < choiceAt) prior.push(input);
      else if (!verified || verified.startMs < choiceAt) { known = false; break; }
    }
    if (!known || prior.length < minimum) continue;
    const history = evaluateCompetitiveStreakHistory({battles: prior, coverage: 'COMPLETE'});
    const opponent = history.players.find(player => player.playerId === row.targetPlayerId);
    if (opponent?.status === 'VERIFIED' && opponent.current && opponent.current.count >= minimum) {
      row.significance = 1;
      row.sourceRevision = bindingDigest([row.sourceRevision, opponent.current]);
    }
  }
  return rows;
}

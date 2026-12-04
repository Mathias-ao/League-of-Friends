import {Timestamp, type QueryDocumentSnapshot} from 'firebase-admin/firestore';
import {eventEconomyDigest, proposeEventServiceOrBye} from '../engines/eventEconomy.js';
import type {EventEconomyBalance} from '../engines/eventEconomyBalance.js';
import {exclusiveOrdinaryWarmup,PLAYER_WARMUP_MODEL} from '../engines/eventWarmupChallenge.js';
import {warmupWindow} from './eventTiming.js';

type Data = FirebaseFirestore.DocumentData;
export function hasWillingByeEvidence(challenge: Data | undefined, playerId: string) {
  return challenge?.modelVersion===PLAYER_WARMUP_MODEL && challenge.mode!=='SPECIAL' &&
    challenge.acceptedPlayerIds?.includes(playerId) && !challenge.cancellationPlayerIds?.includes(playerId) &&
    !(challenge.resolvedBy===playerId && ['DECLINED','CANCELLED'].includes(challenge.status));
}
export function eligibleByeWindow(event: Data, nowMs: number) {
  return event.warmupEnabled !== false && exclusiveOrdinaryWarmup(event) &&
    ['PUBLISHED','ACTIVE','COMPLETED'].includes(event.status) && event.startsAt instanceof Timestamp &&
    warmupWindow(event.startsAt,event.warmupOpensAt,event.timezone,event.warmupClosesAt).closesAt.toMillis() <= nowMs;
}

export function hasOrdinaryWarmupOpportunity(event: Data, matches: readonly QueryDocumentSnapshot[], playerId: string) {
  const registered = new Set(event.warmupMatchIds ?? []);
  return matches.some(row => {
    const match = row.data();
    return registered.has(row.id) && match.seasonId === event.seasonId && match.opponentKind !== 'AI' &&
      match.scoringSnapshot?.rules?.act === 'WARMUP' && match.warmupChallenge?.mode !== 'SPECIAL' &&
      !['CANCELLED','VOID','SUPERSEDED','PROPOSED'].includes(match.status) && !match.replacementMatchId &&
      match.participants?.some((player: Data) => player.playerId === playerId);
  });
}

export function reviewedByeAwards(eventId: string,event: Data,balance: EventEconomyBalance,
  matches: readonly QueryDocumentSnapshot[], receipts: readonly QueryDocumentSnapshot[], nowMs: number) {
  if (!balance.finalEventRewards || !eligibleByeWindow(event,nowMs)) return [];
  return receipts.flatMap(row => {
    const data = row.data();
    if (data.status !== 'VERIFIED_NO_REPLACEMENT' || data.playerId !== row.id ||
        data.seasonId !== event.seasonId || data.policyFingerprint !== balance.fingerprint ||
        hasOrdinaryWarmupOpportunity(event,matches,row.id)) return [];
    return [proposeEventServiceOrBye({eventId,playerId:row.id,policy:balance.policy,
      eligibility:'VERIFIED_BYE_WITHOUT_WARMUP',evidence:eventEconomyDigest([row.id,data.revision,data.challengeId,data.reviewedBy])})];
  });
}

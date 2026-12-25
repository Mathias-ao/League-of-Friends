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

/** Every Bye a reviewer can confirm or has confirmed. */
export function byeReviews(event:Data,signups:readonly QueryDocumentSnapshot[],attempts:readonly QueryDocumentSnapshot[],
  receipts:readonly QueryDocumentSnapshot[],matches:readonly QueryDocumentSnapshot[]) {
  const byPlayer=new Map(receipts.map(row=>[row.id,row.data()]));
  return signups.flatMap(row=>{
    const current=byPlayer.get(row.id);
    if (current?.status==='VERIFIED_NO_REPLACEMENT') return [{
      playerId:row.id,challengeId:current.challengeId as string,revision:current.revision as number,confirmed:true,
    }];
    if (row.data().rsvp!=='YES' || row.data().signupState!=='CONFIRMED' || hasOrdinaryWarmupOpportunity(event,matches,row.id)) return [];
    const attempted=attempts.find(attempt=>hasWillingByeEvidence(attempt.data(),row.id));
    return attempted?[{playerId:row.id,challengeId:attempted.id,revision:(current?.revision??0) as number,confirmed:false}]:[];
  });
}

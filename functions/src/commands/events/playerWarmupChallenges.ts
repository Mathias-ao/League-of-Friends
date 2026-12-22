import {declare} from '../../services/evidenceWriter.js';
import {declarations} from '../../services/evidenceReader.js';
import {operationalMainTerms,operationalWarmupTerms} from "../../services/operationalEventGold.js";
import {createHash} from 'node:crypto';
import {Timestamp,type Transaction} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer,type AuthenticatedPlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import type {MatchParticipant,Player} from '../../domain/types.js';
import {EXCLUSIVE_ORDINARY_WARMUP,PLAYER_WARMUP_MODEL,exclusiveOrdinaryWarmup,matchesAnnouncedWarmupTerms,projectWarmupChallengeStatus,strongerOpponentGold,warmupParticipants,type WarmupOption} from '../../engines/eventWarmupChallenge.js';
import {scoringSlotId} from '../../engines/seasonPoints.js';
import {competitionId} from '../../services/competitionInput.js';
import {readBattleProtection} from '../../services/eventManagementState.js';
import {readOrdinaryReservations,readOrdinaryWarmupRelease} from '../../services/ordinaryWarmupReservations.js';
import {warmupWindow} from '../../services/eventTiming.js';
import {writeWarmup} from '../../services/warmupLifecycle.js';

export function openWindow(event: FirebaseFirestore.DocumentData|undefined, now: Timestamp) {
  if (!event || !['PUBLISHED','ACTIVE'].includes(event.status) || event.warmupEnabled === false ||
    event.warmupPolicy?.modelVersion !== PLAYER_WARMUP_MODEL || event.finalisedAt || event.completedAt) {
    throw new HttpsError('failed-precondition','Challenges require an open Event with player Warmups.');
  }
  const window = warmupWindow(event.startsAt,event.warmupOpensAt,event.timezone,event.warmupClosesAt);
  if (now.toMillis() < window.opensAt.toMillis() || now.toMillis() >= window.closesAt.toMillis()) {
    throw new HttpsError('failed-precondition','The Warmup play window is closed.');
  }
  return window;
}

export async function checkActor(tx: Transaction, actor: AuthenticatedPlayer) {
  const [link, player] = await Promise.all([
    tx.get(db.collection('authLinks').doc(actor.authUid)),
    tx.get(db.collection('players').doc(actor.playerId)),
  ]);
  if (link.data()?.playerId !== actor.playerId || player.data()?.membershipStatus !== 'ACTIVE') {
    throw new HttpsError('permission-denied','Your league access has changed.');
  }
}

export async function readRoster(tx: Transaction, ref: FirebaseFirestore.DocumentReference, seasonId: string, ids: string[]) {
  return Promise.all(ids.map(async id => {
    const [player, signup, entry, slot] = await Promise.all([
      tx.get(db.collection('players').doc(id)),
      tx.get(ref.collection('participants').doc(id)),
      tx.get(db.collection('seasons').doc(seasonId).collection('participants').doc(id)),
      tx.get(ref.collection('scoringSlots').doc(scoringSlotId('WARMUP',id))),
    ]);
    if (player.data()?.membershipStatus !== 'ACTIVE' || signup.data()?.rsvp !== 'YES' ||
      signup.data()?.signupState !== 'CONFIRMED' || entry.data()?.status !== 'ENTERED') {
      throw new HttpsError('failed-precondition','Everyone in a Warmup must be an active, confirmed Event player.');
    }
    if (slot.exists && (slot.data()?.playerId !== id || slot.data()?.seasonId !== seasonId || slot.data()?.act !== 'WARMUP')) {
      throw new HttpsError('failed-precondition','A player’s Warmup scoring entry needs review.');
    }
    return {player:player.data() as Player,hasSlot:slot.exists};
  }));
}

const MAX_PENDING_CHALLENGES = 200;

async function readPendingChallenges(tx: Transaction, eventRef: FirebaseFirestore.DocumentReference) {
  const pending = await tx.get(declarations.roundTable.collection(eventRef).where('status','==','PENDING').limit(MAX_PENDING_CHALLENGES+1));
  if (pending.size > MAX_PENDING_CHALLENGES) {
    throw new HttpsError('resource-exhausted','There are too many open Warmup invitations. Withdraw unused invitations and try again.');
  }
  await Promise.all(pending.docs.map(d=>declarations.roundTable.verified(d,tx)));
  return pending.docs;
}

function requireFreeOrdinaryReservations(reservations: FirebaseFirestore.DocumentSnapshot[]) {
  if (reservations.some(row => row.exists)) {
    throw new HttpsError('failed-precondition','Someone in this challenge already has an agreed ordinary Warmup.');
  }
}

interface ChallengeInput {
  eventId: string;
  requestId: string;
  opponentPlayerId: string;
  formatIndex?: number;
  teammatePlayerIds?: string[];
  otherOpponentPlayerIds?: string[];
}

function playerIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 6) throw new HttpsError('invalid-argument','Choose a playable roster.');
  for (const id of value) competitionId(id, 'player');
  return value;
}

export const createEventWarmupChallenge = onCall<ChallengeInput>(callableOptions,async request => {
  const actor = await requireLeaguePlayer(request);
  const {eventId,requestId,opponentPlayerId,formatIndex=0,teammatePlayerIds=[],otherOpponentPlayerIds=[]} = request.data;
  competitionId(eventId,'Event'); competitionId(requestId,'request'); competitionId(opponentPlayerId,'opponent');
  const teammates = playerIds(teammatePlayerIds), others = playerIds(otherOpponentPlayerIds);
  if (!Number.isInteger(formatIndex) || formatIndex < 0) throw new HttpsError('invalid-argument','Choose an announced format.');
  const challengeId = createHash('sha256').update(JSON.stringify([actor.playerId,requestId])).digest('hex').slice(0,32);
  const digest = JSON.stringify([opponentPlayerId,formatIndex,teammates,others]);
  return db.runTransaction(async tx => {
    const ref = db.collection('events').doc(eventId), invite = declarations.roundTable.collection(ref).doc(challengeId);
    const [snapshot, previous] = await Promise.all([tx.get(ref),declarations.roundTable.checked(tx.get(invite),tx),checkActor(tx,actor)]);
    if (previous.exists) {
      if (previous.data()?.digest !== digest) throw new HttpsError('already-exists','This invitation has already been sent.');
      return {challengeId,status:previous.data()?.status,matchId:previous.data()?.matchId??null};
    }
    const now = Timestamp.now(), event = snapshot.data(), window = openWindow(event,now);
    const option = event!.warmupPolicy.formats[formatIndex] as WarmupOption|undefined;
    if (!option) throw new HttpsError('invalid-argument','Choose an announced format.');
    if(option.gameConfig.diplomacyEnabled && !event!.eventEconomyBalance?.finalEventRewards){
      throw new HttpsError('failed-precondition','FFA Diplomacy requires the authorized Final Event policy.');
    }
    let participants: MatchParticipant[];
    try {participants = warmupParticipants(option.format,actor.playerId,opponentPlayerId,teammates,others);}
    catch (error) {throw new HttpsError('invalid-argument',(error as Error).message);}
    const participantIds = participants.map(player => player.playerId);
    const pairingPolicy = event!.warmupPairingPolicy === EXCLUSIVE_ORDINARY_WARMUP ? EXCLUSIVE_ORDINARY_WARMUP : undefined;
    await readRoster(tx,ref,event!.seasonId,participantIds);
    if (exclusiveOrdinaryWarmup(event!)) {
      requireFreeOrdinaryReservations(await readOrdinaryReservations(tx,ref,participantIds));
      const pending = await readPendingChallenges(tx,ref);
      if (pending.length >= MAX_PENDING_CHALLENGES) {
        throw new HttpsError('resource-exhausted','There are too many open Warmup invitations. Withdraw unused invitations and try again.');
      }
    }
    declare(tx,db,'roundTable',actor.playerId).create(invite,{
      modelVersion:PLAYER_WARMUP_MODEL,status:'PENDING',digest,challengerPlayerId:actor.playerId,guestPlayerId:opponentPlayerId,
      participantIds,participants,acceptedPlayerIds:[actor.playerId],acceptedAtByPlayer:{[actor.playerId]:now},formatIndex,option,
      ...(pairingPolicy?{pairingPolicy}:{}),mode:event!.warmupPolicy.mode,deadlineAt:window.closesAt,createdAt:now,
    });
    return {challengeId,status:'PENDING',matchId:null};
  });
});

export const respondToEventWarmupChallenge = onCall<{eventId:string;challengeId:string;response:'ACCEPT'|'DECLINE'}>(callableOptions,async request => {
  const actor = await requireLeaguePlayer(request);
  const {eventId,challengeId,response} = request.data;
  competitionId(eventId,'Event'); competitionId(challengeId,'challenge');
  if (response !== 'ACCEPT' && response !== 'DECLINE') throw new HttpsError('invalid-argument','Choose Accept or Decline.');
  return db.runTransaction(async tx => {
    const ref = db.collection('events').doc(eventId), invite = declarations.roundTable.collection(ref).doc(challengeId);
    const [snapshot, invitation] = await Promise.all([tx.get(ref),declarations.roundTable.checked(tx.get(invite),tx),checkActor(tx,actor)]);
    const challenge = invitation.data(), event = snapshot.data();
    if (challenge?.modelVersion !== PLAYER_WARMUP_MODEL || challenge.mercenary || !challenge.participantIds.includes(actor.playerId)) {
      throw new HttpsError('not-found','This invitation is unavailable.');
    }
    if (challenge.status !== 'PENDING') return {challengeId,status:projectWarmupChallengeStatus(challenge,actor.playerId),matchId:challenge.matchId??null};
    const now = Timestamp.now();
    if (response === 'DECLINE') {
      const status = challenge.challengerPlayerId === actor.playerId ? 'CANCELLED' : 'DECLINED';
      declare(tx,db,'roundTable',actor.playerId,challenge).update(invite,{status,resolvedAt:now,resolvedBy:actor.playerId});
      return {challengeId,status,matchId:null};
    }
    const window = openWindow(event,now);
    if (now.toMillis() >= (challenge.deadlineAt?.toMillis?.()??0) || !matchesAnnouncedWarmupTerms(event!.warmupPolicy,challenge)) {
      throw new HttpsError('failed-precondition','The invitation expired or its rules changed. Send a new challenge.');
    }
    const ids = challenge.participantIds as string[];
    const roster = await readRoster(tx,ref,event!.seasonId,ids);
    const exclusive = exclusiveOrdinaryWarmup(event!);
    const reservations = exclusive ? await readOrdinaryReservations(tx,ref,ids) : [];
    requireFreeOrdinaryReservations(reservations);
    const acceptedPlayerIds = [...new Set<string>([...challenge.acceptedPlayerIds,actor.playerId])];
    const acceptedAtByPlayer = {...challenge.acceptedAtByPlayer,
      [actor.playerId]:challenge.acceptedAtByPlayer?.[actor.playerId]??now};
    if (acceptedPlayerIds.length < ids.length) {
      declare(tx,db,'roundTable',actor.playerId,challenge).update(invite,{acceptedPlayerIds,acceptedAtByPlayer});
      return {challengeId,status:'PENDING',matchId:null};
    }
    const matchId = ref.id+'-W-'+challengeId;
    const [league, pending] = await Promise.all([
      tx.get(db.collection('leagueState').doc('singleton')),
      exclusive ? readPendingChallenges(tx,ref) : [],
    ]);
    const emperorId=league.data()?.currentEmperorPlayerId??null;
    if(challenge.option.gameConfig.diplomacyEnabled && !event!.eventEconomyBalance?.finalEventRewards){
      throw new HttpsError('failed-precondition','FFA Diplomacy requires the authorized Final Event policy.');
    }
    const economyTerms = !exclusive ? null : challenge.option.format === 'ONE_V_ONE'
      ? operationalWarmupTerms({eventId,matchId,pairingId:challengeId,emperorId,event:event!,league:league.data(),
        ids:[ids[0],ids[1]],players:roster.map(row=>row.player)})
      : operationalMainTerms({eventId,matchId,format:challenge.option.format,emperorId,event:event!,league:league.data(),
        ids,players:new Map(ids.map((id,index)=>[id,roster[index].player]))},'MULTIPLAYER_WARMUP');
    const pairingIds = new Set(ids);
    for (const other of pending) {
      const row = other.data();
      if (other.id === challengeId || row.modelVersion !== PLAYER_WARMUP_MODEL || row.mode === 'SPECIAL' ||
        !row.participantIds?.some((id:string) => pairingIds.has(id))) continue;
      declare(tx,db,'roundTable',actor.playerId,other.data()).update(other.ref,{status:'WITHDRAWN',resolvedAt:now});
    }
    for (const reservation of reservations) {
      tx.create(reservation.ref,{challengeId,matchId,createdAt:now});
    }
    writeWarmup(tx,ref,{...event,warmupOpensAt:now,warmupClosesAt:window.closesAt},ids,matchId,now,false,
      emperorId,[],ids.filter((_,index)=>roster[index].hasSlot),{
        id:challengeId,mode:challenge.mode,option:challenge.option,participants:challenge.participants,
        chooserPlayerId:challenge.challengerPlayerId,
        completionGold:economyTerms||event!.eventEconomyBalance?.finalEventRewards&&challenge.mode==='SPECIAL'
          ? 0 : strongerOpponentGold(roster.map(row=>row.player),challenge.participants),economyTerms,
      });
    declare(tx,db,'roundTable',actor.playerId,challenge).update(invite,{acceptedPlayerIds,acceptedAtByPlayer,status:'ACCEPTED',matchId,resolvedAt:now});
    tx.update(ref,{warmupMatchIds:[...(event!.warmupMatchIds??[]),matchId],updatedAt:now});
    return {challengeId,status:'ACCEPTED',matchId};
  });
});

export const cancelEventWarmupBattle = onCall<{eventId:string;challengeId:string;confirmUnplayed:boolean}>(callableOptions,async request => {
  const actor = await requireLeaguePlayer(request);
  const {eventId,challengeId,confirmUnplayed} = request.data;
  competitionId(eventId,'Event'); competitionId(challengeId,'challenge');
  if (confirmUnplayed !== true) throw new HttpsError('invalid-argument','Confirm that no play has taken place, including offline.');
  return db.runTransaction(async tx => {
    const ref = db.collection('events').doc(eventId), invite = declarations.roundTable.collection(ref).doc(challengeId);
    const [event, invitation] = await Promise.all([tx.get(ref),declarations.roundTable.checked(tx.get(invite),tx),checkActor(tx,actor)]);
    const challenge = invitation.data();
    if (challenge?.modelVersion !== PLAYER_WARMUP_MODEL || !challenge.participantIds.includes(actor.playerId) || !challenge.matchId) {
      throw new HttpsError('not-found','This Warmup is unavailable.');
    }
    if (challenge.status === 'CANCELLED') return {status:'CANCELLED'};
    if (challenge.status !== 'ACCEPTED' || !['ACTIVE','PUBLISHED'].includes(event.data()?.status)) {
      throw new HttpsError('failed-precondition','This Warmup is closed.');
    }
    const battle = await tx.get(db.collection('matches').doc(challenge.matchId));
    if (battle.data()?.warmupChallenge?.challengeId !== challengeId) throw new HttpsError('failed-precondition','This Warmup needs review.');
    const releaseIds = challenge.mercenary ? [challenge.guestPlayerId] : challenge.participantIds;
    const release = challenge.pairingPolicy === EXCLUSIVE_ORDINARY_WARMUP && challenge.mode !== 'SPECIAL'
      ? await readOrdinaryWarmupRelease(tx,ref,event.data()!.seasonId,releaseIds,challengeId,challenge.matchId) : null;
    const protection = await readBattleProtection(battle,async (query,cap) => {
      const rows = await tx.get(query.limit(cap+1));
      if (rows.size > cap) throw new HttpsError('failed-precondition','This Warmup retains history and needs review.');
      return rows;
    },release?.selectedMatchIds);
    if (!protection.safe) throw new HttpsError('failed-precondition','This Warmup has play, recording or result evidence. Ask the Emperor to review it.');
    const cancellationPlayerIds = [...new Set<string>([...(challenge.cancellationPlayerIds??[]),actor.playerId])];
    if (cancellationPlayerIds.length < challenge.participantIds.length) {
      declare(tx,db,'roundTable',actor.playerId,challenge).update(invite,{cancellationPlayerIds});
      return {status:'CANCELLATION_PENDING'};
    }
    const now = Timestamp.now();
    release?.release();
    for (const game of protection.games.docs) tx.update(game.ref,{status:'CANCELLED',updatedAt:now});
    tx.update(battle.ref,{status:'CANCELLED',resolutionReason:'All participants confirmed cancellation before play.',updatedAt:now});
    declare(tx,db,'roundTable',actor.playerId,challenge).update(invite,{cancellationPlayerIds,status:'CANCELLED',cancelledAt:now});
    return {status:'CANCELLED'};
  });
});

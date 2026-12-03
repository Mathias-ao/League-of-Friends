import {createHash} from 'node:crypto';
import {Timestamp, type DocumentSnapshot, type Transaction} from 'firebase-admin/firestore';
import {HttpsError, onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer, type AuthenticatedPlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {collections} from '../../domain/collections.js';
import {contradictsReckoningAuthority,projectReckoning, readReckoningTestimony, type ReckoningAuthority, type ReckoningTestimony,
  type SealedTestimony} from '../../engines/battleReckoning.js';
import {currentBoundGameOutcome, currentOfficialBattleWinners} from '../../engines/recordingMatchFacts.js';
import {competitionId} from '../../services/competitionInput.js';
import {hasCurrentDurableRecordingOriginal,hasCurrentPublishedRecording} from '../../services/recordingIngress.js';

const digest = (fields:unknown[]) => createHash('sha256').update(JSON.stringify(fields)).digest('hex');

async function authorityFor(tx:Transaction, snapshot:DocumentSnapshot):Promise<ReckoningAuthority|null> {
  const match = snapshot.data()!;
  if (match.status !== 'COMPLETED' || !match.canonicalResult || match.activeResultDisputeId) return null;
  const games = await tx.get(snapshot.ref.collection('games'));
  const currentGames = await Promise.all(games.docs.map(async doc => {
    const game = doc.data();
    const boundHash = game.recordingResultBinding?.sourceHash;
    let source = null;
    if (typeof boundHash === 'string' && boundHash === game.activeReplayStatisticsId) {
      const row = (await tx.get(doc.ref.collection('replaySources').doc(boundHash))).data();
      if (row?.matchId === snapshot.id && row.gameId === doc.id) source = row;
    }
    return {gameId:doc.id, game, outcome:currentBoundGameOutcome(game,match,source)};
  }));
  const winners = currentOfficialBattleWinners(match,currentGames);
  if (!winners) return null;
  // A result establishes winners. Absence of a resign command and the order of
  // a placement list do not establish which players were standing at the end.
  return {
    revision: digest([snapshot.id,match.canonicalResult.revision,winners,currentGames.map(({gameId,game,outcome}) =>
      [gameId,game.canonicalResult?.revision,game.activeReplayStatisticsId,outcome.qualification])]),
    winners, standingPlayerIds:[], fallenPlayerIds:[],
  };
}

function cutoffFor(match:FirebaseFirestore.DocumentData) {
  const hours = match.reckoningPolicy?.cutoffHours;
  const completed = match.firstCompletedAt ?? match.completedAt;
  // Applicability is pinned by proposed release policy on the Battle. An
  // unconfigured cutoff leaves collection open without gating the Verdict.
  if (!Number.isSafeInteger(hours) || hours <= 0 || hours > 24 * 30 || !(completed instanceof Timestamp)) return null;
  return completed.toMillis() + hours * 3_600_000;
}

async function reckoning(actor:AuthenticatedPlayer, matchId:string, action?:
  {type:'SUBMIT'; input:unknown}|{type:'DISPUTE'; fallenPlayerId:string}) {
  const ref = db.collection(collections.matches).doc(matchId);
  return db.runTransaction(async tx => {
    const [battle, link, player] = await Promise.all([
      tx.get(ref),
      tx.get(db.collection(collections.authLinks).doc(actor.authUid)),
      tx.get(db.collection(collections.players).doc(actor.playerId)),
    ]);
    if (link.data()?.playerId !== actor.playerId || player.data()?.membershipStatus !== 'ACTIVE') {
      throw new HttpsError('permission-denied','Your league access has changed.');
    }
    const match = battle.data();
    const roster = Array.isArray(match?.participants) ? match.participants.map(row => row?.playerId) : [];
    if (!match || match.format !== 'FFA' || match.scoringSnapshot?.rules?.act !== 'MAIN' ||
        typeof match.eventId !== 'string' || typeof match.seasonId !== 'string' || roster.length < 3 || roster.length > 8 ||
        roster.some(id => typeof id !== 'string' || !id) || new Set(roster).size !== roster.length ||
        !roster.includes(actor.playerId) || ['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(match.status) ||
        match.replacementMatchId || match.supersededAt || match.supersededByMatchIds?.length) {
      throw new HttpsError('not-found','The Reckoning is unavailable for this Battle.');
    }
    const eventRef = db.collection(collections.events).doc(match.eventId);
    const ceremonyRef = db.collection('battleReckonings').doc(digest([matchId,match.eventId,match.seasonId,[...roster].sort()]));
    const [event, ceremony, authority, originalReceived] = await Promise.all([
      tx.get(eventRef),tx.get(ceremonyRef),authorityFor(tx,battle),hasCurrentDurableRecordingOriginal(ref,match,tx),
    ]);
    if (!event.exists || !['PUBLISHED','ACTIVE','COMPLETED'].includes(event.data()?.status)) {
      throw new HttpsError('failed-precondition','The Event is unavailable.');
    }
    const state = ceremony.data();
    const now = Timestamp.now();
    const opened = !match.activeResultDisputeId && ['READY','ACTIVE','AWAITING_CONFIRMATION','COMPLETED'].includes(match.status) &&
      (!!authority || originalReceived || await hasCurrentPublishedRecording(ref,tx));
    const cutoff = state?.cutoffAt instanceof Timestamp ? state.cutoffAt.toMillis() : authority ? cutoffFor(match) : null;
    const sealed:SealedTestimony[] = state?.sealed ?? [];
    const disputedPlayerIds:string[] = state?.disputedPlayerIds ?? [];
    const projection = () => projectReckoning({
      matchId, roster, viewerPlayerId:actor.playerId, authority, sealed, disputedPlayerIds, opened, revealed:!!state?.revealedAt,
      cutoffMs:cutoff, nowMs:now.toMillis(),
    });
    let view = projection();
    let changed = false;
    if (action?.type === 'SUBMIT') {
      const choice = readReckoningTestimony(action.input,actor.playerId,roster);
      if (!choice) throw new HttpsError('invalid-argument','Choose a valid testimony about your own Battle.');
      const previous = sealed.find(row => row.playerId === actor.playerId)?.testimony;
      if (!previous || !identical(previous,choice)) {
        if (!view.canSubmit) throw new HttpsError('failed-precondition','This testimony can no longer be changed.');
        const winner = authority?.winners.includes(actor.playerId) ?? null;
        const survival = authority?.standingPlayerIds.includes(actor.playerId) ? 'STANDING' :
          authority?.fallenPlayerIds.includes(actor.playerId) ? 'FALLEN' : 'UNKNOWN';
        if (contradictsReckoningAuthority(choice,winner,survival)) {
          throw new HttpsError('failed-precondition','That testimony conflicts with the current Battle evidence.');
        }
        sealed.push({playerId:actor.playerId,testimony:choice});
        changed = true;
        view = projection();
      }
    }
    if (action?.type === 'DISPUTE') {
      const row = view.participants.find(participant => participant.playerId === action.fallenPlayerId);
      if (view.phase !== 'REVEALED' || row?.testimony?.kind !== 'ELIMINATED_BY' ||
          row.playerId !== actor.playerId && row.testimony.eliminatorPlayerId !== actor.playerId) {
        throw new HttpsError('failed-precondition','Only a Retainer named in the revealed claim can request review.');
      }
      if (!disputedPlayerIds.includes(row.playerId)) {
        disputedPlayerIds.push(row.playerId);
        changed = true;
        view = projection();
      }
    }
    const revealNow = !state?.revealedAt && view.phase === 'REVEALED';
    if (changed || revealNow || cutoff !== null && !state?.cutoffAt) {
      tx.set(ceremonyRef,{
        matchId, sealed, disputedPlayerIds, cutoffAt:cutoff === null ? null : Timestamp.fromMillis(cutoff),
        revealedAt:state?.revealedAt ?? (revealNow ? now : null),
      });
    }
    return view;
  });
}

function identical(a:ReckoningTestimony,b:ReckoningTestimony) {
  return a.kind === b.kind && a.eliminatorPlayerId === b.eliminatorPlayerId;
}

async function enabledActor(request:Parameters<typeof requireLeaguePlayer>[0]) {
  const actor = await requireLeaguePlayer(request);
  if (process.env.AOF_RECKONING_V1 !== 'enabled') throw new HttpsError('failed-precondition','The Reckoning is unavailable.');
  return actor;
}

export const getBattleReckoning = onCall<{matchId:string}>(callableOptions,async request => {
  const actor = await enabledActor(request);
  competitionId(request.data?.matchId,'Battle');
  return reckoning(actor,request.data.matchId);
});

export const submitBattleReckoning = onCall<{matchId:string;kind:string;eliminatorPlayerId?:string}>(callableOptions,async request => {
  const actor = await enabledActor(request);
  competitionId(request.data?.matchId,'Battle');
  return reckoning(actor,request.data.matchId,{type:'SUBMIT',input:request.data});
});

export const requestBattleReckoningReview = onCall<{matchId:string;fallenPlayerId:string}>(callableOptions,async request => {
  const actor = await enabledActor(request);
  competitionId(request.data?.matchId,'Battle');
  competitionId(request.data?.fallenPlayerId,'Retainer');
  return reckoning(actor,request.data.matchId,{type:'DISPUTE',fallenPlayerId:request.data.fallenPlayerId});
});

import {assertSeasonOpen} from '../../services/seasonLock.js';
import {declare} from '../../services/evidenceWriter.js';
import {declarations} from '../../services/evidenceReader.js';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError, onCall} from 'firebase-functions/v2/https';
import {requireAdmin, requireLeaguePlayer, type AuthenticatedPlayer} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {collections} from '../../domain/collections.js';
import {acceptedReckoningEliminations,contradictsReckoningAuthority, readReckoningTestimony, type ReckoningTestimony,
  type SealedTestimony} from '../../engines/battleReckoning.js';
import {competitionId} from '../../services/competitionInput.js';
import {hasCurrentDurableRecordingOriginal,hasCurrentPublishedRecording} from '../../services/recordingIngress.js';
import {hasFinalReckoningPolicy,isFfaReckoningFormat,projectStoredReckoning,readReckoningAuthority,reckoningCutoff,
  readFinalReckoning,reckoningDocument} from '../../services/reckoningAuthority.js';
import {revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {eliminationGoldAwards,type MainBattleGoldTerms} from '../../engines/operationalEventGold.js';

async function reckoning(actor:AuthenticatedPlayer, matchId:string, action?:
  {type:'SUBMIT'; input:unknown}|{type:'DISPUTE'; fallenPlayerId:string}|
  {type:'RESOLVE'; fallenPlayerId:string; authorityRevision:string; decision:'UPHOLD'|'REJECT'; reason:string}) {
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
    const roster: string[] = Array.isArray(match?.participants) ? match.participants.map(row => row?.playerId) : [];
    if (!match || !isFfaReckoningFormat(match.format) ||
        typeof match.eventId !== 'string' || typeof match.seasonId !== 'string' || roster.length < 3 || roster.length > 8 ||
        roster.some(id => typeof id !== 'string' || !id) || new Set(roster).size !== roster.length ||
        action?.type !== 'RESOLVE' && !roster.includes(actor.playerId) || ['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(match.status) ||
        match.replacementMatchId || match.supersededAt || match.supersededByMatchIds?.length) {
      throw new HttpsError('not-found','The Reckoning is unavailable for this Battle.');
    }
    const eventRef = db.collection(collections.events).doc(match.eventId);
    const event = (await tx.get(eventRef)).data();
    if (!event || !['PUBLISHED','ACTIVE','COMPLETED'].includes(event.status)) {
      throw new HttpsError('failed-precondition','The Event is unavailable.');
    }
    const finalRules = hasFinalReckoningPolicy(event,matchId,match);
    if (!finalRules && (event.eventEconomyBalance?.finalEventRewards || match.format !== 'FFA' ||
      match.scoringSnapshot?.rules?.act !== 'MAIN' || action?.type === 'RESOLVE')) {
      throw new HttpsError('not-found','The Reckoning is unavailable for this Battle.');
    }
    if (action) await assertSeasonOpen(ref => tx.get(ref),match.seasonId);
    const ceremonyRef = reckoningDocument(matchId,match,roster);
    const [ceremony, authority, originalReceived] = await Promise.all([
      tx.get(ceremonyRef),readReckoningAuthority(tx,battle,finalRules),hasCurrentDurableRecordingOriginal(ref,match,tx),
    ]);
    const state = (await declarations.reckoning.verified(ceremony,tx)).payload;
    const now = Timestamp.now();
    const opened = !match.activeResultDisputeId && ['READY','ACTIVE','AWAITING_CONFIRMATION','COMPLETED'].includes(match.status) &&
      (!!authority || originalReceived || await hasCurrentPublishedRecording(ref,tx));
    const cutoff = state?.cutoffAt instanceof Timestamp ? state.cutoffAt.toMillis() : authority ? reckoningCutoff(match,finalRules) : null;
    const sealed:SealedTestimony[] = [...(state?.sealed ?? [])];
    const disputedPlayerIds:string[] = [...(state?.disputedPlayerIds ?? [])];
    const reviewResolutions: FirebaseFirestore.DocumentData[] = [...(state?.reviewResolutions ?? [])];
    const projection = () => projectStoredReckoning({
      matchId, roster, viewerPlayerId:actor.playerId, authority, state:{...state,sealed,disputedPlayerIds,reviewResolutions}, opened,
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
        if (contradictsReckoningAuthority(choice,winner,survival,authority?.freeForAllRule)) {
          throw new HttpsError('failed-precondition','That testimony conflicts with the current Battle evidence.');
        }
        sealed.push({playerId:actor.playerId,testimony:choice,...(finalRules?{sealedAt:now,authUid:actor.authUid}:{})});
        changed = true;
        view = projection();
      }
    }
    if (action?.type === 'RESOLVE') {
      const row = view.participants.find(participant => participant.playerId === action.fallenPlayerId);
      if (player.data()?.role !== 'ADMIN' || roster.includes(actor.playerId) ||
          actor.playerId === match.eventEconomyTerms?.agreement?.emperorPlayerId ||
          view.phase !== 'REVEALED' || view.revision !== action.authorityRevision ||
          !disputedPlayerIds.includes(action.fallenPlayerId) || row?.testimony?.kind !== 'ELIMINATED_BY') {
        throw new HttpsError('failed-precondition','Current attribution requires an impartial authorized reviewer.');
      }
      if (reviewResolutions.some(resolution => resolution.fallenPlayerId === row.playerId &&
          resolution.authorityRevision === action.authorityRevision)) {
        throw new HttpsError('failed-precondition','This claim has already been resolved under the current authority.');
      }
      reviewResolutions.push({fallenPlayerId:row.playerId, authorityRevision:action.authorityRevision,
        reviewerPlayerId:actor.playerId, decision:action.decision, reason:action.reason, reviewedAt:now});
      changed = true;
      view = projection();
    }
    if (action?.type === 'DISPUTE') {
      const row = view.participants.find(participant => participant.playerId === action.fallenPlayerId);
      if (view.phase !== 'REVEALED' || row?.testimony?.kind !== 'ELIMINATED_BY' || row.attribution === 'REJECTED' ||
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
      declare(tx,db,'reckoning',action?actor.playerId:null,state,action?.type??'REVEAL').set(ceremonyRef,{
        matchId, sealed, disputedPlayerIds, reviewResolutions, cutoffAt:cutoff === null ? null : Timestamp.fromMillis(cutoff),
        ...(finalRules ? {eventId:match.eventId,pendingRevealAt:cutoff !== null && view.phase !== 'REVEALED' ? Timestamp.fromMillis(cutoff) : null} : {}),
        revealedAt:state?.revealedAt ?? (revealNow ? now : null),
      },{merge:true});
    }
    if (!finalRules || view.phase !== 'REVEALED' || !authority || !match.eventEconomyTerms?.agreement?.balance) return view;
    const terms=match.eventEconomyTerms.agreement as MainBattleGoldTerms;
    const awards=eliminationGoldAwards(terms,{format:match.format,winnerIds:authority.winners,sourceRevision:authority.revision,
      rosterIds:roster,genuineParticipants:roster,reckoningRevision:authority.revision},acceptedReckoningEliminations(view,[]));
    return {...view,participants:view.participants.map(row=>row.attribution==='CREDITED'?
      {...row,gold:awards.filter(award=>award.fallenPlayerId===row.playerId).reduce((total,award)=>total+award.gold,0)}:row)};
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

export const resolveBattleReckoningReview = onCall<{
  matchId:string; fallenPlayerId:string; authorityRevision:string; decision:'UPHOLD'|'REJECT'; reason:string;
}>(callableOptions,async request => {
  const actor = await requireAdmin(request);
  if (process.env.AOF_RECKONING_V1 !== 'enabled') throw new HttpsError('failed-precondition','The Reckoning is unavailable.');
  const {matchId,fallenPlayerId,authorityRevision,decision,reason} = request.data;
  competitionId(matchId,'Battle');
  competitionId(fallenPlayerId,'Retainer');
  if (!/^[a-f0-9]{64}$/.test(authorityRevision) || !['UPHOLD','REJECT'].includes(decision) ||
      typeof reason !== 'string' || reason.trim().length < 8 || reason.length > 1000) {
    throw new HttpsError('invalid-argument','Provide the current attribution, decision and review reason.');
  }
  await reckoning(actor,matchId,{type:'RESOLVE',fallenPlayerId,authorityRevision,decision,reason:reason.trim()});
  return {resolved:true};
});

export const getBattleReckoningReviews = onCall<{matchId:string}>(callableOptions,async request=>{
  const actor = await requireAdmin(request);
  if (process.env.AOF_RECKONING_V1 !== 'enabled') throw new HttpsError('failed-precondition','The Reckoning is unavailable.');
  const {matchId} = request.data;
  competitionId(matchId,'Battle');
  return db.runTransaction(async tx=>{
    await revalidateEventAdministrator(tx,actor);
    const battle=await tx.get(db.collection(collections.matches).doc(matchId)),match=battle.data();
    if (!match || typeof match.eventId!=='string') return {claims:[]};
    if (match.participants?.some((player:{playerId:string})=>player.playerId===actor.playerId) ||
        match.eventEconomyTerms?.agreement?.emperorPlayerId===actor.playerId) return {claims:[]};
    const event=(await tx.get(db.collection(collections.events).doc(match.eventId))).data();
    const ceremony=event&&await readFinalReckoning(tx,event,battle);
    if (!ceremony || ceremony.view.phase!=='REVEALED' || !ceremony.view.revision) return {claims:[]};
    return {claims:ceremony.view.participants.flatMap(row=>row.attributionDisputed&&row.testimony?.eliminatorPlayerId?
      [{fallenPlayerId:row.playerId,eliminatorPlayerId:row.testimony.eliminatorPlayerId,authorityRevision:ceremony.view.revision!}]:[])};
  });
});

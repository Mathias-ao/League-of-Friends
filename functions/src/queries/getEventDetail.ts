import {attendanceRevision,formationAuthority,reviewRevision,resolveDesignation} from '../services/formationReview.js';
import {competitionId} from '../services/competitionInput.js';
import {declarations} from '../services/evidenceReader.js';
import {eventPublication,unannounced} from './eventPublication.js';
import {readEventRoundoff} from "../services/eventRoundoff.js";
import {mainNotPlayed} from '../engines/eventFinalisation.js';
import {readEventFinalisation} from '../services/eventFinalisation.js';
import {matchPlayWindow,checkInWindow} from "../services/eventTiming.js";
import { Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { requireLeaguePlayer } from "../auth/authorization.js";
import { db } from "../config/firebase.js";
import { callableOptions } from "../config/runtime.js";
import { collections } from "../domain/collections.js";
import type { CanonicalGameResult, MatchParticipant, Player } from "../domain/types.js";
import { iso, playerMap, publicPlayer } from "./querySupport.js";
import {EXCLUSIVE_ORDINARY_WARMUP,PLAYER_WARMUP_MODEL,exclusiveOrdinaryWarmup,matchesAnnouncedWarmupTerms,projectWarmupChallengeStatus} from '../engines/eventWarmupChallenge.js';
import {warmupWindow} from '../services/eventTiming.js';
import {readEventRecordingStates} from '../services/recordingStates.js';
import {readCurrentBattleWinners} from '../services/currentBattleWinners.js';

interface EventDetailInput {
  eventId: string;
  section?:'essential'|'roundoff';
}

interface EventDocument {
  currentMatchPlanId?:string;
  eventEconomyBalance?:{finalEventRewards?:unknown};
  timezone?:string;warmupPolicy?:any;warmupPairingPolicy?:string;warmupSchedule?:any;finalisationRevision?:number;
  seasonId?: string | null;
  title?: string;
  description?: string;
  artworkUrl?: string | null;
  bannerUrl?: string | null;
  motto?: string | null;
  status?: string;
  featured?: boolean;
  startsAt?: Timestamp | null;
  endsAt?: Timestamp | null;
  signupDeadlineAt?: Timestamp | null;
  warmupOpensAt?:Timestamp|null;
  checkInOpensAt?: Timestamp | null;
  checkInClosesAt?: Timestamp | null;
  minParticipants?: number | null;
  maxParticipants?: number | null;
  waitingListEnabled?: boolean;
  signupRosterVisibility?: string;
  competitionStyle?: string;
  officialMatchIds?: string[];
}

interface ParticipantDocument {
  playerId?: string;
  rsvp?: string;
  signupState?: string;
  attendanceStatus?: string;
  respondedAt?: Timestamp | null;
  promotedAt?: Timestamp | null;
}

interface MatchDocument {
  replacementMatchId?:string|null;
  mercenary?:{mercenaryPlayerId:string;assistedPlayerId:string};
  opponentKind?:string;aiOpponent?:any;
  eventId?: string | null;
  matchNumber?: number;
  format?: string;
  scoringSnapshot?:{rules?:Record<string,unknown>};
  teamSizes?: [number, number] | null;
  participants?: MatchParticipant[];
  status?: string;
  playOpensAt?:Timestamp|null;
  playClosesAt?:Timestamp|null;
  canonicalResult?: (Partial<CanonicalGameResult> & Record<string, unknown>) | null;
  completedAt?: Timestamp | null;
  firstCompletedAt?: Timestamp | null;
  processingState?: string | null;
  gameConfigSnapshot?: { civilizations?: { mode?: string } };
}

export const getEventDetail = onCall<EventDetailInput>(callableOptions, async (request) => {
  const actor = await requireLeaguePlayer(request);
  const eventId = request.data.eventId?.trim();
  competitionId(eventId,'Event');
  const section=request.data.section;
  if(section!==undefined&&section!=='essential'&&section!=='roundoff')
    throw new HttpsError('invalid-argument','Unknown Event detail section.');

  const eventRef = db.collection(collections.events).doc(eventId);
  const revalidateSection=async(before:Awaited<ReturnType<typeof eventRef.get>>)=>{
    const [fresh,after]=await Promise.all([requireLeaguePlayer(request),eventRef.get()]);
    if(!after.exists)throw new HttpsError('not-found','Event not found.');
    if(unannounced(after.data())&&fresh.role!=='ADMIN')
      throw new HttpsError('permission-denied','This Event has not been announced.');
    if(fresh.playerId!==actor.playerId||fresh.role!==actor.role||
      !before.updateTime?.isEqual(after.updateTime!))
      throw new HttpsError('aborted','Event or access changed during the read. Retry.');
  };
  if(section==='roundoff'){
    const snapshot=await eventRef.get();
    if(!snapshot.exists)throw new HttpsError('not-found','Event not found.');
    if(unannounced(snapshot.data())&&actor.role!=='ADMIN')
      throw new HttpsError('permission-denied','This Event has not been announced.');
    const [roundoff,recordings]=await Promise.all([readEventRoundoff(eventId,actor.playerId,snapshot.data()),
      db.collection(collections.matches).where('eventId','==',eventId).get().then(rows=>readEventRecordingStates(rows.docs,snapshot.data()))]);
    await revalidateSection(snapshot);
    return {eventId,roundoff,recordings};
  }
  const [eventSnapshot, participantsSnapshot, matchesSnapshot, playersSnapshot, challenges, guests] = await Promise.all([
    eventRef.get(),
    eventRef.collection("participants").get(),
    db.collection(collections.matches).where("eventId", "==", eventId).get(),
    db.collection(collections.players).get(),
    declarations.roundTable.collection(eventRef).get(),
    eventRef.collection('warmupGuests').get(),
  ]);

  if (!eventSnapshot.exists) throw new HttpsError("not-found", "Event not found.");

  const event = eventSnapshot.data() as EventDocument;
  if(unannounced(eventSnapshot.data())&&actor.role!=='ADMIN')throw new HttpsError("permission-denied","This Event has not been announced.");
  const checkIn=checkInWindow(event);
  const seasonMembers=event.seasonId?await db.collection('seasons').doc(event.seasonId).collection('participants').get():null;
  const finalisation=actor.role==='ADMIN'?await readEventFinalisation(eventRef,event):null;
  const playerWarmups=event.warmupPolicy?.modelVersion===PLAYER_WARMUP_MODEL;
  const mercenaryEnabled=!!event.eventEconomyBalance?.finalEventRewards&&exclusiveOrdinaryWarmup(event)&&
    event.warmupPolicy.formats?.some((option:{format:string})=>option.format==='ONE_V_ONE');
  const playWindow=playerWarmups?warmupWindow(event.startsAt,event.warmupOpensAt,event.timezone,(eventSnapshot.data()!).warmupClosesAt):null;
  const now=Date.now();
  const challengeOpen=!!playWindow&&['PUBLISHED','ACTIVE'].includes(event.status??'')&&now>=playWindow.opensAt.toMillis()&&now<playWindow.closesAt.toMillis();
  const versionedPairing=event.warmupPairingPolicy===EXCLUSIVE_ORDINARY_WARMUP;
  const exclusivePairing=exclusiveOrdinaryWarmup(event);
  const ordinaryReserved=new Set<string>(challenges.docs.flatMap(d=>{
    const row=d.data();
    return row.status==='ACCEPTED'&&row.pairingPolicy===EXCLUSIVE_ORDINARY_WARMUP&&row.mode!=='SPECIAL'?row.participantIds:[];
  }));
  const viewerHasOrdinaryWarmup=ordinaryReserved.has(actor.playerId);
  await Promise.all(challenges.docs.map(d=>declarations.roundTable.verified(d)));
  const invites=challenges.docs
    .filter(d=>d.data().guestPlayerId===actor.playerId||d.data().challengerPlayerId===actor.playerId||
     d.data().participantIds?.includes(actor.playerId)||actor.role==='ADMIN'&&d.data().pairingPolicy!==EXCLUSIVE_ORDINARY_WARMUP)
    .map(d=>{
      const challenge=declarations.roundTable.from(d).payload;
      const {challengerPlayerId,guestPlayerId,status,participantIds,acceptedPlayerIds,cancellationPlayerIds,deadlineAt,matchId,formatIndex,option}=challenge;
      const name=(id:string)=>publicPlayer(id,playersSnapshot.docs.find(p=>p.id===id)?.data() as Player|undefined).steamName;
      const playerChallenge=challenge.modelVersion===PLAYER_WARMUP_MODEL;
      const expired=playerChallenge&&['PENDING','AWAITING_AUTHORIZATION'].includes(status)&&
        (now>=(deadlineAt?.toMillis?.()??0)||!challengeOpen||!matchesAnnouncedWarmupTerms(event.warmupPolicy,challenge));
      return {challengeId:d.id,challengerPlayerId,guestPlayerId,status:expired?'EXPIRED':status==='AWAITING_AUTHORIZATION'&&challenge.mercenary?'PENDING':projectWarmupChallengeStatus(challenge,actor.playerId),
        participantIds:participantIds??[],acceptedPlayerIds:status==='AWAITING_AUTHORIZATION'&&challenge.mercenary?[challengerPlayerId]:acceptedPlayerIds??[],cancellationPlayerIds:cancellationPlayerIds??[],
        matchId:matchId??null,formatIndex:formatIndex??0,...(challenge.mercenary?{mercenary:true}:{}),
        option:playerChallenge&&typeof option?.label==='string'&&typeof option.format==='string'&&option.gameConfig?{label:option.label,format:option.format,gameConfig:option.gameConfig}:null,
        challengerName:name(challengerPlayerId),guestName:name(guestPlayerId),deadlineAt:iso(deadlineAt)};
    });
  const eligibleGuestIds=event.warmupSchedule?.unpairedPlayerId===actor.playerId&&['GUEST_PENDING','ADMIN_REVIEW'].includes(event.warmupSchedule?.status)?playersSnapshot.docs.filter(d=>d.id!==actor.playerId&&d.data().membershipStatus==='ACTIVE').map(d=>d.id):[];
  const players = playerMap(playersSnapshot);
  const participantDocs = participantsSnapshot.docs.map((document) => ({
    id: document.id,
    data: document.data() as ParticipantDocument,
  }));
  const viewerParticipation = participantDocs.find((participant) => participant.id === actor.playerId)?.data ?? null;

  const confirmed = participantDocs.filter((participant) => (
    participant.data.rsvp === "YES" && participant.data.signupState === "CONFIRMED"
  ));
  const waiting = participantDocs.filter((participant) => (
    participant.data.rsvp === "YES" && participant.data.signupState === "WAITING_LIST"
  ));
  const declined = participantDocs.filter((participant) => participant.data.rsvp === "NO");
  const rosterVisible = event.signupRosterVisibility !== "HIDDEN" || actor.role === "ADMIN";
  const entered=new Set(seasonMembers?.docs.filter(d=>d.data().status==='ENTERED').map(d=>d.id));
  const active=new Set(playersSnapshot.docs.filter(d=>d.data().membershipStatus==='ACTIVE').map(d=>d.id));
  const opponentIds=rosterVisible?confirmed.map(p=>p.id):[...entered];
  // Hidden-roster Events offer the Season directory without disclosing which
  // entries signed up. The authority check runs when a challenge is submitted.
  const eligibleOpponents=challengeOpen&&(!exclusivePairing||!viewerHasOrdinaryWarmup)&&confirmed.some(p=>p.id===actor.playerId)&&entered.has(actor.playerId)?
    opponentIds.filter(id=>id!==actor.playerId&&entered.has(id)&&active.has(id)&&(!exclusivePairing||!rosterVisible||!ordinaryReserved.has(id))).map(id=>publicPlayer(id,players.get(id))):[];

  const matches = (await Promise.all(matchesSnapshot.docs.filter(row=>row.data().status!=='PROPOSED').map(async document=>({
    id:document.id,data:document.data() as MatchDocument,winners:await readCurrentBattleWinners(document),
  }))))
    .sort((left, right) => Number(left.data.matchNumber ?? Number.MAX_SAFE_INTEGER) - Number(right.data.matchNumber ?? Number.MAX_SAFE_INTEGER)
      || left.id.localeCompare(right.id))
    .map(({ id: matchId, data: match, winners }) => {
      const window=matchPlayWindow(match,event);
      const participants = Array.isArray(match.participants) ? match.participants : [];
      const result = winners ? match.canonicalResult : null;
      return {
        matchId,replacementMatchId:match.replacementMatchId??null,opponentKind:match.opponentKind??"HUMAN",aiOpponent:match.aiOpponent??null,
        ...(match.mercenary?{mercenary:true}:{}),
        matchNumber: Number(match.matchNumber ?? 0),
        format: match.format ?? null,
        scoringAct:match.scoringSnapshot?.rules?.act??null,
        // Only what the announced points line reads; Battle details already serve the full rules to the same players.
        scoringRules:match.scoringSnapshot?.rules?{modelVersion:match.scoringSnapshot.rules.modelVersion??null,diplomacyEnabled:match.scoringSnapshot.rules.diplomacyEnabled??null}:null,
        teamSizes: match.teamSizes ?? null,
        status: match.status ?? "UNKNOWN",
        playOpensAt:iso(window.opensAt),playClosesAt:iso(window.closesAt),
        draftRequired: match.gameConfigSnapshot?.civilizations?.mode === "DRAFT",
        processingState: match.processingState ?? null,
        officialWinningPlayerIds:winners,
        completedAt: iso(match.completedAt ?? match.firstCompletedAt),
        participants: participants.map((participant) => ({
          ...publicPlayer(participant.playerId, players.get(participant.playerId)),
          team: participant.team,
          slot: participant.slot,
        })),
        result: result ? {
          revision: Number(result.revision ?? 1),
          source: result.source ?? null,
          winnerTeam: result.winnerTeam ?? null,
          winnerPlayerId: result.winnerPlayerId ?? null,
          winners: winners!.map((playerId) => publicPlayer(playerId, players.get(playerId))),
        } : null,
      };
    });
  const mercenaryUsed=new Set<string>(challenges.docs.flatMap(d=>{
    const row=d.data();return row.mercenary&&(row.agreedAt||row.authorisedAt) ? row.participantIds : [];
  }));
  const viewerHasFormalResult=mercenaryEnabled&&matches.some(match=>!match.mercenary&&match.scoringAct==='WARMUP'&&
    match.opponentKind!=='AI'&&match.officialWinningPlayerIds?.length&&match.participants.some(player=>player.playerId===actor.playerId));
  const mercenaryOpponents=challengeOpen&&viewerHasFormalResult&&!mercenaryUsed.has(actor.playerId)&&
    entered.has(actor.playerId)&&confirmed.some(p=>p.id===actor.playerId)?
    opponentIds.filter(id=>id!==actor.playerId&&entered.has(id)&&active.has(id)&&
      (!rosterVisible||!ordinaryReserved.has(id)&&!mercenaryUsed.has(id))).map(id=>publicPlayer(id,players.get(id))):[];

  const publicRoster = (list: Array<{ id: string; data: ParticipantDocument }>) => list.map((participant) => ({
    ...publicPlayer(participant.id, players.get(participant.id)),
    rsvp: participant.data.rsvp ?? "UNANSWERED",
    signupState: participant.data.signupState ?? "NONE",
    attendanceStatus: participant.data.attendanceStatus ?? "NOT_CHECKED",
    respondedAt: iso(participant.data.respondedAt),
  }));

  // Do slow optional work before the final access fence, including for legacy unsplit calls.
  const secondary=section==='essential'?{}:{roundoff:await readEventRoundoff(eventId,actor.playerId,event),
    recordings:await readEventRecordingStates(matchesSnapshot.docs,event)};
  const open=['PUBLISHED','ACTIVE'].includes(event.status??'')&&!event.officialMatchIds?.length;
  const formation=open&&(event.currentMatchPlanId||actor.role==='ADMIN')?await db.runTransaction(async tx=>{
    const authority=await formationAuthority(tx,actor);
    const latest=await tx.get(eventRef);
    if(!latest.updateTime?.isEqual(eventSnapshot.updateTime!))
      throw new HttpsError('aborted','The Event changed. Refresh the draw.');
    const planId=event.currentMatchPlanId;
    const recovery=authority.admin?{formationRecovery:{planId:planId??null,reviewer:authority.reviewer,
      problem:authority.configured?null:resolveDesignation}}:{};
    if(!authority.reviewer||!planId)return recovery;
    competitionId(planId,'Match Plan');
    const snapshot=await tx.get(eventRef.collection('matchPlans').doc(planId)),plan=snapshot.data();
    if(plan?.status!=='PROPOSED'||latest.data()?.approvedMatchPlanId)return recovery;
    const stale=!!plan.rosterRevision&&attendanceRevision(participantsSnapshot)!==plan.rosterRevision||
      (plan.eligiblePlayerIds??[]).some((id:string)=>!active.has(id)||!entered.has(id));
    // Explicit projection: no forced-draw reasons, audit, seed, ratings or planner internals.
    const name=(id:string)=>({playerId:id,steamName:publicPlayer(id,players.get(id)).steamName});
    return {...recovery,pairingPlan:{planId,status:'PROPOSED',stale,
      reviewRevision:reviewRevision(authority.revision,snapshot,participantsSnapshot),
      pairingMode:plan.planningConfig?.pairingMode??'ELO_BALANCED',
      sittingOutPlayerIds:stale?[]:plan.sittingOutPlayerIds??[],
      sittingOut:stale?[]:(plan.sittingOutPlayerIds??[]).map(name),
      matches:stale?[]:(plan.matches??[]).map((m:{format:string;participants:MatchParticipant[]})=>({
        format:m.format,participants:m.participants.map(p=>({...name(p.playerId),team:p.team??null}))}))}};
  },{readOnly:true}):null;
  if(!formation&&(section==='essential'||actor.role==='ADMIN'))await revalidateSection(eventSnapshot);
  return {
    schemaVersion: "EVENT_DETAIL_V1",
    generatedAt: new Date().toISOString(),
    event: {
      eventId,
      ...(event.eventEconomyBalance?.finalEventRewards?{finalEventEconomy:true}:{}),
      ...eventPublication(event),
      timezone:event.timezone??"Europe/Copenhagen",
      seasonId: event.seasonId ?? null,
      title: event.title ?? eventId,
      description: event.description ?? "",
      motto: event.motto ?? null,
      artworkUrl: event.artworkUrl ?? null,
      bannerUrl: event.bannerUrl ?? null,
      status: event.status ?? "UNKNOWN",
      ...(mainNotPlayed(event,matchesSnapshot.docs.map(row=>row.data()))?{mainNotPlayed:true}:{}),
      featured: event.featured === true,
      startsAt: iso(event.startsAt),
      endsAt: iso(event.endsAt),
      signupDeadlineAt: iso(event.signupDeadlineAt),
      checkInOpensAt: iso(checkIn.opensAt),
      checkInClosesAt: iso(checkIn.closesAt),
      minParticipants: event.minParticipants ?? null,
      maxParticipants: event.maxParticipants ?? null,
      waitingListEnabled: event.waitingListEnabled !== false,
      signupRosterVisibility: event.signupRosterVisibility ?? "VISIBLE",
      competitionStyle: event.competitionStyle ?? null,
      officialMatchIds: Array.isArray(event.officialMatchIds) ? event.officialMatchIds : [],
    },
    warmup:{configured:!!event.warmupPolicy,pairingPolicy:versionedPairing?EXCLUSIVE_ORDINARY_WARMUP:null,viewerHasOrdinaryWarmup,mode:playerWarmups?event.warmupPolicy.mode:null,
      formats:playerWarmups?event.warmupPolicy.formats:[],challengeOpen,eligibleOpponents,
      ...(mercenaryEnabled?{mercenaryOpponents}:{}),
      schedule:event.warmupSchedule?{status:event.warmupSchedule.status,unpairedPlayerId:event.warmupSchedule.unpairedPlayerId===actor.playerId||actor.role==='ADMIN'?event.warmupSchedule.unpairedPlayerId??null:null}:null,aiDifficulty:event.warmupPolicy?.aiDifficulty??null,map:event.warmupPolicy?.gameConfig?.maps?.pool?.[0]??null,guestAcceptanceDeadlineAt:iso(event.warmupPolicy?.guestAcceptanceDeadlineAt),challenges:invites,eligibleGuests:eligibleGuestIds.map(id=>publicPlayer(id,players.get(id))),replacementGuests:actor.role==='ADMIN'?playersSnapshot.docs.filter(d=>d.data().membershipStatus==='ACTIVE').map(d=>publicPlayer(d.id,players.get(d.id))):[],isGuest:guests.docs.some(d=>d.id===actor.playerId)},
    pairingPlan:null, ...formation,
    finalisation,
    ...secondary,
    viewer: {
      playerId: actor.playerId,
      role: actor.role,
      rsvp: viewerParticipation?.rsvp ?? "UNANSWERED",
      signupState: viewerParticipation?.signupState ?? "NONE",
      attendanceStatus: viewerParticipation?.attendanceStatus ?? "NOT_CHECKED",
      respondedAt: iso(viewerParticipation?.respondedAt),
      promotedAt: iso(viewerParticipation?.promotedAt),
    },
    signup: {
      confirmedCount: confirmed.length,
      waitingListCount: waiting.length,
      declinedCount: declined.length,
      rosterVisible,
      confirmed: rosterVisible ? publicRoster(confirmed) : null,
      waitingList: rosterVisible ? publicRoster(waiting) : null,
    },
    matches,
  };
});

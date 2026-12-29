import {declarations} from '../services/evidenceReader.js';
import {eventPublication,unannounced} from './eventPublication.js';
import {matchPlayWindow,checkInWindow} from "../services/eventTiming.js";
import {Timestamp} from 'firebase-admin/firestore';
import {onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';
import {leagueNames} from '../domain/playerName.js';
import {iso,playerMap,publicPlayer} from './querySupport.js';
import type {MatchParticipant} from '../domain/types.js';
import {grandOpening} from '../domain/grandOpening.js';
import {readPage} from '../services/storedPages.js';
import {readTrophies} from '../services/competitiveRecordsProjection.js';
import {readWorn} from '../services/wornHonours.js';
import {trophyCase} from './getWarRoom.js';
import {deliver,trophyAnnouncements,verdictAnnouncements} from '../services/announcements.js';
import {challengeArchetype,seriesNeedsGames,seriesStanding} from './directoryBattles.js';
import {mainNotPlayed} from '../engines/eventFinalisation.js';
import {awaitsRecording} from '../engines/recordingState.js';
import {readRecordingStates} from '../services/recordingStates.js';
import {seasonArchive} from './seasonArchive.js';
import {PLAYER_WARMUP_MODEL,matchesAnnouncedWarmupTerms} from '../engines/eventWarmupChallenge.js';

/** Return allowlisted public DTOs, never raw Player documents or private collections. */
export const getPlayerSiteDirectory=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  const playerRef=db.collection(collections.players).doc(actor.playerId);
  const [stateDoc,playersDoc,seasonsDoc,lifetimeCompetitionDoc]=await Promise.all([
    db.collection(collections.leagueState).doc(leagueStateDocumentId).get(),
    db.collection(collections.players).get(),
    db.collection(collections.seasons).get(),
    playerRef.collection('statistics').doc('lifetime').get()
  ]);
  const nameOf=leagueNames(playersDoc),players=playerMap(playersDoc),seasonId=stateDoc.data()?.activeSeasonId as string|undefined;
  const opened=grandOpening(stateDoc.data()?.personalityRevelation).open;
  const listed=(wornBy:Awaited<ReturnType<typeof readWorn>>)=>[...players.entries()].filter(([,p])=>p.membershipStatus==='ACTIVE'||p.membershipStatus==='INACTIVE').map(([id,p])=>({...publicPlayer(id,p),...wornBy(id)}));
  const archive=seasonArchive(seasonsDoc.docs,seasonId??null,nameOf);
  const enrollmentDocs=await Promise.all(seasonsDoc.docs.map(season=>season.ref.collection('participants').doc(actor.playerId).get()));
  let hasLeagueHistory=enrollmentDocs.some(doc=>doc.data()?.status==='ENTERED')||Number(lifetimeCompetitionDoc.data()?.matchesPlayed??0)>0;
  if(!seasonId)return {...archive,players:listed(await readWorn(opened,[],players)),events:[],matches:[],enteredSeason:false,hasLeagueHistory};
  const [eventsDoc,matchesDoc,enrollmentDoc,revoked,{standings,wornBy}]=await Promise.all([
    db.collection(collections.events).where('seasonId','==',seasonId).get(),
    db.collection(collections.matches).where('seasonId','==',seasonId).get(),
    db.collection(collections.seasons).doc(seasonId).collection('participants').doc(actor.playerId).get(),
    // Every other page clears the winner of a result that is no longer official. Without this page the lists still answer.
    readPage('season',seasonId).then(page=>new Map(page?.shared.revoked.map(row=>[row.matchId,row.revision]))).catch(error=>{console.error('The results that are no longer official could not be read.',error);return new Map<string,number>();}),
    // One small read each for all players: who holds the trophies, and what everyone wears.
    readTrophies(seasonId).then(async standings=>({standings,wornBy:await readWorn(opened,standings,players)}))
  ]);
  const visibleEvents=eventsDoc.docs.filter(doc=>['PUBLISHED','ACTIVE','COMPLETED','CANCELLED','POSTPONED','DRAFT'].includes(doc.data().status)&&(actor.role==='ADMIN'||!unannounced(doc.data())));
  const [invitations,openGames]=await Promise.all([Promise.all(visibleEvents.map(event=>['PUBLISHED','ACTIVE'].includes(event.data().status)?
    declarations.roundTable.collection(event.ref).where('status','==','PENDING').get():null)),
    // A Battle that cannot be played yet has no recording, so its Games are read only for a series.
    Promise.all(matchesDoc.docs.map(doc=>({doc,m:doc.data(),opensAt:matchPlayWindow(doc.data(),visibleEvents.find(e=>e.id===doc.data().eventId)?.data()).opensAt?.toMillis()??null}))
      .filter(({m,opensAt})=>seriesNeedsGames(m)||awaitsRecording(m)&&!(Number(opensAt)>Date.now())).map(async({doc,m,opensAt})=>{
      const games=(await doc.ref.collection('games').get()).docs;
      return [doc.id,{games:games.map(game=>game.data()),recordings:await readRecordingStates(doc.ref,m,opensAt,games)}] as const;
    })).then(rows=>new Map(rows))]);
  // The page may be a moment older than a correction, whose new result it says nothing about.
  const isRevoked=(row:FirebaseFirestore.QueryDocumentSnapshot)=>revoked.get(row.id)===Number(row.data().canonicalResult?.revision??1);
  const now=Date.now();
  await Promise.all(invitations.flatMap(rows=>rows?.docs.map(d=>declarations.roundTable.verified(d))??[]));
  const isPendingInvite=(row:FirebaseFirestore.DocumentData,event:FirebaseFirestore.DocumentData)=>row.status==='PENDING'&&
    (row.modelVersion===PLAYER_WARMUP_MODEL?
      event.warmupPolicy?.modelVersion===PLAYER_WARMUP_MODEL&&event.warmupEnabled!==false&&matchesAnnouncedWarmupTerms(event.warmupPolicy,row)&&
      row.participantIds?.includes(actor.playerId)&&!row.acceptedPlayerIds?.includes(actor.playerId)&&row.deadlineAt?.toMillis()>now:
      row.guestPlayerId===actor.playerId);
  hasLeagueHistory=hasLeagueHistory||actor.role==='ADMIN'||matchesDoc.docs.some(m=>(m.data().participants??[]).some((p:any)=>p.playerId===actor.playerId))||invitations.some((rows,index)=>rows?.docs.some(row=>isPendingInvite(row.data(),visibleEvents[index].data())));
  const events=await Promise.all(visibleEvents.map(async (doc,index)=>{
    const e=doc.data(),participants=await doc.ref.collection('participants').get();
    const checkIn=checkInWindow(e);
    const own=participants.docs.find(p=>p.id===actor.playerId)?.data();
    const invite=invitations[index]?.docs.find(row=>isPendingInvite(row.data(),e)&&row.data().modelVersion===PLAYER_WARMUP_MODEL&&e.warmupClosesAt?.toMillis()>now);
    const pendingWarmupChallenge=invite?{challengeId:invite.id,challengerName:publicPlayer(invite.data().challengerPlayerId,players.get(invite.data().challengerPlayerId)).steamName,
      deadlineAt:iso(invite.data().deadlineAt)}:null;
    return {eventId:doc.id,officialMatchIds:e.officialMatchIds??[],seasonId,title:String(e.title??doc.id),description:String(e.description??''),motto:e.motto??null,status:String(e.status),
      ...(mainNotPlayed(e,matchesDoc.docs.map(row=>row.data()).filter(match=>match.eventId===doc.id))?{mainNotPlayed:true}:{}),
      ...eventPublication(e),
      startsAt:iso(e.startsAt),endsAt:iso(e.endsAt),signupDeadlineAt:iso(e.signupDeadlineAt),checkInOpensAt:iso(checkIn.opensAt),checkInClosesAt:iso(checkIn.closesAt),
      maxParticipants:e.maxParticipants??null,competitionStyle:e.competitionStyle??null,
      // The picture of its frame, and the points a victory is worth under the version this Event stores.
      artworkUrl:e.artworkUrl??null,bannerUrl:e.bannerUrl??null,tileIcon:e.tileIcon??null,scoringRules:e.scoringSnapshot?.rules?{modelVersion:e.scoringSnapshot.rules.modelVersion??null,diplomacyEnabled:e.scoringSnapshot.rules.diplomacyEnabled===true}:null,
      confirmedCount:participants.docs.filter(p=>p.data().rsvp==='YES'&&p.data().signupState==='CONFIRMED').length,
      waitingListCount:participants.docs.filter(p=>p.data().rsvp==='YES'&&p.data().signupState==='WAITING_LIST').length,
      pendingWarmupChallenge,
      viewer:{rsvp:own?.rsvp??'UNANSWERED',signupState:own?.signupState??'NONE',attendanceStatus:own?.attendanceStatus??'NOT_CHECKED'}};
  }));
  events.sort((a,b)=>(a.startsAt??'9999').localeCompare(b.startsAt??'9999')||a.eventId.localeCompare(b.eventId));
  const visibleIds=new Set(visibleEvents.map(e=>e.id));
  const matches=matchesDoc.docs.filter(doc=>{
    const m=doc.data();return m.status!=='PROPOSED'&&(!m.eventId||visibleIds.has(m.eventId));
  }).map(doc=>{
    const m=doc.data();
    const window=matchPlayWindow(m,visibleEvents.find(e=>e.id===m.eventId)?.data());
    const result=m.canonicalResult&&m.status==='COMPLETED'&&!m.activeResultDisputeId&&!isRevoked(doc)?{revision:Number(m.canonicalResult.revision??1),winningPlayerIds:(m.canonicalResult.winningPlayerIds??[]) as string[]}:null;
    const archetype=challengeArchetype(m,actor.playerId,opened,!!result?.winningPlayerIds.length),series=seriesStanding(m,openGames.get(doc.id)?.games??null);
    return {replacementMatchId:m.replacementMatchId??null,matchId:doc.id,seasonId,eventId:m.eventId??null,opponentKind:m.opponentKind??'HUMAN',aiOpponent:m.aiOpponent?{difficulty:m.aiOpponent.difficulty}:null,format:m.format??null,scoringAct:m.scoringSnapshot?.rules?.act??null,status:String(m.status??'UNKNOWN'),playOpensAt:iso(window.opensAt),playClosesAt:iso(window.closesAt),draftRequired:m.gameConfigSnapshot?.civilizations?.mode==='DRAFT',completedAt:iso(m.completedAt??m.firstCompletedAt),
      participants:((m.participants??[]) as MatchParticipant[]).map(p=>({...publicPlayer(p.playerId,players.get(p.playerId)),...wornBy(p.playerId),team:p.team,slot:p.slot})),
      result,...openGames.get(doc.id)?.recordings,...(archetype?{challengeArchetype:archetype}:{}),...(series?{series}:{})};
  });
  // Drafts the Emperor chose to tease: an icon, and the title only if that was chosen too. No date, no ID, nothing else.
  const teasers=actor.role==='ADMIN'?[]:eventsDoc.docs.map(doc=>doc.data()).filter(e=>e.status==='DRAFT'&&['ICON','TITLE'].includes(e.teaser))
    .sort((a,b)=>(a.startsAt?.toMillis?.()??Infinity)-(b.startsAt?.toMillis?.()??Infinity)).map(e=>({icon:e.tileIcon??null,title:e.teaser==='TITLE'?String(e.title):null}));
  // After the opening the War Room shows them.
  const trophies=opened?null:trophyCase(standings,nameOf,Date.now());
  const announcements=deliver([...trophyAnnouncements(standings,new Map(matches.filter(match=>match.result).map(match=>[match.matchId,match])),nameOf,opened,now),
    ...verdictAnnouncements(visibleEvents.map(doc=>({id:doc.id,event:doc.data(),battles:matchesDoc.docs.map(row=>isRevoked(row)?{...row.data(),canonicalResult:null}:row.data()).filter(match=>match.eventId===doc.id)})))],{playerId:actor.playerId,opened,nowMs:now});
  return {...archive,...(trophies?{trophies}:{}),announcements,teasers,players:listed(wornBy),events,matches,enteredSeason:enrollmentDoc.data()?.status==='ENTERED',hasLeagueHistory};
});

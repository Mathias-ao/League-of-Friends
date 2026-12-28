import {declare} from '../../services/evidenceWriter.js';
import {createHash} from 'node:crypto';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {competitionId} from '../../services/competitionInput.js';
import {readEventManagementState,revalidateEventAdministrator} from '../../services/eventManagementState.js';
import {EVENT_TIMING_FIELDS,resolveEventTimetable} from '../../engines/eventTimetable.js';
import {validateEventGameSettings,validateEventPlanning} from '../../engines/eventGameSettings.js';
import {matchPlayWindow} from '../../services/eventTiming.js';
import {EVENT_TILE_FIELDS,eventMotto,isEventArtwork,isTeaser,isTileIcon} from '../../domain/eventTile.js';
import {writeAdminAudit} from '../../services/audit.js';
import {PLAYER_WARMUP_MODEL,resolvePlayerWarmupPolicy,type WarmupOption} from '../../engines/eventWarmupChallenge.js';
const keys=['title','description',...EVENT_TILE_FIELDS as ['artworkUrl','bannerUrl','tileIcon','teaser','motto'],'startsAt','endsAt','timezone','includeWarmup',...EVENT_TIMING_FIELDS,'competitionStyle','planningConfig','gameConfig','warmupGameConfig','warmupPolicy','minParticipants','maxParticipants','waitingListEnabled','signupRosterVisibility'] as const;
const json=(value:unknown)=>JSON.stringify(value);
const iso=(value:any)=>value instanceof Timestamp?value.toDate().toISOString():value??null;
export const adminManageEvent=onCall(callableOptions,async request=>{
 const actor=await requireAdmin(request),{eventId,changes={},confirm,previewToken,requestId,offlineUnplayed,reason}=request.data;
 competitionId(eventId,'Event');
 if(!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).some(key=>!(keys as readonly string[]).includes(key)))throw new HttpsError('invalid-argument','Unknown Event management field.');
 return db.runTransaction(async tx=>{
  await revalidateEventAdministrator(tx,actor);
  const state=await readEventManagementState(tx,eventId),{event,ref}=state;
  const current:any={...Object.fromEntries(keys.map(key=>[key,iso(event[key])])),includeWarmup:event.warmupEnabled!==false,warmupGameConfig:event.warmupPolicy?.gameConfig??null,guestAcceptanceDeadlineAt:iso(event.warmupPolicy?.guestAcceptanceDeadlineAt)};
  const previousPolicy=event.warmupPolicy?.modelVersion===PLAYER_WARMUP_MODEL?event.warmupPolicy:null;
  current.warmupPolicy=previousPolicy?{
   mode:previousPolicy.mode,
   ...(event.warmupPairingPolicy?{pairingPolicy:event.warmupPairingPolicy}:{}),
   ...(previousPolicy.mode==='SEMI_OPEN'?{formats:previousPolicy.formats}:{...previousPolicy.formats[0]}),
  }:null;
  current.artworkUrl??=null;current.bannerUrl??=null;current.tileIcon??=null;current.teaser??='HIDDEN';current.motto??=null;
  current.waitingListEnabled=event.waitingListEnabled!==false;current.signupRosterVisibility=event.signupRosterVisibility??'VISIBLE';
  const proposed={...current,...changes,...(Object.hasOwn(changes,'motto')?{motto:eventMotto(changes.motto)}:{})},changed=Object.keys(changes).filter(key=>{
   const prior=event.timingVersion&&(EVENT_TIMING_FIELDS as readonly string[]).includes(key)&&event.timingOverrides?.[key]!==true?null:current[key];
   return json(proposed[key])!==json(prior);
  });
  let playerPolicy=previousPolicy;
  if(changed.includes('warmupPolicy')){
   if(proposed.warmupPolicy?.pairingPolicy!==undefined&&proposed.warmupPolicy.pairingPolicy!==event.warmupPairingPolicy)
    throw new HttpsError('failed-precondition','Existing Events retain their original Warmup pairing policy.');
   try{playerPolicy=resolvePlayerWarmupPolicy(proposed.warmupPolicy??{});}catch(error){throw new HttpsError('invalid-argument',(error as Error).message);}
   if(!previousPolicy&&event.warmupPolicy&&(event.warmupSchedule||state.battles.some(b=>b.match.scoringSnapshot?.rules?.act==='WARMUP')))
    throw new HttpsError('failed-precondition','Existing Warmup pairings retain their original Event model.');
  }
  if(event.warmupPairingPolicy&&proposed.includeWarmup&&!playerPolicy)
   throw new HttpsError('failed-precondition','Choose a player Warmup mode for this Event.');
  if(playerPolicy&&changed.includes('warmupGameConfig')&&!changed.includes('warmupPolicy'))
   throw new HttpsError('invalid-argument','Edit the announced Warmup options together.');
  const patch:Record<string,any>={};
  for(const key of changed)patch[key]=proposed[key];
  if(changed.includes('title')&&(typeof proposed.title!=='string'||!proposed.title.trim()||proposed.title.trim().length>120))throw new HttpsError('invalid-argument','Event title must contain 1–120 characters.');
  if(changed.includes('description')&&(typeof proposed.description!=='string'||proposed.description.length>5000))throw new HttpsError('invalid-argument','Event description is too long.');
  for(const key of ['artworkUrl','bannerUrl'])if(changed.includes(key)&&proposed[key]!==null&&!isEventArtwork(proposed[key]))throw new HttpsError('invalid-argument','Choose a picture of the site or upload one.');
  if(proposed.tileIcon!==null&&!isTileIcon(proposed.tileIcon)||!isTeaser(proposed.teaser))throw new HttpsError('invalid-argument','Review the timeline tile.');
  if(proposed.motto===undefined)throw new HttpsError('invalid-argument','The motto is one line of at most 120 characters.');
  for(const key of ['minParticipants','maxParticipants'])if(proposed[key]!=null&&(!Number.isInteger(proposed[key])||proposed[key]<1||proposed[key]>100))throw new HttpsError('invalid-argument','Participant limits must be between one and100.');
  if(proposed.minParticipants!=null&&proposed.maxParticipants!=null&&proposed.minParticipants>proposed.maxParticipants)throw new HttpsError('invalid-argument','Minimum participants cannot exceed the maximum.');
  if(proposed.maxParticipants!=null&&state.participants.docs.filter(p=>p.data().rsvp==='YES'&&p.data().signupState==='CONFIRMED').length>proposed.maxParticipants)throw new HttpsError('failed-precondition','The capacity cannot displace confirmed signups.');
  if(typeof proposed.waitingListEnabled!=='boolean'||!['VISIBLE','HIDDEN'].includes(proposed.signupRosterVisibility))throw new HttpsError('invalid-argument','Review roster visibility and waiting list settings.');
  if(typeof proposed.includeWarmup!=='boolean')throw new HttpsError('invalid-argument','Choose Yes or No for warmup.');
  const timingChanged=changed.some(key=>['startsAt','timezone','includeWarmup',...EVENT_TIMING_FIELDS].includes(key))||
   !!playerPolicy!==!!previousPolicy||
   proposed.includeWarmup&&changed.includes('warmupGameConfig')&&!event.warmupPolicy;
  if((changed.some(key=>['startsAt','timezone','checkInOpensAt','checkInClosesAt','competitionStyle','planningConfig'].includes(key)))&&
   (state.plans.size||event.currentMatchPlanId||event.officialMatchIds?.length||state.participants.docs.some(p=>['CHECKED_IN','LATE_ADDED'].includes(p.data().attendanceStatus))))
   throw new HttpsError('failed-precondition','Main check-in or planning has begun. Keep the kickoff/format and use the existing attendance, starter or unplayed resolution workflow.');
  if(changed.includes('includeWarmup')&&!proposed.includeWarmup&&(state.battles.some(b=>b.match.scoringSnapshot?.rules?.act==='WARMUP')||state.guests.size))throw new HttpsError('failed-precondition','Warmup history already exists. Preserve this Event’s warmup act and its original Battle windows.');
  if(timingChanged){
   const timingInput:any={startsAt:proposed.startsAt,timezone:proposed.timezone??undefined,includeWarmup:proposed.includeWarmup,warmupMode:playerPolicy?.mode};
   // Old Events retain all announced dates as explicit. V2 automatic fields
   // derive again from the pinned reference, never from the edit request clock.
   for(const key of EVENT_TIMING_FIELDS)timingInput[key]=Object.hasOwn(changes,key)?changes[key]:event.timingVersion&&event.timingOverrides?.[key]!==true?null:current[key];
   let timing:ReturnType<typeof resolveEventTimetable>;
   try{timing=resolveEventTimetable(timingInput,event.timingReferenceAt?.toMillis?.()??event.createdAt?.toMillis?.()??Date.now());}catch(error){throw new HttpsError('invalid-argument',(error as Error).message);}
   if(changed.includes('startsAt')&&timing.startsAt<=Date.now())throw new HttpsError('invalid-argument','Reschedule to a future kickoff.');
   if(event.signupDeadlineAt?.toMillis?.()<=Date.now()&&timing.signupDeadlineAt>Date.now())throw new HttpsError('failed-precondition','Registration has closed. Use the consent-based late-entry workflow instead of reopening registration.');
   const startBound=state.season.data()?.startsAt?.toMillis?.();
   if(startBound!=null&&timing.startsAt<startBound)throw new HttpsError('failed-precondition','Keep kickoff after the Season opening.');
   for(const key of ['startsAt',...EVENT_TIMING_FIELDS])if(key!=='guestAcceptanceDeadlineAt')patch[key]=timing[key as keyof typeof timing]===null?null:Timestamp.fromMillis(timing[key as keyof typeof timing] as number);
   patch.timezone=timing.timezone;patch.warmupEnabled=timing.includeWarmup;patch.timingVersion=timing.version;patch.timingOverrides=timing.timingOverrides;
   patch.timingReferenceAt=event.timingReferenceAt??event.createdAt??Timestamp.now();
   patch.warmupPolicy=timing.includeWarmup?(playerPolicy??(proposed.warmupGameConfig?{...event.warmupPolicy,modelVersion:'AOF_WARMUP_LIFECYCLE_V1',scoringPolicy:'AOF_BEST_WARMUP_V1',gameConfig:proposed.warmupGameConfig,guestAcceptanceDeadlineAt:Timestamp.fromMillis(timing.guestAcceptanceDeadlineAt!)}:null)):null;
   delete patch.includeWarmup;delete patch.guestAcceptanceDeadlineAt;
   if(!timing.includeWarmup)patch.warmupSchedule=null;
  }
  if(changed.some(key=>['startsAt','endsAt'].includes(key))&&proposed.endsAt&&(!Number.isFinite(Date.parse(proposed.endsAt))||Date.parse(proposed.endsAt)<=Date.parse(proposed.startsAt)))throw new HttpsError('invalid-argument','Event end must follow kickoff.');
  if(changed.includes('endsAt'))patch.endsAt=proposed.endsAt?Timestamp.fromDate(new Date(proposed.endsAt)):null;
  try{
   if(changed.some(key=>['gameConfig','competitionStyle'].includes(key)))validateEventGameSettings(proposed.gameConfig,proposed.competitionStyle);
   if(changed.some(key=>['planningConfig','competitionStyle'].includes(key)))validateEventPlanning(proposed.planningConfig,proposed.competitionStyle);
   if(proposed.includeWarmup&&!playerPolicy&&(changed.includes('warmupGameConfig')||changed.includes('includeWarmup')))validateEventGameSettings(proposed.warmupGameConfig,'ONE_V_ONE',true);
  }catch(error){throw new HttpsError('invalid-argument',(error as Error).message);}
  if(changed.includes('gameConfig')&&proposed.gameConfig.diplomacyEnabled!==event.gameConfig?.diplomacyEnabled)throw new HttpsError('failed-precondition','This edit cannot change the approved scoring/diplomacy policy.');
  if(playerPolicy?.formats?.some((option:WarmupOption)=>option.gameConfig.diplomacyEnabled)&&!event.eventEconomyBalance?.finalEventRewards)
    throw new HttpsError('failed-precondition','FFA Diplomacy requires the authorized Final Event policy.');
  if(proposed.includeWarmup&&changed.includes('warmupGameConfig')&&!playerPolicy){patch.warmupPolicy={...(patch.warmupPolicy??event.warmupPolicy),gameConfig:proposed.warmupGameConfig};}
  if(proposed.includeWarmup&&changed.includes('warmupPolicy')){patch.warmupPolicy=playerPolicy;patch.manualFinalisation=true;}
  delete patch.warmupGameConfig;
  if(!proposed.includeWarmup){delete patch.warmupGameConfig;patch.warmupPolicy=null;}
  const windowChanged=timingChanged||changed.includes('endsAt');
  const snapshotChange=windowChanged||changed.some(key=>['gameConfig','warmupGameConfig','warmupPolicy'].includes(key));
  const affected=state.battles.filter(b=>snapshotChange&&b.safe&&!b.match.warmupChallenge&&(timingChanged||changed.includes('endsAt')&&b.match.scoringSnapshot?.rules?.act!=='WARMUP'||changed.includes(b.match.scoringSnapshot?.rules?.act==='WARMUP'?'warmupGameConfig':'gameConfig')));
  const preserved=state.battles.filter(b=>snapshotChange&&(!b.safe||b.match.warmupChallenge));
  // A legacy protected Battle still derives its original window from this Event.
  // Fail closed rather than rewriting its authority underneath in-flight evidence.
  if(windowChanged)for(const battle of preserved){
   const before=matchPlayWindow(battle.match,event),after=matchPlayWindow(battle.match,{...event,...patch});
   if(before.opensAt?.toMillis()!==after.opensAt?.toMillis()||before.closesAt?.toMillis()!==after.closesAt?.toMillis())
    throw new HttpsError('failed-precondition','A protected legacy Battle retains its original Event-derived playing window. This schedule edit cannot preserve that authority; keep the original dates.');
  }
  // Shown in the review and never editable here.
  const gold=event.goldRewardSnapshot?{goldRewardSnapshot:{matchCompletion:Number(event.goldRewardSnapshot.matchCompletion??0),matchWin:Number(event.goldRewardSnapshot.matchWin??0)}}:{};
  const response={eventId,previewToken:state.token,current:{...current,...gold},proposed:{...proposed,...gold,...Object.fromEntries(Object.entries(patch).map(([key,value])=>[key,iso(value)]))},timingReferenceAt:iso(event.timingReferenceAt??event.createdAt),timingOverrides:event.timingOverrides??null,
   changedFields:changed,affectedBattles:affected.map(b=>b.snapshot.id),preservedBattles:preserved.map(b=>({matchId:b.snapshot.id,reasons:b.match.warmupChallenge?['Players already agreed to these Battle orders',...b.reasons]:b.reasons}))};
  if(confirm!==true)return response;
  competitionId(requestId,'request');const operationRef=ref.collection('managementRequests').doc(requestId),previous=await tx.get(operationRef);
  const digest=createHash('sha256').update(json({changes,previewToken,reason,offlineUnplayed})).digest('hex');
  if(previous.exists){if(previous.data()?.digest!==digest||previous.data()?.actorUid!==actor.authUid)throw new HttpsError('already-exists','Request identity already used.');return previous.data()!.response;}
  if(previewToken!==state.token)throw new HttpsError('aborted','Event, roster or evidence changed. Review a fresh preview.');
  if(!changed.length)return {...response,success:true,noOp:true};
  if(typeof reason!=='string'||reason.trim().length<8||reason.length>1000||affected.length&&offlineUnplayed!==true)throw new HttpsError('invalid-argument','Record a reason and confirm every affected Battle is unplayed, including offline.');
  const now=Timestamp.now(),revision=Number(event.revision??0)+1;
  for(const battle of affected){
   const warmup=battle.match.scoringSnapshot?.rules?.act==='WARMUP',config=warmup?proposed.warmupGameConfig:proposed.gameConfig;
   const updates:any={updatedAt:now,eventConfigurationRevision:revision};
   if(changed.includes(warmup?'warmupGameConfig':'gameConfig'))updates.gameConfigSnapshot=config;
   if(windowChanged){updates.playOpensAt=warmup?(patch.warmupOpensAt??battle.match.playOpensAt):(patch.startsAt??event.startsAt);updates.playClosesAt=warmup?(patch.warmupClosesAt??battle.match.playClosesAt):(Object.hasOwn(patch,'endsAt')?patch.endsAt:event.endsAt??null);}
   tx.update(battle.snapshot.ref,updates);for(const game of battle.games.docs)if(updates.gameConfigSnapshot)tx.update(game.ref,{gameConfigSnapshot:config,updatedAt:now,eventConfigurationRevision:revision});
  }
  if(!proposed.includeWarmup||changed.includes('warmupPolicy'))for(const invitation of state.challenges.docs)if(invitation.data().status==='PENDING')declare(tx,db,'roundTable',actor.playerId,invitation.data()).update(invitation.ref,{status:'EXPIRED',resolvedAt:now});
  // A new picture, icon or motto is no news for those who raised their banner.
  const material=changed.some(key=>!EVENT_TILE_FIELDS.includes(key));
  tx.update(ref,{...patch,revision,...(material?{materialChange:{revision,fields:changed,changedAt:now}}:{}),updatedAt:now});
  const result={...response,success:true,revision};tx.create(operationRef,{actorUid:actor.authUid,digest,response:result,createdAt:now});
  writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'EVENT_MANAGED',targetType:'EVENT',targetId:eventId,reason:reason.trim(),before:{revision:event.revision??0,values:current},after:{revision,changes:patch,affectedBattles:response.affectedBattles,preservedBattles:response.preservedBattles,offlineUnplayed:offlineUnplayed===true}});
  return result;
 });
});

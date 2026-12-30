import {FirebaseError,initializeApp} from 'firebase/app';
import {getAuth,browserLocalPersistence,setPersistence,signInWithCustomToken,signInWithEmailAndPassword,signOut,onAuthStateChanged,connectAuthEmulator} from 'firebase/auth';
import {getFunctions,httpsCallable,connectFunctionsEmulator} from 'firebase/functions';
import {connectFirestoreEmulator,doc,getFirestore,onSnapshot} from 'firebase/firestore';
import {emptySnapshot,type LeagueRepository,type LeagueSnapshot,type Membership,type PlayerRecord,type EventRecord,type EventDetail,type MatchDetail,type PlayerProfile,type EmperorsFavorBatch,type ReplayUploadResult,type ReplayStatisticsResult,type ActiveNativeDetailRequest,type ActiveNativeDetailResult,type ActiveNativeBattleRecordQuery,type ActiveNativeBattleRecordResult,type SocialHistoryResponse,type PlayerChronicleResponse,type NativeValidationCandidateResult,type NativeE2eReview,type NativeE2ePublishRequest,type NativeE2ePublicationResult,type NativeE2eEnvironmentStatus} from '../domain/league';
import {assertRecordingUploadFile} from '../domain/recordingUploadPolicy';
import type {RecordingUploadReceipt} from '../domain/league';
import {hostedSocialEnabled} from '../domain/hostedSocialProgression';
import {isolatedStagingProject} from '../domain/stagingProject';
import {gameplayPreviewEnabled,gameplayCandidatesEnabled} from '../domain/gameplayPreview';
import {privateHistoryEnabled} from '../domain/privateHistory';
import {battleOccurrenceEnabled,type BattleOccurrenceBound,type BattleOccurrenceRead} from '../domain/battleOccurrence';
export class FirebaseLeagueRepository implements LeagueRepository {
  readonly mode='live' as const;
  private app=initializeApp({apiKey:import.meta.env.VITE_FIREBASE_API_KEY,authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID,appId:import.meta.env.VITE_FIREBASE_APP_ID});
  private auth=getAuth(this.app);
  private functions=getFunctions(this.app,import.meta.env.VITE_FIREBASE_REGION||'europe-west1');
  private firestore=getFirestore(this.app);
  private ready:Promise<void>;
  constructor(){
    if(import.meta.env.VITE_USE_EMULATORS==='true'){
      connectAuthEmulator(this.auth,'http://127.0.0.1:9099',{disableWarnings:true});
      connectFunctionsEmulator(this.functions,'127.0.0.1',5001);
      connectFirestoreEmulator(this.firestore,'127.0.0.1',8085);
    }
    this.ready=setPersistence(this.auth,browserLocalPersistence).then(()=>this.auth.authStateReady());
  }
  private async call<T>(name:string,data:unknown={}):Promise<T>{return (await httpsCallable<unknown,T>(this.functions,name)(data)).data;}
  /** Callables the server allows 120 s must not be cut at the client's 70 s default. */
  private async timed<T>(name:string,data:unknown):Promise<T>{
    await this.ready;
    return (await httpsCallable<unknown,T>(this.functions,name,{timeout:125_000})(data)).data;
  }
  uploadEventPicture(kind:string,data:string){return this.call<{url:string}>('adminUploadEventPicture',{kind,data});}
  seasonHonours(seasonId:string){return this.call<import('../domain/pastSeasons').SeasonHonours>('getSeasonHonours',{seasonId});}
  warRoom(){return this.call<import('../domain/warRoom').WarRoomData>('getWarRoom');}
  async createWarRoomChallenge(challengedPlayerId:string){await this.call('createWarRoomChallenge',{requestId:crypto.randomUUID(),challengedPlayerId});}
  async respondWarRoomChallenge(challengeId:string,response:'ACCEPT'|'DECLINE'){await this.call('respondToWarRoomChallenge',{challengeId,response});}
  async load():Promise<LeagueSnapshot>{
    await this.ready;
    const empty=emptySnapshot();if(!this.auth.currentUser)return empty;
    const member=await this.call<{status:Membership;player:PlayerRecord|null}>('getMyMembership');
    if(member.status!=='ACTIVE')return {...empty,membership:member.status,viewer:member.player};
    const [bootstrap,directory]=await Promise.all([
      this.call<{revelation?:LeagueSnapshot['revelation'];viewer:PlayerRecord;activeSeason:LeagueSnapshot['season'];emperor:PlayerRecord|null;leaderboard:PlayerRecord[];upcomingEvent:EventRecord|null}>('getLeagueBootstrap'),
      this.call<{players:PlayerRecord[];events:EventRecord[];matches:LeagueSnapshot['matches'];enteredSeason:boolean;hasLeagueHistory:boolean;trophies?:LeagueSnapshot['trophies'];announcements?:LeagueSnapshot['announcements'];seasonPlan?:LeagueSnapshot['seasonPlan'];pastSeasons?:LeagueSnapshot['pastSeasons'];teasers?:LeagueSnapshot['teasers']}>('getPlayerSiteDirectory')
    ]);
    return {membership:'ACTIVE',...(directory.trophies?{trophies:directory.trophies}:{}),announcements:directory.announcements,seasonPlan:directory.seasonPlan,pastSeasons:directory.pastSeasons,teasers:directory.teasers,revelation:bootstrap.revelation,viewer:bootstrap.viewer,season:bootstrap.activeSeason,emperor:bootstrap.emperor,standings:bootstrap.leaderboard,players:directory.players,matches:directory.matches,enteredSeason:directory.enteredSeason,hasLeagueHistory:directory.hasLeagueHistory??false,events:directory.events.map(e=>e.eventId===bootstrap.upcomingEvent?.eventId?{...e,...bootstrap.upcomingEvent}:e)};
  }
  async signIn(){
    await this.ready;
    if(import.meta.env.VITE_USE_EMULATORS==='true'){
      await signInWithEmailAndPassword(this.auth,'emperor@league.local','league-emulator-admin-only');
      return;
    }

    const popup=window.open('about:blank','aof-steam-sign-in','popup=yes,width=720,height=760');
    if(!popup)throw new Error('Steam sign-in was blocked. Allow pop-ups for Age of Friends and try again.');

    try{
      popup.document.title='Age of Friends · Steam sign-in';
      popup.document.body.textContent='Opening Steam…';
      const start=await this.call<{authUrl:string;callbackOrigin:string}>('beginSteamSignIn');
      const token=await new Promise<string>((resolve,reject)=>{
        let settled=false;
        const finish=(error?:Error,value?:string)=>{
          if(settled)return;settled=true;
          clearTimeout(timeout);clearInterval(closedCheck);removeEventListener('message',onMessage);
          if(error)reject(error);else resolve(value!);
        };
        const onMessage=(event:MessageEvent)=>{
          if(event.source!==popup||event.origin!==start.callbackOrigin)return;
          const payload=event.data as {type?:string;token?:string;message?:string}|null;
          if(payload?.type==='aof-steam-auth'&&payload.token)finish(undefined,payload.token);
          else if(payload?.type==='aof-steam-auth-error')finish(new Error(payload.message||'Steam sign-in failed.'));
        };
        addEventListener('message',onMessage);
        const timeout=setTimeout(()=>finish(new Error('Steam sign-in timed out. Please try again.')),120000);
        const closedCheck=setInterval(()=>{if(popup.closed)finish(new Error('Steam sign-in was cancelled.'));},400);
        popup.location.href=start.authUrl;
      });
      await signInWithCustomToken(this.auth,token);
    }finally{
      if(!popup.closed)popup.close();
    }
  }
  async signOut(){await signOut(this.auth);}
  async requestMembership(steamName:string,discordName:string,favor:string){await this.call('requestLeagueMembership',{leagueAlias:steamName,discordName,favor});}
  generateEmperorsFavors(batchName:string,count:number){return this.call<EmperorsFavorBatch>('adminGenerateEmperorsFavors',{batchName,count});}
  async replaceWarmupOpponent(matchId:string,withdrawnPlayerId:string,replacementPlayerId:string,reason:string){await this.call('adminReplaceWarmupOpponent',{matchId,withdrawnPlayerId,replacementPlayerId,reason});}
  async resolveUnpairedWarmup(eventId:string,reason:string){await this.call('adminResolveUnpairedWarmup',{eventId,reason});}
  async assignUnpairedWarmup(eventId:string,opponentPlayerId:string,reason:string){await this.call('adminAssignUnpairedWarmup',{eventId,opponentPlayerId,reason,opponentAgreed:true});}
  async rejectUnresolvedEventMatch(matchId:string,reason:string){await this.call('adminRejectUnresolvedEventMatch',{matchId,reason});}
  async configureWarmups(eventId:string,map:string){await this.call('adminConfigureEventWarmups',{eventId,map});}
  async challengeEventWarmup(eventId:string,requestId:string,selection:import('../domain/eventAdministration').EventWarmupChallengeInput){
    await this.call('createEventWarmupChallenge',{eventId,requestId,...selection});
  }
  async manageMercenaryWarmup(eventId:string,input:Parameters<NonNullable<LeagueRepository['manageMercenaryWarmup']>>[1]){
    await this.call('manageMercenaryWarmup',{eventId,...input});
  }
  async respondEventWarmup(eventId:string,challengeId:string,response:'ACCEPT'|'DECLINE'){
    await this.call('respondToEventWarmupChallenge',{eventId,challengeId,response});
  }
  async cancelEventWarmup(eventId:string,challengeId:string){
    await this.call('cancelEventWarmupBattle',{eventId,challengeId,confirmUnplayed:true});
  }
  async adjustMainEventBattle(eventId:string,input:{matchId:string;requestId:string;removePlayerId:string;addPlayerId:string;reason:string;confirmUnplayed:true}){
    await this.call('adminAdjustMainEventBattle',{eventId,...input});
  }
  async challengeGuest(eventId:string,guestPlayerId:string){await this.call('challengeWarmupGuest',{eventId,guestPlayerId});}
  async respondGuest(eventId:string,challengeId:string,accept:boolean){await this.call('respondToWarmupGuest',{eventId,challengeId,accept});}
  async concludeEventWithoutMain(eventId:string,expectedRevision:number,reason:string){await this.call('adminConcludeEventWithoutMain',{eventId,expectedRevision,reason});}
  async finaliseEvent(eventId:string,expectedRevision:number){await this.call('adminFinaliseEvent',{eventId,expectedRevision});}
  async resolveUnplayedMatch(matchId:string,reason:string,confirmUnplayed=false){await this.call('adminResolveUnplayedEventMatch',{matchId,reason,confirmUnplayed});}
  async reviewLateWarmup(matchId:string,gameId:string,submissionId:string,sourceHash:string|undefined,reason:string,rejectTimingEvidence=false,requiresTimingReview=true,retainedReview?:import('../domain/league').RetainedSpecialReview){await this.call('adminResolveGameResult',{requestId:crypto.randomUUID(),matchId,gameId,submissionId,...(sourceHash?{sourceHash}:{}),...(retainedReview?{retainedReview}:{}),reason,playedWithinWindow:requiresTimingReview&&!rejectTimingEvidence,rejectTimingEvidence});}
  async enterSeason(seasonId:string){await this.call('enterSeason',{seasonId});}
  async rsvp(eventId:string,rsvp:'YES'|'NO'){await this.call('setEventRsvp',{eventId,rsvp});}
  async checkIn(eventId:string){await this.call('checkInToEvent',{eventId});}
  async seasonSetup(){return this.call<import('../domain/seasonAdministration').SeasonAdministrationData>('adminGetSeasonSetup',{});}
  async createSeason(input:import('../domain/seasonAdministration').SeasonCreationInput){return this.call<{success?:boolean;seasonId:string;status:'DRAFT'}>('adminCreateSeason',input);}
  async activateSeason(seasonId:string,requestId:string,goldPolicyFingerprint:string|null){await this.call('adminActivateSeason',{seasonId,requestId,goldPolicyFingerprint});}
  async seasonClosing(seasonId:string){await this.ready;return (await httpsCallable<unknown,import('../domain/seasonAdministration').SeasonClosing>(this.functions,'adminGetSeasonClosing',{timeout:545_000})({seasonId})).data;}
  async closeSeason(seasonId:string,requestId:string){await this.ready;await httpsCallable(this.functions,'adminCloseSeason',{timeout:545_000})({seasonId,requestId});}
  async reopenSeason(seasonId:string,requestId:string,reason:string){await this.call('adminReopenSeason',{seasonId,requestId,reason});}
  async cancelEvent(eventId:string,reason:string){await this.call('adminCancelEvent',{eventId,reason});}
  async manageEvent(eventId:string,changes:Record<string,unknown>|import('../domain/eventAdministration').EventEditorValues,options:Record<string,unknown>={}){return this.call<import('../domain/eventAdministration').EventManagementPreview>('adminManageEvent',{eventId,changes,...options});}
  async manageEventRoster(eventId:string,input:Record<string,unknown>){await this.call('adminManageEventRoster',{eventId,...input});}
  async adjustWarmupPairings(eventId:string,input:Record<string,unknown>){return this.call<import('../domain/eventAdministration').WarmupAdjustmentPreview>('adminAdjustWarmupPairings',{eventId,...input});}
  async createEvent(input:Record<string,unknown>){return this.call<{eventId:string}>('adminCreateEvent',{...input,requestId:typeof input.requestId==='string'?input.requestId:crypto.randomUUID()});}
  async publishEvent(eventId:string){await this.call('adminPublishEvent',{eventId,requestId:crypto.randomUUID()});}
  async formEventMatches(eventId:string,options?:{planId?:string;reviewRevision?:string;pairingMode:'RANDOM'|'ELO_BALANCED';force:boolean;reason:string}){await this.call('adminGenerateMatchPlan',{requestId:crypto.randomUUID(),eventId,...options});}
  async markEventAttendance(eventId:string,playerId:string,status:'LATE_ADDED'|'NO_SHOW',reason:string){await this.call('adminMarkEventAttendance',{eventId,playerId,status,reason});}
  async approveEventPairing(eventId:string,planId:string,reviewRevision:string){await this.call('adminApproveMatchPlan',{requestId:crypto.randomUUID(),eventId,planId,reviewRevision});}
  async reviewRecordingResult(matchId:string,gameId:string,sourceHash:string,outcome:Record<string,unknown>,reason:string,playedWithinWindow:boolean,mapException?:import('../domain/recordingNames').MapExceptionInput){await this.call('adminReviewRecordingResult',{matchId,gameId,sourceHash,outcome,reason,playedWithinWindow,...(mapException?{mapException}:{})});}
  async resolveResultDispute(matchId:string,gameId:string,disputeId:string,resolution:'UPHOLD'|'CORRECT',outcome:Record<string,unknown>,reason:string,expectedSourceHash?:string,mapException?:import('../domain/recordingNames').MapExceptionInput){await this.call('adminResolveCanonicalResultDispute',{...(mapException?{mapException}:{}),requestId:crypto.randomUUID(),matchId,gameId,disputeId,resolution,reason,...(expectedSourceHash?{expectedSourceHash}:{}),...outcome});}
  async finalizeSeries(matchId:string,expectedResultRevision:number,reason:string){await this.call('adminFinalizeMatchSeries',{requestId:crypto.randomUUID(),matchId,expectedResultRevision,reason});}
  async retryResultProcessing(matchId:string,reason:string){const result=await this.call<{success:boolean;lastError:string|null}>('adminRetryResultProcessing',{matchId,reason});if(!result.success)throw new Error(result.lastError??'Processing still needs attention.');}
  async confirmStarters(matchId:string,starterPlayerIds:string[],reason:string,confirmUnplayed=false){await this.call('adminConfirmMatchStarters',{requestId:crypto.randomUUID(),matchId,starterPlayerIds,reason,confirmUnplayed});}
  async bindReplayParticipants(matchId:string,gameId:string,bindings:{playerId:string;sourceName:string}[],reason:string,expectedRevision?:number){return this.call<{success:boolean;revision:number;readingAgain:boolean}>('adminBindReplayParticipants',{matchId,gameId,bindings,reason,...(expectedRevision===undefined?{}:{expectedRevision})});}
  async recordingNames(matchId:string,gameId:string){return this.call<import('../domain/recordingNames').RecordingNames>('adminGetRecordingNames',{matchId,gameId});}
  async ensureCivilizationDraft(matchId:string,gameId:string){await this.call('ensureCivilizationDraft',{matchId,gameId});}
  async pickCivilization(matchId:string,gameId:string,civilization:string){await this.call('makeCivilizationDraftPick',{matchId,gameId,civilization});}
  async resetCivilizationDraft(matchId:string,gameId:string,reason:string,rerollOrder:boolean){await this.call('adminResetCivilizationDraft',{requestId:crypto.randomUUID(),matchId,gameId,reason,rerollOrder});}
  private stagingE2eAllowed(){
    const project=import.meta.env.VITE_FIREBASE_PROJECT_ID;
    const demo=import.meta.env.VITE_USE_EMULATORS==='true'&&project==='demo-aof-e2e';
    const cloud=isolatedStagingProject(import.meta.env,false);
    if(import.meta.env.VITE_AOF_STAGING_E2E!=='true'||!(demo||cloud))
      throw new Error('Staging E2E controls are disabled for this Firebase project.');
  }
  stagingNativeStatus(matchId:string,gameId:string,expectedCommit:string):Promise<NativeE2eEnvironmentStatus>{
    this.stagingE2eAllowed();
    return this.call<NativeE2eEnvironmentStatus>('adminGetStagingE2eReadiness',
      {matchId,gameId,expectedCommit});
  }
  stagingNativeReview(matchId:string,gameId:string,candidateId:string):Promise<NativeE2eReview>{
    this.stagingE2eAllowed();
    return this.call<NativeE2eReview>('adminGetNativeReadyReview',{matchId,gameId,candidateId});
  }
  stagingNativePublish(request:NativeE2ePublishRequest):Promise<NativeE2ePublicationResult>{
    this.stagingE2eAllowed();
    return this.call<NativeE2ePublicationResult>('adminPublishNativeReady',request);
  }
  async stagingSubmitGameResult(matchId:string,gameId:string,outcome:{winnerTeam?:number;winnerPlayerId?:string;winnerPlayerIds?:string[]}){
    this.stagingE2eAllowed();
    return this.submitGameResult(matchId,gameId,outcome);
  }
  async stagingConfirmGameResult(matchId:string,gameId:string,submissionId:string){
    this.stagingE2eAllowed();
    await this.confirmGameResult(matchId,gameId,submissionId);
  }
  submitGameResult(matchId:string,gameId:string,outcome:{winnerTeam?:number;winnerPlayerId?:string;winnerPlayerIds?:string[]}){
    return this.call<{submissionId:string}>('submitGameResult',{matchId,gameId,...outcome});
  }
  async confirmGameResult(matchId:string,gameId:string,submissionId:string){
    await this.call('respondToGameResult',{matchId,gameId,submissionId,response:'CONFIRM'});
  }
  stagingNativeValidate(matchId:string,gameId:string,file:File):Promise<NativeValidationCandidateResult>{
    this.stagingE2eAllowed();
    return this.sendReplay<NativeValidationCandidateResult>(matchId,gameId,file,'NATIVE_VALIDATION_V1');
  }
  private async sendReplay<T>(matchId:string,gameId:string,file:File,processingMode:'AUTO'|'LEGACY'|'NATIVE_VALIDATION_V1',deferProcessing=false):Promise<T>{
    assertRecordingUploadFile(file.name,file.size,processingMode);
    const bytes=new Uint8Array(await file.arrayBuffer());
    let binary='';
    const chunk=0x8000;
    for(let i=0;i<bytes.length;i+=chunk)binary+=String.fromCharCode(...bytes.subarray(i,i+chunk));
    const replayBase64=btoa(binary);
    return (await httpsCallable<unknown,T>(this.functions,'uploadReplay',{timeout:300000})({
      matchId,gameId,fileName:file.name,replayBase64,processingMode,...(deferProcessing?{deferProcessing}:{})
    })).data;
  }
  async uploadReplay(matchId:string,gameId:string,file:File):Promise<RecordingUploadReceipt>{
    // Keep older browsers on the callable. Never retry a failed POST on another route.
    if(typeof CompressionStream==='undefined')
      return this.sendReplay<RecordingUploadReceipt>(matchId,gameId,file,'AUTO',true);
    assertRecordingUploadFile(file.name,file.size,'AUTO');
    await this.ready;
    const token=await this.auth.currentUser?.getIdToken();
    if(!token)throw new FirebaseError('functions/unauthenticated','Authentication is required.');
    const project=this.app.options.projectId,region=this.functions.region;
    const base=import.meta.env.VITE_USE_EMULATORS==='true'
      ?'http://127.0.0.1:5001/'+project+'/'+region
      :'https://'+region+'-'+project+'.cloudfunctions.net';
    const body=await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const response=await fetch(base+'/uploadReplayGzip',{
      method:'POST',body,signal:AbortSignal.timeout(300000),
      headers:{authorization:'Bearer '+token,'content-type':'application/gzip',
        'x-match-id':matchId,'x-game-id':gameId,'x-replay-name':encodeURIComponent(file.name)}
    }).catch(error=>{
      if(error.name==='TimeoutError')throw new FirebaseError('functions/deadline-exceeded','deadline-exceeded');
      throw error;
    });
    // The existing receipt tracker reconciles ambiguous responses by Firebase error code.
    const payload=await response.json().catch(()=>null);
    if(!response.ok||!payload?.result){
      const code=payload?.error?.status?.toLowerCase().replaceAll('_','-')||'unknown';
      throw new FirebaseError('functions/'+code,payload?.error?.message||'Internal error.');
    }
    return payload.result;
  }
  recordingUploadStatus(matchId:string,file?:{gameId:string;sourceHash:string}){
    return this.call<RecordingUploadReceipt|null>('getRecordingUpload',{matchId,...file});
  }
  cancelRecordingUpload(matchId:string,uploadId:string){
    return this.call<RecordingUploadReceipt|null>('cancelRecordingUpload',{matchId,uploadId});
  }
  mySocialExperience(request:{matchId:string;gameId:string}){
    if(import.meta.env.VITE_AOF_INT_V1_PRIVATE_READS!=='source-v1'||!isolatedStagingProject(import.meta.env))
      throw new Error('Private source reads are disabled for this Firebase project.');
    return this.call<import('../domain/intV1Experience').IntV1PrivateExperience>('getMySocialExperience',request);
  }
  canConfirmBattleOccurrence(){return battleOccurrenceEnabled(import.meta.env);}
  getMyBattleOccurrence(battleId:string){
    if(!this.canConfirmBattleOccurrence())throw new Error('Battle occurrence confirmation is disabled.');
    return this.call<BattleOccurrenceRead>('getMyBattleOccurrence',{battleId});
  }
  confirmBattleOccurrence(battleId:string,expectedSourceBinding:string,bounds:BattleOccurrenceBound[]){
    if(!this.canConfirmBattleOccurrence())throw new Error('Battle occurrence confirmation is disabled.');
    return this.call<{status:'PENDING'|'APPROVED';revision:number;idempotent?:boolean}>(
      'confirmBattleOccurrence',{battleId,expectedSourceBinding,bounds});
  }
  /** Disabled unless this build is explicitly pointed at an isolated test environment; the server gate is independent. */
  private inscriptionEnabled(){return import.meta.env.VITE_AOF_FIRST_INSCRIPTION==='enabled';}
  firstInscriptionAvailable(){return this.inscriptionEnabled();}
  async firstInscription(){
    if(!this.inscriptionEnabled())return null;
    try{return await this.call<import('../domain/firstInscription').FirstInscriptionState>('getMyFirstInscription',{});}
    catch(reason){
      const code=(reason as {code?:string})?.code??'';
      if(code.endsWith('failed-precondition')||code.endsWith('not-found'))return null;
      throw reason;
    }
  }
  saveFirstInscriptionAnswer(promptId:string,answerId:string,expectedRevision:number){
    return this.call<import('../domain/firstInscription').FirstInscriptionState>('saveMyFirstInscriptionAnswer',{promptId,answerId,expectedRevision});
  }
  completeFirstInscription(expectedRevision:number){
    return this.call<import('../domain/firstInscription').FirstInscriptionState>('completeMyFirstInscription',{expectedRevision});
  }
  myCouncil(eventId:string,seal?:import('../domain/council').Choice,details?:boolean){
    return this.timed<import('../domain/council').CouncilView>('myCouncil',seal?{eventId,seal}:details?{eventId,details:true}:{eventId});
  }
  myPrivateChronicle(){return this.call<PlayerChronicleResponse>('getMyPrivateChronicle');}
  myChronicleInvitations(){return this.call<import('../domain/privateChronicleInteractions').PrivateChronicleInvitations>('getMyChronicleInvitations',{});}
  checkMyChronicleMoments(){
    if(!import.meta.env.VITE_AOF_CHRONICLE_PRIVATE_INTERACTIONS||
       import.meta.env.VITE_AOF_CHRONICLE_PRIVATE_INTERACTIONS!=='source-v1'||
       import.meta.env.VITE_FIREBASE_PROJECT_ID!=='age-of-friends-staging-eu'||
       import.meta.env.VITE_FIREBASE_REGION!=='europe-west1'||import.meta.env.VITE_USE_EMULATORS==='true')
      throw new Error('Hosted private Chronicle invitation checks are disabled.');
    return this.call<{offered:boolean;reason?:string}>('offerChronicleInvitation',{});
  }
  actOnChronicleInvitation(input:import('../domain/privateChronicleInteractions').ChronicleInvitationAction){
    return this.call<{success:true;revision:number;state:string;idempotent:boolean}>('actOnChronicleInvitation',input);
  }
  myPersonalityHistory(){
    if(!this.canReadMyPersonalityHistory())throw new Error('Private Personality history is disabled for this Firebase project.');
    return this.call<import('../domain/privateHistory').PrivatePersonalityHistory>('getMyPersonalityHistory');
  }
  /** The older five-axis preview. The server refuses it wherever Living History is on, so it is not asked for there. */
  canReadMyPersonalityHistory(){return privateHistoryEnabled(import.meta.env)&&import.meta.env.VITE_AOF_LIVING_HISTORY_PERSONALITY!=='v1';}
  myLivingHistory(){
    return this.call<import('../domain/livingHistory').LivingHistory>('getMyLivingHistory',{});
  }
  selectEarnedIdentity(identityId:string){
    return this.call<import('../domain/livingHistory').LivingHistory>('selectMyEarnedIdentity',{identityId});
  }
  async myRetainerStanding(){
    await this.ready;
    return (await httpsCallable<Record<string,never>,import('../domain/retainerStanding').RetainerStanding>(
      this.functions,'getMyRetainerStanding',{timeout:125_000})({})).data;
  }
  currentAuthUid(){return this.auth.currentUser?.uid??null;}
  async retainerSummary(playerId:string,summary:import('../domain/retainerSummary').SummaryKind){
    await this.ready;
    return (await httpsCallable<unknown,import('../domain/retainerSummary').RetainerSummary>(
      this.functions,'getRetainerSummary',{timeout:125_000})({playerId,summary})).data;
  }
  myWarRoomDuels(){return this.call<import('../domain/warRoomDuel').DuelsRead>('getMyWarRoomDuels');}
  issueWarRoomDuel(input:import('../domain/warRoomDuel').DuelIssue){
    return this.timed<{contractId:string;status:string}>('warRoomIssueDuel',input);
  }
  answerWarRoomDuel(contractId:string,revision:number,answer:import('../domain/warRoomDuel').DuelAnswer){
    return this.timed<{contractId:string;status:string}>('warRoomAnswerDuel',{contractId,revision,...answer});
  }
  async adminGrandOpeningReadiness(){
    await this.ready;
    return (await httpsCallable<Record<string,never>,import('../domain/grandOpeningAdmin').OpeningReadiness>(
      this.functions,'adminGetGrandOpeningReadiness',{timeout:545_000})({})).data;
  }
  async adminOpenWarRoom(readinessRevision:string,officialEventIds:string[]){
    await this.ready;
    return (await httpsCallable<unknown,{open:true;alreadyOpen:boolean}>(this.functions,'adminOpenWarRoom',{timeout:545_000})(
      {confirm:'OPEN_THE_WAR_ROOM',readinessRevision,officialEventIds})).data;
  }
  myHighDistinctions(){return this.call<import('../domain/recognition').HighDistinctions>('getMyHighDistinctions');}
  myUnbroken(){return this.call<import('../domain/recognition').Unbroken>('getMyUnbroken');}
  myGameplayPreview(){
    if(!gameplayPreviewEnabled(import.meta.env))throw new Error('Private gameplay preview is disabled for this Firebase project.');
    return this.call<import('../domain/gameplayPreview').PrivateGameplayPreview>('getMyGameplayPreview');
  }
  mySocialProgression(){return this.call<import('../domain/privateProgression').PrivateProgression>('getMySocialProgression');}
  async myHostedSocialProgression(){
    if(!this.canReadMyHostedSocialProgression())throw new Error('Private social reads are disabled for this Firebase project.');
    return (await httpsCallable<unknown,import('../domain/hostedSocialProgression').HostedSocialProgression>(
      this.functions,'getMyHostedSocialProgression',{timeout:125_000})({})).data;
  }
  canReadMyHostedSocialProgression(){return hostedSocialEnabled(import.meta.env);}
  myGameplayCandidates(){
    if(!gameplayCandidatesEnabled(import.meta.env))throw new Error('Private gameplay candidates are disabled for this Firebase project.');
    return this.call<import('../domain/gameplayPreview').PrivateGameplayCandidates>('getMyGameplayCandidates');
  }
  playerChronicle(){return this.call<PlayerChronicleResponse>('getPlayerChronicle');}
  // Absent unless explicitly enabled, so the Personal Leaf offers no control for a disabled callable.
  setShowcasedRecords=import.meta.env?.VITE_AOF_SHOWCASED_RECORDS==='enabled'
    ?(codes:string[])=>this.call<{codes:string[]}>('setMyShowcasedRecords',{codes}):undefined;
  setMyWornHonours(choice:Partial<import('../domain/league').WornChoice>){return this.call<{worn:NonNullable<import('../domain/league').PlayerRecord['worn']>;choice:import('../domain/league').WornChoice}>('setMyWornHonours',choice);}
  socialHistory(){return this.call<SocialHistoryResponse>('getSocialHistory');}
  replayStatistics(matchId:string,gameId:string){return this.call<ReplayStatisticsResult>('getReplayStatistics',{matchId,gameId});}
  activeNativeBattleDetail(query:ActiveNativeDetailRequest){return this.call<ActiveNativeDetailResult>('getActiveNativeBattleDetail',query);}
  activeNativeBattleRecord(query:ActiveNativeBattleRecordQuery){return this.call<ActiveNativeBattleRecordResult>('getActiveNativeBattleRecord',query);}
  statisticsExperience(scope:import('../domain/statistics').StatisticsScope){
    const gateway=import.meta.env.VITE_AOF_STATISTICS_GATEWAY==='staging-v1'&&
      import.meta.env.VITE_FIREBASE_PROJECT_ID==='age-of-friends-staging-eu'&&
      import.meta.env.VITE_USE_EMULATORS!=='true';
    return this.call<import('../domain/statistics').StatisticsDataset>(gateway?'getLeagueBootstrap':'getStatisticsExperience',
      gateway?{operation:'STATISTICS_READ_V1',scope}:scope);
  }
  watchCivilizationDraft(matchId:string,gameId:string,callback:()=>void){
    let initial=true;
    return onSnapshot(
      doc(this.firestore,'matches',matchId,'civilizationDrafts',gameId),
      ()=>{
        if(initial){initial=false;return;}
        callback();
      },
      ()=>{}
    );
  }
  event(eventId:string){return this.call<EventDetail>('getEventDetail',{eventId});}
  eventEssential(eventId:string){return this.call<EventDetail>('getEventDetail',{eventId,section:'essential'});}
  requestBattleReckoningReview(matchId:string,fallenPlayerId:string){
    return this.call<import('../domain/battleReckoning').BattleReckoning>('requestBattleReckoningReview',{matchId,fallenPlayerId});
  }
  warmupByeReviews(eventId:string){
    return this.call<{reviews:import('../domain/league').WarmupByeReview[]}>('getWarmupByeReviews',{eventId});
  }
  reviewWarmupBye(eventId:string,review:import('../domain/league').WarmupByeReview,decision:'CONFIRM'|'WITHDRAW',reason:string){
    return this.call('reviewWarmupBye',{eventId,playerId:review.playerId,challengeId:review.challengeId,
      expectedRevision:review.revision,decision,reason});
  }
  battleReckoningReviews(matchId:string){
    return this.call<{claims:import('../domain/battleReckoning').ReckoningReviewClaim[]}>('getBattleReckoningReviews',{matchId});
  }
  resolveBattleReckoningReview(matchId:string,claim:import('../domain/battleReckoning').ReckoningReviewClaim,
    decision:'UPHOLD'|'REJECT',reason:string){
    return this.call<{resolved:boolean}>('resolveBattleReckoningReview',{
      matchId,fallenPlayerId:claim.fallenPlayerId,authorityRevision:claim.authorityRevision,decision,reason,
    });
  }
  battleReckoning(matchId:string){
    return this.call<import('../domain/battleReckoning').BattleReckoning>('getBattleReckoning',{matchId});
  }
  submitBattleReckoning(matchId:string,testimony:import('../domain/battleReckoning').BattleTestimony){
    return this.call<import('../domain/battleReckoning').BattleReckoning>('submitBattleReckoning',{matchId,...testimony});
  }
  async eventRoundoff(eventId:string){
    const {recordings,...answer}=await this.call<{eventId:string;roundoff:import('../domain/league').EventRoundoff;recordings?:import('../domain/league').EventRoundoff['recordings']}>('getEventDetail',{eventId,section:'roundoff'});
    return recordings?{...answer,roundoff:{...answer.roundoff,recordings}}:answer;
  }
  match(matchId:string){return this.call<MatchDetail>('getMatchDetail',{matchId});}
  player(playerId:string){return this.call<PlayerProfile>('getPlayerProfile',{playerId});}
  async dispute(matchId:string,gameId:string,category:string,reason:string){await this.call('disputeCanonicalGameResult',{requestId:crypto.randomUUID(),matchId,gameId,category,reason});}
  onAuthChange(callback:()=>void){return onAuthStateChanged(this.auth,()=>callback());}
}

/** Emulator-only, source-revision-bound subjective Chronicle responses.
 * Never read as a social Claim, narrator fact, player grant or public judgment. */
export interface PrivateChronicleInvitation {
  slotId:string;battleId:string;respondentPlayerId:string;revision:number;
  state:'OFFERED'|'DEFERRED'|'DECLINED'|'SUBMITTED'|'WITHDRAWN';
  opportunityRevision:string;family:string;counterpartPlayerId:string;
  questionContext:string;choices:string[];sourceCurrent:boolean;
  /** Optional for older servers. Current service only establishes the selected
   * canonical Game; an incident account/time remain explicitly unavailable. */
  context?:{
    version:'AOF_CHRONICLE_INVITATION_CONTEXT_V1';status:'CURRENT_GAME_ONLY'|'PENDING';
    battleId:string;gameId:string;opportunityRevision:string;gameNumber:number|null;
    incidentAccount:null;recordingAtMs:null;missing:string[];
  };
  speaker:null|{authorPlayerId:string;choiceId:string;qualification:'PENDING';presentation:'ATTRIBUTED_SPEAKER_NOT_OBJECTIVE_NARRATOR'};
  effects:{relationshipDelta:null;officialWrites:false;negativeForSilence:false};
}
export interface PrivateChronicleInvitations {
  version:'AOF_CHRONICLE_INTERACTIONS_V1E';visibility:'OWNER_ONLY';ownerPlayerId:string;
  invitations:PrivateChronicleInvitation[];officialEffects:[];narratorAuthority:'FACTUAL_SOURCE_ONLY';testOnly:boolean;
}
export interface ChronicleInvitationAction {
  linkedSlotId?:string;battleId:string;requestId:string;expectedRevision:number;opportunityRevision:string;
  action:'SUBMIT'|'DEFER'|'DECLINE';
  choiceId?:string;confirmed?:true;privateNote?:string;
}
export function hostedPrivateChronicleEnabled(env:Record<string,string|boolean|undefined>={}):boolean{
  return env.VITE_AOF_CHRONICLE_PRIVATE_INTERACTIONS==='source-v1'&&
    env.VITE_FIREBASE_PROJECT_ID==='age-of-friends-staging-eu'&&
    env.VITE_FIREBASE_REGION==='europe-west1'&&env.VITE_USE_EMULATORS!=='true';
}
export function privateChronicleInteractionsEnabled(env:Record<string,string|boolean|undefined>={}) {
  return hostedPrivateChronicleEnabled(env)||
    env.VITE_AOF_CHRONICLE_INTERACTIONS_V1E==='emulator-only'&&
    env.VITE_USE_EMULATORS==='true'&&typeof env.VITE_FIREBASE_PROJECT_ID==='string'&&
    env.VITE_FIREBASE_PROJECT_ID.startsWith('demo-');
}

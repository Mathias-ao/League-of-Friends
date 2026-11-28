import type {GameConfiguration,MatchPlanningConfig} from '../../../functions/src/domain/types';
export interface EventEditorValues {title:string;description:string;startsAt:string;timezone:string;includeWarmup:boolean;
 competitionStyle:string;gameConfig:GameConfiguration;warmupGameConfig:GameConfiguration|null;planningConfig:MatchPlanningConfig;
 minParticipants:number|null;maxParticipants:number|null;waitingListEnabled:boolean;signupRosterVisibility:string;
 signupOpensAt?:string|null;signupDeadlineAt?:string|null;checkInOpensAt?:string|null;checkInClosesAt?:string|null;
 warmupOpensAt?:string|null;warmupClosesAt?:string|null;guestAcceptanceDeadlineAt?:string|null;goldRewardSnapshot?:{matchCompletion:number;matchWin:number};}
export interface EventManagementPreview {eventId:string;previewToken:string;current:EventEditorValues;proposed:EventEditorValues;
 timingReferenceAt:string|null;timingOverrides:Record<string,boolean>|null;changedFields:string[];affectedBattles:string[];preservedBattles:Array<{matchId:string;reasons:string[]}>;}
export interface WarmupAdjustmentPreview {previewToken:string;changed:boolean;added:string[];removed:string[];eligible:string[];protectedIds:string[];retainedIds:string[];cancelIds:string[];pairs:string[][];unpairedPlayerId:string|null;preserved:Array<{matchId:string;reasons:string[]}>;roster:Array<{playerId:string;steamName:string}>;}
export function defaultEventGame():GameConfiguration{return {maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};}
export function defaultEventPlanning():MatchPlanningConfig{return {pairingMode:'RANDOM',allowAsymmetricTeams:true,prioritizeLargestTeams:true,preferredTeamSize:4,philosophy:'BALANCED',balanceWeight:.5};}

import type {GameConfiguration,MatchPlanningConfig,MatchFormat} from '../../../functions/src/domain/types';
import {eventLocalInput,type EventTimingField} from '../../../functions/src/engines/eventTimetable';

export type EventWarmupMode='RIGID'|'SEMI_OPEN'|'SPECIAL';
export type EventWarmupFormat=Exclude<MatchFormat,'ASYMMETRIC_TEAM'>;
export interface EventWarmupOption {label:string;format?:EventWarmupFormat;gameConfig:GameConfiguration;}
export interface EventWarmupPolicy {pairingPolicy?:'AOF_EXCLUSIVE_ORDINARY_WARMUP_V1';mode:EventWarmupMode;gameConfig:GameConfiguration;format?:EventWarmupFormat;formats?:EventWarmupOption[];}
export interface EventWarmupChallengeInput {opponentPlayerId:string;formatIndex?:number;teammatePlayerIds?:string[];otherOpponentPlayerIds?:string[];}

export const warmupModeNames:Record<EventWarmupMode,string>={RIGID:'Fixed rules',SEMI_OPEN:'Choose a format together',SPECIAL:'Special scenario'};
export const warmupFormatSizes:Record<EventWarmupFormat,number>={ONE_V_ONE:2,TWO_V_TWO:4,THREE_V_THREE:6,FOUR_V_FOUR:8,FFA:2};
export const eventTimeLabels:Record<EventTimingField,string>={signupOpensAt:'Main signup opens',signupDeadlineAt:'Main signup closes',checkInOpensAt:'Main check-in opens',checkInClosesAt:'Main check-in closes',warmupOpensAt:'Warmups open',warmupClosesAt:'Warmup play ends',guestAcceptanceDeadlineAt:'Guest acceptance closes'};
export function displayEventTime(instant:string|number|null|undefined,zone:string){
  if(instant==null)return 'Automatic';
  const date=typeof instant==='number'?instant:Date.parse(instant);
  if(!Number.isFinite(date))return 'To be announced';
  try{return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(date);}
  catch{return eventLocalInput(date,'Europe/Copenhagen').replace('T',' ');}
}
export interface EventEditorValues {title:string;description:string;artworkUrl?:string|null;bannerUrl?:string|null;tileIcon?:string|null;teaser?:string;motto?:string|null;startsAt:string;timezone:string;includeWarmup:boolean;
 competitionStyle:string;gameConfig:GameConfiguration;warmupGameConfig:GameConfiguration|null;planningConfig:MatchPlanningConfig;
 warmupPolicy?:EventWarmupPolicy|null;
 minParticipants:number|null;maxParticipants:number|null;waitingListEnabled:boolean;signupRosterVisibility:string;
 signupOpensAt?:string|null;signupDeadlineAt?:string|null;checkInOpensAt?:string|null;checkInClosesAt?:string|null;
 warmupOpensAt?:string|null;warmupClosesAt?:string|null;guestAcceptanceDeadlineAt?:string|null;goldRewardSnapshot?:{matchCompletion:number;matchWin:number};}
export interface EventManagementPreview {eventId:string;previewToken:string;current:EventEditorValues;proposed:EventEditorValues;
 timingReferenceAt:string|null;timingOverrides:Record<string,boolean>|null;changedFields:string[];affectedBattles:string[];preservedBattles:Array<{matchId:string;reasons:string[]}>;}
export interface WarmupAdjustmentPreview {previewToken:string;changed:boolean;added:string[];removed:string[];eligible:string[];protectedIds:string[];retainedIds:string[];cancelIds:string[];pairs:string[][];unpairedPlayerId:string|null;preserved:Array<{matchId:string;reasons:string[]}>;roster:Array<{playerId:string;steamName:string}>;}
export function defaultEventGame():GameConfiguration{return {maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};}
export function defaultEventPlanning():MatchPlanningConfig{return {pairingMode:'RANDOM',allowAsymmetricTeams:true,prioritizeLargestTeams:true,preferredTeamSize:4,philosophy:'BALANCED',balanceWeight:.5};}

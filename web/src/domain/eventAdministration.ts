import type {GameConfiguration,MatchPlanningConfig,MatchFormat} from '../../../functions/src/domain/types';
import {EVENT_TIMING_FIELDS,eventLocalInput,resolveEventTimetable,type EventTimingField} from '../../../functions/src/engines/eventTimetable';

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
export const teaserNames:Record<string,string>={HIDDEN:'A question mark',ICON:'The icon',TITLE:'The icon and the title'};
export const planningText=(settings:MatchPlanningConfig)=>[settings.pairingMode==='RANDOM'?'Random draw':'Balance by League Elo',settings.prioritizeLargestTeams?'Largest teams':`Preferred side of ${settings.preferredTeamSize??2}`,settings.allowAsymmetricTeams?'Uneven teams allowed':'Even teams only'].join(' · ');
export function placesText(min:number|null,max:number|null){
  const players=(count:number)=>`${count} ${count===1?'player':'players'}`;
  return min!=null&&min===max?'Exactly '+players(max!):min!=null&&max!=null?`${min} to ${players(max)}`:max!=null?`Up to ${players(max)}`:min!=null?`At least ${players(min)}, no limit`:'No limit';
}
/** Whether Warmups outlast the kickoff, from the two real moments. */
export function warmupEndText(startsAt:string|number,closesAt:string|number|null|undefined){
  const at=(value:string|number|null|undefined)=>typeof value==='number'?value:Date.parse(value??''),minutes=Math.round((at(closesAt)-at(startsAt))/60000);
  if(!Number.isFinite(minutes)||minutes<0)return null;
  if(!minutes)return 'Ends at kickoff';
  const hours=Math.floor(minutes/60),rest=minutes%60;
  return 'Open until '+[hours&&`${hours} ${hours===1?'hour':'hours'}`,rest&&`${rest} ${rest===1?'minute':'minutes'}`].filter(Boolean).join(' and ')+' after kickoff';
}
/** Publishes one exact draft. After a lost answer, or when another hand was quicker, the Event itself says whether it is published. */
export async function publishOnce(repository:Pick<import('./league').LeagueRepository,'publishEvent'|'event'>,eventId:string){
  try{await repository.publishEvent!(eventId);}
  catch(error){
    const status=(await repository.event(eventId).catch(()=>null))?.event.status;
    if(!['PUBLISHED','ACTIVE'].includes(status??''))throw error;
  }
}
/** The rules, places and Gold of an Event for a new one. Its story, its times and everything that happened in it stay behind. */
export function copiedRules(values:EventEditorValues):EventEditorValues{
  const {timezone,includeWarmup,competitionStyle,gameConfig,warmupGameConfig,planningConfig,warmupPolicy,minParticipants,maxParticipants,waitingListEnabled,signupRosterVisibility,goldRewardSnapshot}=structuredClone(values);
  return {title:'',description:'',startsAt:'',timezone,includeWarmup,competitionStyle,gameConfig,warmupGameConfig,planningConfig,warmupPolicy,minParticipants,maxParticipants,waitingListEnabled,signupRosterVisibility,goldRewardSnapshot};
}
export function defaultEventGame():GameConfiguration{return {maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};}
export function defaultEventPlanning():MatchPlanningConfig{return {pairingMode:'RANDOM',allowAsymmetricTeams:true,prioritizeLargestTeams:true,preferredTeamSize:4,philosophy:'BALANCED',balanceWeight:.5};}

// changedFields describes edits. The preview also carries effective dates for automatic fields.
export function scheduleImpact(review:EventManagementPreview,changes:EventEditorValues,now:number){
  const before=review.current,after={...review.proposed},fields=new Set(review.changedFields);
  // For a legacy guest invitation the automatic deadline is nested in the saved policy.
  // Resolve only that missing display value using the editor's shared timetable and pinned reference.
  if(after.includeWarmup&&!changes.warmupPolicy?.mode&&after.warmupGameConfig&&after.guestAcceptanceDeadlineAt==null&&
    review.timingReferenceAt&&['startsAt','timezone','includeWarmup',...EVENT_TIMING_FIELDS].some(key=>fields.has(key))){
    const deadline=resolveEventTimetable({...after,timezone:after.timezone??undefined},Date.parse(review.timingReferenceAt)).guestAcceptanceDeadlineAt;
    if(deadline!=null)after.guestAcceptanceDeadlineAt=new Date(deadline).toISOString();
  }
  for(const key of EVENT_TIMING_FIELDS){
    const was=before[key],next=after[key];
    if((was||next)&&(was==null||next==null||Date.parse(was)!==Date.parse(next)||before.timezone!==after.timezone))fields.add(key);
  }
  const windows=[['Registration','signupOpensAt','signupDeadlineAt'],['Main check-in','checkInOpensAt','checkInClosesAt'],['Warmup','warmupOpensAt','warmupClosesAt']] as const;
  const immediate=windows.filter(([,start,end])=>{
    const open=(v:EventEditorValues)=>Date.parse(v[start]??'')<=now&&now<Date.parse(v[end]??'');
    return (fields.has(start)||fields.has(end))&&!open(before)&&open(after);
  }).map(([name])=>name);
  return {after,fields:[...fields],immediate};
}

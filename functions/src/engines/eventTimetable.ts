import {endOfEventDay,eventTimezone} from './eventCalendar.js';
import {EVENT_TIMING_DEFAULTS as DEFAULTS} from './eventTimingDefaults.js';
import type {WarmupMode} from './eventWarmupChallenge.js';

/** Shared announcement timetable only. It never establishes actual play time. */
export const EVENT_TIMETABLE_VERSION='AOF_EVENT_TIMETABLE_V2';
export const EVENT_TIMING_FIELDS=['signupOpensAt','signupDeadlineAt','checkInOpensAt','checkInClosesAt',
  'warmupOpensAt','warmupClosesAt','guestAcceptanceDeadlineAt'] as const;
export type EventTimingField=typeof EVENT_TIMING_FIELDS[number];
export type EventTimingInput={startsAt:string;timezone?:string;includeWarmup?:boolean;warmupMode?:WarmupMode}&Partial<Record<EventTimingField,string|null>>;
const minute=60_000;
const localParts=(at:number,zone:string)=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
  .formatToParts(at).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
const stamp=(p:Record<string,number>)=>Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
export function eventLocalInput(at:number,zone:string):string{
  const p=localParts(at,eventTimezone(zone)),pad=(n:number)=>String(n).padStart(2,'0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}
/** Resolve in the declared Event zone, not the browser/server zone. Fold times
 * choose the earlier explicit instant; the UI shows its UTC offset for review.
 * A nonexistent spring-gap time is rejected instead of silently shifted. */
export function eventLocalInstant(value:string,zone:string):number{
  eventTimezone(zone);
  const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if(!match)throw Error('Choose a valid local date and time.');
  const [year,month,day,hour,minute,second]=match.slice(1).map(Number),target=Date.UTC(year,month-1,day,hour,minute,second||0);
  const d=new Date(target);
  if(d.getUTCFullYear()!==year||d.getUTCMonth()!==month-1||d.getUTCDate()!==day||hour>23||minute>59||(second||0)>59)
    throw Error('Choose a valid local date and time.');
  const offsets=new Set([-86400000,0,86400000].map(delta=>stamp(localParts(target+delta,zone))-(target+delta)));
  const matches=[...offsets].map(offset=>target-offset).filter(at=>stamp(localParts(at,zone))===target);
  if(!matches.length)throw Error('That local time does not exist because the clocks change. Choose another time.');
  return Math.min(...matches);
}
export function shiftEventDays(at:number,days:number,zone:string):number{
  const p=localParts(at,zone),d=new Date(Date.UTC(p.year,p.month-1,p.day+days,p.hour,p.minute,p.second));
  return eventLocalInstant(d.toISOString().slice(0,19),zone)+(at%1000);
}
export function explicitEventInstant(value:unknown,field:string):number{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!Number.isFinite(Date.parse(value)))
    throw Error(`${field} must be an explicit ISO date/time with a UTC offset.`);
  const [year,month,day]=value.slice(0,10).split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day||Number(value.slice(11,13))>23)
    throw Error(`${field} must name a real calendar date and time.`);
  return Date.parse(value);
}
export function resolveEventTimetable(input:EventTimingInput,referenceMs=Date.now()){
  const timezone=eventTimezone(input.timezone),startsAt=explicitEventInstant(input.startsAt,'Main Event kickoff');
  if(!Number.isFinite(referenceMs))throw Error('Invalid timetable reference.');
  const includeWarmup=input.includeWarmup!==false;
  const overrides=Object.fromEntries(EVENT_TIMING_FIELDS.map(key=>[key,typeof input[key]==='string'&&!!input[key]?.trim()])) as Record<EventTimingField,boolean>;
  const supplied=(key:EventTimingField,fallback:number)=>overrides[key]?explicitEventInstant(input[key],key):fallback;
  const suggestedClose=Math.min(startsAt-1,Math.max(shiftEventDays(startsAt,-DEFAULTS.registrationClosesDaysBeforeKickoff,timezone),
    referenceMs+DEFAULTS.minimumRegistrationMinutes*minute));
  const playerWarmups=!!input.warmupMode;
  const warmupOpensAt=includeWarmup?supplied('warmupOpensAt',Math.max(shiftEventDays(startsAt,-DEFAULTS.warmupOpensDaysBeforeKickoff,timezone),playerWarmups?referenceMs:suggestedClose)):null;
  const signupDeadlineAt=supplied('signupDeadlineAt',playerWarmups?startsAt:Math.min(suggestedClose,warmupOpensAt??startsAt-1));
  const signupOpensAt=supplied('signupOpensAt',Math.min(referenceMs,signupDeadlineAt-1));
  const checkInOpensAt=supplied('checkInOpensAt',startsAt-DEFAULTS.checkInOpensMinutesBeforeKickoff*minute),checkInClosesAt=supplied('checkInClosesAt',startsAt);
  const warmupClosesAt=includeWarmup?supplied('warmupClosesAt',endOfEventDay(startsAt,timezone)):null;
  const guestAcceptanceDeadlineAt=includeWarmup&&!playerWarmups?supplied('guestAcceptanceDeadlineAt',Math.max(warmupOpensAt!+1,warmupClosesAt!-DEFAULTS.guestAcceptanceClosesMinutesBeforeWarmupEnds*minute)):null;
  if(playerWarmups)overrides.guestAcceptanceDeadlineAt=false;
  if(signupOpensAt>=signupDeadlineAt||signupDeadlineAt>startsAt)throw Error('Registration must open before it closes, no later than kickoff.');
  if(checkInOpensAt>=checkInClosesAt||checkInClosesAt>startsAt)throw Error('Main check-in must open before it closes, no later than kickoff.');
  if(includeWarmup&&playerWarmups){
    if(warmupClosesAt!<=warmupOpensAt!)throw Error('Warmup must close after it opens.');
  }else if(includeWarmup){
    if(warmupOpensAt!>=startsAt||warmupClosesAt!<=warmupOpensAt!)throw Error('Warmup must open before kickoff and close after opening.');
    if(signupDeadlineAt>warmupOpensAt!)throw Error('Normal registration must close no later than warmup opening.');
    if(guestAcceptanceDeadlineAt!<=warmupOpensAt!||guestAcceptanceDeadlineAt!>=warmupClosesAt!)throw Error('Guest acceptance must close within the resolved warmup window.');
  }else for(const key of ['warmupOpensAt','warmupClosesAt','guestAcceptanceDeadlineAt'] as const)overrides[key]=false;
  return {version:EVENT_TIMETABLE_VERSION,timezone,startsAt,includeWarmup,signupOpensAt,signupDeadlineAt,
    checkInOpensAt,checkInClosesAt,warmupOpensAt,warmupClosesAt,guestAcceptanceDeadlineAt,timingOverrides:overrides};
}

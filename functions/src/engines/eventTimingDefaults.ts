import file from '../../config/event-timing.json' with {type:'json'};

/** Suggested times for a new Event. Shared with the website, so it must not need server code. */
const fields=['warmupOpensDaysBeforeKickoff','registrationClosesDaysBeforeKickoff','minimumRegistrationMinutes',
  'checkInOpensMinutesBeforeKickoff','guestAcceptanceClosesMinutesBeforeWarmupEnds'] as const;
export type EventTimingDefaults=Readonly<{version:string}&Record<typeof fields[number],number>>;

export function prepareEventTimingDefaults(input:unknown):EventTimingDefaults{
  if(typeof input!=='object'||input===null||Array.isArray(input))throw Error('Event timing must be an object.');
  const {$comment,version,...raw}=input as Record<string,unknown>;
  if($comment!==undefined&&typeof $comment!=='string')throw Error('Event timing comment must be text.');
  if(typeof version!=='string'||!/^[A-Z0-9_]{1,80}$/.test(version))throw Error('Event timing requires a version.');
  if(Object.keys(raw).length!==fields.length||fields.some(field=>!Object.hasOwn(raw,field)))
    throw Error('Event timing contains missing or unsupported fields.');
  const values=Object.fromEntries(fields.map(field=>{
    const value=raw[field];
    if(typeof value!=='number'||!Number.isSafeInteger(value)||value<1)throw Error(field+' must be a positive whole number.');
    return [field,value];
  })) as Record<typeof fields[number],number>;
  return Object.freeze({version,...values});
}
export const EVENT_TIMING_DEFAULTS=prepareEventTimingDefaults(file);

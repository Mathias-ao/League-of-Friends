/** The Formal Duel contract (design 12 §§5, 6.1, 11, 12). Pure rules; no server imports. */
export const FORMAL_DUEL_VERSION='AOF_FORMAL_DUEL_V1' as const;
export const FORMAL_DUEL_FEE=60;
export const FORMAL_DUEL_MINIMUM_STAGE=3;
export const RESPONSE_WINDOW_MS=7*24*3600_000;
export const MAX_PROPOSED_TIMES=5;
export const MAX_PENDING_OUTGOING=3;
export const MAX_ACTIVE_PER_RETAINER=2;

/** INVITED awaits the opponent, COUNTERED awaits the issuer. Only ARRANGED and IN_PLAY are activated. */
export type DuelStatus='INVITED'|'COUNTERED'|'ARRANGED'|'IN_PLAY'|'RESOLVED'|
  'DECLINED'|'WITHDRAWN'|'EXPIRED'|'CANCELLED'|'INVALIDATED';
export type Reservation='HELD'|'SPENT'|'RELEASED'|'REVERSED';
export const OPEN_DUEL_STATES:readonly DuelStatus[]=['INVITED','COUNTERED','ARRANGED','IN_PLAY'];
export interface DuelTerms {map:string;civilizations:string;victory:'CONQUEST'|'STANDARD'}

const text=(value:unknown,max:number)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;

export function duelTerms(value:any):DuelTerms|null{
  return value&&typeof value==='object'&&Object.keys(value).sort().join()==='civilizations,map,victory'&&
    text(value.map,60)&&text(value.civilizations,120)&&(value.victory==='CONQUEST'||value.victory==='STANDARD')?
    {map:value.map.trim(),civilizations:value.civilizations.trim(),victory:value.victory}:null;
}

/** Up to five distinct future instants, in epoch milliseconds. */
export function proposedTimes(value:unknown,now:number):number[]|null{
  if(!Array.isArray(value)||!value.length||value.length>MAX_PROPOSED_TIMES||
    value.some(time=>!Number.isSafeInteger(time)||time<=now||time>now+366*24*3600_000)||
    new Set(value).size!==value.length)return null;
  return [...value as number[]].sort((a,b)=>a-b);
}

/** Design 12 §11.2 testing defaults: thirty days to play, one mutually agreed extension of up to thirty
 * more, then a week for a late recording before either Retainer may close an untouched Battle alone. */
export const COMPLETION_WINDOW_MS=30*24*3600_000;
export const EXTENSION_MS=30*24*3600_000;
export const LATE_UPLOAD_GRACE_MS=7*24*3600_000;
export const duelPairId=(a:string,b:string)=>[a,b].sort().join('__');
/** Gold already promised to open challenges is not available to anything else. */
export const availableGold=(player:{goldBalance?:unknown;goldReserved?:unknown})=>
  Number(player.goldBalance??0)-Number(player.goldReserved??0);

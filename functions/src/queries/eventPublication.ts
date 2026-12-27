import {Timestamp} from 'firebase-admin/firestore';
import {warmupWindow} from '../services/eventTiming.js';
const iso=(value:any)=>value instanceof Timestamp?value.toDate().toISOString():null;
/** Never told to the players: a draft, also after it is cancelled. Publishing has always written `publishedAt`. */
export const unannounced=(event:{status?:string;publishedAt?:unknown}|undefined)=>
 event?.status==='DRAFT'||event?.status==='CANCELLED'&&!event.publishedAt;
/** Shared announcement facts, never actual play/attendance/source evidence. */
export function eventPublication(event:any){
 const enabled=event.warmupEnabled!==false;
 const window=enabled&&event.startsAt instanceof Timestamp?warmupWindow(event.startsAt,event.warmupOpensAt,event.timezone,event.warmupClosesAt):null;
 return {...(typeof event.warmupEnabled==='boolean'?{warmupEnabled:event.warmupEnabled}:{}),
  timezone:event.timezone??'Europe/Copenhagen',signupOpensAt:iso(event.signupOpensAt),
  warmupOpensAt:window?iso(window.opensAt):null,warmupClosesAt:window?iso(window.closesAt):null,
  warmupMode:enabled?event.warmupPolicy?.mode??null:null,
  gameConfig:event.gameConfig??null,warmupGameConfig:enabled?event.warmupPolicy?.gameConfig??null:null,
  materialChange:event.materialChange?{revision:event.materialChange.revision,fields:event.materialChange.fields,changedAt:iso(event.materialChange.changedAt)}:null};
}

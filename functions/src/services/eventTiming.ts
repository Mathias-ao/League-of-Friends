import '../engines/eventTimingApproval.js';
import {endOfEventDay} from '../engines/eventCalendar.js';
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';

const day=86400000;
/** Existing Events without an explicit warm-up date use the seven-day default. It stays fixed here, apart from
 * config/event-timing.json, so that changing the suggestion for new Events never moves a stored Event. */
export function warmupWindow(startsAt:Timestamp|null|undefined,warmupOpensAt?:Timestamp|null,timezone?:string,warmupClosesAt?:Timestamp|null){
 if(!(startsAt instanceof Timestamp))throw new HttpsError('failed-precondition','Set the main Event date before scheduling warm-ups.');
 const closesAt=warmupClosesAt??Timestamp.fromMillis(endOfEventDay(startsAt.toMillis(),timezone)),opensAt=warmupOpensAt??Timestamp.fromMillis(startsAt.toMillis()-7*day);
 if(closesAt.toMillis()<=opensAt.toMillis())throw new HttpsError('failed-precondition','Review the announced warmup window.');
 return {opensAt,closesAt};
}
/** The closing date is a play target, not a deadline for late recordings/results. */
export function assertMatchPlayOpened(match:{playOpensAt?:Timestamp|null}|undefined,now=Date.now()){
 if(match?.playOpensAt instanceof Timestamp&&now<match.playOpensAt.toMillis()){
  throw new HttpsError('failed-precondition',`This Battle opens on ${match.playOpensAt.toDate().toISOString()}.`);
 }
}

interface ScheduledMatch {
 playOpensAt?:Timestamp|null;playClosesAt?:Timestamp|null;
 scoringSnapshot?:{rules?:Record<string,unknown>};
}
/** Derive dates for already-created warm-ups without changing their result or status. */
export function matchPlayWindow(match:ScheduledMatch,event?:{startsAt?:Timestamp|null;warmupOpensAt?:Timestamp|null;warmupClosesAt?:Timestamp|null;timezone?:string}){
 if(match.playOpensAt instanceof Timestamp)return {opensAt:match.playOpensAt,closesAt:match.playClosesAt??null};
 if(match.scoringSnapshot?.rules?.act==='WARMUP')return warmupWindow(event?.startsAt,event?.warmupOpensAt,event?.timezone,event?.warmupClosesAt);
 return {opensAt:null,closesAt:null};
}

/** The Imperial Verdict stays sealed until the Event starts or is completed (02). */
export const verdictSealed=(event:{status?:string;startsAt?:Timestamp|null},now=Date.now())=>
 event.status!=='COMPLETED'&&!(event.startsAt instanceof Timestamp&&event.startsAt.toMillis()<=now);

/** Recover the old creation default (opening at kickoff with no closing date). Fixed, for the same reason. */
export function checkInWindow(event:{startsAt?:Timestamp|null;checkInOpensAt?:Timestamp|null;checkInClosesAt?:Timestamp|null}){
 const start=event.startsAt instanceof Timestamp?event.startsAt:null;
 let opensAt=event.checkInOpensAt instanceof Timestamp?event.checkInOpensAt:null;
 if(start&&opensAt?.toMillis()===start.toMillis()&&!event.checkInClosesAt){opensAt=Timestamp.fromMillis(start.toMillis()-30*60000);}
 return {opensAt,closesAt:event.checkInClosesAt??start};
}

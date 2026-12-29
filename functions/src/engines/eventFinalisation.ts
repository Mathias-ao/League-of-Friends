import {NOT_PLAYED} from '../domain/types.js';
import {PLAYER_WARMUP_MODEL} from './eventWarmupChallenge.js';

export interface EventBlocker {kind:string;matchId?:string;message:string;}
const isMain=(match:any)=>match.scoringSnapshot?.rules?.act==='MAIN';
/** Never played. A voided Battle was: only a recorded one can be voided, so it is neither open nor unplayed. */
const unplayed=(match:any)=>NOT_PLAYED.includes(match.status)&&match.status!=='VOID';
/** Checked in, or added late by the Emperor: whoever the draw would take. */
export const presentPlayers=(participants:readonly any[])=>participants.filter(row=>row.rsvp==='YES'&&row.signupState==='CONFIRMED'&&
  ['CHECKED_IN','LATE_ADDED'].includes(row.attendanceStatus)).length;
/** What still speaks against closing an Event whose main Battle nobody can play any more (02 §An Event without a main
 * Battle). `blockers`: those of the ordinary closing, which all stay except the missing plan. */
export function withoutMainBlockers(matches:readonly any[],participants:readonly any[],blockers:readonly EventBlocker[],checkInClosesAtMs:number|null,nowMs:number):EventBlocker[]{
  const own:EventBlocker[]=[];
  if(checkInClosesAtMs===null||checkInClosesAtMs>nowMs)own.push({kind:'CHECK_IN_OPEN',message:'Check-in has not closed yet.'});
  if(presentPlayers(participants)>=2)own.push({kind:'PLAYERS_PRESENT',message:'At least two players are present. Draw the main Battle.'});
  if(matches.some(match=>isMain(match)&&!unplayed(match)))own.push({kind:'MAIN_EXISTS',message:'The main Battle is open or was played.'});
  return [...own,...blockers.filter(blocker=>blocker.kind!=='MAIN_MISSING')];
}
/** A concluded Event whose main Battle did not take place: closed that way, or with every planned main Battle set aside. */
export const mainNotPlayed=(event:any,matches:readonly any[])=>{
  const mains=matches.filter(isMain);
  return event.status==='COMPLETED'&&mains.every(unplayed)&&(event.concludedWithoutMain===true||mains.length>0);
};

/** Administrative closure never establishes a winner or publishes statistics. */
export function eventFinalisationBlockers(event:any,matches:any[],games:any[],jobs:any[],challenges:any[],nowMs:number):EventBlocker[] {
  const blockers:EventBlocker[]=[];
  if(!['ACTIVE','PUBLISHED','COMPLETED'].includes(event.status))blockers.push({kind:'EVENT_STATE',message:'The Event is not open for completion.'});
  if(!event.startsAt||event.startsAt.toMillis()>nowMs)blockers.push({kind:'NOT_STARTED',message:'The main Event has not started.'});
  const playerWarmups=event.warmupPolicy?.modelVersion===PLAYER_WARMUP_MODEL;
  if(playerWarmups&&event.warmupClosesAt?.toMillis()>nowMs){
    const mains=matches.filter(m=>m.scoringSnapshot?.rules?.act==='MAIN'&&!NOT_PLAYED.includes(m.status));
    const settled=mains.length>0&&mains.every(m=>m.status==='COMPLETED'&&m.canonicalResult&&!m.activeResultDisputeId);
    blockers.push({kind:'WARMUP_OPEN',message:'Warmups are still open.'+(settled?' The Main Event result can be celebrated now.':'')});
  }
  if(event.warmupPolicy&&!playerWarmups&&!event.warmupSchedule)blockers.push({kind:'PAIRINGS',message:'Warm-up pairings have not been generated.'});
  if(['GUEST_PENDING','ADMIN_REVIEW'].includes(event.warmupSchedule?.status))blockers.push({kind:'WARMUP',message:'Resolve the unpaired warm-up player.'});
  if(challenges.some(c=>c.modelVersion!==PLAYER_WARMUP_MODEL&&c.status==='PENDING'))blockers.push({kind:'CHALLENGES',message:'Resolve outstanding guest invitations.'});
  if(!matches.some(m=>m.scoringSnapshot?.rules?.act==='MAIN'))blockers.push({kind:'MAIN_MISSING',message:'Create or explicitly resolve the main Event plan.'});
  for(const match of matches) {
    const id=match.matchId,terminal=['CANCELLED','VOID'].includes(match.status);
    if(terminal){if(!match.resolutionReason)blockers.push({kind:'REASON',matchId:id,message:'Record why this Battle was cancelled or voided.'});continue;}
    // A Warmup against the AI from before their removal keeps its record and asks for nothing more.
    if(match.opponentKind==='AI')continue;
    if(match.status!=='COMPLETED')blockers.push({kind:'MATCH',matchId:id,message:'This Battle is not resolved.'});
    if(match.activeResultDisputeId)blockers.push({kind:'DISPUTE',matchId:id,message:'Resolve the result dispute.'});
    const rows=games.filter(g=>g.matchId===id);
    if(!rows.length)blockers.push({kind:'GAMES',matchId:id,message:'This Battle has no Games.'});
    for(const game of rows)if(!['COMPLETED','CANCELLED','VOID','REMAKE','NO_CONTEST'].includes(game.status)||game.activeResultDisputeId)blockers.push({kind:'GAME',matchId:id,message:'A Game remains unresolved or disputed.'});
    if(rows.some(g=>g.status==='COMPLETED'&&g.recordingResultBinding&&!g.recordingEvidenceReady))blockers.push({kind:'RECORDING',matchId:id,message:'An accepted recording is unavailable or changed. Resolve it through the recording correction controls.'});
    if(match.status==='COMPLETED') {
      if(!match.canonicalResult)blockers.push({kind:'RESULT',matchId:id,message:'The official result is missing.'});
      const job=jobs.find(j=>j.matchId===id&&j.resultRevision===(match.canonicalResult?.revision??1));
      if(!job||job.status!=='COMPLETED'||job.pendingSteps?.length)blockers.push({kind:'PROCESSING',matchId:id,message:job?.lastError?'Result processing failed; retry it.':'Required result processing is not complete.'});
    }
  }
  return blockers;
}

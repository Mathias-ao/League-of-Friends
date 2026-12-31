import {readCurrentBattleWinners} from '../services/currentBattleWinners.js';
import {INT_B_LIMITS} from './getMyPersonalityHistory.js';
import {resultProcessingJobId} from '../commands/results/resultSupport.js';
import type {Firestore,Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {declarations} from '../services/evidenceReader.js';
import {bindingDigest as digest} from '../engines/nativeRecordingIntegration.js';
type Battle={id:string;players:string[];result:string};
export class CouncilUnavailable extends HttpsError {
 constructor(){super('failed-precondition','The Council has changed. Refresh before sealing.');}
}
const invalid=()=>new CouncilUnavailable();
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[-\w]{1,128}$/.test(id);
type Actor={playerId:string;authUid:string};
function check(ok:unknown):asserts ok {if(!ok)throw invalid();}

export async function roster(db:Firestore,tx:Transaction,actor:Actor,eventId:string){
 const [p,l,e]=await tx.getAll(db.doc('players/'+actor.playerId),db.doc('authLinks/'+actor.authUid),db.doc('events/'+eventId));
 if(p.data()?.membershipStatus!=='ACTIVE'||l.data()?.playerId!==actor.playerId)throw invalid();
 const event=e.data(),ids=event?.officialMatchIds;
 if(!event||!['ACTIVE','PUBLISHED','COMPLETED'].includes(event.status)||!event.seasonId||
    (event.status!=='COMPLETED'&&!(event.startsAt?.toMillis?.()<=Date.now()))||
    !Array.isArray(ids)||!ids.length||ids.length>INT_B_LIMITS.maxMatches||!ids.every(validId)||
    new Set(ids).size!==ids.length||(event.warmupMatchIds!=null&&!Array.isArray(event.warmupMatchIds)))throw invalid();
 const rows=await tx.getAll(...ids.map(id=>db.doc('matches/'+id)));
 const battles:Battle[]=[];
 for(const row of rows){
  const m=row.data();
  if(!m||m.eventId!==eventId||m.seasonId!==event.seasonId||event.warmupMatchIds?.includes(row.id)||
    m.scoringSnapshot?.rules?.act!=='MAIN'||m.replacementMatchId||!(await readCurrentBattleWinners(row,tx))?.length)throw invalid();
  if(m.opponentKind==='AI')continue;
  const players=m.participants.map((p:{playerId:string})=>p.playerId).sort();
  if(!players.every(validId))throw invalid();
  battles.push({id:row.id,players,result:digest(m.canonicalResult)});
 }
 if(!battles.some(b=>b.players.includes(actor.playerId)))throw invalid();
 return battles;
}

// Recheck the whole Event, including other Main Battles and both ends of each
// account link, before using a named declaration in either private reader.
export async function councilAudience(db:Firestore,tx:Transaction,eventId:string,owner:string,uid:string,project:string,battles:Battle[],now:()=>number){
 const [event,authority]=await tx.getAll(db.doc('events/'+eventId),db.doc(declarations.council.path('audience-'+eventId)));
 const e=event.data(),a=authority.data(),conclusion=e?.finalisedAt?.toMillis();
 // Existing approvals pin Event conclusion. A Main-settlement audience instead
 // pins the last original completion, so finalisation cannot restart a window.
 const early=a?.windowBasis==='MAIN_SETTLED';
 const end=early?a.endMs:conclusion;
 const audience=[...new Set(battles.flatMap(b=>b.players))].sort();
 check(a&&a.version==='COUNCIL_SPEECH_V2'&&a.status==='APPROVED'&&a.projectId===project&&a.eventId===eventId&&
  typeof a.decisionRef==='string'&&a.decisionRef.trim()&&!/pending|todo|placeholder/i.test(a.decisionRef)&&
  a.namedSpeech===true&&a.books===true&&e&&Number.isSafeInteger(end)&&
  (e.status==='COMPLETED'?Number.isSafeInteger(conclusion)&&end<=conclusion:
    early&&['PUBLISHED','ACTIVE'].includes(e.status)&&conclusion==null)&&
  a.endMs===end&&a.seasonId===e.seasonId&&a.roster===digest(battles.map(b=>[b.id,b.players]))&&
  audience.length<=64&&audience.includes(owner)&&a.links?.[owner]===uid);
 if(early){
  // roster() has already checked every canonical winner in this transaction.
  // Check all official Main jobs, including those outside the caller's Battle.
  const mains=await tx.getAll(...(e.officialMatchIds as string[]).map((id:string)=>db.doc('matches/'+id)));
  let latest=0;
  for(const main of mains){
   const m=main.data(),revision=m?.canonicalResult?.revision;
   const at=(m?.firstCompletedAt??m?.completedAt)?.toMillis();
   check(Number.isSafeInteger(at)&&at>0&&Number.isSafeInteger(revision)&&revision>0&&
    m&&m.scoringResultRevision===revision&&m.scoringState==='COMPLETE');
   const games=await tx.get(main.ref.collection('games'));
   check(games.docs.every(g=>!g.data().activeResultDisputeId&&
    ['COMPLETED','CANCELLED','VOID','REMAKE','NO_CONTEST'].includes(g.data().status)));
   let job=await tx.get(db.doc('processingJobs/'+resultProcessingJobId(main.id,revision)));
   if(!job.exists&&revision===1)job=await tx.get(db.doc('processingJobs/'+main.id));
   const result=job.data();
   check(result?.matchId===main.id&&result.resultRevision===revision&&result.status==='COMPLETED'&&!result.pendingSteps?.length);
   latest=Math.max(latest,at);
  }
  check(latest===end);
 }
 // Pin both ends of each authorized link. A role alone cannot read proceedings.
 const links=audience.map(id=>a.links[id]);
 check(links.every(u=>typeof u==='string'&&u&&!u.includes('/'))&&new Set(links).size===links.length);
 const people=await tx.getAll(...audience.map(id=>db.doc('players/'+id)),...links.map(u=>db.doc('authLinks/'+u)));
 check(audience.every((id,i)=>people[i].data()?.membershipStatus==='ACTIVE'&&people[i+audience.length].data()?.playerId===id));
 const time=now(),until=a.expiresAt?.toMillis?.(),start=a.startsAt?.toMillis?.();
 check(Number.isSafeInteger(start)&&Number.isSafeInteger(until)&&start<=time&&end<=time&&time<until);
 return {a,e,conclusion,end,audience,time,until};
}

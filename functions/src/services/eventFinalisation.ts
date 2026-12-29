import {declarations,readEvidence} from './evidenceReader.js';
import {Timestamp,type Transaction,type DocumentReference} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {eventFinalisationBlockers,mainNotPlayed,presentPlayers,withoutMainBlockers} from '../engines/eventFinalisation.js';
import {selectBestWarmups,BEST_WARMUP_POLICY,warmupCandidate,desiredChallengeGold,CHALLENGE_GOLD_COMPONENT} from './bestWarmup.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {checkInWindow} from './eventTiming.js';
import {resultProcessingJobId} from '../commands/results/resultSupport.js';
export async function readEventFinalisation(ref:DocumentReference,event:any,tx?:Transaction) {
  const read=(r:any):Promise<any>=>tx?tx.get(r):r.get();
  const [matches,challenges,signups]=await Promise.all([read(db.collection('matches').where('eventId','==',ref.id)),read(declarations.roundTable.collection(ref)),
    read(ref.collection('participants'))]);
  await Promise.all(challenges.docs.map((d:any)=>declarations.roundTable.verified(d,tx)));
  const jobs=await Promise.all(matches.docs.filter((match:any)=>match.data().canonicalResult&&match.data().status==='COMPLETED')
    .map(async (match:any)=>{
      const revision=match.data().canonicalResult.revision??1;
      const current=await read(db.collection('processingJobs').doc(resultProcessingJobId(match.id,revision)));
      return !current.exists&&revision===1?read(db.collection('processingJobs').doc(match.id)):current;
    }));
  const games=[],warmupCandidates=[];
  for(const match of matches.docs)for(const game of (await read(match.ref.collection('games'))).docs){
    const source=game.data().activeReplayStatisticsId?(await readEvidence(game.ref,game.data().activeReplayStatisticsId,read)).row:null;
    games.push({matchId:match.id,...game.data(),activeSourceState:source?.state??null,recordingEvidenceReady:source?.state==='READY'&&source.sourceHash===game.data().recordingResultBinding?.sourceHash&&source.matchId===match.id&&source.gameId===game.id&&currentOfficialGameOutcome(game.data(),match.data()).qualification==='OFFICIAL'});
    const candidate=warmupCandidate(match.id,game.id,match.data(),game.data(),source);
    if(candidate)warmupCandidates.push(candidate);
  }
  const blockers=eventFinalisationBlockers(event,matches.docs.map((m:any)=>({matchId:m.id,...m.data()})),games,jobs.filter(j=>j.exists).map(j=>j.data()),challenges.docs.map((c:any)=>c.data()),Date.now());
  if(event.warmupPolicy?.scoringPolicy===BEST_WARMUP_POLICY) {
    const selected=await read(ref.collection('warmupSelections')),expected=selectBestWarmups(warmupCandidates);
    const actual=new Map(selected.docs.filter((d:any)=>d.data().selected).map((d:any)=>[d.id,d.data().selected]));
    if(JSON.stringify([...expected].sort())!==JSON.stringify([...actual].sort()))blockers.push({kind:'WARMUP_POINTS',message:'Best warm-up results are still being reconciled. Retry pending result processing.'});
    const challengeMatches=matches.docs.filter((match:any)=>match.data().warmupChallenge);
    if(challengeMatches.length){
      const gold=await read(db.collection('goldLedger').where('eventId','==',ref.id).where('component','==',CHALLENGE_GOLD_COMPONENT));
      const candidatesById=new Map(warmupCandidates.map(candidate=>[candidate.matchId,candidate]));
      for(const match of challengeMatches){
        const data=match.data(),playerId=data.warmupChallenge.chooserPlayerId;
        const amount=gold.docs.filter((entry:any)=>entry.data().matchId===match.id&&entry.data().playerId===playerId)
          .reduce((sum:number,entry:any)=>sum+Number(entry.data().amount??0),0);
        if(amount!==desiredChallengeGold(data,candidatesById.get(match.id)??null))
          blockers.push({kind:'WARMUP_GOLD',matchId:match.id,message:'Warmup Gold is still being reconciled.'});
      }
    }
  }
  const rows=matches.docs.map((match:any)=>match.data()),participants=signups.docs.map((row:any)=>row.data());
  const against=withoutMainBlockers(rows,participants,blockers,checkInWindow(event).closesAt?.toMillis()??null,Date.now());
  return {canFinalise:!blockers.length,blockers,
    /** The separate way for an Event nobody can play a main Battle in. After closing, the Emperor's reason. */
    withoutMain:event.status==='COMPLETED'?mainNotPlayed(event,rows)?{closed:true as const,reason:(event.resolutionReason??null) as string|null}:null:
      {closed:false as const,allowed:!against.length,blockers:against,present:presentPlayers(participants)},notices:matches.docs.filter((m:any)=>m.data().scoringState==='PLACEMENTS_PENDING').map((m:any)=>({matchId:m.id,message:'FFA placement evidence is pending. Closure awards no unverified placement points; later qualified evidence can still reconcile them.'})),finalisedAt:event.finalisedAt?.toDate().toISOString()??null,revision:event.finalisationRevision??0};
}


// Shared by the administrative and scheduler paths after the same authority
// checks. A scheduler close has no administrator identity.
export async function writeEventConclusion(tx:Transaction,ref:DocumentReference,event:FirebaseFirestore.DocumentData,playerId:string|null,withoutMainReason?:string){
  const eventId=ref.id,revision=event.finalisationRevision??0;
  const [battleRows,league]=await Promise.all([
    tx.get(db.collection('matches').where('eventId','==',eventId)),tx.get(db.collection('leagueState').doc('singleton')),
  ]);
  const now=Timestamp.now();
  tx.update(ref,{status:'COMPLETED',featured:false,completedAt:now,finalisedAt:now,finalisedBy:playerId,...(playerId===null?{finalisationMode:'AUTOMATIC'}:{}),
    ...(withoutMainReason===undefined?{}:{concludedWithoutMain:true,resolutionReason:withoutMainReason}),finalisationRevision:revision+1,updatedAt:now});
  if(league.data()?.featuredEventId===eventId)tx.update(league.ref,{featuredEventId:null,updatedAt:now});
  tx.set(db.collection('activity').doc('EVENT_COMPLETED_'+eventId),{
    schemaVersion:'EVENT_ACTIVITY_V1',type:'EVENT_COMPLETED',eventId,seasonId:event.seasonId??null,
    playerIds:[...new Set(battleRows.docs.flatMap(row=>(row.data().participants??[]).map((player:{playerId:string})=>player.playerId)))],
    matchIds:battleRows.docs.map(row=>row.id),occurredAt:now,createdAt:now,updatedAt:now,
  });
}


export async function concludeReadyEvent(eventId:string){
  const seasonId=process.env.AOF_EVENT_AUTOMATIC_VERDICT_SEASON;
  if(!seasonId)return false;
  return db.runTransaction(async tx=>{
    const ref=db.collection('events').doc(eventId),event=(await tx.get(ref)).data();
    if(!event||event.seasonId!==seasonId||event.manualFinalisation!==true||
      !['PUBLISHED','ACTIVE'].includes(event.status))return false;
    if(event.warmupEnabled!==false&&!(event.warmupClosesAt instanceof Timestamp))return false;
    if(event.warmupClosesAt?.toMillis()>Date.now())return false;
    const readiness=await readEventFinalisation(ref,event,tx);
    if(!readiness.canFinalise)return false;
    await writeEventConclusion(tx,ref,event,null);
    return true;
  });
}

import {type Transaction,type DocumentReference} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {eventFinalisationBlockers} from '../engines/eventFinalisation.js';
import {selectBestWarmups,BEST_WARMUP_POLICY,warmupCandidate,desiredChallengeGold,CHALLENGE_GOLD_COMPONENT} from './bestWarmup.js';
import {currentOfficialGameOutcome} from '../engines/recordingMatchFacts.js';
import {resultProcessingJobId} from '../commands/results/resultSupport.js';
export async function readEventFinalisation(ref:DocumentReference,event:any,tx?:Transaction) {
  const read=(r:any):Promise<any>=>tx?tx.get(r):r.get();
  const [matches,challenges]=await Promise.all([read(db.collection('matches').where('eventId','==',ref.id)),read(ref.collection('warmupChallenges'))]);
  const jobs=await Promise.all(matches.docs.filter((match:any)=>match.data().canonicalResult&&match.data().status==='COMPLETED')
    .map(async (match:any)=>{
      const revision=match.data().canonicalResult.revision??1;
      const current=await read(db.collection('processingJobs').doc(resultProcessingJobId(match.id,revision)));
      return !current.exists&&revision===1?read(db.collection('processingJobs').doc(match.id)):current;
    }));
  const games=[],warmupCandidates=[];
  for(const match of matches.docs)for(const game of (await read(match.ref.collection('games'))).docs){
    const source=game.data().activeReplayStatisticsId?(await read(game.ref.collection('replaySources').doc(game.data().activeReplayStatisticsId))).data():null;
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
  return {canFinalise:!blockers.length,blockers,notices:matches.docs.filter((m:any)=>m.data().scoringState==='PLACEMENTS_PENDING').map((m:any)=>({matchId:m.id,message:'FFA placement evidence is pending. Closure awards no unverified placement points; later qualified evidence can still reconcile them.'})),finalisedAt:event.finalisedAt?.toDate().toISOString()??null,revision:event.finalisationRevision??0};
}

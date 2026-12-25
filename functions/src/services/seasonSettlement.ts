/** Everything the triggers would settle for a Season, once and in order. Closing runs it so that nothing is still
 * owed, reopening so that whatever arrived behind the lock counts. Each step finds its work already done on a repeat. */
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {isSeasonPointsVersion} from '../engines/seasonPointsBalance.js';
import {processMatchRewards} from '../commands/processing/processMatchRewards.js';
import {reconcileFFAPlacementEvidence} from '../triggers/ffaPlacements.js';
import {reconcileBestWarmups} from './bestWarmup.js';
import {reconcileOperationalEventGold} from './operationalEventGold.js';
import {reconcileOperationalStreakGold} from './operationalStreakGold.js';
import {advanceFinalReckoning} from './reckoningAuthority.js';
import {resolveRecordingResult} from './recordingResult.js';
import {releaseSeasonRecording} from './recordingIngress.js';
import {SYSTEM_RESULT_PROCESSING_ACTOR} from './resultProcessingActor.js';
import {refreshCompetitiveRecords} from './competitiveRecordsProjection.js';
import {seasonClosed} from './seasonLock.js';

export async function settleSeason(seasonId:string):Promise<void>{
  const [matches,events]=await Promise.all(['matches','events'].map(name=>db.collection(name).where('seasonId','==',seasonId).get()));
  for(const row of matches.docs){
    if(row.data().opponentKind==='AI')continue;
    for(const game of (await row.ref.collection('games').get()).docs){
      if(!game.data().activeReplayStatisticsId)continue;
      if(!game.data().canonicalResult&&!['COMPLETED','CANCELLED','VOID','PROPOSED','DISPUTED'].includes(row.data().status))
        await resolveRecordingResult(row.id,game.id);
      await reconcileFFAPlacementEvidence(row.id,game.id);
    }
    const match=(await row.ref.get()).data();
    if(match?.status==='COMPLETED'&&match.canonicalResult&&!match.activeResultDisputeId&&
      isSeasonPointsVersion(match.scoringSnapshot?.rules?.modelVersion))
      await processMatchRewards({matchId:row.id,requestId:'SEASON_'+seasonId},SYSTEM_RESULT_PROCESSING_ACTOR,false);
    if(match?.eventId)await advanceFinalReckoning(row.id);
  }
  for(const event of events.docs){
    await reconcileBestWarmups(event.id);
    await reconcileOperationalEventGold(event.id);
  }
  await reconcileOperationalStreakGold();
  await refreshCompetitiveRecords(true);
}

/** Run by the schedule until it succeeds. A failure in one Season never holds up another. */
export async function catchUpReopenedSeasons():Promise<string[]>{
  const failed:string[]=[];
  for(const season of (await db.collection(collections.seasons).where('catchUp','==','PENDING').get()).docs){
    try{
      await settleSeason(season.id);
      for(const match of (await db.collection('matches').where('seasonId','==',season.id).get()).docs)
        await releaseSeasonRecording(db,match.id);
      await db.runTransaction(async tx=>{
        const current=(await tx.get(season.ref)).data();
        if(current?.catchUp==='PENDING'&&!seasonClosed(current)&&current.reopenedAt?.isEqual(season.data().reopenedAt))
          tx.update(season.ref,{catchUp:null,updatedAt:Timestamp.now()});
      });
    }catch(error){failed.push(season.id);console.error('A reopened Season is still catching up',season.id,error);}
  }
  return failed;
}

/** The Unbroken (design 14 §8.1): at least four officially decided non-FFA Game victories in the current
 * Season and no non-FFA defeat. Game-based, so a series counts each decided Game, and independent of the
 * Battle-based winning streak. Derived on every read; owner only; default off. */
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import {currentBoundGameOutcome} from '../engines/recordingMatchFacts.js';
import {standaloneBattle} from '../integration/battleOccurrence.js';

export const UNBROKEN_ID='AR2_EPITHET_UNBROKEN';
export const UNBROKEN_WINS=4;

export async function readMyUnbroken(database:any,playerId:string,env:NodeJS.ProcessEnv){
  if(env.AOF_UNBROKEN_V1!=='v1')throw new HttpsError('failed-precondition','The Unbroken is not available yet.');
  const seasonId=(await database.collection('leagueState').doc(leagueStateDocumentId).get()).data()?.activeSeasonId;
  if(typeof seasonId!=='string')throw new HttpsError('failed-precondition','There is no active Season.');
  const matches=(await database.collection('matches').where('seasonId','==',seasonId).get()).docs;
  let wins=0,defeats=0,pending=0;
  for(const row of matches){
    const match=row.data();
    if(match.format==='FFA'||match.opponentKind==='AI'||match.replacementMatchId||match.warmupChallenge?.mode==='SPECIAL'||
      typeof match.eventId!=='string'&&!standaloneBattle(match)||['PROPOSED','CANCELLED','VOID','SUPERSEDED'].includes(match.status)||
      !match.participants?.some((p:any)=>p.playerId===playerId))continue;
    for(const game of (await row.ref.collection('games').get()).docs){
      const data=game.data();
      if(['NO_CONTEST','REMAKE','CANCELLED','VOID'].includes(data.status)||!data.players?.some((p:any)=>p.playerId===playerId))continue;
      const bound=data.recordingResultBinding?.sourceHash;
      const source=typeof bound==='string'&&bound===data.activeReplayStatisticsId?
        (await game.ref.collection('replaySources').doc(bound).get()).data():null;
      const outcome=currentBoundGameOutcome(data,match,source);
      if(outcome.qualification==='OFFICIAL')outcome.winnerPlayerIds.includes(playerId)?wins++:defeats++;
      // Something happened here that is not yet decided; an unplayed Game says nothing.
      else if(data.canonicalResult||data.activeResultDisputeId||match.activeResultDisputeId||data.activeReplayStatisticsId||
        ['COMPLETED','DISPUTED','AWAITING_CONFIRMATION'].includes(data.status))pending++;
    }
  }
  const status=defeats?'ENDED':pending?'PENDING':wins>=UNBROKEN_WINS?'EARNED':'DEVELOPING';
  return {id:UNBROKEN_ID,name:'The Unbroken',seasonId,status,wins,required:UNBROKEN_WINS,pendingGames:pending};
}

export const getMyUnbroken=onCall(callableOptions,async request=>{
  const actor=await requireLeaguePlayer(request);
  return readMyUnbroken(db,actor.playerId,process.env);
});

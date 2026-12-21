import {readEvidence} from './evidenceReader.js';
import type {DocumentSnapshot,Transaction} from 'firebase-admin/firestore';
import {currentBoundGameOutcome,currentOfficialBattleWinners} from '../engines/recordingMatchFacts.js';

/** Project the canonical Battle result directly from its accepted Games. */
export async function readCurrentBattleWinners(snapshot:DocumentSnapshot,tx?:Transaction) {
  const match=snapshot.data();
  if(match?.status!=='COMPLETED'||!match.canonicalResult||match.activeResultDisputeId)return null;
  const ref=snapshot.ref.collection('games');
  const games=tx?await tx.get(ref):await ref.get();
  const authorities=await Promise.all(games.docs.map(async doc=>{
    const game=doc.data();
    const sourceHash=game.recordingResultBinding?.sourceHash;
    let source=null;
    if(typeof sourceHash==='string'&&sourceHash===game.activeReplayStatisticsId){
      const {row:candidate}=await readEvidence(doc.ref,sourceHash,tx);
      if(candidate?.matchId===snapshot.id&&candidate.gameId===doc.id)source=candidate;
    }
    return {gameId:doc.id,game,outcome:currentBoundGameOutcome(game,match,source)};
  }));
  return currentOfficialBattleWinners(match,authorities);
}

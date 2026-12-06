import {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';
import {projectPrivateSettlerExpansionistHistory} from './personalityHistory.js';

/** Internal read only. The existing public/callable profile has no path to this projection. */
export async function readSettlerExpansionistHistory(input:Parameters<typeof collectMyCurrentBattleHistory>[0]){
  const current=await collectMyCurrentBattleHistory({...input,includeScheduleOrder:true,includeLegacyEnrichment:false});
  const result=projectPrivateSettlerExpansionistHistory(input.actor.playerId,current.battles,
    current.inputDigest,current.scheduleOrders);
  await current.revalidate();
  return {...result,inputDigest:current.inputDigest,pendingInputs:current.pending};
}

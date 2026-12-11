/** Proves the revelation reads work by reading every active Retainer's current history through the
 * accepted collector and counting only the Games the live social policy admits. Returns counts only. */
import {loadEuTestSocialPolicy} from '../integration/euTestSocialPolicy.js';
import {collectMyCurrentBattleHistory,INT_B_LIMITS} from '../queries/getMyPersonalityHistory.js';
import type {CoverageProbe} from './grandOpeningReadiness.js';

export async function probeRevelationCoverage(input:{db:any;bucket:any;env:NodeJS.ProcessEnv}):Promise<CoverageProbe>{
  const {db,bucket,env}=input;
  const members=(await db.collection('players').where('membershipStatus','==','ACTIVE').get()).docs;
  const policy=await loadEuTestSocialPolicy(db,env).catch(()=>null);
  if(!policy)return {qualifiedGames:0,pendingGames:0,unreadableRetainers:members.length};
  const qualified=new Set<string>(),seen=new Set<string>();
  let unreadable=0;
  for(const member of members){
    try{
      const links=(await db.collection('authLinks').where('playerId','==',member.id).get()).docs;
      if(links.length!==1)throw new Error('AMBIGUOUS_IDENTITY');
      const current=await collectMyCurrentBattleHistory({db,bucket,env,actor:{authUid:links[0].id,playerId:member.id},
        request:{},maxOwnGames:INT_B_LIMITS.maxOwnGames,includeScheduleOrder:true,includeLegacyEnrichment:true});
      for(const loaded of current.loaded as any[]){
        const key=loaded.source.battleId+'/'+loaded.source.gameId;
        seen.add(key);
        if(policy.sourceQualified(loaded.source,loaded.producerRevision,loaded.sourceAttestationRevision))qualified.add(key);
      }
    }catch{unreadable++;}
  }
  return {qualifiedGames:qualified.size,pendingGames:seen.size-qualified.size,unreadableRetainers:unreadable};
}

/** Proves the revelation reads work by reading every active Retainer's current history through the
 * accepted collector and counting only the Games the live social policy admits. Returns counts only. */
import * as logger from 'firebase-functions/logger';
import {loadEuTestSocialPolicyV1} from '../integration/euTestSocialPolicy.js';
import {collectMyCurrentBattleHistory,INT_B_LIMITS} from '../queries/getMyPersonalityHistory.js';
import type {CoverageProbe,ProbeDiagnostics} from './grandOpeningReadiness.js';

/** Leaves room inside the 540 s callable for the readiness reads and the opening transaction. */
export const PROBE_BUDGET_MS=420_000;
const PROBE_LANES=3;

export async function probeRevelationCoverage(input:{db:any;bucket:any;env:NodeJS.ProcessEnv;budgetMs?:number}):
  Promise<CoverageProbe&{diagnostics:ProbeDiagnostics}>{
  const {db,bucket,env}=input,started=Date.now(),deadline=started+(input.budgetMs??PROBE_BUDGET_MS);
  const members=(await db.collection('players').where('membershipStatus','==','ACTIVE').get()).docs;
  const failures:Record<string,number>={};
  const failed=(reason:string)=>{failures[reason]=(failures[reason]??0)+1;};
  const qualified=new Set<string>(),seen=new Set<string>(),byEvent=new Map<string,Set<string>>();
  let unreadable=0;
  const report=()=>({qualifiedGames:qualified.size,
    qualifiedByEvent:Object.fromEntries([...byEvent].map(([eventId,games])=>[eventId,games.size])),pendingGames:seen.size-qualified.size,unreadableRetainers:unreadable,
    diagnostics:{retainers:members.length,durationMs:Date.now()-started,failures}});
  const policy=await loadEuTestSocialPolicyV1(db,env).catch(()=>null);
  if(!policy){unreadable=members.length;failed('SOCIAL_POLICY_UNAVAILABLE');return report();}
  const probe=async(playerId:string)=>{
    const links=(await db.collection('authLinks').where('playerId','==',playerId).get()).docs;
    if(links.length!==1)throw new Error('AMBIGUOUS_IDENTITY');
    const current=await collectMyCurrentBattleHistory({db,bucket,env,actor:{authUid:links[0].id,playerId},
      request:{},maxOwnGames:INT_B_LIMITS.maxOwnGames,includeScheduleOrder:true,includeLegacyEnrichment:true});
    for(const loaded of current.loaded as any[]){
      const key=loaded.source.battleId+'/'+loaded.source.gameId;
      seen.add(key);
      if(policy.sourceQualified(loaded.source,loaded.producerRevision,loaded.sourceAttestationRevision)){
        qualified.add(key);
        if(typeof loaded.source.eventId==='string')byEvent.set(loaded.source.eventId,(byEvent.get(loaded.source.eventId)??new Set()).add(key));
      }
    }
  };
  const queue=members.map((member:any)=>member.id as string);
  await Promise.all(Array.from({length:PROBE_LANES},async()=>{
    for(let playerId=queue.shift();playerId!==undefined;playerId=queue.shift()){
      if(Date.now()>=deadline){unreadable++;failed('TIME_BUDGET_EXHAUSTED');continue;}
      let timer:ReturnType<typeof setTimeout>|undefined;
      try{
        await Promise.race([probe(playerId),new Promise<never>((_,reject)=>{
          timer=setTimeout(()=>reject(new Error('TIME_BUDGET_EXHAUSTED')),deadline-Date.now());})]);
      }catch(error:any){
        unreadable++;
        const reason=typeof error?.code==='string'?error.code:
          ['AMBIGUOUS_IDENTITY','TIME_BUDGET_EXHAUSTED'].includes(error?.message)?error.message:'UNEXPECTED';
        failed(reason);
        logger.warn('Grand Opening probe could not read a history',{playerId,reason,message:error?.message});
      }finally{clearTimeout(timer);}
    }
  }));
  return report();
}

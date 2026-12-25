import {getStorage} from 'firebase-admin/storage';
import {isolatedStagingProject} from '../config/stagingProject.js';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {hostedBinderCalibration} from '../integration/hostedSocialPolicy.js';
import {loadEuTestSocialPolicy} from '../integration/euTestSocialPolicy.js';
import {projectHostedSocialProgression,fixedHostedOpportunity} from '../integration/hostedSocialProgression.js';
import {collectMyCurrentBattleHistory} from './getMyPersonalityHistory.js';
import {battleOccurrenceEvidenceEnabled} from '../integration/battleOccurrence.js';
import {deriveHostedSources} from '../integration/hostedSourceDerivation.js';

type Input=Parameters<typeof collectMyCurrentBattleHistory>[0]&{
  /** Isolated server-test boundary, never callable input. */
  derive?:(payload:Record<string,any>,signal:AbortSignal)=>Promise<Record<string,any>>;
};
export async function readMyHostedSocialProgression(input:Input){
  if(!input.request||typeof input.request!=='object'||Array.isArray(input.request)||Object.keys(input.request).length)
    throw new HttpsError('invalid-argument','Private social reads accept no owner, policy, source or cursor arguments.');
  if(!isolatedStagingProject(input.env,false))
    throw new HttpsError('failed-precondition','Hosted private social requires the exact EU project and region.');
  // Complete read + worker + final source/policy fence share one 100s budget.
  const started=Date.now(),controller=new AbortController(),expired=()=>new HttpsError('deadline-exceeded','Private social read timed out. Retry.');
  let timer:ReturnType<typeof setTimeout>|undefined;
  const budget=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(expired());},100_000);});
  const check=()=>{if(controller.signal.aborted)throw expired();};
  const work=async()=>{
    const policy=await loadEuTestSocialPolicy(input.db,input.env);check();
    const current=await collectMyCurrentBattleHistory({...input,maxOwnGames:8,includeScheduleOrder:true,includeLegacyEnrichment:true});check();
    const binder=hostedBinderCalibration(policy.calibration);
    const {bound,chapters,pendingSources,context}=await deriveHostedSources({db:input.db,bucket:input.bucket,env:input.env,
      current,policy,binder,derive:input.derive,signal:controller.signal,check,answerByMs:started+88_000});
    const response=projectHostedSocialProgression({owner:input.actor.playerId,inputs:bound,chapters,
      occurrenceBattles:battleOccurrenceEvidenceEnabled(input.env)?current.occurrenceBattles:undefined,
      actualOccurrenceEnabled:battleOccurrenceEvidenceEnabled(input.env),
      calibration:policy.calibration,pendingSources,
      coverage:{...current.coverage,pendingSources:pendingSources.length},inputRevision:current.inputDigest,policyRevision:policy.revision,
      opportunity:(b,s,claim)=>{const {loaded,witnesses}=context.get(b.source.authorityRevision)!;
        return fixedHostedOpportunity(b,loaded.statistics,s,loaded.match.format,claim,witnesses);}});
    check();
    // One read-only transaction is the linearization point for approval and
    // the entire source, membership and schedule dependency witness.
    await current.revalidate(tx=>policy.revalidate(tx));
    check();return {...response,policyVersion:policy.resource.spec.id};
  };
  try{return await Promise.race([work(),budget]);}
  finally{clearTimeout(timer);controller.abort();}
}
export const getMyHostedSocialProgression=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB',secrets:['REPLAY_WORKER_AUTH_TOKEN']},async request=>{
  const actor=await requireLeaguePlayer(request),project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return readMyHostedSocialProgression({db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),
    actor,request:request.data,env:process.env});
});

/** Internal owner-private Living History read: the accepted Event deeds (#308)
 * and recording-derived R2/G2/B1/CH1 (#309, #311) through the one historical
 * evaluator. Deliberately NOT an exported callable: concealed progression stays
 * behind the Grand Opening veil. A future authorized preview or Retainer surface
 * must wrap this function; no administrative bypass exists here.
 * Gates, source derivation and the final fence reuse the EU private reader. */
import {prepareBilateral} from '../integration/bilateralHistory.js';
import {linkedEnabled,unavailable} from '../integration/linkedHistoryPolicy.js';
import {collectLinkedReplay} from '../integration/linkedHistory.js';
import {HttpsError} from 'firebase-functions/v2/https';
import {isolatedStagingProject} from '../config/stagingProject.js';
import {loadEuTestSocialPolicyV1} from '../integration/euTestSocialPolicy.js';
import {fixedHostedOpportunity} from '../integration/hostedSocialProgression.js';
import {deriveHostedSources,type Derive} from '../integration/hostedSourceDerivation.js';
import {bindRecordingCompetition} from '../integration/recordingCompetition.js';
import {readQualifiedEventEvidence,type QualifiedEventEvidence} from '../integration/eventEvidence.js';
import {projectSocialEventProgression} from '../integration/socialEventProgression.js';
import {battleOccurrenceEvidenceEnabled} from '../integration/battleOccurrence.js';
import {projectLivingHistoryView} from '../integration/livingHistoryView.js';
import {finishedProfile} from '../services/finishedProfile.js';
import {collectMyCurrentBattleHistory,INT_B_LIMITS} from './getMyPersonalityHistory.js';

type Input=Parameters<typeof collectMyCurrentBattleHistory>[0]&{
  /** Isolated server-test boundary, never callable input. */
  derive?:Derive;
  /** Owner standing only, after the Grand Opening. */
  linkedPreview?:boolean;
  /** Server-only: acts on the view inside a transaction that re-reads every source it came from. */
  admit?:(tx:any,view:ReturnType<typeof projectLivingHistoryView>)=>Promise<void>;
};
/** Mature-career complete read: the collector's own ceiling (64 own Games, 256 Battles). Beyond it the read
 *  still fails closed (resource-exhausted) rather than returning a partial career as complete. */
export const COMMON_SOCIAL_HISTORY_MAX_OWN_GAMES=INT_B_LIMITS.maxOwnGames;
/** Derivation lanes share a compressed-byte cap, and sources not started by the derivation deadline stay
 *  Pending for the affected subjects (honest partial coverage), leaving the rest of the 100 s budget for
 *  evaluation and the final source fence. */
export const COMMON_SOCIAL_HISTORY_DERIVATION={concurrency:3,inFlightByteCap:24*1024*1024,deadlineMs:70_000,answerMs:88_000};

/** Server-only V1 source boundary. Council supplies only transaction-verified official IDs.
 * Nothing returned here is a client response or a progression write. */
export async function collectV1Sources(input:Input,controller:AbortController,started:number,check:()=>void,
  officialBattleIds?:readonly string[]){
    const policy=await loadEuTestSocialPolicyV1(input.db,input.env);check();
    const current=await collectMyCurrentBattleHistory({...input,officialBattleIds,maxOwnGames:COMMON_SOCIAL_HISTORY_MAX_OWN_GAMES,
      projection:input.linkedPreview&&linkedEnabled(input.env)?'LINKED_SOCIAL':'SOCIAL',includeScheduleOrder:true,includeLegacyEnrichment:true});check();
    const {bound,pendingSources,context}=await deriveHostedSources({db:input.db,bucket:input.bucket,env:input.env,current,
      concurrency:COMMON_SOCIAL_HISTORY_DERIVATION.concurrency,inFlightByteCap:COMMON_SOCIAL_HISTORY_DERIVATION.inFlightByteCap,
      deadlineAtMs:started+COMMON_SOCIAL_HISTORY_DERIVATION.deadlineMs,answerByMs:started+COMMON_SOCIAL_HISTORY_DERIVATION.answerMs,
      policy,binder:policy.binder,derive:input.derive,signal:controller.signal,check});
    // Only the existing fixed locked-team opposition and third-party-threat predicate qualifies;
    // FFA, diplomacy and dynamic alignment stay withheld as OPPORTUNITY_UNVERIFIED.
    const qualified=(owner:string)=>bindRecordingCompetition({owner,inputs:bound,calibration:policy.calibration,
      opportunity:(b,subject,claim)=>{const known=context.get(b.source.authorityRevision);
        return !!known&&fixedHostedOpportunity(b,known.loaded.statistics,subject,known.loaded.match.format,claim,known.witnesses);}});
    check();
    return {policy,current,bound,qualified,pendingSources};
}

export async function readMyCommonSocialHistory(input:Input){
  if(!input.request||typeof input.request!=='object'||Array.isArray(input.request)||Object.keys(input.request).length)
    throw new HttpsError('invalid-argument','Private history reads accept no owner, policy, source or cursor arguments.');
  if(!isolatedStagingProject(input.env,false))
    throw new HttpsError('failed-precondition','Private history requires the exact EU project and region.');
  // A write that acts on the view always runs the complete read and its own transaction.
  // Never reuse a finished profile across invitation / testimony revisions.
  if(input.admit||input.linkedPreview&&linkedEnabled(input.env))return buildCommonSocialHistory(input);
  return finishedProfile(input,'social',profile=>buildCommonSocialHistory({...input,profile}));
}

async function buildCommonSocialHistory(input:Input){
  const started=Date.now();
  const controller=new AbortController(),expired=()=>new HttpsError('deadline-exceeded','Private history read timed out. Retry.');
  let timer:ReturnType<typeof setTimeout>|undefined;
  const budget=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(expired());},100_000);});
  const check=()=>{if(controller.signal.aborted)throw expired();};
  const owner=input.actor.playerId;
  const work=async()=>{
    const {policy,current,qualified,pendingSources,bound}=await collectV1Sources(input,controller,started,check);
    const recording=qualified(owner);check();
    const actual=battleOccurrenceEvidenceEnabled(input.env);
    let facts:QualifiedEventEvidence[]=[];
    const linked=!input.admit&&input.linkedPreview&&linkedEnabled(input.env);
    if(linked&&pendingSources.length)throw unavailable();
    const join=linked?await prepareBilateral(input,controller,started,check):null;
    let replay:Awaited<ReturnType<typeof collectLinkedReplay>>|undefined;
    // Event consent and testimony join the one transaction that fences the whole
    // source, membership, schedule and policy dependency witness.
    await current.revalidate(async tx=>{
      const completed=current.occurrenceBattles.filter(b=>b.match.status==='COMPLETED');
      const matches=await Promise.all(completed.map(b=>tx.get(input.db.doc('matches/'+b.battleId))));
      facts=await readQualifiedEventEvidence(tx,matches,owner,{occurrenceEnabled:actual,
        reckoningEnabled:input.env.AOF_RECKONING_V1==='enabled'});
      if(linked)replay=await collectLinkedReplay(input,tx,current,policy.revision,bound);
      await policy.revalidate(tx);
      if(join&&replay)await join(tx,replay,()=>projectSocialEventProgression(owner,current,facts,actual,recording,replay)[0].history);
    });
    check();
    // A source that the worker or the deadline withheld may succeed next time. The other reasons rest on
    // records this transaction has just re-read, or on the size of the Game.
    if(pendingSources.slice(current.pending.length).some(p=>!['SOURCE_PRODUCER_ATTESTATION_UNAVAILABLE','RECORDING_TOO_LARGE'].includes(p.reason??'')))
      input.profile?.incomplete();
    if(linked&&(!replay||Date.now()>=replay.expiresMs))throw unavailable();
    const view=projectLivingHistoryView({owner,ownerHostility:replay?.policy.ownerHostility,groups:projectSocialEventProgression(owner,current,facts,actual,recording,replay),
      pendingSources,coverage:{ownBattles:current.coverage.ownBattles,ownGames:current.coverage.ownGames,
        currentSources:current.coverage.currentSources}});
    const admit=input.admit;
    if(admit){
      const witness=JSON.stringify(facts);
      await current.revalidate(async tx=>{
        const completed=current.occurrenceBattles.filter(b=>b.match.status==='COMPLETED');
        const matches=await Promise.all(completed.map(b=>tx.get(input.db.doc('matches/'+b.battleId))));
        if(JSON.stringify(await readQualifiedEventEvidence(tx,matches,owner,{occurrenceEnabled:actual,
          reckoningEnabled:input.env.AOF_RECKONING_V1==='enabled'}))!==witness)
          throw new HttpsError('aborted','Private history changed during this request. Retry.');
        await policy.revalidate(tx);
        await admit(tx,view);
      });
    }
    return view;
  };
  try{return await Promise.race([work(),budget]);}
  finally{clearTimeout(timer);controller.abort();}
}

import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {leagueName} from '../domain/playerName.js';
import {callableOptions} from '../config/runtime.js';
import {isolatedStagingProject} from '../config/stagingProject.js';
import {finishedProfile} from '../services/finishedProfile.js';
import type {LivingHistoryPlayer} from '../domain/livingHistoryPlayer.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {validateLivingHistoryConfig} from '../engines/personalityV1/livingHistoryConfig.js';
import {loadPracticalPersonalityRuntime} from '../engines/personalityV1/practicalPolicy.js';
import type {LivingSourceProof} from '../integration/livingHistoryEvidence.js';
import {publishPersonality,reflectOnLaterPlay} from '../integration/publishedPersonality.js';
import {projectLivingHistory} from '../integration/livingHistoryProjection.js';
import {readSealedV3} from './firstInscriptionService.js';
import {collectMyCurrentBattleHistory} from './getMyPersonalityHistory.js';
import type {ApprovedProcessors} from '../integration/approvedProcessors.js';
import {currentProgressionEvidence} from '../integration/automaticProgressionAuthority.js';

type Input=Parameters<typeof collectMyCurrentBattleHistory>[0];
const policyPath='privatePilotApprovals/AOF_LIVING_HISTORY_PERSONALITY_V1';
const unavailable=()=>new HttpsError('failed-precondition','Living History is unavailable.');
const changed=()=>new HttpsError('aborted','Living History changed during this request. Refresh your profile.');
const ref=(value:unknown):value is string=>typeof value==='string'&&value.length<=500&&
  value.trim().length>0&&!/(PLACEHOLDER|PENDING|TODO|CODE[_ -]?ONLY)/i.test(value);
const revision=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;
const neutral={id:'RETAINER',name:'Retainer',affinityBand:null};

/** Separate versioned authorization. A frontend flag or a request payload cannot open it. Personality is
 * not veiled by the Grand Opening (design 00 §4); the opening reveals only Relationships and the Chronicle. */
export async function loadLivingHistoryRuntime({db,env}:Pick<Input,'db'|'env'>){
  if(env.AOF_LIVING_HISTORY_PERSONALITY!=='v1'||!isolatedStagingProject(env))throw unavailable();
  const project=env.GCLOUD_PROJECT||env.GOOGLE_CLOUD_PROJECT;
  if(!project||[env.GCLOUD_PROJECT,env.GOOGLE_CLOUD_PROJECT].some(value=>value&&value!==project))throw unavailable();
  const policyRef=db.doc(policyPath);
  const data=(await policyRef.get()).data();
  if(data?.version!=='AOF_LIVING_HISTORY_RUNTIME_V1'||data.project!==project||
    data.status!=='APPROVED'||!ref(data.authorizationRef)||!revision(data.revision))throw unavailable();
  let config;
  try{config=validateLivingHistoryConfig(data.configuration);}catch{throw unavailable();}
  if(bindingDigest(config)!==data.configurationDigest)throw unavailable();
  const pinned=await loadPracticalPersonalityRuntime(db,env);
  const token=bindingDigest([data]);
  return {config,pinned,revalidate:async(tx:any)=>{
    if(bindingDigest([(await tx.get(policyRef)).data()??null])!==token)throw changed();
    await pinned?.revalidate(tx);
  }};
}

/** Automatic progression: no per-recording review. Only a current source of an
 * approved producer may offer its artifact-bound cost attestation. */
export function automaticSourceProof(pinned:unknown,
  item:{source:Parameters<typeof currentProgressionEvidence>[0];producerRevision?:unknown;sourceAttestationRevision?:unknown}):
  LivingSourceProof|null{
  const runtime=pinned as {automatic?:unknown;processorApproved?:ApprovedProcessors['approves']}|null|undefined;
  if(runtime?.automatic!==true||typeof runtime.processorApproved!=='function')return null;
  return currentProgressionEvidence(item.source,item.producerRevision,item.sourceAttestationRevision,
    runtime.processorApproved)?{automaticCostProducer:true,automaticOpportunityProducer:true}:null;
}

/** Owner-scoped current projection, with selection admitted in the same fence
 * as membership, required Games, artifact revisions and configuration. */
export async function readMyLivingHistory(input:Input,selectId?:string):Promise<LivingHistoryPlayer>{
  // Selection is a write, so it always runs the complete read and its own transaction.
  if(selectId!==undefined)return buildLivingHistory(input,selectId);
  return finishedProfile(input,'living',profile=>buildLivingHistory({...input,profile}));
}
async function buildLivingHistory(input:Input,selectId?:string):Promise<LivingHistoryPlayer>{
  const runtime=await loadLivingHistoryRuntime(input);
  const current=await collectMyCurrentBattleHistory({...input,projection:'LIVING_HISTORY',includeScheduleOrder:true,includeLegacyEnrichment:false});
  const proofs=new Map<string,LivingSourceProof>();
  for(const item of current.loaded){
    const review=runtime.pinned?.reviewSource(item);
    if(!review){
      const proof=automaticSourceProof(runtime.pinned,item);
      if(proof)proofs.set(item.source.authorityRevision,proof);
      continue;
    }
    if(!review.completeInterval)continue;
    proofs.set(item.source.authorityRevision,{spatial:review.spatial,
      costCatalogSha256:review.costCatalog?.product==='AOE2_DE'&&
        review.costCatalog.gameBuild===review.gameBuild?review.costCatalog.sha256:undefined,
      militaryOpportunity:review.livingMilitaryOpportunity});
  }
  const owner=input.actor.playerId;
  const projection=projectLivingHistory(owner,current.battles,current.scheduleOrders,runtime.config,proofs);
  const identities=[neutral,...projection.progress.flatMap(row=>row.identities)];
  const preference=input.db.doc('players/'+owner+'/private/earnedIdentity');
  let selected=neutral.id;
  const inscription:{sealed:Awaited<ReturnType<typeof readSealedV3>>}={sealed:null};
  await current.revalidate(async tx=>{
    await runtime.revalidate(tx);
    // Read in the closing transaction, so a stored answer is renewed when the inscription is sealed or corrected.
    // The comparison speaks of the player by the name of today.
    const sealed=await readSealedV3(tx,input.db,owner,input.env);
    inscription.sealed=sealed&&{...sealed,name:leagueName((await tx.get(input.db.doc('players/'+owner))).data())};
    const existing=(await tx.get(preference)).data();
    const saved=identities.find(identity=>identity.id===existing?.selectedIdentityId);
    selected=saved?.id??neutral.id;
    if(selectId===undefined)return;
    if(!identities.some(identity=>identity.id===selectId))
      throw new HttpsError('failed-precondition','That identity is unavailable from your current Battle history.');
    if(selectId!==existing?.selectedIdentityId)
      tx.set(preference,{version:'AOF_EARNED_IDENTITY_SELECTION_V1',selectedIdentityId:selectId});
    selected=selectId;
  });
  return {version:'AOF_LIVING_HISTORY_PLAYER_V1' as const,ownerPlayerId:owner,
    selectedIdentityId:selected,identities,
    laterPlay:reflectOnLaterPlay(projection.sliders,inscription.sealed),
    personality:{status:'REVEALED' as const,...publishPersonality(projection.sliders,inscription.sealed?.answers??null)}};
}

function requestContext(actor:Input['actor']):Input{
  const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return {db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),
    actor,env:process.env,request:{}};
}

export const getMyLivingHistory=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB'},async request=>{
  const actor=await requireLeaguePlayer(request);
  if(request.data==null||typeof request.data!=='object'||Array.isArray(request.data)||Object.keys(request.data).length)
    throw new HttpsError('invalid-argument','Living History takes no player or policy arguments.');
  return readMyLivingHistory(requestContext(actor));
});

export const selectMyEarnedIdentity=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB'},async request=>{
  const actor=await requireLeaguePlayer(request),data=request.data;
  if(!data||typeof data!=='object'||Object.keys(data).length!==1||
    typeof data.identityId!=='string'||!/^([A-Z_]{1,30}_[1-3]|RETAINER)$/.test(data.identityId))
    throw new HttpsError('invalid-argument','Select one earned identity.');
  return readMyLivingHistory(requestContext(actor),data.identityId);
});

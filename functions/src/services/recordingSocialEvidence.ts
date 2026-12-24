/** One recording's verified worker answer, kept so that a career derives it once. It is a copy, never an authority:
 * every read still admits the live source and binds the answer to it through the existing binder. */
import {brotliCompressSync,brotliDecompressSync,constants} from 'node:zlib';
import * as logger from 'firebase-functions/logger';
import {bindingDigest,digest} from '../engines/nativeRecordingIntegration.js';
import {gameKey} from './evidenceReconciliation.js';
import type {SourceSnapshot} from '../domain/socialV1.js';

type Bag=Record<string,any>;
type Loaded={source:SourceSnapshot;game:Bag;recordedEvents:unknown;statisticsArtifact:unknown};
const VERSION='AOF_RECORDING_SOCIAL_EVIDENCE_1',MAX_TEXT=64*1024*1024,PART=1_000_000;

/** The worker's request, without the three parts that change while the recording does not and that no worker method
 * reads: who is asking (authorityRevision), the Event and Season records, and the official result. The key binds the
 * rest, the exact artifacts and the processor that read the recording, and stands in for authorityRevision in the worker's answer. */
export function recordingRequest({source,game,recordedEvents,statisticsArtifact}:Loaded,processorRevision:unknown){
  const {authorityRevision:_reader,...recording}=source;
  const snapshot={...recording,eventAdmissionDigest:'0'.repeat(64),
    outcome:{qualification:'UNRESOLVED' as const,resultRevision:null,winningPlayerIds:null}};
  const historicalOrder={leagueOrderKey:null,gameNumber:game.gameNumber,order:'UNKNOWN' as const};
  const key=bindingDigest([VERSION,processorRevision,snapshot,recordedEvents,statisticsArtifact,historicalOrder]);
  return {key,historicalOrder,snapshot:{...snapshot,authorityRevision:key} as SourceSnapshot};
}

/** The verified answer addressed to the live source. Both projection digests cover that address, so they are
 * recomputed here and checked, with everything else, by the binder. */
export function answerForSource(text:string,key:string,source:SourceSnapshot):Bag{
  const raw=JSON.parse(text.replaceAll(key,source.authorityRevision)),{producer}=raw.compatibility,{admission}=raw;
  producer.projectionRevision=bindingDigest([producer.version,producer.gameScope,producer.sourceRevision,
    producer.sourceContextRevision,producer.sourceMeasurementsRevision,producer.candidateEpisodeGroups,
    producer.neutralPlacementContexts,producer.neutralTributeRequestContexts,producer.mode]);
  admission.producerProjectionRevision=producer.projectionRevision;
  admission.projectionRevision=bindingDigest([admission.version,admission.policy,producer.projectionRevision,admission.episodes]);
  return raw;
}

/** Server-only, one answer per Game. A later mapping, processor or recording replaces it. Almost every answer is one
 * document; a long team Game may need more than Firestore's 1 MiB. The seal covers the key and every part. */
const parts=(db:any,{matchId,gameId}:SourceSnapshot)=>
  db.collection('gameEvidence').doc(gameKey(matchId,gameId)).collection('social');
// Losing the copy must never lose the answer, and the log names no player or Game.
const optional=async<R>(step:string,run:()=>Promise<R>)=>{
  try{return await run();}
  catch(error){logger.warn('Recording social evidence '+step+' failed',{code:(error as {code?:unknown})?.code??null});return null;}
};
const seal=(key:string,payload:Buffer)=>bindingDigest([key,digest(payload)]);

export const readRecordingAnswer=(db:any,source:SourceSnapshot,key:string)=>optional('read',async()=>{
  const rows=new Map<string,Bag>((await parts(db,source).get()).docs.map((doc:any)=>[doc.id,doc.data()])),head=rows.get('0');
  if(head?.key!==key||!Number.isSafeInteger(head.parts))return null;
  const payload=Buffer.concat([...rows.keys()].filter(id=>Number(id)<head.parts).sort((a,b)=>Number(a)-Number(b))
    .map(id=>rows.get(id)!.payload));
  if(seal(key,payload)!==head.sha256)return null;
  return brotliDecompressSync(payload,{maxOutputLength:MAX_TEXT}).toString('utf8');
});
export const keepRecordingAnswer=(db:any,source:SourceSnapshot,key:string,text:string)=>optional('write',async()=>{
  const bytes=Buffer.from(text);
  if(bytes.length>MAX_TEXT)throw Object.assign(new Error('Answer too large to keep'),{code:'too-large'});
  // The answer repeats itself far apart: this window makes it about a third of its gzip size.
  const payload=brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:5,[constants.BROTLI_PARAM_LGWIN]:24}});
  const count=Math.ceil(payload.length/PART);
  await Promise.all(Array.from({length:count},(_,i)=>parts(db,source).doc(String(i)).set({key,
    payload:payload.subarray(i*PART,(i+1)*PART),...(i?{}:{parts:count,sha256:seal(key,payload)})})));
});

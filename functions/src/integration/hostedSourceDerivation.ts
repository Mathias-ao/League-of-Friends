import {readRetainedArtifact} from '../services/evidenceReader.js';
/** Shared, behaviour-preserving source derivation for the EU private readers.
 * Moved verbatim from the hosted reader so the Living History reader reuses the
 * exact artifact-integrity, attestation, worker and binder fences instead of
 * growing a second derivation path. It owns no approval, calibration or output. */
import {HttpsError} from 'firebase-functions/v2/https';
import {digest} from '../engines/nativeRecordingIntegration.js';
import type {CalibratedSocialHistoryRules,HistoricalChapter} from '../engines/socialV1History/history.js';
import {bindSourceGrades} from './privateProgression.js';
import type {HostedPendingSource} from './hostedSocialProgression.js';
import {callVerifiedWorker} from '../services/nativeRecordingValidation.js';
import {answerForSource,keepRecordingAnswer,readRecordingAnswer,recordingRequest} from '../services/recordingSocialEvidence.js';
import {loadMyCurrentSocialSource} from '../queries/getMySocialExperience.js';
import {loadEuTestSocialPolicyV1} from './euTestSocialPolicy.js';
import * as logger from 'firebase-functions/logger';
import type {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
export type DerivedContext=Map<string,{loaded:Current['loaded'][number];witnesses:Record<string,any>[]}>;
export type Derive=(payload:Record<string,any>,signal:AbortSignal)=>Promise<Record<string,any>>;

const sized=(meta:any)=>[meta?.bytes,meta?.uncompressedBytes].every(size=>Number.isSafeInteger(size)&&size>0);
/** More than this is more than the worker accepts in one request, so the Game cannot be graded at all yet. */
const withinBudget=(meta:any)=>meta.bytes<=16*1024*1024&&meta.uncompressedBytes<=128*1024*1024;

export async function deriveHostedSources(input:{db:any;bucket:any;env:NodeJS.ProcessEnv;current:Current;
  policy:{sourceQualified:(source:any,producerRevision:unknown,sourceAttestationRevision:unknown)=>boolean;
    processorApproved:(processor:unknown)=>boolean};
  binder:CalibratedSocialHistoryRules;derive?:Derive;signal:AbortSignal;check:()=>void;
  /** Optional, default behaviour-preserving (serial, no deadline). Sources not started by the deadline
   *  stay Pending for the affected subjects; they are never silently omitted or zero. */
  concurrency?:number;inFlightByteCap?:number;deadlineAtMs?:number;
  /** One slow Game loses only its own turn: an answer after this moment leaves it Pending for this read. */
  answerByMs?:number}){
  const {current,policy,binder,check,signal}=input;
  const bound:ReturnType<typeof bindSourceGrades>[]=[],chapters:HistoricalChapter[]=[];
  const pendingSources:HostedPendingSource[]=[];
  const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
  for(const pending of current.pending){
    // These documents already belong to the collector's fenced dependency
    // set. A concurrent edit of this scope also invalidates its final fence.
    const match=(await input.db.doc('matches/'+pending.battleId).get()).data();check();
    const game=pending.gameId?(await input.db.doc('matches/'+pending.battleId+'/games/'+pending.gameId).get()).data():null;check();
    const roster=game?.players;
    pendingSources.push({seasonId:validId(match?.seasonId)?match.seasonId:null,
      rosterPlayerIds:Array.isArray(roster)&&roster.length>=2&&roster.length<=8&&
        roster.every(p=>validId(p?.playerId))&&new Set(roster.map(p=>p.playerId)).size===roster.length?
        roster.map(p=>p.playerId):null});
  }
  const context:DerivedContext=new Map();
  const artifact=async(meta:any)=>{
    check();
    let bytes:Buffer;
    try{bytes=await readRetainedArtifact(input.bucket,meta);}catch{throw new HttpsError('data-loss','Private social source integrity verification failed.');}
    check();return {metadata:meta,base64:bytes.toString('base64')};
  };
  /** Per-source unit: independent, order-preserving and side-effect free until assembled below, so the
   *  result is identical whether units run serially or concurrently. */
  type Unit={chapter:HistoricalChapter;bound:ReturnType<typeof bindSourceGrades>;pending?:HostedPendingSource;
    context?:{loaded:Current['loaded'][number];witnesses:Record<string,any>[]}};
  const unavailable=(source:any,reason?:HostedPendingSource['reason']):Unit['pending']&{}=>
    ({seasonId:source.seasonId,rosterPlayerIds:source.roster.map((p:any)=>p.playerId),...(reason?{reason}:{})});
  const unit=async(loaded:Current['loaded'][number]):Promise<Unit>=>{
    const source=loaded.source,schedule=current.scheduleOrders.find(s=>s.battleId===source.battleId&&s.gameId===source.gameId);
    const chapter:HistoricalChapter={battleId:source.battleId,matchId:source.matchId,gameId:source.gameId,gameGuid:source.gameGuid,
      eventId:source.eventId,seasonId:source.seasonId,sourceAuthority:source.authorityRevision,
      revision:source.statisticsRevision,state:'READY',order:schedule?.order??null};
    // A verified READY source remains a factual pair even if derivation is
    // temporarily unavailable or over budget. Empty cards are never numerical evidence.
    const empty=(reason?:HostedPendingSource['reason']):Unit=>({chapter,pending:unavailable(source,reason),
      bound:{source,sourceMethodRevision:digest(Buffer.from('UNAVAILABLE:'+source.authorityRevision)),
        cards:[],effects:[],inferences:[],actorWitnesses:[]}});
    // What a Game earned belongs to the processor that read it. An answer lost since then comes from today's
    // worker, which grades stored statistics by the same method (tests/test_social_grading_unchanged.py).
    const processor=loaded.producerRevision as string,today=input.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION??'';
    const sourceQualified=policy.sourceQualified(source,loaded.producerRevision,loaded.sourceAttestationRevision);
    const request=recordingRequest(loaded,processor);
    const bind=(raw:Record<string,any>,snapshot:typeof source)=>{
      const grader=raw.compatibility?.legacy?.processorRevision;
      if(!policy.processorApproved(grader))throw new Error('GRADER_NOT_APPROVED');
      return bindSourceGrades(raw,snapshot,loaded.statistics,processor,schedule,loaded.game.gameNumber,binder,grader);
    };
    const combine=(text:string):Unit=>{
      const raw=answerForSource(text,request.key,source);
      return {chapter,bound:bind(raw,source),context:{loaded,witnesses:raw.gradeWitnesses}};
    };
    if(sourceQualified){
      const kept=await readRecordingAnswer(input.db,source,request.key);check();
      // A kept answer the binder refuses is damaged: derive it again.
      if(kept!==null)try{return combine(kept);}catch{}
    }
    if(input.deadlineAtMs!==undefined&&Date.now()>input.deadlineAtMs)return empty();
    if(![loaded.recordedEvents,loaded.statisticsArtifact].every(sized))return empty('RECORDING_SIZE_UNKNOWN');
    if(![loaded.recordedEvents,loaded.statisticsArtifact].every(withinBudget))return empty('RECORDING_TOO_LARGE');
    const payload={snapshot:request.snapshot,events:await artifact(loaded.recordedEvents),
      statisticsArtifact:await artifact(loaded.statisticsArtifact),historicalOrder:request.historicalOrder};
    if(Buffer.byteLength(JSON.stringify(payload))>32*1024*1024)
      return empty('RECORDING_TOO_LARGE');
    let raw;
    const turn=new AbortController(),timer=input.answerByMs===undefined?undefined:
      setTimeout(()=>turn.abort(),Math.max(0,input.answerByMs-Date.now()));
    try{
      if(!sourceQualified||!policy.processorApproved(today))throw new Error('EU_SOURCE_PRODUCER_ATTESTATION_PENDING');
      raw=await (input.derive??((p,s)=>callVerifiedWorker(input.env.REPLAY_WORKER_URL!,
        '/social-hosted-grade-v1',p,{signal:s})))(payload,AbortSignal.any([signal,turn.signal]));
    }catch(error){
      check();
      if((error as {code?:unknown})?.code==='out-of-range')return empty('RECORDING_TOO_LARGE');
      return empty(sourceQualified&&policy.processorApproved(today)?'WORKER_TRANSPORT_UNAVAILABLE':'SOURCE_PRODUCER_ATTESTATION_UNAVAILABLE');
    }finally{clearTimeout(timer);}
    let text:string,result:Unit;
    try{
      if(raw.compatibility?.legacy?.processorRevision!==today)throw new Error('UNEXPECTED_WORKER');
      // The worker's own digests first, then the same answer for the live source.
      bind(raw,request.snapshot);
      text=JSON.stringify(raw);result=combine(text);
    }catch{check();throw new HttpsError('data-loss','Private social source method or actor binding did not match.');}
    // Kept even when this read has run out of time, so the next one starts further along.
    await keepRecordingAnswer(input.db,source,request.key,text);check();
    return result;
  };
  // Memory-bounded concurrency: in-flight compressed artifact bytes (each held roughly three times as base64 and JSON) never exceed the cap (one unit
  // always runs), so a mature career cannot hold several large sources at once. Results keep source order.
  const weight=(l:Current['loaded'][number])=>(l.recordedEvents?.bytes??0)+(l.statisticsArtifact?.bytes??0);
  const cap=input.inFlightByteCap??0,results:Unit[]=new Array(current.loaded.length);
  let next=0,inFlight=0,running=0;
  const worker=async()=>{
    for(;;){
      const index=next;if(index>=current.loaded.length)return;
      const w=weight(current.loaded[index]);
      if(running>0&&inFlight+w>cap){await new Promise(r=>setTimeout(r,5));check();continue;}
      next++;running++;inFlight+=w;
      try{results[index]=await unit(current.loaded[index]);}finally{running--;inFlight-=w;}
    }
  };
  const lanes=Math.max(1,Math.min(input.concurrency??1,current.loaded.length||1));
  await Promise.all(Array.from({length:lanes},()=>worker()));
  for(const r of results){
    chapters.push(r.chapter);bound.push(r.bound);
    if(r.pending)pendingSources.push(r.pending);
    if(r.context)context.set(r.bound.source.authorityRevision,r.context);
  }
  return {bound,chapters,pendingSources,context};
}

/** Derives a just accepted recording once, for its Game's players. It runs after publication and never fails it: a
 * recording it misses is derived by the first read that needs it. */
export async function deriveAcceptedRecording({db,bucket,env,actor,matchId,gameId,derive}:{db:any;bucket:any;env:NodeJS.ProcessEnv;
  actor:{playerId:string;authUid:string};matchId:string;gameId:string;derive?:Derive}){
  if(env.AOF_HOSTED_SOCIAL_PRIVATE!=='v1a')return;
  try{
    const signal=AbortSignal.timeout(90_000),check=()=>signal.throwIfAborted();
    const policy=await loadEuTestSocialPolicyV1(db,env);
    const loaded=await loadMyCurrentSocialSource({db,bucket,env,actor:{playerId:actor.playerId,authUid:actor.authUid},request:{matchId,gameId}});
    await deriveHostedSources({db,bucket,env,current:{pending:[],loaded:[loaded],scheduleOrders:[]} as unknown as Current,
      policy,binder:policy.binder,derive,signal,check});
  }catch(error){
    logger.warn('Accepted recording was not derived',{code:(error as {code?:unknown})?.code??null});
  }
}

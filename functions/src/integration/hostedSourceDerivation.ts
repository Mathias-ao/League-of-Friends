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
import type {collectMyCurrentBattleHistory} from '../queries/getMyPersonalityHistory.js';

type Current=Awaited<ReturnType<typeof collectMyCurrentBattleHistory>>;
export type DerivedContext=Map<string,{loaded:Current['loaded'][number];witnesses:Record<string,any>[]}>;
export type Derive=(payload:Record<string,any>,signal:AbortSignal)=>Promise<Record<string,any>>;

export async function deriveHostedSources(input:{db:any;bucket:any;env:NodeJS.ProcessEnv;current:Current;
  policy:{sourceQualified:(source:any,producerRevision:unknown,sourceAttestationRevision:unknown)=>boolean};
  binder:CalibratedSocialHistoryRules;derive?:Derive;signal:AbortSignal;check:()=>void;
  /** Optional, default behaviour-preserving (serial, no deadline). Sources not started by the deadline
   *  stay Pending for the affected subjects; they are never silently omitted or zero. */
  concurrency?:number;inFlightByteCap?:number;deadlineAtMs?:number}){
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
    if(!meta||!Number.isSafeInteger(meta.bytes)||meta.bytes<1||meta.bytes>16*1024*1024||
      !Number.isSafeInteger(meta.uncompressedBytes)||meta.uncompressedBytes<1||meta.uncompressedBytes>128*1024*1024)
      throw new HttpsError('resource-exhausted','Private social artifact exceeds its read budget.');
    let bytes:Buffer;
    try{[bytes]=await input.bucket.file(meta.path,{generation:String(meta.generation)}).download();
      if(bytes.length!==meta.bytes||digest(bytes)!==meta.sha256)throw new Error();
    }catch{throw new HttpsError('data-loss','Private social source integrity verification failed.');}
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
    if(input.deadlineAtMs!==undefined&&Date.now()>input.deadlineAtMs)return empty();
    const payload={snapshot:source,events:await artifact(loaded.recordedEvents),statisticsArtifact:await artifact(loaded.statisticsArtifact),
      historicalOrder:{leagueOrderKey:null,gameNumber:loaded.game.gameNumber,order:'UNKNOWN'}};
    if(Buffer.byteLength(JSON.stringify(payload))>40*1024*1024)
      throw new HttpsError('resource-exhausted','Private social transport budget exceeded.');
    let raw;
    const sourceQualified=policy.sourceQualified(source,loaded.producerRevision,loaded.sourceAttestationRevision);
    try{
      if(!sourceQualified)throw new Error('EU_SOURCE_PRODUCER_ATTESTATION_PENDING');
      raw=await (input.derive??((p,s)=>callVerifiedWorker(input.env.REPLAY_WORKER_URL!,
        '/social-hosted-grade-v1',p,{signal:s})))(payload,signal);
    }catch{
      check();
      return empty(sourceQualified?'WORKER_TRANSPORT_UNAVAILABLE':'SOURCE_PRODUCER_ATTESTATION_UNAVAILABLE');
    }
    check();
    try{return {chapter,bound:bindSourceGrades(raw,source,loaded.statistics,input.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION??'',
      schedule,loaded.game.gameNumber,binder),context:{loaded,witnesses:raw.gradeWitnesses}};}
    catch{throw new HttpsError('data-loss','Private social source method or actor binding did not match.');}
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

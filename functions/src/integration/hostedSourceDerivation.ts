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
  binder:CalibratedSocialHistoryRules;derive?:Derive;signal:AbortSignal;check:()=>void}){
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
  for(const loaded of current.loaded){
    const source=loaded.source,schedule=current.scheduleOrders.find(s=>s.battleId===source.battleId&&s.gameId===source.gameId);
    chapters.push({battleId:source.battleId,matchId:source.matchId,gameId:source.gameId,gameGuid:source.gameGuid,
      eventId:source.eventId,seasonId:source.seasonId,sourceAuthority:source.authorityRevision,
      revision:source.statisticsRevision,state:'READY',order:schedule?.order??null});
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
      check();pendingSources.push({seasonId:source.seasonId,rosterPlayerIds:source.roster.map(p=>p.playerId),
        reason:sourceQualified?'WORKER_TRANSPORT_UNAVAILABLE':'SOURCE_PRODUCER_ATTESTATION_UNAVAILABLE'});
      // A verified READY source remains a factual pair even if derivation is
      // temporarily unavailable. Empty cards are never numerical evidence.
      bound.push({source,sourceMethodRevision:digest(Buffer.from('UNAVAILABLE:'+source.authorityRevision)),
        cards:[],effects:[],inferences:[],actorWitnesses:[]});continue;
    }
    check();
    try{bound.push(bindSourceGrades(raw,source,loaded.statistics,input.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION??'',
      schedule,loaded.game.gameNumber,binder));context.set(source.authorityRevision,{loaded,witnesses:raw.gradeWitnesses});}
    catch{throw new HttpsError('data-loss','Private social source method or actor binding did not match.');}
  }
  return {bound,chapters,pendingSources,context};
}

import {gzipSync,gunzipSync} from 'node:zlib';
import {bindingDigest,digest} from '../engines/nativeRecordingIntegration.js';

type Bag=Record<string,any>;
const version='AOF_PROFILE_EVIDENCE_1';
const stamp=(s:Bag)=>bindingDigest([version,s.matchId,s.gameId,s.sourceHash,s.replayStatisticsRevision,
  s.artifactRevision,s.processorRevision,s.extraction,s.originalRecording,s.recordedEvents,s.statistics,s.playerMapping]);

// Retain the verified inputs of the Personality and Living History adapters.
// No outcome, admission decision, schedule, player score or disclosure is frozen here.
export function profileEvidence(source:Bag,raw:Bag){
  const {source:provenance,matchFacts,scope,entityCatalogVersion,participants,sharedEpisodeDelivery,
    livingHistoryEvidence,sharedEconomicEvidence,pairSocialEvidence}=raw;
  const bytes=Buffer.from(JSON.stringify({source:provenance,matchFacts,scope,entityCatalogVersion,
    participants,sharedEpisodeDelivery,livingHistoryEvidence,sharedEconomicEvidence,pairSocialEvidence}));
  const payload=gzipSync(bytes,{level:1});
  // An unusually large summary must never prevent READY publication.
  if(payload.length>850_000||bytes.length>48*1024*1024)return null;
  return {version,stamp:stamp(source),sha256:digest(payload),payload};
}

export function readProfileEvidence(row:Bag|undefined,source:Bag):Bag|null{
  if(row?.version!==version||row.stamp!==stamp(source)||!Buffer.isBuffer(row.payload)||
     row.payload.length>850_000||digest(row.payload)!==row.sha256)return null;
  try{
    const raw=JSON.parse(gunzipSync(row.payload,{maxOutputLength:48*1024*1024}).toString('utf8'));
    const slots=new Set(source.playerMapping.map((p:Bag)=>p.replaySlot));
    if(!Array.isArray(raw.participants)||raw.participants.length!==slots.size||
      raw.participants.some((p:Bag)=>!slots.has(p?.replaySlot)||p.playerId!==p.replaySlot))return null;
    return raw;
  }
  catch{return null;}
}

/** A recording that is not one, and the answer a worker would give for it: enough for the real upload, reading, names and
 * publication. No player, name or Game in it is real. */
import {build,version} from './current-evidence.mjs';
import {gzipSync} from 'node:zlib';
import {digest,NATIVE_PACKAGE,NATIVE_DELIVERY} from '../../lib/engines/nativeRecordingIntegration.js';

const revision='a'.repeat(64);
const artifact=(plain,format)=>{const bytes=gzipSync(plain);return {format,compression:'gzip',sha256:digest(bytes),bytes:bytes.length,
  uncompressedSha256:digest(plain),uncompressedBytes:plain.length,base64:bytes.toString('base64')};};
/** `facts`: genuine match facts to lay over the plain ones. */
export function recording(label,names,facts={}){
  const original=Buffer.from('synthetic recording '+label),sourceHash=digest(original),run='11111111-1111-5111-8111-111111111111';
  const players=names.map((name,i)=>({playerId:i+1,name})),provenance={};
  const header={datasetVersion:'AOF_RECORDED_EVENTS_V1',schemaVersion:'1.0.0',retentionVersion:'AOF_RECORDED_EVENTS_RETENTION_V1',layer:'decoded_observations',source:{sha256:sourceHash,bytes:original.length},
    extraction:{revision:run,extractorCodeSha256:'a'.repeat(64),decoderCodeSha256:'b'.repeat(64),parserVersion:'test'},context:{participants:players}};
  const footer={operationCount:1,initialObjectCount:0,tileCount:0,observedUntilMs:100,operationCounts:{SYNC:1},decodeStatusCounts:{complete:1},framing:'complete'};
  const events={...artifact(Buffer.from([['header',header],['sync',0,100,'complete',[]],['end',footer]].map(row=>JSON.stringify(row)+'\n').join('')),'jsonl'),datasetVersion:'AOF_RECORDED_EVENTS_V1'};
  Object.assign(provenance,{replaySha256:sourceHash,recordedEventsSha256:events.sha256,recordedEventsVersion:'AOF_RECORDED_EVENTS_V1',parserVersion:'test'});
  const plain={modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',source:{...provenance,extractionRunId:run},
    headerFieldCandidates:{'de.build':build},game:{guid:'guid '+label,recordingVersion:version},map:{},rules:{},diplomacy:{},coverage:{},players:players.map(({playerId})=>({playerId})),
    result:{qualification:'UNRESOLVED',winnerPlayerIds:null,loserPlayerIds:null},policy:{automaticResultSubmissionEnabled:false,rewardsEnabled:false,relationshipScoringEnabled:false,reputationScoringEnabled:false,rawFactsVisibleByDefault:false}};
  const matchFacts={...plain,...structuredClone(facts),source:plain.source,policy:plain.policy,result:{...facts.result,...plain.result}};
  const groups={skirmishes:[],battles:[],greatBattles:[],defensiveAssistsGiven:[],cooperativeAttacks:[]};
  const raw={coverage:{commands:'available'},statisticsSchemaVersion:'1.2.0',statisticsProjectionVersion:'AOF_RECORDED_EVENTS_STATISTICS_V1',source:{...provenance,extractionRunId:run},matchFacts,
    participants:players.map(p=>({playerId:p.playerId,replaySlot:p.playerId,military:{engagements:{}}})),
    pairSocialEvidence:{modelVersion:'AOF_PAIR_SOCIAL_EVIDENCE_V1',observations:[],incidents:[],identityNamespace:'CANONICAL_REPLAY_PLAYER_ID',gameScope:provenance,playerIds:[1,2]},
    sharedEpisodeDelivery:{version:NATIVE_DELIVERY,producerGroups:{skirmishes:[],battles:[],reinforcements:[],defensiveAssists:[],cooperativeAttacks:[]},playerRefs:players.map(p=>({playerId:p.playerId,replaySlot:p.playerId,groups})),sharedEvidence:{}}};
  return {label,original,sourceHash,answer:{contract:NATIVE_PACKAGE,state:'VERIFIED_UNPUBLISHED',originalRecordingRetentionRequired:true,processorRevision:revision,sourceHash,sourceBytes:original.length,
    sourcePlayers:players.map(p=>({replaySlot:p.playerId,sourceName:p.name})),matchFacts,recordedEvents:events,statistics:{...artifact(Buffer.from(JSON.stringify(raw)),'json'),projectionDeliveryVersion:NATIVE_DELIVERY}}};
}

/** The switches of an upload that this worker reads. */
export const uploadEnvironment=game=>({AOF_NATIVE_PLAYER_UPLOAD:'recorded-events-v1',AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST:game,AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',FUNCTIONS_EMULATOR:'true',GCLOUD_PROJECT:'demo-aof-native-replace',AOF_NATIVE_REPLAY_PROJECT:'demo-aof-native-replace',
  AOF_NATIVE_REPLAY_PROCESSOR_REVISION:revision,REPLAY_WORKER_AUTH_TOKEN:'test-only',REPLAY_WORKER_URL:'http://127.0.0.1:18765',REPLAY_BUCKET:'demo-aof-native-replace.appspot.com'});
/** A bucket in memory that never overwrites. */
export function memoryBucket(){
  const objects=new Map();
  return {file:path=>({save:async bytes=>{if(objects.has(path))throw Object.assign(new Error('exists'),{code:412});objects.set(path,Buffer.from(bytes));},
    getMetadata:async()=>{if(!objects.has(path))throw Object.assign(new Error('missing'),{code:404});return [{generation:'1',size:String(objects.get(path).length)}];},download:async()=>[objects.get(path)]})};
}

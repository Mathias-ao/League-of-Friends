/** Genuine demo sources, CONTROLLED EU authority and derivation transport.
 * Runs the actual EU consumer through a read-only policy facade. This never
 * provisions policy documents, contacts EU, or proves hosted EU/browser E2E. */
import assert from 'node:assert/strict';
import {collectMyCurrentBattleHistory} from '../../lib/queries/getMyPersonalityHistory.js';
import {euTestSourceFingerprint} from '../../lib/integration/euTestAuthority.js';
import {readMyHostedSocialProgression} from '../../lib/queries/getMyHostedSocialProgression.js';
import {EU_TEST_R,EU_TEST_R_V1,euEnv,installAuthority,attest} from './eu-test-authority-fixture.mjs';

const sharedAuthorities=new WeakMap();
/** `reader` selects the EU private consumer under the same controlled authority and transport. */
export async function readControlledEuHostedHistory(input,derived,reader=readMyHostedSocialProgression,extraEnv={}){
 assert.equal(input.env.FUNCTIONS_EMULATOR,'true');assert.match(input.env.GCLOUD_PROJECT,/^demo-/);
 const env=euEnv({AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',
  AOF_ACTIVE_NATIVE_PLAYER_READS:'1',AOF_ACTIVE_NATIVE_SOCIAL_READS:'1',
  AOF_NATIVE_REPLAY_PROCESSOR_REVISION:input.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION,...extraEnv});
 let rows=sharedAuthorities.get(input.db);
 if(!rows){rows=new Map();installAuthority(rows,EU_TEST_R_V1,env);
  // The #256 pilot preview keeps its own authority; both share one set of source reviews.
  installAuthority(rows,EU_TEST_R,env,rows.get(EU_TEST_R_V1.runtimePath).sourceReviews);sharedAuthorities.set(input.db,rows);}
 const current=await collectMyCurrentBattleHistory({...input,maxOwnGames:8,includeScheduleOrder:true});
 const reviews=rows.get(EU_TEST_R_V1.runtimePath).sourceReviews;
 let attestationsCurrent=true;
 for(const item of current.loaded){
  // ONE shared record per original, never regenerated per requesting owner.
  const fingerprint=euTestSourceFingerprint(item.source,item.sourceAttestationRevision);
  if(!reviews[item.source.sourceHash])reviews[item.source.sourceHash]=attest(item.source,env,{},item.sourceAttestationRevision);
  else if(reviews[item.source.sourceHash].sourceFingerprint!==fingerprint)attestationsCurrent=false;
 }
 const snap=path=>({ref:{path},data:()=>structuredClone(rows.get(path))});
 const db={doc:path=>rows.has(path)?{path,get:async()=>snap(path)}:input.db.doc(path),
  collection:(...args)=>input.db.collection(...args),
  runTransaction:(fn,options)=>input.db.runTransaction(tx=>{
   const get=ref=>rows.has(ref.path)?Promise.resolve(snap(ref.path)):tx.get(ref);
   return fn({get,getAll:(...args)=>Promise.all(args.filter(ref=>ref.path).map(get))});
  },options)};
 const response=await reader({...input,db,env,derive:async payload=>{
  // The hosted reader asks for the recording alone, which only a worker can answer.
  const raw=derived.get(payload.snapshot.authorityRevision)??await derived.worker?.(payload);
  if(!raw)throw Error('CONTROLLED_MISSING_DERIVATION');return raw;
 }});
 return {response,attestationsCurrent};
}

/** Owner-scoped Match discovery against the Firestore emulator, adversarially: omitted and mis-indexed Matches,
 * creations and deletions outside the writers, delayed drift triggers, incomplete or malformed coverage, concurrent
 * changes during a read and the bounded explicit refusal. Synthetic documents; not hosted proof. */
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {participantIdsOrThrow} from '../lib/domain/matchParticipants.js';
import {countCreatedMatches,discoverOwnMatches,discoveryMode,indexFenceHolds} from '../lib/services/ownMatchDiscovery.js';
import {recordMatchIndexCoverage,COVERAGE_CONFIRMATION,COVERAGE_PATH,driftPath} from '../lib/services/participantIndexCoverage.js';
import {collectMyCurrentBattleHistory} from '../lib/queries/getMyPersonalityHistory.js';

assert.match(process.env.GCLOUD_PROJECT??'',/^demo-/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
const roster=(...ids)=>ids.map((playerId,i)=>({playerId,team:i+1,slot:i+1}));
const body=(ids,extra={})=>({seasonId:'S1',eventId:'e1',participants:roster(...ids),participantIds:participantIdsOrThrow(roster(...ids)),...extra});
/** An upgraded writer: the create and its fence count commit together. */
const create=(id,ids)=>db.runTransaction(async tx=>{countCreatedMatches(db,tx,1);tx.create(db.doc('matches/'+id),body(ids));});
const read=target=>target.get();
const discover=async(mode,max)=>{const found=await discoverOwnMatches(db,'a',mode,read,max);return [found.source,found.docs.map(d=>d.id).sort()];};
const certify=async()=>{const result=await recordMatchIndexCoverage(db,{AOF_PARTICIPANT_INDEX_BACKFILL:'v1'},{confirm:COVERAGE_CONFIRMATION},
  // Certify "later" than any marker left by an earlier scenario.
  {now:()=>Date.now()+60_000});assert.equal(result.recorded,true,JSON.stringify(result));};

assert.equal(discoveryMode({AOF_PARTICIPANT_HISTORY_DISCOVERY:'indexed'}),null,'indexed cannot be configured');
await create('m1',['a','b']);await create('m2',['a','c']);await create('m3',['b','c']);

// No coverage: the indexed mode is just the complete scan.
assert.deepEqual(await discover('indexed'),['COMPLETE_SCAN',['m1','m2']]);
await certify();
assert.deepEqual(await discover('indexed'),['INDEX',['m1','m2']]);
// Upgraded creations keep the fence holding.
await create('m4',['a','d']);
assert.deepEqual(await discover('indexed'),['INDEX',['m1','m2','m4']]);

// A Match created outside the writers, with no index and before any trigger ran, would be omitted by the query:
// the count fence sees it in the same read and falls back to the complete scan, which includes it.
await db.doc('matches/rogue').set({seasonId:'S1',participants:roster('a','z')});
assert.equal(await indexFenceHolds(db,read),false);
assert.deepEqual(await discover('indexed'),['COMPLETE_SCAN',['m1','m2','m4','rogue']]);
await db.doc('matches/rogue').delete();
assert.deepEqual(await discover('indexed'),['INDEX',['m1','m2','m4']]);
// A deletion outside the writers breaks the fence too.
await db.doc('matches/m3').delete();
assert.deepEqual(await discover('indexed'),['COMPLETE_SCAN',['m1','m2','m4']]);
await certify();

// Malformed or incomplete coverage is never trusted.
const good=(await db.doc(COVERAGE_PATH).get()).data();
for(const broken of [{...good,version:'old'},{...good,status:'PARTIAL'},{...good,matchCount:'3'},{...good,createdAtScan:undefined},
  {...good,createdAtScan:good.createdAtScan+1000},{...good,scanStartedAtMs:null},{}]){
  await db.doc(COVERAGE_PATH).set(JSON.parse(JSON.stringify(broken)));
  assert.equal(await indexFenceHolds(db,read),false,JSON.stringify(broken));
}
await db.doc(COVERAGE_PATH).set(good);
assert.equal(await indexFenceHolds(db,read),true);

// A returned Match whose index disagrees with its roster disproves the whole index.
await db.doc('matches/m1').update({participantIds:['a','q']});
assert.equal((await discover('indexed'))[0],'COMPLETE_SCAN');
await db.doc('matches/m1').update({participantIds:['a','b']});

// STATED LIMIT: an in-place roster edit outside the writers, before its delayed trigger, is not seen synchronously.
await create('m5',['b','c']);
await db.doc('matches/m5').update({participants:roster('a','c')});
assert.deepEqual(await discover('indexed'),['INDEX',['m1','m2','m4']],'omitted until the trigger: the documented residual');
assert.deepEqual((await discover('complete-scan'))[1],['m1','m2','m4','m5'],'the complete scan is never fooled');
// The delayed trigger then revokes, and every later read is complete again.
await db.doc(driftPath('m5')).set({lastDriftAtMs:Date.now()+120_000,matchId:'m5',state:'STALE'});
assert.deepEqual(await discover('indexed'),['COMPLETE_SCAN',['m1','m2','m4','m5']]);

// Above the scan bound without a holding fence: explicit refusal, never a truncated list.
await assert.rejects(discover('complete-scan',3),e=>e.code==='resource-exhausted');

// The collector: owner-scoped token. Unrelated growth during a read no longer aborts it; a relevant change still does.
await db.recursiveDelete(db.collection('matches'));
await db.doc('players/a').set({membershipStatus:'ACTIVE'});await db.doc('authLinks/ua').set({playerId:'a'});
await db.doc('events/e1').set({seasonId:'S1',officialMatchIds:[],warmupMatchIds:[]});await db.doc('seasons/S1').set({status:'ACTIVE'});
await db.doc('matches/own').set(body(['a','b'],{format:'ONE_V_ONE',status:'COMPLETED'}));
await db.doc('matches/own/games/G1').set({gameNumber:1,status:'READY',players:roster('a','b')});
const env={AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',AOF_PARTICIPANT_HISTORY_DISCOVERY:'complete-scan',
  GCLOUD_PROJECT:process.env.GCLOUD_PROJECT,FUNCTIONS_EMULATOR:'true'};
const collect=()=>collectMyCurrentBattleHistory({db,bucket:{},actor:{playerId:'a',authUid:'ua'},request:{},env});
let current=await collect();
await db.doc('matches/unrelated').set(body(['x','y']));
await current.revalidate(async()=>{});
await db.doc('matches/own2').set(body(['a','c'],{format:'ONE_V_ONE',status:'READY'}));
await assert.rejects(current.revalidate(async()=>{}),e=>e.code==='aborted');
current=await collect();
await db.doc('matches/own').update({participants:roster('b','c'),participantIds:['b','c']});
await assert.rejects(current.revalidate(async()=>{}),e=>e.code==='aborted','removed from an own Match');
console.log('own match discovery emulator: fence, fallback, stated residual, bound and owner-scoped token proven');

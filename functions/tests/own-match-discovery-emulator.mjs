/** Owner-scoped Match discovery against the Firestore emulator: completeness from rosters whatever the index says,
 * the bounded explicit refusal and the owner-scoped change token. Synthetic documents; not hosted proof. */
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {discoverOwnMatches,discoveryMode} from '../lib/services/ownMatchDiscovery.js';
import {collectMyCurrentBattleHistory} from '../lib/queries/getMyPersonalityHistory.js';

assert.match(process.env.GCLOUD_PROJECT??'',/^demo-/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
const roster=(...ids)=>ids.map((playerId,i)=>({playerId,team:i+1,slot:i+1}));
const body=(ids,extra={})=>({seasonId:'S1',eventId:'e1',participants:roster(...ids),...extra});
const discover=async max=>(await discoverOwnMatches(db,'a',target=>target.get(),max)).map(d=>d.id).sort();

assert.equal(discoveryMode({}),null);
assert.equal(discoveryMode({AOF_PARTICIPANT_HISTORY_DISCOVERY:'indexed'}),null,'indexed cannot be configured');
assert.equal(discoveryMode({AOF_PARTICIPANT_HISTORY_DISCOVERY:'complete-scan'}),'complete-scan');

// Missing, stale and absent index entries never decide what is found.
await db.doc('matches/m1').set(body(['a','b'],{participantIds:['a','b']}));
await db.doc('matches/m2').set(body(['a','c']));
await db.doc('matches/m3').set(body(['b','c'],{participantIds:['a']}));
await db.doc('matches/m4').set(body(['a','d'],{participantIds:['x']}));
assert.deepEqual(await discover(),['m1','m2','m4']);
// More than one page, then above the bound: explicit refusal, never a truncated list.
const batch=db.batch();for(let i=0;i<205;i++)batch.set(db.doc('matches/z'+String(i).padStart(3,'0')),body(['x','y']));await batch.commit();
assert.deepEqual(await discover(),['m1','m2','m4']);
await assert.rejects(discover(3),e=>e.code==='resource-exhausted');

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
await db.doc('matches/own').update({participants:roster('b','c')});
await assert.rejects(current.revalidate(async()=>{}),e=>e.code==='aborted','removed from an own Match');
// The existing Battle limit holds for own Battles under discovery.
const many=db.batch();for(let i=0;i<256;i++)many.set(db.doc('matches/cap'+String(i).padStart(3,'0')),body(['a','e'],{status:'CANCELLED'}));await many.commit();
await assert.rejects(collect(),e=>e.code==='resource-exhausted'&&/Battle limit/.test(e.message));
console.log('own match discovery emulator: roster completeness, bound and owner-scoped token proven');

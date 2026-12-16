import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {myCouncil} from '../lib/queries/myCouncil.js';
assert.equal(process.env.GCLOUD_PROJECT,'demo-aof-council');
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
Object.assign(process.env,{AOF_COUNCIL:'preview-v1',FUNCTIONS_EMULATOR:'true',
 FIREBASE_STORAGE_EMULATOR_HOST:'127.0.0.1:9199',REPLAY_WORKER_URL:'http://127.0.0.1:8999',
 AOF_INT_V1_PRIVATE_READS:'source-v1',AOF_INT_V1_PRIVATE_HISTORY:'battle-v1',AOF_SOCIAL_E2E_PRIVATE_PROGRESS:'pilot-v1'});
const eventId='test-event',match=db.doc('matches/main');
for(const playerId of ['author','other','third','outsider']){
 await db.doc('players/'+playerId).set({membershipStatus:'ACTIVE',role:'PLAYER'});
 await db.doc('authLinks/'+playerId).set({playerId});
}
const event=db.doc('events/'+eventId);
await event.set({status:'COMPLETED',seasonId:'season',officialMatchIds:['main']});
await match.set({eventId,seasonId:'season',status:'COMPLETED',scoringSnapshot:{rules:{act:'MAIN'}},
 participants:['author','other','third'].map(playerId=>({playerId})),
 canonicalResult:{revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:['other']}});
const call=(uid,seal)=>myCouncil.run({auth:{uid},data:seal?{eventId,seal}:{eventId}});
await assert.rejects(call(null),{code:'unauthenticated'});
const unlisted=db.doc('matches/unlisted');
await unlisted.set({...(await match.get()).data(),participants:[{playerId:'outsider'},{playerId:'other'}]});
await assert.rejects(call('outsider'),{code:'failed-precondition'});
await unlisted.update({activeResultDisputeId:'irrelevant'});
await event.update({officialMatchIds:['main','missing']});
await assert.rejects(call('author'),{code:'failed-precondition'});
await event.update({officialMatchIds:['main'],warmupMatchIds:['main']});
await assert.rejects(call('author'),{code:'failed-precondition'});
await event.update({warmupMatchIds:[]});
const {choices}=await call('author');
assert.equal(choices.length,2);
const results=await Promise.allSettled(choices.map(c=>call('author',c)));
assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
const saved=await call('author');
assert.equal(saved.state,'SEALED');
assert.deepEqual(await call('author',saved.choices[0]),saved);
assert.equal((await call('other')).state,'OPEN');
assert.equal((await db.collection('privateCouncil').get()).size,1);
await match.update({'canonicalResult.revision':2});
assert.equal((await call('author')).state,'STALE');
await match.update({activeResultDisputeId:'dispute'});
await assert.rejects(call('author'),{code:'failed-precondition'});
await db.doc('players/author').update({membershipStatus:'SUSPENDED'});
await assert.rejects(call('author'),{code:'permission-denied'});
console.log('Council emulator passed');

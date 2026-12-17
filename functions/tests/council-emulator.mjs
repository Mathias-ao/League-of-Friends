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
// Other career Games cannot consume the scoped Event budget.
const {collectMyCurrentBattleHistory}=await import('../lib/queries/getMyPersonalityHistory.js');
const unrelated=db.doc('matches/old');
await unrelated.set({status:'COMPLETED',participants:[{playerId:'author'}]});
for(let i=1;i<=9;i++)await unrelated.collection('games').doc('g'+i).set({gameNumber:i});
const scoped=await collectMyCurrentBattleHistory({actor:{playerId:'author',authUid:'author'},request:{},env:process.env,
 db,bucket:{},includeScheduleOrder:true,officialBattleIds:['main']});
assert.equal(scoped.coverage.scannedLeagueBattles,1);
assert.equal(scoped.coverage.ownGames,0);
const base=await call('author');
assert.deepEqual(await myCouncil.run({auth:{uid:'author'},data:{eventId,details:true}}),base);
assert.equal(base.detailsAvailable,false);
assert.ok(base.choices.every(c=>c.name==='Honourable Conduct'));
const {choices}=base;
assert.equal(choices.length,2);
const results=await Promise.allSettled(choices.map(c=>call('author',c)));
assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
const saved=await call('author');
assert.equal(saved.state,'SEALED');
assert.deepEqual(await call('author',saved.choices[0]),saved);
assert.equal((await call('other')).state,'OPEN');
assert.equal((await db.collection('privateCouncil').get()).size,1);
await match.update({'canonicalResult.revision':2});
assert.equal((await call('author')).state,'SEALED','universal seal is roster-based, independent of recording and outcome revisions');
await match.update({activeResultDisputeId:'dispute'});
await assert.rejects(call('author'),{code:'failed-precondition'});
await db.doc('players/author').update({membershipStatus:'SUSPENDED'});
await assert.rejects(call('author'),{code:'permission-denied'});


// Controlled disclosure and post-binding probes. Every actual read/write uses the demo emulator.
import {Timestamp} from 'firebase-admin/firestore';
import {serveCouncil} from '../lib/queries/myCouncil.js';
import {bound,bind} from './support/recording-history-fixture.mjs';
import {euEnv} from './support/eu-test-authority-fixture.mjs';
const actor={playerId:'p2',authUid:'p2'};
await db.doc('players/p2').set({membershipStatus:'ACTIVE'});
await db.doc('authLinks/p2').set({playerId:'p2'});
await db.doc('events/e1').set({status:'COMPLETED',seasonId:'s1',officialMatchIds:['b1']});
await db.doc('matches/b1').set({eventId:'e1',seasonId:'s1',status:'COMPLETED',scoringSnapshot:{rules:{act:'MAIN'}},
 participants:[{playerId:'p1'},{playerId:'p2'}],
 canonicalResult:{revision:1,source:'ADMIN_RESOLVED',type:'PLAYER_WIN',winningPlayerIds:['p1']}});
const env=euEnv({AOF_COUNCIL:'private-e2e-v1',AOF_COUNCIL_DISCLOSURE:'after-opening-v1'});
const approval=db.doc('privateCouncil/disclosure-e1');
await approval.set({version:'COUNCIL_DISCLOSURE_V1',projectId:env.GCLOUD_PROJECT,status:'APPROVED',decisionRef:'isolated-test',
 incomingR2B1G2:true,eventId:'e1',readers:['p2'],socialPolicyRevision:'fixture',
 startsAt:Timestamp.fromMillis(1),expiresAt:Timestamp.fromMillis(Date.now()+300000)});
let calls=0,available=true,qualified=true,withdraw=false;
const collect=async(_input,_controller,_started,_check,ids)=>{
 calls++;assert.deepEqual(ids,['b1']);
 if(!available)throw Error('withheld detail');
 if(withdraw)await approval.update({status:'REVOKED'});
 const rows=[bound(1)];
 return {bound:rows,qualified:id=>bind(rows,()=>qualified,id),pendingSources:[],
  current:{progressionExcludedBattles:[],revalidate:fn=>db.runTransaction(fn)},
  policy:{revision:'fixture',revalidate:async()=>{if(expireDuringPolicy)clock=expiresAt;}}};
};
let clock=Date.now(),expireDuringPolicy=false;
const expiresAt=(await approval.get()).data().expiresAt.toMillis();
const read=(payload={details:true})=>serveCouncil(actor,{eventId:'e1',...payload},env,collect,()=>clock);
assert.equal((await read()).choices.length,1);
assert.equal(calls,0,'approval alone cannot lift the veil');
await db.doc('leagueState/singleton').set({personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',
 status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'isolated-test',openedAt:Timestamp.fromMillis(1)}});
available=false;
const partial=await read();
assert.ok(partial.pending);assert.equal(partial.choices.length,1);
available=true;qualified=false;
const negative=await read();assert.equal(negative.pending,false);assert.equal(negative.choices.length,1);
qualified=true;
const offered=await read();
const seal=offered.choices.find(c=>c.name==='Worthy Adversary');assert.ok(seal);
expireDuringPolicy=true;clock=expiresAt-1;
const late=await read();
assert.deepEqual(late.choices.map(c=>c.name),['Honourable Conduct']);
clock=expiresAt-1;
await assert.rejects(read({seal}));
expireDuringPolicy=false;clock=Date.now();
assert.equal((await read()).state,'OPEN','no conditional write after expiry');
assert.equal((await read({seal})).state,'SEALED');
assert.equal((await read({seal})).state,'SEALED');
qualified=false;assert.equal((await read()).state,'STALE');
qualified=true;withdraw=true;
const closed=await read();
assert.equal(closed.state,'HELD');assert.deepEqual(closed.choices,[]);
assert.equal(closed.detailsAvailable,false);
await assert.rejects(read({seal}));
console.log('Council emulator passed');

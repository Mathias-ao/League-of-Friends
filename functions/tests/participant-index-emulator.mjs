/** The Match `participantIds` index against the Firestore emulator: array-contains with deterministic pagination
 * beyond the old 256-Match league cap, roster correction in one transaction, the read-only audit over mixed
 * coverage, and the real Formal Duel writer. Synthetic documents; not hosted proof and not a migration. */
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {canonicalParticipantIds,participantIdsOrThrow} from '../lib/domain/matchParticipants.js';
import {auditMatchParticipantIndex} from '../lib/commands/admin/auditMatchParticipantIndex.js';

assert.match(process.env.GCLOUD_PROJECT??'',/^demo-/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
const roster=(...ids)=>ids.map((playerId,i)=>({playerId,team:i+1,slot:i+1}));
const put=(id,ids,withIndex=true)=>db.doc('matches/'+id).set({seasonId:'S1',participants:roster(...ids),
  ...(withIndex?{participantIds:participantIdsOrThrow(roster(...ids))}:{})});

// 300 unrelated Battles (more than the old league cap) and 70 involving 'a' (more than the old 64-Game cap), mixed rosters.
const writes=[];
for(let i=0;i<300;i++)writes.push(put('x'+String(i).padStart(4,'0'),['p'+(i%7),'q'+(i%5)]));
for(let i=0;i<70;i++)writes.push(put('a'+String(i).padStart(4,'0'),i%2?['a','b','c']:['z','a']));
await Promise.all(writes);

const own=async(playerId,cap=25)=>{
  const ids=[];let after=null,pages=0;
  for(;;){
    let q=db.collection('matches').where('participantIds','array-contains',playerId).orderBy('__name__').limit(cap);
    if(after)q=q.startAfter(after);
    const page=await q.get();pages++;ids.push(...page.docs.map(d=>d.id));
    if(page.size<cap)return {ids,pages};
    after=page.docs.at(-1);
  }
};
const first=await own('a');
assert.equal(first.ids.length,70,'every own Battle is returned');
assert.equal(new Set(first.ids).size,70,'no duplicates across pages');
assert.deepEqual(first.ids,[...first.ids].sort(),'deterministic id order');
assert.equal(first.pages,3,'25+25+20 across pages');
assert.equal((await own('nobody')).ids.length,0);
assert.equal((await own('p3',50)).ids.every(id=>id.startsWith('x')),true);

// Unrelated growth does not change what 'a' reads; a relevant insert does.
await put('x9999',['m','n']);
assert.equal((await own('a')).ids.length,70);
await put('a9999',['a','d']);
assert.equal((await own('a')).ids.length,71);

// Roster correction: removing and adding a player moves the Match between players in one transaction.
await db.runTransaction(async tx=>{
  const ref=db.doc('matches/a0001'),row=(await tx.get(ref)).data();
  const next=row.participants.filter(p=>p.playerId!=='a').concat({playerId:'e',team:9,slot:9});
  tx.update(ref,{participants:next,participantIds:participantIdsOrThrow(next)});
});
const afterA=(await own('a')).ids,afterE=(await own('e')).ids;
assert.ok(!afterA.includes('a0001')&&afterE.includes('a0001'));
assert.equal(afterA.length,70);

// The audit over mixed coverage, through real pagination on the emulator.
await db.doc('matches/legacy1').set({seasonId:'S0',participants:roster('a','b')});
await db.doc('matches/stale1').set({seasonId:'S1',participants:roster('a','b'),participantIds:['a']});
const total={};let cursor=null,scanned=0;
for(;;){
  const page=await auditMatchParticipantIndex(db,{AOF_PARTICIPANT_INDEX_AUDIT:'v1'},{pageSize:100,after:cursor});
  scanned+=page.scanned;for(const [k,v] of Object.entries(page.counts))total[k]=(total[k]??0)+v;
  if(page.done)break;cursor=page.nextCursor;
}
assert.equal(scanned,300+71+1+2);
assert.equal(total.MISSING,1);assert.equal(total.STALE,1);assert.equal(total.CORRECT,scanned-2);

// The real Formal Duel writer indexes the Match it creates.
const {runDuelLifecycle,seeds}=await import('./support/duel-lifecycle-scenario.mjs');
for(const [path,data] of seeds())await db.doc(path).set(data);
await runDuelLifecycle({db,get:async path=>(await db.doc(path).get()).data(),
  seed:(path,data)=>db.doc(path).set(data),merge:(path,patch)=>db.doc(path).set(patch,{merge:true})});
const duels=(await db.collection('matches').where('warRoomContractId','!=',null).get()).docs;
assert.ok(duels.length>=1);
for(const doc of duels)assert.deepEqual(doc.data().participantIds,canonicalParticipantIds(doc.data().participants));
console.log('participant index emulator: indexing, pagination, correction, audit and the Duel writer proven');

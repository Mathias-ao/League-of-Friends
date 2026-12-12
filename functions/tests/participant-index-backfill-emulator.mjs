/** The participant-index migration tooling against the Firestore emulator: legacy Matches without the index, a real
 * concurrent roster correction while the backfill applies, idempotence, the coverage authority and its drift
 * revocation, and the indexed query returning every own Battle afterwards. Synthetic; not a hosted migration. */
import assert from 'node:assert/strict';
import {db} from '../lib/config/firebase.js';
import {canonicalParticipantIds,classifyParticipantIndex,participantIdsOrThrow} from '../lib/domain/matchParticipants.js';
import {backfillMatchParticipantIndex,BACKFILL_CONFIRMATION} from '../lib/services/participantIndexBackfill.js';
import {coverageCurrent,recordMatchIndexCoverage,COVERAGE_CONFIRMATION,COVERAGE_PATH,DRIFT_PATHS,driftPath} from '../lib/services/participantIndexCoverage.js';

assert.match(process.env.GCLOUD_PROJECT??'',/^demo-/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):[0-9]+$/);
const env={AOF_PARTICIPANT_INDEX_BACKFILL:'v1'};
const drifts=async()=>(await Promise.all(DRIFT_PATHS.map(path=>db.doc(path).get()))).map(row=>row.data());
const roster=(...ids)=>ids.map((playerId,i)=>({playerId,team:i+1,slot:i+1}));
const apply=(after=null,hooks={})=>backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION,pageSize:40,after},hooks);
const sweep=async hooks=>{let after=null;const total={written:0,unindexable:0,alreadyCorrect:0,changedSincePlanned:0};
  for(;;){const page=await apply(after,hooks);for(const key of Object.keys(total))total[key]+=page.counts[key];if(page.done)return total;after=page.nextCursor;}};

// 150 legacy Matches (no index), 20 already indexed, 3 unindexable; player 'a' is in 60 of the legacy ones.
const writes=[];
for(let i=0;i<150;i++)writes.push(db.doc('matches/legacy'+String(i).padStart(4,'0')).set({seasonId:'S0',participants:i<60?roster('a','b'):roster('c','d')}));
for(let i=0;i<20;i++)writes.push(db.doc('matches/new'+String(i).padStart(4,'0')).set({seasonId:'S1',participants:roster('a','e'),participantIds:participantIdsOrThrow(roster('a','e'))}));
for(let i=0;i<3;i++)writes.push(db.doc('matches/odd'+i).set({seasonId:'S0',participants:[]}));
await Promise.all(writes);

// Dry run reports everything and writes nothing.
const dry=await backfillMatchParticipantIndex(db,env,{pageSize:100});
assert.equal(dry.mode,'DRY_RUN');assert.equal((await db.doc('matches/legacy0000').get()).data().participantIds,undefined);

// Coverage cannot be certified while legacy Matches exist.
const refused=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION});
assert.deepEqual([refused.recorded,refused.reason],[false,'NOT_COMPLETE']);

// A real concurrent correction: while the backfill applies, a transaction moves 'a' out of legacy0005 and 'f' in.
let corrected=false;
const total=await sweep({beforeWrite:async id=>{
  if(id==='legacy0005'&&!corrected){corrected=true;
    await db.runTransaction(async tx=>{
      const ref=db.doc('matches/legacy0005'),row=(await tx.get(ref)).data();
      const next=row.participants.filter(p=>p.playerId!=='a').concat({playerId:'f',team:9,slot:9});
      tx.update(ref,{participants:next,participantIds:participantIdsOrThrow(next)});
    });}}});
assert.equal(total.written+total.changedSincePlanned,150,'every legacy Match is handled exactly once');
assert.equal(total.changedSincePlanned,1,'the corrected Match was already correct when the backfill reached it');
assert.equal(total.unindexable,3,'unindexable rosters are reported, never guessed');
const corrected5=(await db.doc('matches/legacy0005').get()).data();
assert.deepEqual(corrected5.participantIds,['b','f'],'the correction wins; the backfill did not resurrect the old roster');

// Idempotent: a second sweep writes nothing.
assert.equal((await sweep()).written,0);

// Every classified Match is now correct except the three unindexable ones, so coverage still refuses...
const stillRefused=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION});
assert.equal(stillRefused.recorded,false);assert.equal(stillRefused.counts.NO_PARTICIPANTS,3);
// ...until the Organiser resolves them (here: removed), after which a clean scan is certified.
for(let i=0;i<3;i++)await db.doc('matches/odd'+i).delete();
const certified=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION});
assert.deepEqual([certified.recorded,certified.revision,certified.scanned],[true,1,170]);
const coverage=(await db.doc(COVERAGE_PATH).get()).data();
assert.equal(coverageCurrent(coverage,await drifts()),true);

// A later write that bypasses the index leaves a drift marker that revokes the coverage.
await db.doc('matches/rogue').set({seasonId:'S1',participants:roster('a','z')});
await db.doc(driftPath('rogue')).set({lastDriftAtMs:Date.now()+1000,matchId:'rogue',state:'MISSING'});
assert.equal(coverageCurrent(coverage,await drifts()),false);
assert.equal(classifyParticipantIndex((await db.doc('matches/rogue').get()).data()),'MISSING');

// The indexed query now returns every own Battle for 'a' (59 legacy + 20 new; legacy0005 moved away), with no omissions.
await sweep();
const ids=[];let after=null;
for(;;){
  let q=db.collection('matches').where('participantIds','array-contains','a').orderBy('__name__').limit(30);
  if(after)q=q.startAfter(after);
  const page=await q.get();ids.push(...page.docs.map(d=>d.id));
  if(page.size<30)break;after=page.docs.at(-1);
}
assert.equal(ids.length,59+20+1,'59 legacy + 20 new + the formerly rogue Match, once backfilled');
assert.ok(!ids.includes('legacy0005'));assert.equal(new Set(ids).size,ids.length);
for(const id of ids)assert.ok(canonicalParticipantIds((await db.doc('matches/'+id).get()).data().participants).includes('a'));
console.log('participant index backfill emulator: legacy coverage, concurrent correction, idempotence and coverage fencing proven');

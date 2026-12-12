import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {classifyParticipantIndex} from '../lib/domain/matchParticipants.js';
import {backfillMatchParticipantIndex,BACKFILL_CONFIRMATION} from '../lib/services/participantIndexBackfill.js';
import {coverageCurrent,driftOf,driftPath,DRIFT_PATHS,recordMatchIndexCoverage,COVERAGE_CONFIRMATION,COVERAGE_VERSION,DRIFT_MARGIN_MS} from '../lib/services/participantIndexCoverage.js';

const roster=(...ids)=>ids.map((playerId,i)=>({playerId,team:i+1,slot:i+1}));
const env={AOF_PARTICIPANT_INDEX_BACKFILL:'v1'};
const seed=rows=>memoryFirestore(rows.map(([id,data])=>['matches/'+id,data]));
const match=id=>db.collection('matches').doc(id);
const data=async id=>(await match(id).get()).data();
const fixture=()=>seed([
  ['m1',{participants:roster('b','a'),participantIds:['a','b'],seasonId:'S1'}],
  ['m2',{participants:roster('b','a'),seasonId:'S1'}],
  ['m3',{participants:roster('a','c'),participantIds:['z'],seasonId:'S1'}],
  ['m4',{participants:roster('a','c'),participantIds:'a,c',seasonId:'S1'}],
  ['m5',{participants:[],seasonId:'S1'}],
]);

test('the backfill is default off and validates its options; applying needs the exact confirmation',async()=>{
  fixture();
  await assert.rejects(backfillMatchParticipantIndex(db,{},{}),e=>e.code==='failed-precondition');
  await assert.rejects(backfillMatchParticipantIndex(db,env,{repair:1}),e=>e.code==='invalid-argument');
  await assert.rejects(backfillMatchParticipantIndex(db,env,{apply:'yes'}),e=>e.code==='invalid-argument');
  await assert.rejects(backfillMatchParticipantIndex(db,env,{apply:true}),e=>e.code==='failed-precondition');
  await assert.rejects(backfillMatchParticipantIndex(db,env,{pageSize:101}),e=>e.code==='invalid-argument');
  await assert.rejects(backfillMatchParticipantIndex(db,env,{after:'../x'}),e=>e.code==='invalid-argument');
});

test('a dry run plans and reports but writes nothing',async()=>{
  fixture();
  const before=JSON.stringify([await data('m2'),await data('m3'),await data('m4')]);
  const run=await backfillMatchParticipantIndex(db,env,{});
  assert.equal(run.mode,'DRY_RUN');
  assert.deepEqual(run.counts,{alreadyCorrect:1,planned:3,written:0,unindexable:1,changedSincePlanned:0});
  assert.deepEqual(run.planned,['m2','m3','m4']);assert.deepEqual(run.unindexable,['m5']);
  assert.equal(JSON.stringify([await data('m2'),await data('m3'),await data('m4')]),before);
});

test('apply writes only participantIds, is idempotent, paginates and never guesses an unindexable roster',async()=>{
  fixture();
  const audits=[];
  const total={written:0,unindexable:0,alreadyCorrect:0};let after=null;
  for(;;){
    const page=await backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION,pageSize:2,after},{audit:(tx,entry)=>audits.push(entry.matchId)});
    for(const key of Object.keys(total))total[key]+=page.counts[key];
    if(page.done)break;after=page.nextCursor;
  }
  assert.deepEqual(total,{written:3,unindexable:1,alreadyCorrect:1});
  assert.deepEqual(audits.sort(),['m2','m3','m4'],'one audit entry per written Match, in that write');
  assert.deepEqual(await data('m2'),{participants:roster('b','a'),seasonId:'S1',participantIds:['a','b']},'only participantIds was added');
  assert.deepEqual((await data('m3')).participantIds,['a','c']);assert.deepEqual((await data('m4')).participantIds,['a','c']);
  assert.equal((await data('m5')).participantIds,undefined,'an unindexable roster is left alone');
  const again=await backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION});
  assert.equal(again.counts.written,0,'a second run changes nothing');assert.equal(again.counts.alreadyCorrect,4);
});

test('a roster corrected after planning wins: the index is re-derived from the current roster, never the planned one',async()=>{
  fixture();
  const run=await backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION},{
    beforeWrite:async id=>{if(id==='m2')await match('m2').update({participants:roster('a','d')});}});
  assert.deepEqual((await data('m2')).participantIds,['a','d']);
  assert.equal(classifyParticipantIndex(await data('m2')),'CORRECT');
  assert.equal(run.counts.written,3);
  // A Match that became correct through an upgraded writer before the backfill reached it is not rewritten.
  fixture();
  const racing=await backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION},{
    beforeWrite:async id=>{if(id==='m3')await match('m3').update({participantIds:['a','c']});}});
  assert.equal(racing.counts.changedSincePlanned,1);assert.equal(racing.counts.written,2);
});

test('coverage is recorded only from a complete clean scan, versioned, and revoked by any later drift',async()=>{
  fixture();
  const refuse=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION});
  assert.equal(refuse.recorded,false);assert.equal(refuse.reason,'NOT_COMPLETE');
  assert.equal((await db.collection('matchIndexCoverage').doc('current').get()).exists,false,'nothing certified');
  await assert.rejects(recordMatchIndexCoverage(db,env,{}),e=>e.code==='failed-precondition');
  await assert.rejects(recordMatchIndexCoverage(db,{},{confirm:COVERAGE_CONFIRMATION}),e=>e.code==='failed-precondition');

  seed([['a1',{participants:roster('a','b'),participantIds:['a','b']}],['a2',{participants:roster('c','d'),participantIds:['c','d']}]]);
  let clock=1_000_000;
  const first=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION},{now:()=>clock});
  assert.deepEqual([first.recorded,first.revision,first.scanned],[true,1,2]);
  const record=(await db.collection('matchIndexCoverage').doc('current').get()).data();
  assert.deepEqual([record.version,record.status,record.matchCount,record.scanStartedAtMs],[COVERAGE_VERSION,'COMPLETE',2,1_000_000]);
  assert.equal(coverageCurrent(record,null),true);
  assert.equal(coverageCurrent(record,{lastDriftAtMs:1_000_000-DRIFT_MARGIN_MS-1}),true,'drift well before the scan is covered by it');
  assert.equal(coverageCurrent(record,{lastDriftAtMs:1_000_000}),false,'drift at or after the scan revokes');
  assert.equal(coverageCurrent({...record,version:'old'},null),false);assert.equal(coverageCurrent(null,null),false);
  const second=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION},{now:()=>clock+60_000});
  assert.equal(second.revision,2,'revisions advance');
});

test('a write that bypasses the index during the scan is refused, not certified',async()=>{
  seed([['a1',{participants:roster('a','b'),participantIds:['a','b']}]]);
  const result=await recordMatchIndexCoverage(db,env,{confirm:COVERAGE_CONFIRMATION},{now:()=>5_000_000,
    afterScan:async()=>{await db.collection('matchIndexCoverage').doc('drift-3').set({lastDriftAtMs:5_000_100,matchId:'x',state:'MISSING'});}});
  assert.deepEqual([result.recorded,result.reason],[false,'DRIFT_DURING_SCAN']);
  assert.equal((await db.collection('matchIndexCoverage').doc('current').get()).exists,false);
});

test('the drift trigger decision: a Match without a correct index revokes, a correct write or a deletion does not',()=>{
  assert.equal(driftOf(null),null);
  assert.equal(driftOf({participants:roster('a','b'),participantIds:['a','b']}),null);
  assert.equal(driftOf({participants:roster('a','b')}),'MISSING');
  assert.equal(driftOf({participants:roster('a','b'),participantIds:['a']}),'STALE');
  assert.equal(driftOf({participants:[]}),'NO_PARTICIPANTS');
});

test('an interrupted page leaves no unaudited write, and a failed audit leaves the Match unwritten',async()=>{
  fixture();
  const audits=[];
  await assert.rejects(backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION},{
    beforeWrite:async id=>{if(id==='m4')throw Error('interrupted');},audit:(tx,entry)=>audits.push(entry.matchId)}),/interrupted/);
  assert.deepEqual(audits,['m2','m3'],'every write made before the interruption has its entry');
  assert.equal((await data('m4')).participantIds,'a,c');
  fixture();
  await assert.rejects(backfillMatchParticipantIndex(db,env,{apply:true,confirm:BACKFILL_CONFIRMATION},{
    audit:()=>{throw Error('audit unavailable');}}),/audit unavailable/);
  assert.equal((await data('m2')).participantIds,undefined,'no audit, no write');
});

test('drift is sharded and every shard can revoke; an unreadable marker revokes',()=>{
  assert.equal(DRIFT_PATHS.length,8);
  assert.ok(DRIFT_PATHS.includes(driftPath('m1')));
  assert.ok(new Set(Array.from({length:64},(_,i)=>driftPath('match'+i))).size>1,'writes spread across shards');
  const record={version:COVERAGE_VERSION,status:'COMPLETE',scanStartedAtMs:1_000_000};
  for(let n=0;n<8;n++){
    const shards=Array.from({length:8},()=>undefined);shards[n]={lastDriftAtMs:1_000_001};
    assert.equal(coverageCurrent(record,shards),false,'shard '+n);
  }
  assert.equal(coverageCurrent(record,[{}]),false);
  assert.equal(coverageCurrent(record,Array.from({length:8},()=>undefined)),true);
});

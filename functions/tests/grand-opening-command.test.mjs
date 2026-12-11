import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {adminOpenWarRoom,openGrandWarRoom,readGrandOpeningReadiness} from '../lib/commands/admin/openWarRoom.js';
import {grandOpening} from '../lib/domain/grandOpening.js';

const env={AOF_GRAND_OPENING_V1:'v1',GCLOUD_PROJECT:'demo-opening',FUNCTIONS_EMULATOR:'true',
  AOF_RETAINER_REVELATION_V1:'v1',AOF_RETAINER_DISCLOSURE_V1:'v1'};
const actor={authUid:'uid-e',playerId:'E'};
const approval={version:'AOF_RETAINER_DISCLOSURE_V1',status:'APPROVED',projectId:'demo-opening',decisionRef:'owner-decision-1',
  summaries:'ACTIVE_LEAGUE_MEMBERS',relationships:'CONCERNED_PAIR',named:'authority-1'};
const authorities=[async()=>({names:{named:'authority-1'}})];
const event=(id,seasonId='S1')=>['events/'+id,{seasonId,status:'COMPLETED',finalisedAt:Timestamp.fromMillis(1000),finalisationRevision:1}];
const battle=(id,eventId,extra={})=>[
  ['matches/'+id,{eventId,status:'COMPLETED',resultRevision:1,scoringSnapshot:{rules:{act:'MAIN'}},...extra}],
  ['matches/'+id+'/games/g1',{activeReplayStatisticsId:'r1'}],
  ['matches/'+id+'/games/g1/replaySources/r1',{state:'READY'}]];
const league={activeSeasonId:'S1',currentEmperorPlayerId:'E'};
const ready=[['leagueState/singleton',league],['players/E',{membershipStatus:'ACTIVE',role:'ADMIN'}],['authLinks/uid-e',{playerId:'E'}],
  event('e1','S0'),event('e2'),...battle('m1','e1'),...battle('m2','e2'),
  ['privatePilotApprovals/AOF_RETAINER_DISCLOSURE_V1',approval],
  ['authLinks/uid-p',{playerId:'P'}],['players/P',{membershipStatus:'ACTIVE',role:'PLAYER'}]];
const probe=async()=>({qualifiedGames:2,pendingGames:0,unreadableRetainers:0,qualifiedByEvent:{e1:1,e2:1}});
const context={db,env,challengesAvailable:true,authorities,probe};
const confirm=revision=>({confirm:'OPEN_THE_WAR_ROOM',officialEventIds:['e1','e2'],readinessRevision:revision});

test('readiness counts settlement and sources and names each missing gate without opening anything',async()=>{
  const store=memoryFirestore(ready),before=[...store.keys()];
  const ok=await readGrandOpeningReadiness(context,{});
  assert.deepEqual([ok.open,ok.blockers],[false,[]]);
  assert.deepEqual(ok.coverage,{settledEvents:2,battles:2,games:2,gamesWithCurrentSource:2,
    qualifiedGames:2,pendingGames:0,unreadableRetainers:0,qualifiedByEvent:{e1:1,e2:1}});
  assert.deepEqual(ok.eventCoverage,[{eventId:'e1',qualifiedGames:1},{eventId:'e2',qualifiedGames:1}]);
  // READY artifacts that the policy does not admit, failed reads and disabled reveal reads all block.
  assert.deepEqual((await readGrandOpeningReadiness({...context,env:{...env,AOF_RETAINER_REVELATION_V1:undefined},
    probe:async()=>({qualifiedGames:0,pendingGames:2,unreadableRetainers:1,qualifiedByEvent:{}})},{})).blockers,
    ['NO_QUALIFIED_SOURCE_COVERAGE','REVELATION_READS_DISABLED','REVELATION_READ_FAILED']);
  assert.deepEqual([...store.keys()],before);
  // A bare, stale or unloadable authority never satisfies readiness.
  for(const load of [async()=>({names:{named:'authority-2'}}),async()=>null])
    assert.deepEqual((await readGrandOpeningReadiness({...context,authorities:[load]},{})).blockers,['DISCLOSURE_AUTHORITY_UNAVAILABLE']);
  // Today's real gate: War Room challenges are paused, so readiness is blocked.
  assert.deepEqual((await readGrandOpeningReadiness({db,env,authorities,probe},{})).blockers,['CHALLENGE_CAPABILITY_UNAVAILABLE']);
  memoryFirestore([ready[0],event('e1'),...battle('m1','e1'),event('e2'),...battle('m2','e2',{opponentKind:'AI'}),
    ['privatePilotApprovals/AOF_RETAINER_DISCLOSURE_V1',{...approval,summaries:'PUBLIC'}]]);
  assert.deepEqual((await readGrandOpeningReadiness(context,{})).blockers,
    ['OFFICIAL_EVENT_II_NOT_SETTLED','DISCLOSURE_AUTHORITY_UNAVAILABLE']);
});

test('only a current, unblocked, explicitly confirmed readiness opens, once and permanently',async()=>{
  const store=memoryFirestore(ready);
  const {revision}=await readGrandOpeningReadiness(context,{});
  for(const bad of [{},{confirm:'yes',readinessRevision:revision},{...confirm(revision),playerId:'x'}])
    await assert.rejects(openGrandWarRoom(context,actor,bad),e=>e.code==='invalid-argument');
  await assert.rejects(openGrandWarRoom(context,actor,confirm('stale')),e=>e.code==='aborted');
  await assert.rejects(openGrandWarRoom({db,env,authorities,probe},actor,confirm((await readGrandOpeningReadiness({db,env,authorities,probe},{})).revision)),
    e=>e.code==='failed-precondition');
  assert.equal(store.get('leagueState/singleton').personalityRevelation,undefined);
  // A test Event is left out by not naming it; fewer than two genuine ones, or an uncounted id, refuses.
  assert.deepEqual((await readGrandOpeningReadiness(context,{})).countedEventIds,['e1','e2']);
  for(const officialEventIds of [['e1'],['e1','other']])
    await assert.rejects(openGrandWarRoom(context,actor,{...confirm(revision),officialEventIds}),
      e=>e.code==='failed-precondition');
  const first=await openGrandWarRoom(context,actor,confirm(revision));
  const record=store.get('leagueState/singleton').personalityRevelation;
  assert.equal(grandOpening(record).open,true);
  assert.equal(store.get('leagueState/singleton').activeSeasonId,'S1','nothing else is reset');
  assert.equal(store.get('grandOpenings/v1').authorizedByPlayerId,'E');
  const again=await openGrandWarRoom(context,actor,confirm('anything'));
  assert.deepEqual([again.alreadyOpen,again.openedAt],[true,first.openedAt]);
});

test('disabled, hosted-production, non-Emperor and withdrawn-record requests are refused',async()=>{
  memoryFirestore(ready);
  for(const bad of [{...env,AOF_GRAND_OPENING_V1:undefined},{AOF_GRAND_OPENING_V1:'v1',GCLOUD_PROJECT:'production'}])
    await assert.rejects(openGrandWarRoom({db,env:bad,challengesAvailable:true,probe},actor,confirm('x')),e=>e.code==='failed-precondition');
  await assert.rejects(adminOpenWarRoom.run({auth:{uid:'uid-p'},data:confirm('x')}),e=>e.code==='permission-denied');
  await assert.rejects(adminOpenWarRoom.run({data:confirm('x')}),e=>e.code==='unauthenticated');
  for(const override of [['players/E',{membershipStatus:'ACTIVE',role:'PLAYER'}],['leagueState/singleton',{...league,currentEmperorPlayerId:'X'}]]){
    const store=memoryFirestore([...ready,override]);
    await assert.rejects(openGrandWarRoom(context,actor,confirm('x')),e=>e.code==='permission-denied');
    assert.equal(store.get('grandOpenings/v1'),undefined);
  }
  // A dispute raised after readiness was reviewed unsettles the Event.
  const disputed=memoryFirestore(ready),before=await readGrandOpeningReadiness(context,{});
  disputed.set('matches/m2',{...disputed.get('matches/m2'),activeResultDisputeId:'d1'});
  await assert.rejects(openGrandWarRoom(context,actor,confirm(before.revision)),e=>e.code==='aborted');
  memoryFirestore([...ready,['leagueState/singleton',{...league,personalityRevelation:{status:'REVOKED'}}]]);
  const {revision}=await readGrandOpeningReadiness(context,{});
  await assert.rejects(openGrandWarRoom(context,actor,confirm(revision)),e=>e.code==='failed-precondition');
});

test('coverage elsewhere counts for nothing: every confirmed Event needs its own qualified sources',async()=>{
  memoryFirestore(ready);
  // Qualified history exists, but only in an Event that is not one of those counted.
  const elsewhere=async()=>({qualifiedGames:5,pendingGames:0,unreadableRetainers:0,qualifiedByEvent:{test:5}});
  const none={...context,probe:elsewhere};
  assert.deepEqual((await readGrandOpeningReadiness(none,{})).blockers,['NO_QUALIFIED_SOURCE_COVERAGE']);
  // One counted Event covered, the other not: readiness passes, but confirming the bare Event is refused.
  const partial={...context,probe:async()=>({qualifiedGames:1,pendingGames:1,unreadableRetainers:0,qualifiedByEvent:{e1:1}})};
  const shown=await readGrandOpeningReadiness(partial,{});
  assert.deepEqual(shown.blockers,[]);
  await assert.rejects(openGrandWarRoom(partial,{authUid:'uid-e',playerId:'E'},confirm(shown.revision)),
    e=>e.code==='failed-precondition'&&/qualified source coverage/.test(e.message));
});

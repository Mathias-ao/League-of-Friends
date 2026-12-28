import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
const request=(section,uid='p')=>({auth:{uid},data:{eventId:'e',...(section===undefined?{}:{section})}});
function fixture(status='ACTIVE',membershipStatus='ACTIVE',role='PLAYER'){
 return memoryFirestore([['authLinks/p',{playerId:'p'}],['players/p',{steamName:'Player',membershipStatus,role}],
  ['events/e',{title:'Event',status,seasonId:'s'}],['seasons/s',{status:'ACTIVE'}]]);
}

test('default full parity, explicit essential and unchanged transactional roundoff projection',async()=>{
 fixture();const full=await getEventDetail.run(request());
 const essential=await getEventDetail.run(request('essential'));
 const section=await getEventDetail.run(request('roundoff'));
 assert.equal(Object.hasOwn(essential,'roundoff'),false);
 const {generatedAt:fullTime,...fullData}=full,{generatedAt:essentialTime,...essentialData}=essential;
 assert.ok(Number.isFinite(Date.parse(fullTime))&&Number.isFinite(Date.parse(essentialTime)));
 assert.deepEqual({...essentialData,roundoff:section.roundoff,recordings:section.recordings},fullData);
 assert.deepEqual(Object.keys(section).sort(),['eventId','recordings','roundoff']);assert.equal(Object.hasOwn(essential,'recordings'),false);assert.equal(section.eventId,'e');
});

test('essential has zero projection dependencies while full and explicit roundoff propagate its failure',async()=>{
 fixture();let projections=0;
 Object.defineProperty(db,'runTransaction',{configurable:true,value:async()=>{projections++;throw Error('Controlled projection unavailable');}});
 const core=await getEventDetail.run(request('essential'));assert.equal(core.event.title,'Event');assert.equal(projections,0);
 await assert.rejects(getEventDetail.run(request('roundoff')),/Controlled projection unavailable/);
 await assert.rejects(getEventDetail.run(request()),/Controlled projection unavailable/);assert.equal(projections,2);
});

test('both explicit sections deny signed-out, unlinked, inactive, suspended and hidden DRAFT access',async()=>{
 for(const section of ['essential','roundoff']){
  fixture();await assert.rejects(getEventDetail.run({data:{eventId:'e',section}}),e=>e.code==='unauthenticated');
  const rows=fixture();rows.delete('authLinks/p');await assert.rejects(getEventDetail.run(request(section)));
  for(const membership of ['INACTIVE','SUSPENDED']){fixture('ACTIVE',membership);await assert.rejects(getEventDetail.run(request(section)));}
  fixture('DRAFT');await assert.rejects(getEventDetail.run(request(section)),e=>e.code==='permission-denied');
  fixture('DRAFT','ACTIVE','ADMIN');assert.ok(await getEventDetail.run(request(section)));
  const cancelled=(role,event={})=>fixture('CANCELLED','ACTIVE',role).set('events/e',{status:'CANCELLED',seasonId:'s',title:'Kept secret',...event});
  cancelled('PLAYER');await assert.rejects(getEventDetail.run(request(section)),e=>e.code==='permission-denied'&&!/Kept secret/.test(e.message),'a cancelled draft');
  cancelled('ADMIN');assert.ok(await getEventDetail.run(request(section)));
  cancelled('PLAYER',{publishedAt:Timestamp.now()});assert.ok(await getEventDetail.run(request(section)),'an announced Event stays readable');
  const missing=fixture();missing.delete('events/e');await assert.rejects(getEventDetail.run(request(section)),e=>e.code==='not-found');
 }
 for(const section of ['all','',null,1,{}]){fixture();await assert.rejects(getEventDetail.run(request(section)),e=>e.code==='invalid-argument');}
});

test('membership, linked account, role or Event visibility changes during roundoff invalidate the response',async()=>{
 for(const change of [rows=>rows.set('players/p',{membershipStatus:'SUSPENDED',role:'PLAYER'}),
  rows=>rows.set('players/p',{membershipStatus:'ACTIVE',role:'ADMIN'}),rows=>rows.delete('authLinks/p'),
  rows=>rows.set('events/e',{status:'DRAFT',seasonId:'s'}),rows=>rows.set('events/e',{status:'CANCELLED',seasonId:'s'}),rows=>rows.set('events/e',{status:'COMPLETED',seasonId:'s'})]){
  const rows=fixture(),transaction=db.runTransaction.bind(db);
  Object.defineProperty(db,'runTransaction',{configurable:true,value:async fn=>{const result=await transaction(fn);change(rows);return result;}});
  await assert.rejects(getEventDetail.run(request('roundoff')),e=>['permission-denied','aborted','failed-precondition'].includes(e.code));
 }
});

test('scaled essential read-operation count excludes roundoff Match/Game/source walks',async()=>{
 const counts=[];
 for(const size of [5,50,200]){
  const rows=fixture();for(let i=0;i<size;i++){
   rows.set('matches/m'+i,{eventId:'e',seasonId:'s',status:'READY',format:'ONE_V_ONE',participants:[]});
   rows.set('matches/m'+i+'/games/g1',{status:'READY',gameNumber:1,players:[],activeReplayStatisticsId:'a'.repeat(64)});
  }
  const original=db.collection.bind(db);let reads=0;
  const wrap=ref=>new Proxy(ref,{get(target,key){const value=target[key];
   if(key==='get')return async(...args)=>{reads++;return value.apply(target,args);};
   if(typeof value==='function')return(...args)=>{const result=value.apply(target,args);return result&&typeof result==='object'&&result.get?wrap(result):result;};
   return value;}});
  Object.defineProperty(db,'collection',{configurable:true,value:path=>wrap(original(path))});
  const transaction=db.runTransaction.bind(db);
  Object.defineProperty(db,'runTransaction',{configurable:true,value:fn=>transaction(tx=>fn({...tx,get:async ref=>{reads++;return tx.get(ref);}}))});
  await getEventDetail.run(request('essential'));const essential=reads;reads=0;
  await getEventDetail.run(request());counts.push({size,operations:essential,fullOperations:reads});
 }
 assert.equal(new Set(counts.map(x=>x.operations)).size,1,'query operations are independent of unrelated Game/source histories');
 console.log(JSON.stringify({controlledEssentialReadOperations:counts,notBillableDocumentCounts:true}));
});

test('warmup invitations use canonical league names rather than legacy or Steam aliases',async()=>{
 const rows=fixture();
 rows.set('players/p',{steamName:'Old player label',leagueAlias:'Permanent player',steamPersonaName:'Private persona',membershipStatus:'ACTIVE',role:'PLAYER'});
 rows.set('players/guest',{steamName:'Old guest label',leagueAlias:'Permanent guest',membershipStatus:'ACTIVE'});
 rows.set('events/e/warmupChallenges/challenge',{challengerPlayerId:'p',guestPlayerId:'guest',status:'PENDING'});
 const result=await getEventDetail.run(request('essential'));
 const text=JSON.stringify(result);assert.match(text,/Permanent player/);assert.match(text,/Permanent guest/);
 assert.doesNotMatch(text,/Old player label|Old guest label|Private persona/);
});

test('before the Event starts nobody gets its Verdict, in either form of the answer, and no unapproved Battle',async()=>{
 for(const role of ['PLAYER','ADMIN'])for(const [startsAt,sealed] of [[Timestamp.fromMillis(Date.now()+60_000),true],[Timestamp.fromMillis(Date.now()-1),false]]){
  const rows=fixture('ACTIVE','ACTIVE',role);
  rows.set('events/e',{title:'Event',status:'ACTIVE',seasonId:'s',startsAt});
  rows.set('matches/m',{eventId:'e',seasonId:'s',status:'COMPLETED',format:'ONE_V_ONE',participants:[{playerId:'p',team:1},{playerId:'q',team:2}],scoringResultRevision:1,
   canonicalResult:{type:'TEAM_WIN',winnerTeam:1,revision:1,sourceGameId:'g1',winningPlayerIds:['p'],losingPlayerIds:['q'],source:'PLAYER_CONFIRMED'},scoringSnapshot:{rules:{act:'WARMUP'}}});
  rows.set('matches/m/games/g1',{status:'COMPLETED',gameNumber:1,players:[{playerId:'p',team:1},{playerId:'q',team:2}],canonicalResult:{type:'TEAM_WIN',winnerTeam:1,revision:1,sourceGameId:'g1',winningPlayerIds:['p'],losingPlayerIds:['q'],source:'PLAYER_CONFIRMED'}});
  rows.set('matches/draft',{eventId:'e',seasonId:'s',status:'PROPOSED',participants:[]});
  rows.set('leaguePointLedger/l',{eventId:'e',playerId:'p',matchId:'m',amount:3,component:'MATCH_WIN'});
  rows.set('brokenRecords/e',{records:[],honours:[{kind:'DISTINCTION',playerId:'p',name:'Rank',description:'d',rank:1,matchIds:['m']}]});
  const full=await getEventDetail.run(request()),{roundoff}=await getEventDetail.run(request('roundoff'));
  assert.deepEqual(full.roundoff,roundoff);assert.deepEqual(full.matches.map(m=>m.matchId),['m']);
  assert.equal(roundoff.officialBattles.length,1,'how far a Battle is settled is no secret');
  assert.deepEqual([roundoff.sealed,roundoff.points,Object.hasOwn(roundoff,'showcase'),roundoff.honours?.length],
   sealed?[true,[],false,undefined]:[undefined,[{playerId:'p',warmup:3,main:0,placement:0,emperor:0}],true,1]);
 }
});

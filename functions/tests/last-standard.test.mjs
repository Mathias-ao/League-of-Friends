import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {readMyHighDistinctions} from '../lib/queries/getMyHighDistinctions.js';
import {buildLastStandard} from '../lib/services/lastStandard.js';
import {buildEventHonours} from '../lib/engines/eventHonours.js';
import {publicHonours} from '../lib/pages/playerPage.js';

const env={AOF_LAST_STANDARD_V1:'v1'};
const participants=['a','b','c'].map((playerId,i)=>({playerId,slot:i+1,team:i+1}));
const battle=(id,at,over={},winner='a')=>['matches/'+id,{eventId:'e1',format:'FFA',status:'COMPLETED',participants,
  completedAt:Timestamp.fromMillis(at),canonicalResult:{type:'PLAYER_WIN',source:'PLAYER_CONFIRMED',revision:1,
    winningPlayerIds:[winner],losingPlayerIds:participants.map(p=>p.playerId).filter(p=>p!==winner)},...over}];
const read=async records=>{memoryFirestore(records);return readMyHighDistinctions(db,'a',env);};

test('grades follow 1, 2, 4 and 7 sole victories and remember the deed that reached each',async()=>{
  for(const [count,grade] of [[0,0],[1,1],[2,2],[3,2],[4,3],[6,3],[7,4],[9,4]]){
    const [{grade:actual,milestones}]=(await read(Array.from({length:count},(_,i)=>battle('m'+i,1000+i)))).distinctions;
    assert.equal(actual,grade,String(count));
    assert.deepEqual(milestones.map(m=>m.battleId),['m0','m1','m3','m6'].slice(0,grade));
  }
});

test('coalitions, team formats, others victories, AI and eventless Battles never count; disputes are pending',async()=>{
  const coalition=battle('c',1,{canonicalResult:{type:'COALITION_WIN',source:'PLAYER_CONFIRMED',revision:1,
    winningPlayerIds:['a','b'],losingPlayerIds:['c']}});
  const result=await read([coalition,battle('t',2,{format:'TWO_V_TWO'}),battle('o',3,{},'b'),
    battle('ai',4,{opponentKind:'AI'}),battle('x',5,{eventId:null}),battle('d',6,{activeResultDisputeId:'d1'})]);
  assert.deepEqual([result.distinctions[0].grade,result.distinctions[0].victories,result.pendingBattles],[0,0,1]);
});

test('a corrected result withdraws the grade, and the route is off by default',async()=>{
  assert.equal((await read([battle('m',1)])).distinctions[0].grade,1);
  assert.equal((await read([battle('m',1,{},'b')])).distinctions[0].grade,0);
  await assert.rejects(readMyHighDistinctions(db,'a',{}),e=>e.code==='failed-precondition');
});

test('the stored medal carries its grade and every victory, and an Event announces it only where the grade rose',async()=>{
  const event=(id,at,eventId,over={},winner='a')=>{const row=battle(id,at,over,winner);row[1].eventId=eventId;return row;};
  const medals=async rows=>{memoryFirestore(rows);return db.runTransaction(tx=>buildLastStandard(tx));};
  const rows=[event('m3',3,'e3'),event('m1',1,'e1'),event('m2',2,'e2'),event('d',4,'e4',{activeResultDisputeId:'x'}),event('o',5,'e5',{},'b'),event('contest',6,null)];
  const held=await medals(rows),[medal]=held.get('a');
  assert.deepEqual([medal.rank,medal.battles.map(row=>row.matchId),medal.rises.map(row=>[row.rank,row.matchId]),medal.earnedAtMs],[2,['m1','m2','m3'],[[1,'m1'],[2,'m2']],1]);
  assert.deepEqual([...held.keys()].sort(),['a','b']);
  const [shown]=publicHonours([{...medal,firstAwardedAt:null}],false);
  assert.deepEqual([shown.kind,shown.name,shown.rank,shown.battles.length,shown.firstAwardedAt],['HIGH_DISTINCTION','The Last Standard',2,3,new Date(1).toISOString()]);
  const events=buildEventHonours([],held,new Map(),new Map());
  assert.deepEqual(['e1','e2','e3'].map(id=>events.get(id)?.map(row=>[row.playerId,row.rank])),[[['a',1]],[['a',2]],undefined]);
  assert.equal((await medals([event('m1',1,'e1',{},'b')])).has('a'),false,'a correction takes it back');
});

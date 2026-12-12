import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {readMyUnbroken,readUnbrokenRemembrance} from '../lib/queries/getMyUnbroken.js';

const players=['a','b'].map((playerId,i)=>({playerId,team:i+1}));
const game=(winner,over={})=>({players,status:'COMPLETED',canonicalResult:{type:'PLAYER_WIN',source:'PLAYER_CONFIRMED',revision:1,
  winningPlayerIds:[winner],losingPlayerIds:[winner==='a'?'b':'a']},...over});
const battle=(id,games,over={})=>[['matches/'+id,{seasonId:'S1',eventId:'e1',format:'ONE_V_ONE',status:'COMPLETED',
  participants:players,...over}],...games.map((g,i)=>['matches/'+id+'/games/G'+(i+1),{gameNumber:i+1,...g}])];
const byName=ids=>(a,b)=>ids.indexOf(a)<ids.indexOf(b)?'BEFORE':'AFTER';
const unordered=async()=>()=>'UNKNOWN';
const run=async(battles,{order,seasons=[['S1','ACTIVE']],active='S1'}={})=>{
  memoryFirestore([['leagueState/singleton',{activeSeasonId:active}],...seasons.map(([id,status])=>['seasons/'+id,{status}]),...battles.flat()]);
  return readMyUnbroken(db,'a',{AOF_UNBROKEN_V1:'v1'},order?async()=>byName(order):unordered);
};
const read=async(battles,options)=>{
  const current=(await run(battles,options)).current;
  return [current?.state,current?.wins,current?.pendingGames,current?.commemoration?.streak??null,current?.commemoration?.status??null];
};
const series=battle('series',[game('a'),game('a'),game('a')]);
const duel=battle('duel',[game('a')],{eventId:null,warRoomContractId:'DUEL_1'});

test('four decided Games earn it, series Games and War Room Games included; FFA and other Seasons ignored',async()=>{
  assert.deepEqual(await read([series]),['DEVELOPING',3,0,null,null]);
  assert.deepEqual(await read([series,duel,battle('ffa',[game('b')],{format:'FFA'}),battle('old',[game('b')],{seasonId:'S0'})],
    {seasons:[['S1','ACTIVE'],['S0','COMPLETED']]}),['EARNED',4,0,4,'DEVELOPING']);
});

test('a defeat revokes eligibility but the commemoration keeps the final streak; proven order decides it',async()=>{
  const loss=battle('loss',[game('b')]);
  assert.deepEqual(await read([series,duel,loss],{order:['series','duel','loss']}),['ENDED',4,0,4,'ENDED_BY_DEFEAT']);
  // A win recorded after the defeat cannot restore it or lengthen the kept streak.
  assert.deepEqual(await read([series,duel,loss],{order:['series','loss','duel']}),['ENDED',4,0,null,null]);
  // Unproven order never invents a streak.
  assert.deepEqual(await read([series,duel,loss]),['PENDING_ORDER',4,0,null,null]);
});

test('a concluded Season keeps its undefeated commemoration; unresolved Games block the claim',async()=>{
  const concluded=await run([series,duel],{seasons:[['S1','COMPLETED'],['S2','ACTIVE']],active:'S2'});
  assert.deepEqual([concluded.current,concluded.commemorations.map(c=>[c.seasonId,c.commemoration.streak,c.commemoration.status])],
    [null,[['S1',4,'CONCLUDED_UNDEFEATED']]]);
  assert.deepEqual(await read([series,duel,battle('open',[game('a',{activeResultDisputeId:'d1'})])]),['PENDING',4,1,null,null]);
  assert.deepEqual(await read([series,duel,battle('unplayed',[{players,status:'READY'}],{status:'READY'})]),['EARNED',4,0,4,'DEVELOPING']);
  await assert.rejects(readMyUnbroken(db,'a',{}),e=>e.code==='failed-precondition');
});

test('the Chronicle remembrance reuses the commemoration authority, keys one entry per Season and never fails the book',async()=>{
  const campaigns=[{seasonId:'S1',active:false,commemoration:{streak:5,status:'ENDED_BY_DEFEAT'}},
    {seasonId:'S2',active:true,commemoration:{streak:4,status:'DEVELOPING'}},{seasonId:'S0',active:false,commemoration:null}];
  const read=async()=>({commemorations:campaigns});
  assert.equal(await readUnbrokenRemembrance(db,'a',{},read),null,'default off');
  const on={AOF_UNBROKEN_V1:'v1'};
  const remembrance=await readUnbrokenRemembrance(db,'a',on,read);
  assert.deepEqual(remembrance.remembrances.map(r=>[r.id,r.streak,r.status,r.active]),
    [['AR2_EPITHET_UNBROKEN:S1',5,'ENDED_BY_DEFEAT',false],['AR2_EPITHET_UNBROKEN:S2',4,'DEVELOPING',true]]);
  const failed=await readUnbrokenRemembrance(db,'a',on,async()=>{throw Error('unreadable');});
  assert.deepEqual([failed.state,failed.remembrances],['PENDING',[]],'an unreadable campaign is Pending, not an error');
});

test('an unresolved Season makes the remembrance Pending; a read that never settles cannot hold the Chronicle',async()=>{
  const on={AOF_UNBROKEN_V1:'v1'};
  const settled=async()=>({commemorations:[{seasonId:'S1',active:false,commemoration:{streak:5,status:'ENDED_BY_DEFEAT'}}],unresolvedSeasonIds:[]});
  const unresolved=async()=>({commemorations:[],unresolvedSeasonIds:['S2']});
  assert.equal((await readUnbrokenRemembrance(db,'a',on,settled)).state,'AVAILABLE');
  const pending=await readUnbrokenRemembrance(db,'a',on,unresolved);
  assert.deepEqual([pending.state,pending.remembrances],['PENDING',[]],'four wins and an unplaced defeat is never silently empty');
  const mixed=await readUnbrokenRemembrance(db,'a',on,async()=>({...(await settled()),unresolvedSeasonIds:['S2']}));
  assert.deepEqual([mixed.state,mixed.remembrances.length],['PENDING',1],'settled Seasons stay visible beside a Pending one');
  const started=Date.now();
  const stuck=await readUnbrokenRemembrance(db,'a',on,()=>new Promise(()=>{}),50);
  assert.equal(stuck.state,'PENDING');assert.ok(Date.now()-started<2000);
});

test('the real owner read lists Seasons it cannot settle, which is what keeps the remembrance honest',async()=>{
  assert.deepEqual((await run([series,duel,battle('loss',[game('b')])])).unresolvedSeasonIds,['S1'],'PENDING_ORDER is unresolved');
  assert.deepEqual((await run([series,duel],{order:['series','duel']})).unresolvedSeasonIds,[]);
});

test('after a defeat, an unresolved Game that could complete four earlier wins keeps the campaign Pending',async()=>{
  const open=battle('open',[game('a',{activeResultDisputeId:'d1'})]),loss=battle('loss',[game('b')]);
  const three=await run([series,loss,open]);
  assert.deepEqual([three.current.state,three.current.eligible,three.current.commemoration,three.unresolvedSeasonIds],
    ['PENDING_ORDER',false,null,['S1']]);
  // Even counted as an earlier victory it could not reach four: conclusively unearned.
  const one=battle('one',[game('a')]);
  const two=await run([one,loss,open]);
  assert.deepEqual([two.current.state,two.unresolvedSeasonIds],['ENDED',[]]);
  // No unresolved Game: a settled defeat stays settled.
  assert.deepEqual((await run([series,loss])).unresolvedSeasonIds,[]);
});

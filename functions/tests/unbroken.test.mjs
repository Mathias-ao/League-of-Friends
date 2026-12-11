import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {readMyUnbroken} from '../lib/queries/getMyUnbroken.js';

const players=['a','b'].map((playerId,i)=>({playerId,team:i+1}));
const game=(winner,over={})=>({players,status:'COMPLETED',canonicalResult:{type:'PLAYER_WIN',source:'PLAYER_CONFIRMED',revision:1,
  winningPlayerIds:[winner],losingPlayerIds:[winner==='a'?'b':'a']},...over});
const battle=(id,games,over={})=>[['matches/'+id,{seasonId:'S1',eventId:'e1',format:'ONE_V_ONE',status:'COMPLETED',
  participants:players,...over}],...games.map((g,i)=>['matches/'+id+'/games/G'+(i+1),g])];
const read=async battles=>{
  memoryFirestore([['leagueState/singleton',{activeSeasonId:'S1'}],...battles.flat()]);
  const {status,wins,pendingGames}=await readMyUnbroken(db,'a',{AOF_UNBROKEN_V1:'v1'});
  return [status,wins,pendingGames];
};
const series=battle('series',[game('a'),game('a'),game('a')]);
const duel=battle('duel',[game('a')],{eventId:null,warRoomContractId:'DUEL_1'});

test('four decided Games earn it, each series Game and War Room Games included; FFA and other Seasons ignored',async()=>{
  assert.deepEqual(await read([series]),['DEVELOPING',3,0]);
  assert.deepEqual(await read([series,duel,battle('ffa',[game('b')],{format:'FFA'}),battle('old',[game('b')],{seasonId:'S0'})]),
    ['EARNED',4,0]);
});

test('one defeat ends it for the Season, and an unresolved Game blocks the claim',async()=>{
  assert.deepEqual(await read([series,duel,battle('loss',[game('b')])]),['ENDED',4,0]);
  assert.deepEqual(await read([series,duel,battle('open',[game('a',{activeResultDisputeId:'d1'})])]),['PENDING',4,1]);
  assert.deepEqual(await read([series,duel,battle('unplayed',[{players,status:'READY'}],{status:'READY'})]),['EARNED',4,0]);
  await assert.rejects(readMyUnbroken(db,'a',{}),e=>e.code==='failed-precondition');
});

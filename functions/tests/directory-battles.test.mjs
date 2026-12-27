import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';

const opening={version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'emperor-1',openedAt:Timestamp.fromMillis(500)};
const sides=[{playerId:'a',team:1,slot:1},{playerId:'b',team:2,slot:2}];
const won=(winner,revision=1)=>({revision,type:'PLAYER_WIN',source:'PLAYER_CONFIRMED',winningPlayerIds:[winner],losingPlayerIds:[winner==='a'?'b':'a']});
async function read(rows,{uid='c',opened=true}={}){
  memoryFirestore([...['a','b','c','emperor'].flatMap(id=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:id==='emperor'?'ADMIN':'PLAYER',steamName:id}]]),
    ['leagueState/singleton',{activeSeasonId:'s',...(opened?{personalityRevelation:opening}:{})}],['seasons/s',{name:'One',status:'ACTIVE'}],...rows]);
  return getPlayerSiteDirectory.run({auth:{uid},data:{}});
}
const duel=(change={})=>({seasonId:'s',eventId:null,warRoomContractId:'DUEL_1',context:{type:'WAR_ROOM'},format:'ONE_V_ONE',participants:sides,status:'READY',
  seriesRule:{maxGames:1,gamesRequiredToWin:1},scoringSnapshot:{profileId:'AOF_FORMAL_DUEL_V1',rules:{}},canonicalResult:null,...change});

test('a challenge is named to its two sides when arranged, to the league with the official result, and never before the opening',async()=>{
  const named=async(match,options)=>(await read([['matches/m',match]],options)).matches[0];
  const decided={status:'COMPLETED',canonicalResult:won('a')};
  assert.equal((await named(duel(),{uid:'a'})).challengeArchetype,'FORMAL_DUEL');
  assert.equal((await named(duel(decided))).challengeArchetype,'FORMAL_DUEL');
  for(const change of [{},{status:'ACTIVE'},{...decided,activeResultDisputeId:'d'},{status:'COMPLETED'},{status:'CANCELLED'}])for(const uid of ['c','emperor']){
    const row=await named(duel(change),{uid});
    assert.equal(Object.hasOwn(row,'challengeArchetype'),false,uid+JSON.stringify(change));assert.doesNotMatch(JSON.stringify(row),/DUEL|WAR_ROOM/);
  }
  for(const uid of ['a','c'])assert.doesNotMatch(JSON.stringify(await named(duel(decided),{uid,opened:false})),/DUEL|WAR_ROOM|challengeArchetype/,'before the opening');
  // An older War Room Battle and an unknown contract say nothing, and an Event Battle is no challenge.
  for(const change of [{warRoomContractId:undefined},{scoringSnapshot:{profileId:'OTHER'}},{context:{type:'SEASON_EVENT'}}])
    assert.equal(Object.hasOwn(await named(duel({...decided,...change}),{uid:'a'}),'challengeArchetype'),false);
});

test('an invitation that is open, declined or withdrawn leaves no trace in the directory',async()=>{
  const quiet=await read([]);
  for(const status of ['INVITED','COUNTERED','DECLINED','WITHDRAWN','EXPIRED'])for(const uid of ['a','b','c'])
    assert.deepEqual(await read([['warRoomContracts/DUEL_1',{kind:'FORMAL_DUEL',issuerPlayerId:'a',opponentPlayerId:'b',status,matchId:null}]],{uid}),uid==='c'?quiet:await read([],{uid}));
});

test('a series tells its format and the Games won, from accepted results only',async()=>{
  const game=(gameNumber,change={})=>({gameNumber,status:'COMPLETED',players:sides,canonicalResult:won('a'),...change});
  const series=async(match,games=[])=>(await read([['matches/m',duel({warRoomContractId:null,seriesRule:{maxGames:3,gamesRequiredToWin:2},...match})],
    ...games.map((row,i)=>['matches/m/games/G'+(i+1),row])])).matches[0].series;
  const wins=(a,b)=>({maxGames:3,gamesRequiredToWin:2,wins:[{team:1,games:a},{team:2,games:b}]}),unknown={maxGames:3,gamesRequiredToWin:2,wins:null};
  assert.equal(await series({seriesRule:{maxGames:1,gamesRequiredToWin:1}}),undefined);assert.equal(await series({seriesRule:undefined}),undefined);
  assert.deepEqual(await series({},[game(1,{status:'READY',canonicalResult:null})]),wins(0,0));
  assert.deepEqual(await series({status:'ACTIVE'},[game(1),game(2,{canonicalResult:won('b')})]),wins(1,1));
  assert.deepEqual(await series({},[game(1)]),wins(1,0),'also while the Battle still reads ready');
  const recorded=change=>game(1,{canonicalResult:{...won('a'),source:'RECORDING_VERIFIED'},recordingResultBinding:{sourceHash:'h'},activeReplayStatisticsId:'h',replayStatisticsState:'READY',...change});
  assert.deepEqual(await series({status:'ACTIVE'},[recorded()]),wins(1,0));
  for(const held of [recorded({replayStatisticsState:'PROCESSING'}),recorded({activeReplayStatisticsId:'other'}),game(1,{activeResultDisputeId:'d'}),game(1,{status:'AWAITING_CONFIRMATION'}),game(1,{status:'REMAKE'})])
    assert.deepEqual(await series({status:'ACTIVE'},[held]),wins(0,0));
  assert.deepEqual(await series({status:'COMPLETED',canonicalResult:{...won('b'),seriesGameRevisions:{G1:1,G2:1,G3:1}}}),wins(1,2),'told by its result, without its Games');
  for(const held of [{status:'ACTIVE',activeResultDisputeId:'d'},{status:'COMPLETED',canonicalResult:won('a')},{status:'CANCELLED'},{status:'ACTIVE',format:'FFA'}])
    assert.deepEqual(await series(held,[game(1)]),unknown,JSON.stringify(held));
});

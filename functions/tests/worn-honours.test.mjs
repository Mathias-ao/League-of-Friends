import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {readWorn} from '../lib/services/wornHonours.js';
import {getLeagueBootstrap} from '../lib/queries/getLeagueBootstrap.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';
import {getPlayerProfile} from '../lib/queries/getPlayerProfile.js';
import {selectShowcasedRecords} from '../lib/queries/showcasedRecordsService.js';
import {db} from '../lib/config/firebase.js';

const at=ms=>Timestamp.fromMillis(ms);
const opening={version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'synthetic',openedAt:at(1)};
const medal=(id,name,battles,more={})=>['players/'+id+'/achievements/'+name,{status:'ACTIVE',tab:'High Distinctions',name,firstAwardedAt:at(1),
  battles:battles.map(([eventId,earnedAtMs])=>({eventId,matchId:eventId??'duel',gameId:'g',earnedAtMs})),...more}];
const school=(id,name,eventId)=>['players/'+id+'/achievements/'+name,{status:'ACTIVE',tab:'Opening',leagueWide:true,name,eventId,firstAwardedAt:at(1)}];
const title=(id,name,ms)=>['players/'+id+'/achievements/'+name,{status:'ACTIVE',tab:'Opening',epithet:true,name,eventId:'E',firstAwardedAt:at(ms)}];
const trophy=(trophyId,name,...possessions)=>({trophyId,name,possessions:possessions.map(([playerId,fromMs])=>({playerId,fromMs,atMs:fromMs,score:-960_000}))});
const worn=async(rows,open=false,trophies=[])=>{memoryFirestore(rows);const by=await readWorn(open,trophies);return id=>by(id).worn;};

test('the newest title and the two newest medals are worn, with a fixed order for one day',async()=>{
  const by=await worn([medal('a','Older',[['E',5]]),medal('a','Newer',[['E',9]],{rank:3}),medal('a','Withdrawn',[['E',99]],{status:'WITHDRAWN'}),
    title('a','First',5),title('a','Second',7),medal('a','Oldest',[['E',1]]),medal('b','Zeal',[['E',5]]),medal('b','Ardour',[['E',5]]),medal('b','Mercy',[['E',5]])]);
  assert.deepEqual(by('a'),{title:'Second',medals:[{name:'Newer',rank:3},{name:'Older',rank:null}]});
  assert.deepEqual(by('b'),{medals:['Ardour','Mercy'].map(name=>({name,rank:null}))});
  for(const id of ['c','constructor','__proto__'])assert.equal(by(id),undefined,'nobody else is mentioned');
});

test('every trophy is worn, and only while it is held',async()=>{
  const later=Date.now()+60_000,cup=(...held)=>trophy('T','Fast Castle Trophy',...held);
  assert.deepEqual((await worn([],false,[cup(['b',1],['a',2],['b',later])]))('a'),{trophies:['Fast Castle Trophy']});
  assert.equal((await worn([],false,[cup(['b',1],['a',2])]))('b'),undefined);
  assert.deepEqual((await worn([],false,[trophy('W','Wonder Trophy',['a',1]),cup(['a',2])]))('a').trophies,['Fast Castle Trophy','Wonder Trophy']);
});

test('before the Grand Opening nothing of a War Room contest and no title that would tell of one is worn',async()=>{
  const rows=[medal('a','Contest',[[null,9]]),medal('a','Both',[[null,1],['E',5]]),medal('a','Event',[['E',4]]),school('a','One','E'),school('a','Two',null),title('a','Title',8),medal('b','Contest',[[null,9]])];
  const sealed=await worn(rows);
  assert.deepEqual(sealed('a'),{medals:['Both','Event'].map(name=>({name,rank:null}))});assert.equal(sealed('b'),undefined);
  assert.deepEqual((await worn(rows,true))('a'),{title:'Title',medals:['Contest','Event'].map(name=>({name,rank:null}))});
  assert.equal((await worn([school('a','One','E'),title('a','Title',8)]))('a').title,'Title');
});

const league=(state={})=>[['leagueState/singleton',{activeSeasonId:'s',currentEmperorPlayerId:'e',...state}],['seasons/s',{status:'ACTIVE',name:'S'}],
  ...['a','b','e'].flatMap(id=>[['players/'+id,{steamName:id,membershipStatus:'ACTIVE',role:'PLAYER'}],['authLinks/u-'+id,{playerId:id}]]),
  ...['a','b','e'].map(id=>['seasons/s/standings/'+id,{playerId:id,leaguePoints:id==='a'?3:1}]),
  ['matches/m',{seasonId:'s',format:'ONE_V_ONE',status:'SCHEDULED',participants:['a','b'].map((playerId,i)=>({playerId,team:i+1,slot:i+1}))}]];
const as=uid=>({auth:{uid},data:{}});

test('the ladder, the Emperor, the players and both sides of a Battle carry it, and an unreadable page takes nothing else away',async t=>{
  const rows=[...league(),medal('a','Seal',[['E',5]]),medal('e','Seal',[['E',5]]),['seasons/s/trophies/T',trophy('T','Fast Castle Trophy',['b',1])]];
  memoryFirestore(rows);
  const start=await getLeagueBootstrap.run(as('u-a')),by=list=>Object.fromEntries(list.map(p=>[p.playerId,p.worn]));
  const seal={medals:[{name:'Seal',rank:null}]},cup={trophies:['Fast Castle Trophy']};
  assert.deepEqual([by(start.leaderboard),start.emperor.worn],[{a:seal,b:cup},seal]);
  const site=await getPlayerSiteDirectory.run(as('u-a'));
  assert.deepEqual([by(site.players),by(site.matches[0].participants)],[{a:seal,b:cup,e:seal},{a:seal,b:cup}]);
  t.mock.method(console,'error',()=>{});
  memoryFirestore(rows);Object.defineProperty(db,'collectionGroup',{configurable:true,value:()=>{throw new Error('unavailable');}});
  const bare=await getLeagueBootstrap.run(as('u-a'));
  assert.deepEqual([by(bare.leaderboard),bare.leaderboard.length],[{a:undefined,b:cup},2]);
});

test('the profile tells of a record only what the Statistics tell, also to its owner and when it is chosen',async()=>{
  const record=(code,playerId,more={})=>['leagueRecords/'+code,{code,name:code,direction:'MAX',unit:'u',value:9,schemaVersion:'x',holders:[{playerId,value:9,matchId:'duel',gameId:'g'}],...more}];
  const event=playerId=>({beforeOpening:{value:5,holders:[{playerId,value:5,matchId:'m',gameId:'g'}]}});
  const rows=[record('TAKEN','b',event('a')),record('CONTEST','a',{beforeOpening:null}),record('PLAIN','a')];
  const read=async(uid,state)=>{memoryFirestore([...league(state),...rows]);return (await getPlayerProfile.run({auth:{uid},data:{playerId:'a'}})).lifetime.recordsHeld;};
  for(const uid of ['u-a','u-b']){
    const held=await read(uid);
    assert.deepEqual(held.map(row=>[row.code,row.value,row.holders]),[['PLAIN',9,[{playerId:'a',value:9,matchId:'duel'}]],['TAKEN',5,[{playerId:'a',value:5,matchId:'m'}]]].sort((a,b)=>held.findIndex(row=>row.code===a[0])-held.findIndex(row=>row.code===b[0])));
    assert.doesNotMatch(JSON.stringify(held),/beforeOpening|CONTEST|schemaVersion|gameId/);
  }
  assert.deepEqual((await read('u-b',{personalityRevelation:opening})).map(row=>row.code).sort(),['CONTEST','PLAIN']);
  const choose=async(codes,state)=>{memoryFirestore([...league(state),...rows]);return selectShowcasedRecords({db,actor:{playerId:'a'},env:{AOF_SHOWCASED_RECORDS_V1:'enabled'},request:{codes}});};
  assert.deepEqual((await choose(['TAKEN','PLAIN'])).codes,['TAKEN','PLAIN']);
  const refusal=async code=>choose([code]).then(()=>assert.fail(),error=>error.message);
  assert.equal(await refusal('CONTEST'),await refusal('MISSING'),'the answer does not tell them apart');
  assert.deepEqual((await choose(['CONTEST'],{personalityRevelation:opening})).codes,['CONTEST']);
});

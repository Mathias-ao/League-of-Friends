// Synthetic league on the Firestore emulator: a stored page always answers like a fresh calculation, every document it
// was built from can mark it, and what a member may see never waits for a rebuild.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {DocumentReference,Timestamp,Transaction} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {buildPlayerPage} from '../lib/pages/playerPage.js';
import {buildWornPage} from '../lib/pages/wornPage.js';
import {augmentSeasonShowcase} from '../lib/engines/seasonShowcaseProjection.js';
import {projectStatistics} from '../lib/engines/statisticsExperience.js';
import {buildBattlePage,buildSeasonStatisticsPage} from '../lib/pages/statisticsPages.js';
import {buildEventPage} from '../lib/pages/eventPage.js';
import {buildSeasonPage} from '../lib/pages/seasonPage.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {getLeagueBootstrap} from '../lib/queries/getLeagueBootstrap.js';
import {getPlayerProfile} from '../lib/queries/getPlayerProfile.js';
import {getStatisticsExperience} from '../lib/queries/getStatisticsExperience.js';
import {statisticsMetadata} from '../lib/services/statisticsExperienceProjection.js';
import {MARKED_LIMIT_MS,markPages,readPage,refreshStoredPages,runStoredPage} from '../lib/services/storedPages.js';
import * as marks from '../lib/triggers/storedPages.js';
import {rebuildStatisticsOnGameChange,rebuildStatisticsOnMatchChange,rebuildStatisticsOnSourceChange} from '../lib/triggers/statisticsExperience.js';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
const release='a'.repeat(40),stored=()=>{process.env.AOF_DEPLOY_GIT_SHA=release;},live=()=>{delete process.env.AOF_DEPLOY_GIT_SHA;};
const at=n=>Timestamp.fromMillis(1_700_000_000_000+n*3_600_000),hash=n=>String(n).padStart(64,'a');
const P=['a','b','c','d','emperor'];

/** A recording's source with its statistics, as a publication stores them. */
function measured(matchId,gameId,match,game,source){
  const raw={scope:{observedUntilMs:1_800_000},participants:source.playerMapping.map(({replaySlot})=>({playerId:replaySlot,replaySlot,economy:{resourceCommitment:{modelVersion:'cost-v1',resourcesCommitted:{total:100*replaySlot}}}}))};
  const metadata=statisticsMetadata(matchId,gameId,match,game,source);
  return {...source,experience:JSON.parse(JSON.stringify(augmentSeasonShowcase(raw,projectStatistics(raw,metadata),metadata)))};
}
// The league: two Seasons, results by players and by recordings, awards, records, pairs.
const writer=db.bulkWriter(),set=(path,data)=>void writer.set(db.doc(path),data);
set('leagueState/singleton',{activeSeasonId:'S2',currentEmperorPlayerId:'emperor'});
for(const id of P){
  set('players/'+id,{steamName:'Name '+id,role:id==='emperor'?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',currentPowerRating:1000,goldBalance:7,showcasedRecordCodes:['fast']});
  set('authLinks/'+id,{playerId:id});
  set(`players/${id}/statistics/lifetime`,{matchesPlayed:4,matchesWon:2,matchesLost:2,lastPlayedAt:at(4)});
  set(`players/${id}/achievements/shown`,{status:'ACTIVE',name:'Shown · Expert',rank:3,firstAwardedAt:at(1),rises:[{rank:1,name:'Shown',matchId:'S2M0',eventId:'E1',earnedAtMs:1},{rank:3,name:'Shown · Expert',matchId:'contest',eventId:null,earnedAtMs:2}]});
  set(`players/${id}/achievements/hidden`,{status:'ACTIVE',name:'Not public',rises:[{rank:1,name:'Not public',matchId:'contest',eventId:null,earnedAtMs:1}]});
  set(`players/${id}/achievements/school`,{status:'ACTIVE',name:'Secret epithet',epithet:true});
  set(`players/${id}/achievements/learned`,{status:'ACTIVE',name:'A School',leagueWide:true,eventId:'E1',description:'How it was won',firstAwardedAt:at(1)});
  set(`players/${id}/achievements/contestSchool`,{status:'ACTIVE',name:'A School of a contest',leagueWide:true,eventId:null,description:'Won there',firstAwardedAt:at(1)});
  set(`players/${id}/achievements/medal`,{status:'ACTIVE',tab:'High Distinctions',name:'Medal',battles:[
    {eventId:null,matchId:'contest',gameId:'g',earnedAtMs:1},{eventId:'E1',matchId:'m',gameId:'g',earnedAtMs:2}]});
  set(`players/${id}/achievements/contested`,{status:'ACTIVE',tab:'High Distinctions',name:'Won in a contest',battles:[{eventId:null,matchId:'contest',gameId:'g',earnedAtMs:1}]});
  for(const other of P)if(other!==id)for(const kind of ['opponentStats','teammateStats'])set(`players/${id}/${kind}/${other}`,{otherPlayerId:other,matchesTogether:3,wins:1,losses:2});
}
set('events/E1',{title:'First Muster',seasonId:'S2',status:'ACTIVE',startsAt:at(0),warmupEnabled:false});
set('events/E1/warmupSelections/a',{playerId:'a',selected:{matchId:'S2M0',win:true,revision:1,sourceHash:'x'}});
set('goldLedger/g1',{eventId:'E1',playerId:'a',matchId:'S2M0',transactionType:'MATCH_REWARD',component:'MATCH_WIN',amount:5});
set('brokenRecords/E1',{eventId:'E1',records:[],honours:[{kind:'HIGH_DISTINCTION',playerId:'a',name:'Medal',description:'Deed',rank:null,matchIds:['S2M0']}]});
set('relationships/a_b',{pairId:'a_b',playerOneId:'a',playerTwoId:'b',relationship:{rivalry:{status:'ACTIVE',stageId:'ARCHRIVAL'}},chronicle:[{entryId:'x',title:'Private pair entry',playedAtMs:1}]});
set('leagueRecords/fast',{value:1,unit:'ms',holders:[{playerId:'a',value:1}],rebuiltAt:at(5)});
for(const season of ['S1','S2']){
  set('seasons/'+season,{status:season==='S2'?'ACTIVE':'COMPLETED',name:season});
  set(`seasons/${season}/replayRecords/apm`,{value:2,holders:[{playerId:'b',value:2}]});
  for(const id of ['a','b','c'])set(`seasons/${season}/standings/${id}`,{playerId:id,leaguePoints:6,leaguePointUnits:12,mainEventWins:1});
  for(const id of P)set(`seasons/${season}/statistics/${id}`,{matchesPlayed:1});
  for(const [n,[winner,loser]] of [['a','b'],['b','c'],['c','a'],['a','d'],['b','a']].entries()){
    const id=season+'M'+n,recording=n%2===1,sourceHash=hash(id.replace(/\D/g,'')),participants=[winner,loser].map((playerId,i)=>({playerId,team:i+1,slot:i+1}));
    const result={type:'TEAM_WIN',winnerTeam:1,revision:1,sourceGameId:'G1',winningPlayerIds:[winner],losingPlayerIds:[loser],source:recording?'RECORDING_VERIFIED':'PLAYER_CONFIRMED'};
    set('matches/'+id,{seasonId:season,...(season==='S2'?{eventId:'E1'}:{}),format:'ONE_V_ONE',status:'COMPLETED',participants,canonicalResult:result,context:{affectsSeasonStats:true},completedAt:at(n),
      scoringSnapshot:{rules:{act:'MAIN'}},scoringResultRevision:1});
    set(`matches/${id}/games/G1`,{gameNumber:1,status:'COMPLETED',players:participants,canonicalResult:result,...(recording?{activeReplayStatisticsId:sourceHash,
      recordingResultBinding:{sourceHash},replayStatisticsState:'READY',replayStatisticsRevision:1}:{})});
    if(recording)set(`matches/${id}/games/G1/replaySources/${sourceHash}`,measured(id,'G1',{seasonId:season,...(season==='S2'?{eventId:'E1'}:{}),format:'ONE_V_ONE',status:'COMPLETED',participants,canonicalResult:result,completedAt:at(n)},
      {status:'COMPLETED',players:participants,canonicalResult:result,replayStatisticsRevision:1},{state:'READY',matchId:id,gameId:'G1',sourceHash,replayStatisticsRevision:1,
        playerMapping:participants.map((p,i)=>({playerId:p.playerId,replaySlot:i+1}))}));
    for(const playerId of [winner,loser])set(`leaguePointLedger/${id}_${playerId}`,{seasonId:season,...(season==='S2'?{eventId:'E1'}:{}),playerId,matchId:id,amountUnits:4,component:'MATCH_WIN'});
  }
}
await writer.close();

const plain=value=>JSON.parse(JSON.stringify(value));
const profile=async(uid,playerId)=>plain(await getPlayerProfile.run({auth:{uid},data:{playerId}}));
const start=async uid=>plain(await getLeagueBootstrap.run({auth:{uid},data:{}}));
const verdict=async uid=>plain(await getEventDetail.run({auth:{uid},data:{eventId:'E1',section:'roundoff'}})).roundoff;
const battle=async(uid,matchId)=>plain(await getStatisticsExperience.run({auth:{uid},data:{matchId}}));
const hall=async seasonId=>plain(await getStatisticsExperience.run({auth:{uid:'d'},data:{seasonId}}));
const untimed=({generatedAt:_,...answer})=>answer;
const views=async()=>[untimed(await start('d')),untimed(await start('a')),...(await Promise.all([['a','a'],['b','a'],['emperor','a'],['a','d'],['c','emperor']].map(pair=>profile(...pair)))).map(untimed),...await Promise.all(['a','c','emperor'].map(verdict)),...await Promise.all(['S2M0','S2M1'].map(id=>battle('d',id))),await hall('S2')];
const row=async id=>(await db.doc('pages/'+id).get()).data();
/** What the schedule and the triggers do: every marked page is built. */
const settle=async()=>{for(const doc of (await db.collection('pages').get()).docs)if(doc.data().mark)await runStoredPage(doc.id);};
async function agree(label){
  stored();const kept=await views();
  live();const fresh=await views();
  stored();assert.deepEqual(kept,fresh,label);
  return kept;
}

// Without a named release nothing is stored. With one, the first read stores and the second only reads the copy.
live();const before=await views();
assert.equal((await db.collection('pages').get()).size,0);
stored();assert.deepEqual(await views(),before);
assert.deepEqual((await db.collection('pages').get()).docs.map(doc=>doc.id).sort(),['battle_S2M0','battle_S2M1','event_E1','player_a','player_d','player_emperor','season_S2','statistics_S2','worn_league']);
await db.doc('leaguePointLedger/hidden').set({seasonId:'S2',playerId:'a',matchId:'S2M0',amountUnits:4});
const builtAt=(await row('season_S2')).builtAt;await views();
assert.ok(builtAt.isEqual((await row('season_S2')).builtAt),'a current page is not built again');
assert.equal(before[0].leaderboard.find(p=>p.playerId==='a').wins,2);
await db.doc('leaguePointLedger/hidden').delete();

// Storage keeps the parts apart. Nothing private, hidden or veiled is in the shared document.
const shared=JSON.stringify(await row('player_a')),own=JSON.stringify((await db.doc('pages/player_a/private/a').get()).data());
assert.doesNotMatch(shared,/Not public|Expert|Secret epithet|Private pair|goldBalance|ARCHRIVAL|Name a|contest|Won there|learned|First Muster/i);
assert.match(own,/Secret epithet/);assert.match(own,/Private pair/);assert.doesNotMatch(own,/ARCHRIVAL/);
assert.deepEqual((await db.collection('pages/player_a/private').get()).docs.map(doc=>doc.id),['a']);
const [,,mine,others,admins]=before;
assert.equal(mine.achievementCollection.length,7);assert.equal(mine.player.goldBalance,7);assert.equal(mine.relationships.length,1);
for(const view of [others,admins]){
  assert.equal(view.achievementCollection,undefined);assert.deepEqual(view.relationships,[]);assert.deepEqual(view.achievements.map(a=>a.name),['Medal','A School','Shown']);
  assert.deepEqual(view.achievements[0].battles.map(row=>row.title),['First Muster']);
}
assert.equal(others.player.goldBalance,undefined);assert.equal(admins.player.goldBalance,7);
const plainRead=await readPage('player','a');
assert.deepEqual([plainRead.own,plainRead.veiled],[null,null],'the other parts are not even returned unless they are asked for');
assert.match(JSON.stringify((await db.doc('pages/player_a/veiled/part').get()).data()),/Won in a contest/);
assert.deepEqual((await db.doc('pages/player_a').listCollections()).map(part=>part.id).sort(),['private','veiled']);

// Every document a page is built from marks that page when it changes, through the deployed triggers.
const read=new Map(),get=Transaction.prototype.get;
Transaction.prototype.get=async function(ref){
  const result=await get.call(this,ref);
  for(const doc of result.docs??[result])if(doc.exists)read.set(doc.ref.path,doc.data());
  return result;
};
const handlers=[
  [/^players\/([^/]+)\/([^/]+)\/([^/]+)$/,marks.markPagesOnPlayerPart,['playerId','part','id'],{matchesPlayed:9}],
  [/^seasons\/([^/]+)\/([^/]+)\/([^/]+)$/,marks.markPagesOnSeasonPart,['seasonId','part','id'],{matchesPlayed:9}],
  [/^leaguePointLedger\/([^/]+)$/,marks.markPagesOnPoints,['entryId'],{amountUnits:9}],
  [/^leagueRecords\/([^/]+)$/,marks.markPagesOnRecord,['code'],{value:9}],
  [/^relationships\/([^/]+)$/,marks.markPagesOnPair,['pairId'],{chronicle:[]}],
  [/^events\/([^/]+)$/,marks.markPagesOnEvent,['eventId'],{seasonId:'S1'}],
  [/^events\/([^/]+)\/warmupSelections\/([^/]+)$/,marks.markPagesOnCountedWarmup,['eventId','playerId'],{selected:null}],
  [/^brokenRecords\/([^/]+)$/,marks.markPagesOnEventHonours,['eventId'],{honours:[]}],
  [/^goldLedger\/([^/]+)$/,marks.markPagesOnGold,['entryId'],{amount:9}],
  [/^battleReckonings\/([^/]+)$/,marks.markPagesOnReckoning,['ceremonyId'],{revealedAt:null}],
  [/^matches\/([^/]+)$/,rebuildStatisticsOnMatchChange,['matchId'],{activeResultDisputeId:'x'}],
  [/^matches\/([^/]+)\/games\/([^/]+)$/,rebuildStatisticsOnGameChange,['matchId','gameId'],{activeResultDisputeId:'x'}],
  [/^matches\/([^/]+)\/games\/([^/]+)\/replaySources\/([^/]+)$/,rebuildStatisticsOnSourceChange,['matchId','gameId','sourceId'],{state:'WITHDRAWN'}],
];
const snapshot=data=>({data:()=>data,exists:!!data});
async function fire(path,beforeData,afterData){
  const [pattern,handler,names]=handlers.find(([pattern])=>pattern.test(path))??assert.fail('No trigger watches '+path);
  await handler.run({params:Object.fromEntries(pattern.exec(path).slice(1).map((value,i)=>[names[i],value])),data:{before:snapshot(beforeData),after:snapshot(afterData)}});
}
for(const [page,build,id] of [['season_S2',buildSeasonPage,'S2'],['player_a',buildPlayerPage,'a'],['player_b',buildPlayerPage,'b'],['event_E1',buildEventPage,'E1'],['battle_S2M1',buildBattlePage,'S2M1'],['statistics_S2',buildSeasonStatisticsPage,'S2'],['worn_league',buildWornPage,'league']]){
  await readPage(...page.split('_'));
  read.clear();await db.runTransaction(tx=>build(tx,id),{readOnly:true});
  const inputs=[...read];assert.ok(inputs.length>(page.startsWith('battle')?3:10),page);
  for(const [path,data] of inputs){
    // Read live with every answer: who the player is and which Season runs.
    if(/^players\/[^/]+$|^leagueState\//.test(path))continue;
    // Another player's record is read only to see that this player does not hold it.
    if(/(league|replay)Records\//.test(path)&&!data.holders.some(h=>h.playerId===id))continue;
    const change=handlers.find(([pattern])=>pattern.test(path))?.[3];
    await fire(path,data,{...data,...change});
    assert.ok((await row(page)).mark,path+' marks '+page);
    await runStoredPage(page);assert.equal((await row(page)).mark,null);
    await fire(path,data,undefined);assert.ok((await row(page)).mark,'the removal of '+path+' marks '+page);
    await runStoredPage(page);
  }
}
Transaction.prototype.get=get;
// A record that changes hands concerns both holders.
await fire('leagueRecords/fast',{holders:[{playerId:'a'}]},{holders:[{playerId:'b'}]});
assert.ok((await row('player_a')).mark&&(await row('player_b')).mark);await settle();

// The eliminations of an Event come from its sealed testimony, once it is revealed.
await fire('battleReckonings/x',undefined,{eventId:'E1',matchId:'S2M1'});assert.ok((await row('event_E1')).mark&&(await row('battle_S2M1')).mark&&(await row('statistics_S2')).mark);await settle();

// Real changes: until the build the previous answer stays, afterwards the page equals a fresh calculation.
async function change(path,patch,label){
  const ref=db.doc(path),old=(await ref.get()).data(),now=patch&&{...old,...patch};
  await views();await settle();
  const previous=await views();
  if(now)await ref.set(now);else await ref.delete();
  await fire(path,old,now);
  assert.deepEqual(await views(),previous,label+': the previous page until the rebuild');
  await settle();
  const answer=await agree(label);
  assert.notDeepEqual(answer,previous,label);
  await ref.set(old);await fire(path,now,old);await settle();
  assert.deepEqual(await agree(label+' undone'),previous);
}
await change('matches/S2M0',{activeResultDisputeId:'open',status:'DISPUTED'},'dispute');
await change('goldLedger/g1',{amount:9},'Gold');
await change('brokenRecords/E1',{honours:[]},'honours taken back');
await change('matches/S2M1/games/G1/replaySources/'+hash('21'),{state:'WITHDRAWN'},'withdrawn recording');
await change('matches/S2M0/games/G1',{canonicalResult:{revision:2,winningPlayerIds:['b']}},'corrected Game');
await change('seasons/S2/standings/a',{leaguePointUnits:40},'points');
await change('seasons/S2/standings/a',null,'points removed');
await change('players/a/achievements/shown',{status:'WITHDRAWN'},'withdrawn award');
await change('leagueRecords/fast',{holders:[{playerId:'d',value:1}]},'record changes hands');
await change('relationships/a_b',null,'pair removed');

// A right that is taken away does not wait. Each of these holds with an old page, no mark and no trigger.
async function without(path,patch,check){
  const ref=db.doc(path),old=(await ref.get()).data();
  await ref.update(patch);
  try{await check();}finally{await ref.set(old);}
}
const refused=code=>error=>error.code===code;
await without('players/a',{membershipStatus:'SUSPENDED'},async()=>{
  await assert.rejects(profile('b','a'),refused('not-found'));
  await assert.rejects(profile('a','a'),refused('permission-denied'));await assert.rejects(start('a'),refused('permission-denied'));
});
await without('authLinks/a',{playerId:'b'},async()=>{const view=await profile('a','a');assert.equal(view.achievementCollection,undefined);assert.equal(view.player.goldBalance,undefined);assert.deepEqual(view.relationships,[]);});
await without('players/emperor',{role:'PLAYER'},async()=>assert.equal((await profile('emperor','a')).player.goldBalance,undefined));
await without('players/a',{showcasedRecordCodes:[]},async()=>{
  assert.deepEqual((await profile('a','a')).chronicleShowcase.selectedRecords,[]);});
await without('leagueState/singleton',{currentEmperorPlayerId:'a'},async()=>{
  const view=await start('b');assert.equal(view.emperor.playerId,'a');assert.ok(view.leaderboard.every(p=>p.playerId!=='a'));});
await without('leagueState/singleton',{activeSeasonId:'S1'},async()=>{
  // The record of S1 changes first, so that it differs. Nothing marks the page when the next Season opens.
  const record=db.doc('seasons/S1/replayRecords/apm');await record.update({value:99});
  assert.deepEqual((await profile('b','b')).activeSeason.recordsHeld.map(r=>r.value),[99],'at once the records of the new Season');
  await agree('the next Season');await record.update({value:2});});
await without('players/a',{leagueAlias:'New name',currentPowerRating:1234},async()=>{
  const entry=(await start('b')).leaderboard.find(p=>p.playerId==='a');assert.equal(entry.steamName,'New name');assert.equal(entry.currentPowerRating,1234);});
await without('events/E1',{title:'Renamed'},async()=>assert.equal((await profile('b','a')).achievements[0].battles[0].title,'Renamed'));
// The Grand Opening lifts the veil at once, and only there does an answer open the veiled part.
const names=async()=>(await profile('b','a')).achievements.map(a=>[a.name,a.battles?.length]).sort();
const opened={personalityRevelation:{version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'synthetic',openedAt:at(1)}};
await without('leagueState/singleton',opened,async()=>{
  assert.deepEqual(await names(),[['A School of a contest',null],['A School',null],['Medal',2],['Not public',null],['Secret epithet',null],['Shown · Expert',null],['Won in a contest',1]].map(([name,battles])=>[name,battles??undefined]));await agree('after the Grand Opening');});
assert.deepEqual(await names(),[['A School',undefined],['Medal',1],['Shown',undefined]]);
// What everyone wears follows the same veil, on the ladder and for the Emperor.
const worn=async()=>{const {emperor,leaderboard}=await start('b');return Object.fromEntries([emperor,...leaderboard].map(p=>[p.playerId,p.worn]));},medals=(...names)=>names.map(name=>({name,rank:null}));
assert.deepEqual((await worn()).a,{medals:medals('Medal')});assert.deepEqual((await worn()).emperor,{medals:medals('Medal')});
await without('leagueState/singleton',opened,async()=>assert.deepEqual((await worn()).a,{title:'Secret epithet',medals:medals('Medal','Won in a contest')}));
assert.doesNotMatch(JSON.stringify(await row('worn_league')),/contest|Secret epithet|School|Not public|achievementCollection/i);
await agree('after the rights');

// The Imperial Verdict is sealed until the Event starts, also when its page is stored and when a start is moved later.
// Everyone gets their own Gold, and an onlooker has no part of their own.
const open=await verdict('a'),[starts,later]=[at(0),Timestamp.fromMillis(Date.now()+3_600_000)],muster=db.doc('events/E1');
assert.equal(open.points.length>0,true);assert.equal(open.honours.length,1);assert.equal(open.sealed,undefined);assert.equal(open.viewerTreasury.total,5);
assert.equal((await row('event_E1')).owners.includes('emperor'),false);assert.deepEqual((await verdict('emperor')).viewerTreasury,{total:0,entries:[]});
assert.doesNotMatch((await row('event_E1')).payload,/points"|showcase|honours|Medal|treasury|Name a/i);
for(const [event,sealed] of [[{startsAt:later},true],[{startsAt:null},true],[{startsAt:later,status:'CANCELLED',publishedAt:starts},true],[{startsAt:later,status:'COMPLETED'},false],[{startsAt:starts,status:'PUBLISHED'},false]]){
  await muster.update({status:'ACTIVE',...event});
  // The trigger has not run: the seal is read live.
  for(const uid of ['a','emperor']){
    const seen=await verdict(uid);assert.equal(seen.sealed??false,sealed,JSON.stringify(event));
    if(sealed){assert.deepEqual([seen.points,seen.showcase,seen.honours],[[],undefined,undefined]);assert.equal(seen.officialBattles.length,open.officialBattles.length);assert.notEqual(seen.revision,open.revision);}
    else assert.deepEqual([seen.points,seen.showcase,seen.honours],[open.points,open.showcase,open.honours]);
  }
  await agree('the seal '+sealed);
}
// A draft that was cancelled without being announced stays hidden, although its page is stored.
await muster.update({status:'CANCELLED',publishedAt:null});
await assert.rejects(verdict('a'),refused('permission-denied'));assert.ok(await verdict('emperor'));
await muster.update({status:'ACTIVE',startsAt:starts});await fire('events/E1',{},{});await settle();await agree('the seal undone');

// A change during a build is never lost: the build that missed it leaves the mark for the next one.
const ledger=db.doc('leaguePointLedger/late'),late={seasonId:'S2',playerId:'a',matchId:'S2M4',amountUnits:2};
await markPages(['season_S2']);
let once=true;
Transaction.prototype.get=async function(ref){
  const result=await get.call(this,ref);
  if(once&&ref instanceof DocumentReference===false&&result.query&&result.docs?.[0]?.ref.path.startsWith('leaguePointLedger/')){
    once=false;await ledger.set(late);await fire('leaguePointLedger/late',undefined,late);
    assert.notEqual((await row('season_S2')).mark,(await row('season_S2')).building);
  }
  return result;
};
await runStoredPage('season_S2');Transaction.prototype.get=get;
assert.equal(once,false);assert.equal((await row('season_S2')).mark,null);await agree('a change during the build');
await ledger.delete();await fire('leaguePointLedger/late',late,undefined);await settle();

// Many changes at once make one mark, and many runners make one build at a time.
await Promise.all([...Array(12)].map(()=>markPages(['season_S2'])));
await Promise.all([1,2,3,4].map(()=>runStoredPage('season_S2')));
assert.equal((await row('season_S2')).mark,null);assert.equal((await row('season_S2')).building,null);await agree('parallel runners');

// A failed build keeps the old page and its mark, and the schedule repairs it. One that was cut off is taken over.
const standing=db.doc('seasons/S2/standings/a'),kept=(await standing.get()).data();
await standing.update({leaguePointUnits:80});await markPages(['season_S2']);
Transaction.prototype.get=async function(ref){if(ref.path==='seasons/S2/standings')throw Object.assign(new Error('down'),{code:14});return get.call(this,ref);};
await assert.rejects(runStoredPage('season_S2'),/down/);
assert.ok((await row('season_S2')).mark);assert.equal((await row('season_S2')).building,null);
assert.equal((await start('b')).leaderboard.find(p=>p.playerId==='a').leaguePoints,before[0].leaderboard.find(p=>p.playerId==='a').leaguePoints);
Transaction.prototype.get=get;
const longAgo=Timestamp.fromMillis(Date.now()-MARKED_LIMIT_MS);
await db.doc('pages/season_S2').update({staleSince:longAgo});
assert.notEqual((await start('b')).leaderboard.find(p=>p.playerId==='a').leaguePoints,before[0].leaderboard.find(p=>p.playerId==='a').leaguePoints,
  'a mark that waited too long is not shown: the reader calculates and repairs');await agree('after a long wait');
assert.equal((await row('season_S2')).mark,null);
await standing.set(kept);await markPages(['season_S2']);
await db.doc('pages/season_S2').update({staleSince:longAgo,building:(await row('season_S2')).mark,leaseUntil:longAgo});
assert.deepEqual(await refreshStoredPages(),[]);assert.equal((await row('season_S2')).mark,null);await agree('the schedule');

// The trigger hears every write to a page, also those of its own builds. A failing build runs once and then waits for the
// schedule. A mark that a finished build left starts the next one.
const pageWrites=[],known=new Map(),transact=db.runTransaction,mutate=Object.fromEntries(['set','update','delete'].map(name=>[name,Transaction.prototype[name]]));
let touched=new Set(),builds=0;
for(const name of Object.keys(mutate))Transaction.prototype[name]=function(ref,...rest){if(/^pages\/[^/]+$/.test(ref.path))touched.add(ref.id);return mutate[name].call(this,ref,...rest);};
db.runTransaction=async function(work,options){
  if(options?.readOnly){builds++;return transact.call(this,work,options);}
  touched=new Set();const result=await transact.call(this,work,options);
  for(const id of touched){const after=await row(id);pageWrites.push([id,known.get(id),after]);known.set(id,after);}
  return result;
};
const deliver=async()=>{for(let n=0;pageWrites.length&&n<40;n++){const [id,old,now]=pageWrites.shift();
  await marks.buildStoredPage.run({params:{pageId:id},data:{before:snapshot(old),after:snapshot(now)}}).catch(error=>assert.match(error.message,/down/));}
  assert.equal(pageWrites.length,0,'the page writes come to rest');};
known.set('season_S2',await row('season_S2'));
const down=async function(ref){if(ref.path==='seasons/S2/standings')throw Object.assign(new Error('down'),{code:14});return get.call(this,ref);};
Transaction.prototype.get=down;
await standing.update({leaguePointUnits:80});await markPages(['season_S2']);await deliver();
assert.equal(builds,1,'one failure, one build');assert.ok((await row('season_S2')).mark);
await markPages(['season_S2']);await deliver();assert.equal(builds,1,'further changes wait with it');
await db.doc('pages/season_S2').update({staleSince:longAgo});known.set('season_S2',await row('season_S2'));
assert.deepEqual(await refreshStoredPages(),['Page']);await deliver();assert.equal(builds,2,'one attempt of the schedule');
Transaction.prototype.get=get;
await refreshStoredPages();await deliver();assert.equal((await row('season_S2')).mark,null);
await standing.set(kept);await markPages(['season_S2']);await deliver();assert.equal((await row('season_S2')).mark,null,'a mark starts its build');
await db.doc('pages/season_S2').delete();known.delete('season_S2');once=true;
Transaction.prototype.get=async function(ref){
  const result=await get.call(this,ref);
  if(once&&ref.path==='seasons/S2/standings'){once=false;await standing.update({leaguePointUnits:80});await markPages(['season_S2']);}
  return result;
};
await readPage('season','S2');Transaction.prototype.get=get;assert.equal(once,false);assert.ok((await row('season_S2')).mark,'the reader missed a change');
await deliver();assert.equal((await row('season_S2')).mark,null,'its write starts the next build');
await standing.set(kept);await markPages(['season_S2']);await deliver();
delete db.runTransaction;Object.assign(Transaction.prototype,mutate);await agree('the writes of the pages themselves');

// A change whose trigger never came: the schedule renews the pages in use, a few at a time, and no others.
const hours=n=>Timestamp.fromMillis(Date.now()-n*3_600_000),wrong=async()=>(await start('b')).leaderboard.find(p=>p.playerId==='a').leaguePoints!==before[0].leaderboard.find(p=>p.playerId==='a').leaguePoints;
const builtAts=async()=>new Map((await db.collection('pages').get()).docs.map(doc=>[doc.id,doc.data().builtAt.toMillis()]));
const renewed=async()=>{const old=await builtAts();assert.deepEqual(await refreshStoredPages(),[]);return [...await builtAts()].filter(([id,at])=>at!==old.get(id)).map(([id])=>id).sort();};
await readPage('season','S1');for(const id of P)await readPage('player',id);await settle();
assert.deepEqual(await renewed(),[],'nothing is old');
await standing.update({leaguePointUnits:80});assert.equal(await wrong(),false);
await db.doc('pages/season_S2').update({builtAt:hours(6),versionSince:hours(9)});
assert.deepEqual(await renewed(),['season_S2']);assert.equal(await wrong(),true);
await db.doc('pages/event_E1').update({builtAt:hours(7),versionSince:hours(9)});assert.deepEqual(await renewed(),['event_E1'],'the Events of the running Season too');await agree('a lost trigger');await standing.set(kept);
// Built while the release arrived: once more after half an hour, and then not again.
await db.doc('pages/season_S2').update({builtAt:hours(.45),versionSince:hours(.45)});assert.deepEqual(await renewed(),[]);
await db.doc('pages/season_S2').update({builtAt:hours(.52),versionSince:hours(.55)});assert.deepEqual(await renewed(),['season_S2']);assert.deepEqual(await renewed(),[]);
await db.doc('players/c').update({membershipStatus:'SUSPENDED'});
for(const [i,id] of ['season_S1','season_S2',...P.map(p=>'player_'+p)].entries())await db.doc('pages/'+id).update({builtAt:hours(20-i),versionSince:hours(30)});
assert.deepEqual(await renewed(),['player_a','player_b','player_d','player_emperor','season_S2'],'no past Season and nobody who left');
await db.doc('players/c').update({membershipStatus:'ACTIVE'});await db.doc('players/f').set({membershipStatus:'ACTIVE'});await readPage('player','f');
for(const id of ['season_S2',...P.map(p=>'player_'+p),'player_f'])await db.doc('pages/'+id).update({builtAt:hours(id==='season_S2'?7:id==='player_f'?8:9)});
const first=await renewed();assert.equal(first.length,5,'a few at a time');assert.ok(first.includes('season_S2'),'the running Season first');assert.ok(!first.includes('player_f'));
assert.deepEqual(await renewed(),['player_c','player_d','player_emperor','player_a','player_b','player_f'].filter(id=>!first.includes(id)).sort());
await settle();
// All others take turns, the oldest first and one in each run: Battles, and what belongs to a past Season.
for(const [id,age] of [['season_S1',50],['battle_S2M0',49],['battle_S2M1',23]])await db.doc('pages/'+id).update({builtAt:hours(age),versionSince:hours(90)});
await db.doc('pages/season_broken').set({...await row('season_S1'),builtAt:hours(60),mark:'fails',markedAt:hours(0),staleSince:hours(0)});
assert.deepEqual([await renewed(),await renewed(),await renewed()],[['season_S1'],['battle_S2M0'],[]],'also behind one that cannot be built');
await db.doc('pages/season_broken').delete();
await db.doc('pages/battle_S2M0').update({builtAt:hours(.6),versionSince:hours(.6)});assert.deepEqual(await renewed(),['battle_S2M0'],'built while the release arrived');
await db.doc('players/f').delete();await db.doc('pages/player_f').delete();await agree('renewed');

// A reader whose copy cannot be written still answers, and leaves the build to the schedule.
const write=Transaction.prototype.set;
await db.doc('pages/player_c').delete();
Transaction.prototype.set=function(ref,data){if(ref.path==='pages/player_c'&&data.payload)throw Object.assign(new Error('refused'),{code:3});return write.call(this,ref,data);};
assert.equal((await profile('b','c')).player.playerId,'c');Transaction.prototype.set=write;
assert.ok((await row('player_c')).mark);assert.equal((await row('player_c')).building,null,'the next build may start at once');
await runStoredPage('player_c');assert.equal((await row('player_c')).mark,null);await agree('a copy that could not be written');

// After a release every page is built again: by its first reader or by the schedule.
await db.doc('pages/player_a').update({version:'b'.repeat(40),payload:'{"wrong":true}'});await agree('another release, read');
for(const id of ['player_a','season_S2'])await db.doc('pages/'+id).update({version:'b'.repeat(40)});
assert.deepEqual(await refreshStoredPages(),[]);
assert.ok((await db.collection('pages').get()).docs.every(doc=>doc.data().version===release+'-0-0'));
// The statistics of a Battle: a document for each Game, names read live, never half a page, and none that are out of date.
const second={gameNumber:2,status:'COMPLETED',players:[{playerId:'b',team:1,slot:1},{playerId:'c',team:2,slot:2}],activeReplayStatisticsId:hash('9'),replayStatisticsState:'READY',replayStatisticsRevision:1};
const battleDoc=(await db.doc('matches/S2M1').get()).data(),other=measured('S2M1','G2',battleDoc,second,{state:'READY',matchId:'S2M1',gameId:'G2',sourceHash:hash('9'),replayStatisticsRevision:1,playerMapping:[{playerId:'b',replaySlot:1},{playerId:'c',replaySlot:2}]});
await db.doc('matches/S2M1/games/G2').set(second);await db.doc('matches/S2M1/games/G2/replaySources/'+hash('9')).set(other);await fire('matches/S2M1/games/G2',undefined,second);await settle();
const audit=await battle('d','S2M1');assert.deepEqual(audit.games.map(game=>game.gameId),['G1','G2']);assert.deepEqual(audit.games[1].players.map(p=>[p.name,p.values.total]),[['Name b',100],['Name c',200]]);
const partsOf=db.collection('pages/battle_S2M1/parts');
assert.deepEqual((await partsOf.get()).docs.map(doc=>doc.id),['0000','0001']);
assert.deepEqual((await hall('S2')).games.map(game=>game.matchId+game.gameId),['S2M1G1','S2M1G2','S2M3G1']);assert.equal((await hall('missing')).games.length,0);
assert.doesNotMatch(JSON.stringify([await row('battle_S2M1'),(await partsOf.get()).docs.map(doc=>gunzipSync(doc.data().payload).toString())]),/Name |commendationFacts/);
await db.doc('players/b').update({steamName:'Renamed'});assert.equal((await battle('d','S2M1')).games[0].players[0].name,'Renamed');await db.doc('players/b').update({steamName:'Name b'});
await partsOf.doc('0001').update({build:'other'});assert.deepEqual(await battle('d','S2M1'),audit);
await partsOf.doc('0001').delete();assert.deepEqual(await battle('d','S2M1'),audit);assert.equal((await partsOf.get()).size,2);
await db.doc('matches/S2M1/games/G2/replaySources/'+hash('9')).update({state:'WITHDRAWN'});await fire('matches/S2M1/games/G2/replaySources/'+hash('9'),other,{...other,state:'WITHDRAWN'});await settle();
assert.deepEqual([(await battle('d','S2M1')).games.length,(await battle('d','S2M1')).unavailableGames,(await partsOf.get()).size],[1,1,1],'the part of a withdrawn recording is gone');await agree('a Game withdrawn');
await db.doc('matches/S2M1/games/G2').delete();await fire('matches/S2M1/games/G2',second,undefined);await settle();
assert.deepEqual((await battle('d','missing')).games,[]);assert.equal(await row('battle_missing'),undefined);
// A switch that decides what a page contains makes another version of it.
process.env.AOF_ACTIVE_NATIVE_PLAYER_READS='1';await battle('d','S2M1');assert.equal((await row('battle_S2M1')).version,release+'-1-0');delete process.env.AOF_ACTIVE_NATIVE_PLAYER_READS;await agree('a switch');
// The two parts of a page always belong to the same build.
await db.doc('pages/player_a/private/a').update({build:'other'});await agree('mixed parts');
// Deleting every page is safe at any time.
await db.recursiveDelete(db.collection('pages'));await agree('no pages');
await assert.rejects(profile('a','nobody'),refused('not-found'));assert.equal((await row('player_nobody')),undefined);
console.log('PASS: stored pages equal a fresh calculation through every change, failure, race and release.');

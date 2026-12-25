/** The fresh start of EU staging on filled synthetic data: what goes, what stays, every reason to stop, and the new
 * league afterwards. A genuine upload after it is in native-player-upload-emulator.mjs. */
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {db} from '../lib/config/firebase.js';
import {adminCreateSeason} from '../lib/commands/seasons/createSeason.js';
import {adminActivateSeason} from '../lib/commands/seasons/activateSeason.js';
import {enterSeason} from '../lib/commands/seasons/enterSeason.js';
import {adminCreateEvent} from '../lib/commands/events/createEvent.js';
import {adminPublishEvent} from '../lib/commands/events/publishEvent.js';
import {setEventRsvp} from '../lib/commands/events/setRsvp.js';
import {getLeagueBootstrap} from '../lib/queries/getLeagueBootstrap.js';
import {scheduleEventWarmups} from '../lib/triggers/warmupSchedule.js';
import {reconcileBestWarmupsOnMatch} from '../lib/triggers/seasonPoints.js';
import {finalizeRecordingSeries} from '../lib/triggers/recordingSeries.js';
import {rebuildStatisticsOnGameChange} from '../lib/triggers/statisticsExperience.js';
import {DELETE,KEEP,NEW_PLAYER,PART,freshStart,makeList,readLeague} from '../scripts/fresh-start-staging.mjs';

assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:[0-9]+$/);
const wipe=()=>fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${process.env.GCLOUD_PROJECT}/databases/(default)/documents`,{method:'DELETE'});
const at=Timestamp.fromMillis(1.7e12),SECRET='Secret Person';
const account=(role='PLAYER',more={})=>({steamName:SECRET,leagueAlias:SECRET,discordName:'secret@example.com',steamId64:'76561190000000000',membershipStatus:'ACTIVE',role,
  joinedAt:at,createdAt:at,updatedAt:at,admission:{method:'EMPERORS_FAVOR'},...more});
const played={currentPowerRating:1100,powerRatingGames:3,powerRatingAlgorithmVersion:'V',powerRatingProfileId:'P',powerRatingUpdatedAt:at,provisionalRating:true,goldBalance:50,goldReserved:10,showcasedRecordCodes:['AR2_REC_APM'],showcasedAwardIds:['x']};
async function fill(){
  await wipe();
  const writer=db.bulkWriter(),set=(path,data={note:SECRET})=>void writer.set(db.doc(path),data);
  for(const [id,data] of Object.entries({emperor:account('ADMIN',played),ada:account('PLAYER',played),fresh:account('PLAYER',NEW_PLAYER),ghost:account('PLAYER',played)}))set('players/'+id,data);
  for(const id of ['emperor','ada','fresh'])set('authLinks/steam:'+id,{playerId:id});
  for(const id of ['ada','ghost'])for(const part of ['statistics','achievements','ratingHistory','private','chronicleRareControls'])set(`players/${id}/${part}/x`);
  for(const root of KEEP)set(root+'/kept');
  for(const root of DELETE)set(root+'/old');
  // A Battle that only exists through what is below it, and every part somewhere.
  for(const part of PART)set(`matches/gone/${part}/a`);
  for(let i=0;i<320;i++)set(`matches/old/games/G${i}/replaySources/s`);
  set('leagueState/singleton',{activeSeasonId:'old',lastClosedSeasonId:'older',featuredEventId:'old',currentEmperorPlayerId:'emperor',warRoom:{status:'OPEN'},personalityRevelation:{version:'x'},powerRatingProjection:{generation:'g'},updatedAt:at});
  set('leagueState/records',{changed:false});
  await writer.close();
}
const dump=async()=>{
  const rows={};
  const walk=async collection=>void await Promise.all((await collection.listDocuments()).map(async ref=>{
    const [doc,below]=await Promise.all([ref.get(),ref.listCollections()]);if(doc.exists)rows[ref.path]=doc.data();
    await Promise.all(below.map(walk));}));
  await Promise.all((await db.listCollections()).map(walk));
  return rows;
};
const exportUri='gs://backup/fresh';
const operations=async()=>[{done:true,metadata:{'@type':'x/google.firestore.admin.v1.ExportDocumentsMetadata',operationState:'SUCCESSFUL',outputUriPrefix:exportUri,startTime:new Date(Date.now()+1000).toISOString()}}];
const list=async()=>makeList(db,await readLeague(db));
const run=(file,changes={})=>freshStart(db,file,{approved:file.fingerprint,exportUri,operations,...changes});

// What is read, and that no name or address is shown.
await fill();
const before=await dump(),league=await readLeague(db),counts=Object.fromEntries(league.kinds);
assert.deepEqual([league.unknown,league.problems],[[],[]]);
assert.ok(!JSON.stringify([league.kinds,league.unknown,league.problems]).includes('ecret'));
assert.deepEqual(counts.players,{delete:1,reset:2,keep:1},'only a player without a sign-in goes');
assert.deepEqual(counts.leagueState,{delete:1,reset:1,keep:0});
assert.deepEqual(counts['players/*/statistics'],{delete:2,reset:0,keep:0});
assert.equal(counts['matches/*/games/*/replaySources'].delete,320);
for(const root of KEEP)assert.equal(counts[root].delete+counts[root].reset,0,root);
assert.deepEqual(await dump(),before,'reading changes nothing');

// Every reason to stop leaves everything as it was.
const refused=async(prepare,pattern,changes={},undo)=>{
  const file=await list();await prepare?.();const now=await dump();
  await assert.rejects(run(typeof changes==='function'?changes(file):file,typeof changes==='function'?{}:changes),pattern);
  assert.deepEqual(await dump(),now);await undo?.();
};
await refused(null,/not the one of this list/,{approved:'0'.repeat(64)});
await refused(null,/damaged/,file=>({...file,items:file.items.slice(1)}));
await refused(null,/No Firestore export/,{exportUri:'gs://other'});
await refused(()=>db.doc('matches/new').set({}),/changed since the list was made.*matches/,{},()=>db.doc('matches/new').delete());
await refused(()=>db.doc('goldLedger/old').set({note:'x'}),/changed since.*goldLedger/);
await refused(()=>db.doc('authLinks/steam:late').set({playerId:'ghost'}),/changed since.*players/,{},()=>db.doc('authLinks/steam:late').delete());
for(const [path,name] of [['surprise/x','surprise'],['matches/old/surprise/x','matches/*/surprise'],['adminAudit/kept/surprise/x','adminAudit/*/surprise']]){
  await db.doc(path).set({});assert.deepEqual((await readLeague(db)).unknown.map(([kind])=>kind),[name]);
  await refused(null,/Unknown: /);await db.doc(path).delete();
}
await db.doc('players/ada').update({surprise:SECRET});
assert.deepEqual((await readLeague(db)).unknown,[['players (field surprise)',1]]);await refused(null,/field surprise/);
await db.doc('players/ada').set(before['players/ada']);
await db.doc('players/emperor').update({role:'PLAYER'});await refused(null,/No active administrator/);
await db.doc('players/ada').update({role:'ADMIN'});
for(const change of [{role:'PLAYER'},{role:'ADMIN',membershipStatus:'SUSPENDED'}]){await db.doc('players/emperor').update(change);await refused(null,/reigning Emperor is not an active administrator/);}
await db.doc('players/ada').set(before['players/ada']);await db.doc('players/emperor').set(before['players/emperor']);

// Cut off in the middle, then again. New data and changed data in between are left alone.
await fill();
let file=await list();
const start=await dump(),batch=db.batch.bind(db);let commits=0;
db.batch=()=>{const real=batch(),commit=real.commit.bind(real);real.commit=()=>++commits===2?Promise.reject(Object.assign(Error('cut off'),{code:14})):commit();return real;};
await assert.rejects(run(file),/cut off/);db.batch=batch;
let half=await dump();assert.ok(!half['seasons/old']&&!half['events/old']&&half['matches/old/games/G319/replaySources/s'],'Seasons and Events go first');
assert.equal(half['players/ada'].goldBalance,50);
await db.doc('matches/new').set({});await assert.rejects(run(file),/not on the approved list.*matches/);assert.ok((await dump())['matches/new']);await db.doc('matches/new').delete();
await db.doc('honourFacts/old').set({note:'written meanwhile'});await assert.rejects(run(file),/written during the run/);assert.ok((await dump())['honourFacts/old']);
// That needs a new list. A trigger's mark does not.
file=await list();await db.doc('leagueState/records').set({changed:true});
await assert.rejects(run(file),/changed since the list/);file=await list();
assert.equal(await run(file),'DONE');assert.equal(await run(file),'ALREADY_DONE');

const after=await dump(),kept=Object.keys(start).filter(path=>KEEP.has(path.split('/')[0]));
for(const path of kept)assert.deepEqual(after[path],start[path],path);
const expected=[...kept,'players/emperor','players/ada','players/fresh','leagueState/singleton'];
assert.deepEqual(Object.keys(after).filter(path=>!path.startsWith('adminAudit/FRESH_START_')).sort(),expected.sort());
for(const id of ['emperor','ada','fresh'])assert.deepEqual(after['players/'+id],{...account(id==='emperor'?'ADMIN':'PLAYER'),...NEW_PLAYER});
const {updatedAt,...state}=after['leagueState/singleton'];
assert.deepEqual(state,{activeSeasonId:null,featuredEventId:null,currentEmperorPlayerId:'emperor'});

// Late triggers of the deleted Battles, and the schedule, bring nothing back.
const gone={before:{data:()=>({eventId:'old',seasonId:'old',status:'COMPLETED',canonicalResult:{revision:1}})},after:{data:()=>undefined}};
for(const trigger of [reconcileBestWarmupsOnMatch,finalizeRecordingSeries,rebuildStatisticsOnGameChange])await trigger.run({id:'late',params:{matchId:'old',gameId:'G1'},data:gone});
await scheduleEventWarmups.run({});await scheduleEventWarmups.run({});
const settled=(await list()).items.map(item=>item.path);
assert.deepEqual(settled.filter(path=>!path.startsWith('leagueState/')),[],'the empty league stays empty');

// A new league: Season, entry and Event through the ordinary commands.
let requests=0;
const call=(command,data,uid='emperor')=>command.run({auth:{uid:'steam:'+uid,token:{}},data:data&&{requestId:'fresh-request-'+(++requests),...data}});
assert.equal((await call(getLeagueBootstrap,null)).activeSeason,null);
const day=86_400_000,date=ms=>new Date(Date.now()+ms).toISOString();
const {seasonId}=await call(adminCreateSeason,{name:'The First',startsAt:date(-day),endsAt:date(90*day)});
await call(adminActivateSeason,{seasonId});
assert.equal((await db.doc('leagueState/singleton').get()).data().activeSeasonId,seasonId);
for(const id of ['emperor','ada'])await enterSeason.run({auth:{uid:'steam:'+id,token:{}},data:{seasonId}});
const gameConfig={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
const {eventId}=await call(adminCreateEvent,{title:'First Event',startsAt:date(7*day),competitionStyle:'ONE_V_ONE',gameConfig,
  planningConfig:{prioritizeLargestTeams:false,preferredTeamSize:null,allowAsymmetricTeams:false,philosophy:'BALANCED',balanceWeight:1},
  goldRewardSnapshot:{attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}}});
await call(adminPublishEvent,{eventId});
assert.equal((await setEventRsvp.run({auth:{uid:'steam:ada',token:{}},data:{eventId,rsvp:'YES'}})).signupState,'CONFIRMED');
const home=await call(getLeagueBootstrap,null);
assert.equal(home.activeSeason.seasonId??home.activeSeason.id,seasonId);assert.equal(home.viewer.goldBalance,0);
await scheduleEventWarmups.run({});
console.log('fresh start: passed');
await db.terminate();

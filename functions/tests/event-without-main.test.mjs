import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {NOW,nobodyCame,reach} from './support/website-answers.mjs';
import {adminConcludeEventWithoutMain,adminFinaliseEvent} from '../lib/commands/events/finaliseEvent.js';
import {adminMarkEventAttendance} from '../lib/commands/events/markAttendance.js';
import {concludeReadyEvent} from '../lib/services/eventFinalisation.js';
import {readSeasonClosing} from '../lib/services/seasonClosing.js';
import {readOpeningReadiness} from '../lib/services/grandOpeningReadiness.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';
import {db} from '../lib/config/firebase.js';

/* An Event nobody can play a main Battle in (owner, 29 December 2026; 02 §An Event without a main Battle). The Warmup before
 * it was really uploaded and settled (support/website-answers.mjs). */
mock.timers.enable({apis:['Date'],now:NOW});mock.method(console,'info',()=>{});
const run=(callable,data={},uid='id-emperor')=>callable.run({auth:{uid,token:{}},data:{eventId:'e',...data},rawRequest:{}});
const close=(change={},uid)=>run(adminConcludeEventWithoutMain,{expectedRevision:0,reason:'Nobody came to the start.',...change},uid);
const detail=async(uid,section)=>run(getEventDetail,section?{section}:{},uid);
const unchanged=async(rows,action,code,kinds)=>{
  const before=JSON.stringify([...rows]);
  await assert.rejects(action,error=>{assert.equal(error.code,code,error.message);if(kinds)assert.deepEqual([...new Set(error.details.map(row=>row.kind))].sort(),kinds);return true;});
  assert.equal(JSON.stringify([...rows]),before,'a refusal changes nothing');
};
const event=(rows,change)=>rows.set('events/e',{...rows.get('events/e'),...change}),later=Timestamp.fromMillis(NOW+3_600_000);
const main=(status,change={})=>({eventId:'e',seasonId:'s',status,participants:[{playerId:'id-ada'},{playerId:'id-ben'}],scoringSnapshot:{rules:{act:'MAIN'}},...change});

test('it closes for nobody and for one player, once, and only by this separate way',async()=>{
  for(const present of [{},{'id-ada':'CHECKED_IN'},{'id-ben':'LATE_ADDED'},{'id-ada':'NO_SHOW','id-ben':'CHECKED_IN'}]){
    const rows=await reach('settled');nobodyCame(rows,present);
    const {finalisation}=await detail('id-emperor');
    assert.deepEqual(finalisation.withoutMain,{closed:false,allowed:true,blockers:[],present:Object.values(present).filter(status=>status!=='NO_SHOW').length});
    assert.equal((await detail('id-ada')).finalisation,null,'a player learns nothing of it');
    await unchanged(rows,()=>run(adminFinaliseEvent,{expectedRevision:0}),'failed-precondition',['MAIN_MISSING']);
    event(rows,{manualFinalisation:true});process.env.AOF_EVENT_AUTOMATIC_VERDICT_SEASON='s';
    try{assert.equal(await concludeReadyEvent('e'),false,'never by itself');}finally{delete process.env.AOF_EVENT_AUTOMATIC_VERDICT_SEASON;}
    await unchanged(rows,()=>close({},'id-ada'),'permission-denied');
    await unchanged(rows,()=>close({reason:'short'}),'invalid-argument');
    await unchanged(rows,()=>close({expectedRevision:1}),'aborted');
    assert.deepEqual(await close(),{success:true,revision:1});
    const after=JSON.stringify([...rows]);
    assert.equal((await close()).alreadyFinalised,true);assert.equal((await run(adminFinaliseEvent,{expectedRevision:0})).alreadyFinalised,true);
    assert.equal(JSON.stringify([...rows]),after,'a second click or a second Emperor changes nothing');
    const audits=[...rows.values()].filter(row=>row.action==='EVENT_CONCLUDED_WITHOUT_MAIN');
    assert.deepEqual(audits.map(row=>[row.actorPlayerId,row.reason]),[['id-emperor','Nobody came to the start.']]);
  }
});

test('it stays shut while a main Battle is possible, and while anything else is open',async()=>{
  const refused=async(kinds,prepare,present)=>{const rows=await reach('settled');nobodyCame(rows,present);await prepare(rows);await unchanged(rows,()=>close(),'failed-precondition',kinds);};
  await refused(['PLAYERS_PRESENT'],()=>{},{'id-ada':'CHECKED_IN','id-ben':'LATE_ADDED'});
  await refused(['CHECK_IN_OPEN'],rows=>event(rows,{checkInClosesAt:later}));
  // The kickoff was moved: the evening is still to come.
  await refused(['CHECK_IN_OPEN','NOT_STARTED'],rows=>event(rows,{startsAt:later,checkInClosesAt:later}));
  await refused(['WARMUP_OPEN'],rows=>event(rows,{warmupClosesAt:later}));
  for(const status of ['READY','COMPLETED'])await refused(status==='READY'?['GAMES','MAIN_EXISTS','MATCH']:['GAMES','MAIN_EXISTS','PROCESSING','RESULT'],rows=>rows.set('matches/main',main(status)));
  // Its recording was rejected, but it was played.
  await refused(['MAIN_EXISTS'],rows=>rows.set('matches/main',main('VOID',{resolutionReason:'The recording was not valid.'})));
  await refused(['PROCESSING'],rows=>{const key=[...rows.keys()].find(key=>key.startsWith('processingJobs/'));rows.set(key,{...rows.get(key),status:'PENDING'});});
  // An unfinished or disputed Warmup.
  for(const [state,kind] of [['review-other-map','MATCH'],['disputed','DISPUTE']]){
    const rows=await reach(state);nobodyCame(rows);
    await assert.rejects(close(),error=>error.code==='failed-precondition'&&error.details.some(row=>row.kind===kind));
    assert.equal(rows.get('events/e').status,'PUBLISHED');
  }
  // Until it is closed, a player can still be added, and then there are two.
  const rows=await reach('settled');nobodyCame(rows);
  await run(adminMarkEventAttendance,{playerId:'id-ben',status:'LATE_ADDED',reason:'Arrived a little late.'});
  await unchanged(rows,()=>close(),'failed-precondition',['PLAYERS_PRESENT']);
});

test('the Warmup keeps all it brought, and nothing comes from a main Battle',async()=>{
  const rows=await reach('settled');nobodyCame(rows);
  const kept=()=>JSON.stringify([...rows].filter(([key])=>/^(matches|leaguePointLedger|goldLedger|players|seasons|processingJobs|relationships|leagueRecords)\//.test(key)));
  const before=kept();await close();
  assert.equal(kept(),before,'no result, points, Gold, honour or standing changes');
  for(const uid of ['id-ada','id-cleo','id-emperor']){
    const {event:shown,finalisation}=await detail(uid),{roundoff}=await detail(uid,'roundoff');
    assert.equal(shown.status,'COMPLETED');assert.equal(shown.mainNotPlayed,true);
    assert.deepEqual([roundoff.mainNotPlayed,roundoff.mainSettled,roundoff.standingsSettled],[true,false,true],'nothing is left to wait for, and no main result is claimed');
    assert.deepEqual(roundoff.points,[{playerId:'id-ada',warmup:1,main:0,placement:0,emperor:0},{playerId:'id-ben',warmup:3,main:0,placement:0,emperor:0}]);
    const directory=await run(getPlayerSiteDirectory,{},uid);
    assert.equal(directory.events[0].mainNotPlayed,true);
    assert.deepEqual(directory.announcements,[],'no Verdict is announced');
    if(uid==='id-emperor')assert.deepEqual(finalisation.withoutMain,{closed:true,reason:'Nobody came to the start.'});
    else assert.doesNotMatch(JSON.stringify([shown,directory]),/Nobody came/);
  }
  // It ends the evening for the Season without counting as one of its main Events, and brings the Grand Opening no nearer.
  const closing=await db.runTransaction(tx=>readSeasonClosing(tx,'s'));
  assert.deepEqual([closing.blockers,closing.mainEventsPlayed],[[],0]);
  const readiness=await readOpeningReadiness({db,projectId:'demo',challengesAvailable:false,read:target=>target.get(),probe:{qualifiedGames:0,pendingGames:0,unreadableRetainers:0,qualifiedByEvent:{}},revelationEnabled:false,authorities:[]});
  assert.deepEqual(readiness.countedEventIds,[]);
});

test('an Event whose planned main Battle was set aside unplayed says the same',async()=>{
  const rows=await reach('settled');nobodyCame(rows);
  rows.set('matches/main',main('CANCELLED',{resolutionReason:'Both confirmed that it was never played.'}));
  assert.equal((await detail('id-ada')).event.mainNotPlayed,undefined,'not before the Event is closed');
  await run(adminFinaliseEvent,{expectedRevision:0});
  assert.equal((await detail('id-ada')).event.mainNotPlayed,true);
  // A main Battle that was played says nothing of the kind, also when its recording was rejected, alone or beside another.
  const says=async()=>[(await detail('id-ada')).event.mainNotPlayed,(await detail('id-ada','roundoff')).roundoff.mainNotPlayed,(await run(getPlayerSiteDirectory,{},'id-ada')).events[0].mainNotPlayed];
  assert.deepEqual(await says(),[true,true,true]);
  rows.set('matches/other',main('VOID',{resolutionReason:'The recording was not valid.'}));assert.deepEqual(await says(),[undefined,undefined,undefined]);
  rows.delete('matches/other');
  for(const played of [main('COMPLETED',{canonicalResult:{revision:1}}),main('VOID',{resolutionReason:'The recording was not valid.'})]){
    rows.set('matches/main',played);assert.deepEqual(await says(),[undefined,undefined,undefined]);
  }
});

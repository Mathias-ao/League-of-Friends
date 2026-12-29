import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {NOW,reach} from './support/website-answers.mjs';
import {runResultProcessingJob} from '../lib/triggers/processResultJob.js';
import {rebuildStatisticsOnGameChange,rebuildStatisticsOnMatchChange} from '../lib/triggers/statisticsExperience.js';
import {markPagesOnPoints,markPagesOnSeasonPart} from '../lib/triggers/storedPages.js';
import {reconcileBestWarmups} from '../lib/services/bestWarmup.js';
import {runStoredPage} from '../lib/services/storedPages.js';
import {db} from '../lib/config/firebase.js';
import * as api from '../lib/index.js';

/* A result accepted by exception, seen by players whose pages were stored before it (findings 39 and 49). */
mock.timers.enable({apis:['Date'],now:NOW});mock.method(console,'info',()=>{});
process.env.AOF_DEPLOY_GIT_SHA='a'.repeat(40);
const call=(name,data,uid='id-ben')=>api[name].run({auth:{uid,token:{}},data,rawRequest:{}});
const listed=async()=>(await call('getPlayerSiteDirectory',{})).matches[0].result?.winningPlayerIds??null;
const season=async playerId=>{const {activeSeason}=await call('getPlayerProfile',{playerId});return [activeSeason.leaguePoints,activeSeason.competition?.matchesWon??null,activeSeason.competition?.matchesLost??null];};
const accept=rows=>call('adminReviewRecordingResult',{matchId:'m',gameId:'G1',sourceHash:rows.get('matches/m/games/G1').activeReplayStatisticsId,outcome:{type:'TEAM_WIN',winnerTeam:2},
  reason:'Both agreed on another map.',playedWithinWindow:true,mapException:{announcedMaps:['Four Lakes'],recordedMap:'Arabia',otherReasons:[]}},'id-emperor');
/** What the triggers do with every document an action changed. */
async function triggers(rows,before){
  const change=(path,params)=>({params,data:{before:{data:()=>before.get(path)},after:{data:()=>rows.get(path)}}});
  for(const path of [...rows.keys()].filter(path=>before.get(path)!==rows.get(path))){
    const [name,id,part,partId]=path.split('/');
    if(name==='matches'&&!part)await rebuildStatisticsOnMatchChange.run(change(path,{matchId:id}));
    else if(name==='matches'&&part==='games'&&path.split('/').length===4)await rebuildStatisticsOnGameChange.run(change(path,{matchId:id,gameId:partId}));
    else if(name==='seasons'&&partId)await markPagesOnSeasonPart.run(change(path,{seasonId:id,part,id:partId}));
    else if(name==='leaguePointLedger')await markPagesOnPoints.run(change(path,{entryId:id}));
  }
}
/** The build that a mark starts. */
const builds=async rows=>{const marked=[...rows].filter(([path,row])=>path.startsWith('pages/')&&path.split('/').length===2&&row.mark).map(([path])=>path.slice(6));for(const id of marked)await runStoredPage(id);return marked;};

test('the lists and the Battle show an exception at once, the figures of the profile with the first build after it',async()=>{
  const rows=await reach('review-other-map');
  assert.equal(await listed(),null);assert.deepEqual([await season('id-ada'),await season('id-ben')],[[0,null,null],[0,null,null]]);
  assert.ok(rows.get('pages/season_s').payload,'the page of the Season is stored now');

  let before=new Map(rows);await accept(rows);
  // Before any trigger has run.
  assert.deepEqual(await listed(),['id-ben']);
  assert.deepEqual((await call('getMatchDetail',{matchId:'m'})).match.officialWinningPlayerIds,['id-ben']);
  assert.deepEqual((await call('getEventDetail',{eventId:'e',section:'essential'})).matches[0].officialWinningPlayerIds,['id-ben']);

  await triggers(rows,before);
  assert.ok((await builds(rows)).includes('season_s'),'the result itself marks the page, not only the five-minute schedule');
  assert.deepEqual([await season('id-ada'),await season('id-ben')],[[0,0,1],[0,1,0]],'win and loss, before any points');

  before=new Map(rows);await runResultProcessingJob(db.doc([...rows.keys()].filter(path=>path.startsWith('processingJobs/'))[0]),'test');await reconcileBestWarmups('e');
  await triggers(rows,before);await builds(rows);
  assert.deepEqual([await season('id-ada'),await season('id-ben')],[[1,0,1],[3,1,0]]);
});

test('a page that was marked and not yet built is calculated anew after a minute at the latest',async()=>{
  const rows=await reach('review-other-map');await season('id-ben');
  const before=new Map(rows);await accept(rows);await triggers(rows,before);
  assert.deepEqual(await season('id-ben'),[0,null,null],'the figures may be a moment old');
  mock.timers.tick(60_000);
  assert.deepEqual(await season('id-ben'),[0,1,0]);
});

test('a result that is no longer official loses its winner in the lists too, and gets it back with its evidence',async()=>{
  const rows=await reach('settled');assert.deepEqual(await listed(),['id-ben']);
  const path='matches/m/games/G1/replaySources/'+rows.get('matches/m/games/G1').activeReplayStatisticsId,source=rows.get(path);
  rows.set(path,{...source,state:'WITHDRAWN'});await runStoredPage('season_s',0,true);
  assert.equal(await listed(),null);assert.equal((await call('getMatchDetail',{matchId:'m'})).match.officialWinningPlayerIds,null);
  rows.set(path,source);await runStoredPage('season_s',0,true);
  assert.deepEqual(await listed(),['id-ben']);
  // Corrected while the stored page still names the old result: the new official winner shows at once.
  rows.set(path,{...source,state:'WITHDRAWN'});await runStoredPage('season_s',0,true);assert.equal(await listed(),null);rows.set(path,source);
  const m={matchId:'m',gameId:'G1'};
  await call('disputeCanonicalGameResult',{...m,requestId:'dispute-1',category:'WRONG_RESULT',reason:'Please look again.'},'id-ada');assert.equal(await listed(),null);
  await call('adminResolveCanonicalResultDispute',{...m,requestId:'resolve-1',disputeId:'dispute-1',resolution:'CORRECT',reason:'The other side won.',expectedSourceHash:source.sourceHash,winnerTeam:1},'id-emperor');
  assert.deepEqual(JSON.parse(rows.get('pages/season_s').payload).revoked,[{matchId:'m',revision:1}],'no build has run since');
  assert.deepEqual(await listed(),['id-ada']);
  // If the page cannot be read, the lists still answer.
  const quiet=mock.method(console,'error',()=>{}),run=db.runTransaction;rows.delete('pages/season_s');
  Object.defineProperty(db,'runTransaction',{configurable:true,value:(work,options)=>options?.readOnly?Promise.reject(new Error('unreachable')):run(work)});
  try{assert.deepEqual(await listed(),['id-ada']);assert.ok(quiet.mock.callCount());}finally{quiet.mock.restore();}
});

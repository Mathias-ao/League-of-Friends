/** Real answers of the reads the website lives on, for one Warmup in each state its result can have. The upload, the
 * commands that settle, dispute and correct, the result job and the reads are the real ones. The match facts are those of a
 * genuine build 188329 duel on Arabia, won by slot 2; its measurements are empty. The league and every name are made up. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {memoryFirestore} from './memory-firestore.mjs';
import {memoryBucket,recording,uploadEnvironment} from './synthetic-recording.mjs';
import {readStatisticsGateway} from '../../lib/services/statisticsGateway.js';
import {runResultProcessingJob} from '../../lib/triggers/processResultJob.js';
import {scoringSlotId,seasonScoringSnapshot} from '../../lib/engines/seasonPoints.js';
import {CURRENT_SEASON_POINTS_VERSION} from '../../lib/engines/seasonPointsBalance.js';
import {BEST_WARMUP_POLICY,PLAYER_WARMUP_MODEL,resolvePlayerWarmupPolicy} from '../../lib/engines/eventWarmupChallenge.js';
import {reconcileBestWarmups} from '../../lib/services/bestWarmup.js';
import {db} from '../../lib/config/firebase.js';
import * as api from '../../lib/index.js';

export const NOW=Date.parse('2026-12-29T12:00:00Z');
const at=text=>Timestamp.fromMillis(Date.parse(text));
const [duel]=JSON.parse(readFileSync(new URL('../fixtures/recording-outcomes-188329.json',import.meta.url),'utf8'));
const file=recording('winter-duel',['Recorded One','Recorded Two'],duel.matchFacts),hash=file.sourceHash,pair=[{playerId:'id-ada',team:1,slot:1},{playerId:'id-ben',team:2,slot:2}];
const config=map=>({maps:{pool:[map],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}});
const names={'id-ada':'Ada of the Vale','id-ben':'Ben Hollow','id-cleo':'Cleo Marsh','id-emperor':'The Emperor'};
/** A player of the Battle, another member and the Emperor. */
export const VIEWERS={player:'id-ada',member:'id-cleo',emperor:'id-emperor'};

function league(map){
  const scoringSnapshot=seasonScoringSnapshot({act:'WARMUP',diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:null,modelVersion:CURRENT_SEASON_POINTS_VERSION});
  const gold={attendance:0,matchCompletion:0,matchWin:0,additionalRewards:{}};
  const rows=memoryFirestore([
    ...Object.entries(names).flatMap(([id,leagueAlias],i)=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:id==='id-emperor'?'ADMIN':'PLAYER',leagueAlias,steamPersonaName:['Recorded One','Recorded Two'][i]??null,steamIdentityVersion:'AOF_STEAM_IDENTITY_V1',goldBalance:0}]]),
    ['leagueState/singleton',{activeSeasonId:'s',currentEmperorPlayerId:'id-emperor'}],['seasons/s',{name:'First Season',status:'ACTIVE',activatedAt:at('2026-12-01T12:00:00Z')}],
    ...Object.keys(names).map(id=>['seasons/s/participants/'+id,{playerId:id,seasonId:'s',status:'ENTERED'}]),
    ['events/e',{seasonId:'s',title:'The Winter Duel',status:'PUBLISHED',publishedAt:at('2026-12-20T12:00:00Z'),competitionStyle:'ONE_V_ONE',maxParticipants:2,minParticipants:2,timezone:'Europe/Copenhagen',
      signupOpensAt:at('2026-12-20T12:00:00Z'),signupDeadlineAt:at('2026-12-28T18:00:00Z'),warmupOpensAt:at('2026-12-26T12:00:00Z'),checkInOpensAt:at('2026-12-29T18:30:00Z'),checkInClosesAt:at('2026-12-29T19:00:00Z'),
      startsAt:at('2026-12-29T19:00:00Z'),gameConfig:config('Arabia'),warmupClosesAt:at('2026-12-29T19:00:00Z'),warmupEnabled:true,
      warmupPolicy:{...resolvePlayerWarmupPolicy({mode:'RIGID',format:'ONE_V_ONE',gameConfig:config(map)}),scoringPolicy:BEST_WARMUP_POLICY},warmupMatchIds:['m'],officialMatchIds:[],scoringSnapshot,goldRewardSnapshot:gold}],
    ...pair.map(({playerId})=>['events/e/participants/'+playerId,{rsvp:'YES',signupState:'CONFIRMED',attendanceStatus:'NOT_CHECKED',respondedAt:at('2026-12-21T12:00:00Z')}]),
    ...pair.map(({playerId})=>['events/e/scoringSlots/'+scoringSlotId('WARMUP',playerId),{playerId,seasonId:'s',act:'WARMUP',matchId:'m'}]),
    ['matches/m',{seasonId:'s',eventId:'e',matchNumber:1,format:'ONE_V_ONE',teamSizes:[1,1],status:'READY',participants:pair,participantIds:pair.map(row=>row.playerId),opponentKind:'HUMAN',warmupScoringPolicy:BEST_WARMUP_POLICY,
      warmupChallenge:{challengeId:'c',mode:'RIGID',label:'Warmup',chooserPlayerId:'id-ada',completionGold:0},timingPolicy:PLAYER_WARMUP_MODEL,
      context:{type:'SEASON_EVENT',affectsLeaguePoints:true,affectsWarRoomPoints:false,affectsGold:false,affectsSeasonStats:true,affectsLifetimeStats:true,affectsPowerRating:false},
      seriesRule:{maxGames:1,gamesRequiredToWin:1},gameConfigSnapshot:config(map),scoringSnapshot,goldRewardSnapshot:gold,playOpensAt:at('2026-12-26T12:00:00Z'),playClosesAt:at('2026-12-29T19:00:00Z')}],
    ['matches/m/games/G1',{gameNumber:1,status:'READY',players:pair.map(row=>({...row,color:null,civilization:null,civilizationSelection:'UNKNOWN',position:null})),gameConfigSnapshot:config(map)}]]);
  Object.defineProperty(db,'getAll',{configurable:true,value:(...refs)=>Promise.all(refs.filter(ref=>ref.get).map(ref=>ref.get()))});
  Object.defineProperty(db,'doc',{configurable:true,value:path=>{const [name,...rest]=path.split('/');return rest.reduce((ref,part,i)=>i%2?ref.collection(part):ref.doc(part),db.collection(name));}});
  const bucket=memoryBucket();
  Object.defineProperty(getStorage(),'bucket',{configurable:true,value:()=>bucket});
  globalThis.fetch=async()=>new Response(JSON.stringify(file.answer));
  return rows;
}

const call=(name,uid,data={})=>api[name].run({auth:{uid,token:{}},data,rawRequest:{}});
const command=(name,data,uid='id-emperor')=>call(name,uid,{matchId:'m',gameId:'G1',...data});
async function jobs(rows){
  for(const key of [...rows.keys()].filter(key=>key.startsWith('processingJobs/')))await runResultProcessingJob(db.doc(key),'website-answers');
  await reconcileBestWarmups('e');
}
const send=()=>call('uploadReplay','id-ada',{matchId:'m',gameId:'G1',fileName:'winter-duel.aoe2record',replayBase64:file.original.toString('base64'),processingMode:'AUTO',deferProcessing:true});
/** The upload with what its trigger does. A proven winner on an announced map is official at once. */
async function read(rows){
  const {uploadId}=await send(),ref=db.doc('matches/m/games/G1/recordingIngress/'+uploadId);
  await api.processRecordingUpload.run({data:{before:{data:()=>undefined},after:{ref,data:()=>rows.get(ref.path)}}});
}
const except=async rows=>{await read(rows);await command('adminReviewRecordingResult',{sourceHash:hash,outcome:{type:'TEAM_WIN',winnerTeam:2},reason:'Both agreed on another map.',playedWithinWindow:true,
  mapException:{announcedMaps:['Four Lakes'],recordedMap:'Arabia',otherReasons:[]}});};
const dispute=async()=>{await command('disputeCanonicalGameResult',{requestId:'dispute-1',category:'WRONG_RESULT',reason:'Please look again.'},'id-ada');await reconcileBestWarmups('e');};
const settle=async rows=>{await read(rows);await jobs(rows);};
/** The evening is over. `present`: who checked in or was added late. */
export function nobodyCame(rows,present={'id-ada':'CHECKED_IN'}){
  const ago=hours=>Timestamp.fromMillis(NOW-hours*3_600_000);
  rows.set('events/e',{...rows.get('events/e'),startsAt:ago(1),checkInOpensAt:ago(1.5),checkInClosesAt:ago(1),warmupClosesAt:ago(1)});
  for(const {playerId} of pair)rows.set('events/e/participants/'+playerId,{...rows.get('events/e/participants/'+playerId),attendanceStatus:present[playerId]??'NOT_CHECKED'});
}
/** The announced map, and how each state comes about. */
export const STATES={
  'open':['Four Lakes',async()=>{}],
  'processing':['Four Lakes',send],
  'review-other-map':['Four Lakes',read],
  'settled-points-outstanding':['Four Lakes',except],
  'settled':['Arabia',settle],
  'settled-by-exception':['Four Lakes',async rows=>{await except(rows);await jobs(rows);}],
  'disputed':['Arabia',async rows=>{await settle(rows);await dispute();}],
  /** The recording behind the accepted result is no longer valid evidence. */
  'revoked':['Arabia',async rows=>{await settle(rows);const path='matches/m/games/G1/replaySources/'+hash;
    rows.set(path,{...rows.get(path),state:'WITHDRAWN'});await reconcileBestWarmups('e');}],
  'main-not-possible':['Arabia',async rows=>{await settle(rows);nobodyCame(rows);}],
  /** Kickoff has passed, one of the two checked in and the other never came. */
  'closed-without-main':['Arabia',async rows=>{await settle(rows);nobodyCame(rows);
    await command('adminConcludeEventWithoutMain',{eventId:'e',expectedRevision:0,reason:'Only one player came to the start.'});}],
  'corrected':['Arabia',async rows=>{await settle(rows);await dispute();
    await command('adminResolveCanonicalResultDispute',{requestId:'resolve-1',disputeId:'dispute-1',resolution:'CORRECT',reason:'The other side won.',expectedSourceHash:hash,winnerTeam:1});await jobs(rows);}],
};

const sent=value=>JSON.parse(JSON.stringify(value));
/** Statistics as the website gets them on staging: through the gateway, which refuses a field it does not know. */
const statistics=async(uid,scope)=>readStatisticsGateway({data:{operation:'STATISTICS_READ_V1',scope},rawRequest:{get:()=>'Bearer fixture'}},performance.now(),{
  env:{GCLOUD_PROJECT:'age-of-friends-staging-eu',AOF_STATISTICS_GATEWAY:'staging-v1',AOF_STATISTICS_GATEWAY_TARGET_URI:'https://statistics-fixture.example.run.app'},
  authorize:async()=>({}),getIdToken:async()=>'fixture',
  fetcher:async()=>new Response(JSON.stringify({result:await call('getStatisticsExperience',uid,scope)}),{headers:{'content-type':'application/json'}})});

export async function reach(state){
  Object.assign(process.env,uploadEnvironment('m/G1'));
  const [map,way]=STATES[state],rows=league(map);await way(rows);return rows;
}
/** What one viewer gets, and the Statistics, which are the same for all. */
async function answers(uid){
  const profiles={};
  for(const playerId of ['id-ada','id-ben'])profiles[playerId]=await call('getPlayerProfile',uid,{playerId});
  return sent({bootstrap:await call('getLeagueBootstrap',uid),directory:await call('getPlayerSiteDirectory',uid),
    eventEssential:await call('getEventDetail',uid,{eventId:'e',section:'essential'}),eventRoundoff:await call('getEventDetail',uid,{eventId:'e',section:'roundoff'}),
    match:await call('getMatchDetail',uid,{matchId:'m'}),profiles});
}
export async function websiteAnswers(state){
  await reach(state);
  const all={};
  for(const [viewer,uid] of Object.entries(VIEWERS)){
    all[viewer]=await answers(uid);
    const read=sent({match:await statistics(uid,{matchId:'m'}),season:await statistics(uid,{seasonId:'s'})});
    if(all.statistics)assert.deepEqual(read,all.statistics);else all.statistics=read;
  }
  return all;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {deriveRecordingOutcome} from '../lib/engines/recordingOutcome.js';
import {playedMap} from '../lib/engines/playedMap.js';
import {eventFinalisationBlockers} from '../lib/engines/eventFinalisation.js';
import {PLAYER_WARMUP_MODEL} from '../lib/engines/eventWarmupChallenge.js';
import {resolveRecordingResult} from '../lib/services/recordingResult.js';
import {getPlayerSiteDirectory} from '../lib/queries/getPlayerSiteDirectory.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {getMatchDetail} from '../lib/queries/getMatchDetail.js';
import {db} from '../lib/config/firebase.js';

// Genuine match facts of a build 188329 duel on Arabia. The league identities are invented.
const [duel]=JSON.parse(readFileSync(new URL('./fixtures/recording-outcomes-188329.json',import.meta.url),'utf8'));
const players=[{playerId:'ada',slot:1,team:1},{playerId:'ben',slot:2,team:2}];
const mapping=[{playerId:'ada',replaySlot:1,sourceName:'Raw One'},{playerId:'ben',replaySlot:2,sourceName:'Raw Two'}];
const config=(pool,maps={})=>({maps:{pool,selectionMode:'ADMIN',...maps},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}});
const source=(matchId,change={})=>({state:'READY',sourceHash:duel.sourceHash,matchId,gameId:'G1',matchFacts:structuredClone(duel.matchFacts),playerMapping:mapping,...change});
const battle=(pool,change={})=>({seasonId:'s',eventId:'e',format:'ONE_V_ONE',participants:players,status:'READY',seriesRule:{maxGames:1,gamesRequiredToWin:1},gameConfigSnapshot:config(pool),...change});
const past=Timestamp.fromMillis(Date.now()-3_600_000),future=Timestamp.fromMillis(Date.now()+3_600_000);

function league({match=battle(['Four Lakes']),game={},recording=null,receipt=null}={}){
  const rows=[['leagueState/singleton',{activeSeasonId:'s'}],['seasons/s',{name:'One',status:'ACTIVE'}],
    ['events/e',{status:'PUBLISHED',seasonId:'s',title:'Duel',startsAt:future}],
    ...['ada','ben','cleo','emperor'].flatMap(id=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:id==='emperor'?'ADMIN':'PLAYER',steamName:id}]]),
    ['matches/m',match],['matches/m/games/G1',{gameNumber:1,status:'READY',players,gameConfigSnapshot:match.gameConfigSnapshot,
      ...(recording?{activeReplayStatisticsId:duel.sourceHash,replayStatisticsState:'READY',replayStatisticsRevision:1}:{}),...game}]];
  if(recording)rows.push(['matches/m/games/G1/replaySources/'+duel.sourceHash,recording]);
  if(receipt)rows.push(['matches/m/recordingUpload/current',{gameId:'G1',uploadId:'u'}],
    ['matches/m/games/G1/recordingIngress/u',{gameId:'G1',matchId:'m',sourceHash:'f'.repeat(64),fileName:'secret name.aoe2record',...receipt}]);
  return memoryFirestore(rows);
}
async function seen(uid='cleo'){
  const request=data=>({auth:{uid},data});
  const [directory,event,detail]=await Promise.all([getPlayerSiteDirectory.run(request({})),getEventDetail.run(request({eventId:'e',section:'essential'})),getMatchDetail.run(request({matchId:'m'}))]);
  const lists=[directory.matches[0],event.matches[0]];
  assert.equal(Object.hasOwn(event,'recordings'),false,'the first part of the Event never waits for recordings');
  for(const section of ['roundoff',undefined])
    assert.deepEqual((await getEventDetail.run(request({eventId:'e',section}))).recordings,lists[0].recordings?{m:lists[0].recordings}:{},'every list says the same');
  assert.deepEqual(detail.games[0].recording,lists[0].recordings?.[0]??null,'and so does the Battle');
  assert.doesNotMatch(JSON.stringify(lists.map(row=>row.recordings)),/secret|Raw|English/);
  assert.deepEqual(lists.map(row=>row.status),['READY','READY'],'the stored status stays');
  return lists[0].recordings;
}

test('a proven other map is told everywhere with both names, for new and for older reviews',async()=>{
  const expected=[{gameId:'G1',gameNumber:1,state:'AWAITING_REVIEW',reason:{code:'MAP_MISMATCH',expectedMaps:['Four Lakes'],recordedMap:'Arabia'}}];
  league({recording:source('m')});
  assert.equal(await seen().then(rows=>rows[0].state),'PROCESSING','read, but its result is not resolved yet');
  const outcome=await resolveRecordingResult('m','G1',undefined,db);
  assert.equal(outcome.state,'PENDING_ADMIN_REVIEW');assert.equal(outcome.code,'MAP_MISMATCH');
  for(const uid of ['ada','cleo','emperor'])assert.deepEqual(await seen(uid),expected);
  league({recording:source('m',{outcomeQualification:{state:'PENDING_ADMIN_REVIEW',reason:'Older English text'}})});
  assert.deepEqual(await seen(),expected,'a review stored without a code');
});

test('only a proven other map is called one',()=>{
  const read=(pool,{id=9,maps={},change=()=>{}}={})=>{
    const facts=structuredClone(duel.matchFacts);facts.rules.mapId.value=id;facts.headerFieldCandidates['de.rms_map_id']=id;change(facts);
    const settings=config(pool,maps),code=deriveRecordingOutcome(battle(pool),{players,gameConfigSnapshot:settings},source('m',{matchFacts:facts})).code;
    return [playedMap(settings,facts).kind,code];
  };
  assert.deepEqual(read(['Arabia']),['ANNOUNCED',null]);
  assert.deepEqual(read(['Four Lakes','Arabia']),['ANNOUNCED',null],'one of several announced maps');
  assert.deepEqual(read([],{maps:{selectionMode:'UNRESTRICTED'}}),['ANNOUNCED',null]);
  assert.deepEqual(read(['Four Lakes','Arena']),['OTHER','MAP_MISMATCH']);
  assert.deepEqual(read(['Four Lakes','Our own map']),['UNVERIFIED','MAP_UNVERIFIED'],'an announced map without an identity could be the one');
  assert.deepEqual(read(['Arabia'],{id:190}),['UNVERIFIED','MAP_UNVERIFIED'],'the Quick Search copy of the same map');
  assert.deepEqual(read([' qs  ARENA '],{id:29}),['UNVERIFIED','MAP_UNVERIFIED'],'however it was typed');
  assert.deepEqual(read(['Four Lakes'],{id:9999}),['UNKNOWN','MAP_UNKNOWN']);
  assert.deepEqual(read(['Four Lakes'],{id:null}),['UNKNOWN','MAP_UNKNOWN']);
  assert.deepEqual(read(['Four Lakes'],{change:f=>{f.headerFieldCandidates['de.rms_map_id']=29;}}),['CONFLICTING','MAP_CONFLICTING']);
  assert.deepEqual(read(['Four Lakes'],{change:f=>{f.headerFieldCandidates['de.rms_mod_id']=7;}}),['MODDED','MAP_MODDED']);
});

test('every state of an upload, and what an earlier recording still says',async()=>{
  const code=rows=>rows&&[rows[0].state,rows[0].reason?.code??null,rows[0].failedReplacement?.code??null];
  const state=async receipt=>{league({receipt});return code(await seen());};
  assert.equal(await state(null),undefined,'nothing to tell');
  assert.equal(await state({state:'CANCELLED'}),undefined);
  for(const row of [{state:'RECEIVING',leaseUntil:future},{state:'RECEIVED'},{state:'PROCESSING',leaseUntil:past}])assert.deepEqual(await state(row),['PROCESSING',null,null]);
  assert.deepEqual(await state({state:'RECEIVING',leaseUntil:past}),['FAILED','INTERRUPTED',null]);
  assert.deepEqual(await state({state:'FAILED',failureCode:'NAMES_UNRESOLVED'}),['NAMES_NEED_REVIEW','NAMES_UNRESOLVED',null]);
  assert.deepEqual(await state({state:'FAILED',failureCode:'ROSTER_DIFFERS'}),['FAILED','ROSTER_DIFFERS',null]);
  assert.deepEqual(await state({state:'FAILED',message:'An older receipt without a code'}),['FAILED','OTHER',null]);
  assert.deepEqual(await state({state:'PENDING_VERSION',status:'UNSUPPORTED_BUILD'}),['AWAITING_REVIEW','VERSION_UNSUPPORTED',null]);
  assert.deepEqual(await state({state:'PENDING_VERSION',status:'UNSUPPORTED_GAME_SETTINGS'}),['AWAITING_REVIEW','SETTINGS_UNSUPPORTED',null]);
  const recording=source('m',{outcomeQualification:{state:'PENDING_ADMIN_REVIEW',reason:'x'}});
  const replaced=async receipt=>{league({recording,receipt});return code(await seen());};
  assert.deepEqual(await replaced({state:'PROCESSING',leaseUntil:future}),['PROCESSING',null,null]);
  assert.deepEqual(await replaced({state:'FAILED',failureCode:'NAMES_UNRESOLVED'}),['AWAITING_REVIEW','MAP_MISMATCH','NAMES_UNRESOLVED']);
  assert.deepEqual(await replaced({state:'FAILED',failureCode:'INVALID_FILE',sourceHash:duel.sourceHash}),['AWAITING_REVIEW','MAP_MISMATCH',null],'the same recording again replaces nothing');
});

test('a late recording, one of another Battle and changed starters keep their own reasons',async()=>{
  const review=change=>source('m',{outcomeQualification:{state:'PENDING_ADMIN_REVIEW',reason:'x'},...change}),match=battle(['Arabia']);
  const reason=async(change,game)=>{league({match,game,recording:review(change)});const [row]=await seen();return [row.state,row.reason.code];};
  assert.deepEqual(await reason({timingQualification:'ADMIN_REVIEW_REQUIRED'}),['AWAITING_REVIEW','TIMING']);
  assert.deepEqual(await reason({outcomeQualification:{state:'PENDING_ADMIN_REVIEW',code:'ALREADY_USED',reason:'x'}}),['AWAITING_REVIEW','ALREADY_USED']);
  assert.deepEqual(await reason({}),['AWAITING_REVIEW','OTHER'],'unclassified, never a wrong guess');
  assert.deepEqual(await reason({playerMapping:[mapping[0],{...mapping[1],playerId:'cleo'}]}),['NAMES_NEED_REVIEW','NAMES_UNRESOLVED']);
});

test('settled, disputed, cancelled and not yet opened Battles say nothing, and a failed read says so',async()=>{
  const recording=source('m',{outcomeQualification:{state:'PENDING_ADMIN_REVIEW',reason:'x'}});
  const listed=async value=>{league({recording,...value});return (await getPlayerSiteDirectory.run({auth:{uid:'cleo'},data:{}})).matches[0];};
  for(const change of [{status:'COMPLETED'},{status:'DISPUTED'},{status:'CANCELLED'},{activeResultDisputeId:'d'},{canonicalResult:{revision:1}},{playOpensAt:future},{replacementMatchId:'n'}])
    assert.equal(Object.hasOwn(await listed({match:battle(['Four Lakes'],change)}),'recordings'),false,JSON.stringify(change));
  assert.equal(Object.hasOwn(await listed({game:{status:'COMPLETED',canonicalResult:{revision:1}}}),'recordings'),false);
  // The upload receipt cannot be read: no list may then say that the Battle is ready to play.
  const records=league({recording,receipt:{state:'FAILED'}}),get=records.get.bind(records);
  records.get=path=>{if(path==='matches/m/recordingUpload/current')throw new Error('unavailable');return get(path);};
  assert.equal((await getPlayerSiteDirectory.run({auth:{uid:'cleo'},data:{}})).matches[0].recordings,null);
  assert.equal(Object.hasOwn((await getMatchDetail.run({auth:{uid:'cleo'},data:{matchId:'m'}})).games[0],'recording'),false);
});

test('the checklist speaks of celebrating only once every main Battle has its official result',()=>{
  const event={status:'ACTIVE',startsAt:past,warmupPolicy:{modelVersion:PLAYER_WARMUP_MODEL},warmupClosesAt:future};
  const main=change=>({matchId:'x',scoringSnapshot:{rules:{act:'MAIN'}},status:'COMPLETED',canonicalResult:{revision:1},...change});
  const message=matches=>eventFinalisationBlockers(event,matches,[],[],[],Date.now()).find(row=>row.kind==='WARMUP_OPEN').message;
  for(const open of [[],[{matchId:'w',status:'COMPLETED',canonicalResult:{revision:1},scoringSnapshot:{rules:{act:'WARMUP'}}}],[main({status:'READY',canonicalResult:null})],
    [main(),main({activeResultDisputeId:'d'})],[main({status:'CANCELLED'})]])assert.equal(message(open),'Warmups are still open.');
  assert.match(message([main(),main({status:'VOID',canonicalResult:null})]),/can be celebrated now/);
});

test('the Battle page gets the settings of this very Game, never those of the Event around it',async()=>{
  const read=async uid=>(await getMatchDetail.run({auth:{uid},data:{matchId:'m'}})).games[0],everyone=['ada','cleo','emperor'];
  const match=battle(['Arabia']),four=config(['Four Lakes']);
  league({match,game:{gameConfigSnapshot:four}});
  for(const uid of everyone)assert.deepEqual((await read(uid)).gameConfig,four);
  league({match,game:{gameConfigSnapshot:undefined}});
  assert.deepEqual((await read('ada')).gameConfig,match.gameConfigSnapshot,'an older Game has only those of its Battle');
  league({match:{...match,gameConfigSnapshot:undefined}});
  for(const uid of everyone)assert.equal((await read(uid)).gameConfig,null,'none are known');
  // Agreed in sealed correspondence: its players and the Emperor, and everyone once it is played.
  for(const change of [{eventId:null},{warmupChallenge:{mode:'SPECIAL'}}]){
    league({match:battle(['Four Lakes'],change)});
    assert.deepEqual([(await read('ada')).gameConfig,(await read('emperor')).gameConfig],[four,four]);
    assert.equal(Object.hasOwn(await read('cleo'),'gameConfig'),false);
    league({match:battle(['Four Lakes'],{...change,status:'CANCELLED'}),game:{status:'CANCELLED'}});
    assert.equal(Object.hasOwn(await read('cleo'),'gameConfig'),false,'never played');
    league({match:battle(['Four Lakes'],change),recording:source('m')});
    assert.deepEqual((await read('cleo')).gameConfig,four,'its recording proves the Game');
    league({match:battle(['Four Lakes'],change),game:{status:'COMPLETED',canonicalResult:{type:'TEAM_WIN',winnerTeam:1,winningPlayerIds:['ada'],revision:1}}});
    assert.deepEqual((await read('cleo')).gameConfig,four,'accepted without a recording');
  }
});

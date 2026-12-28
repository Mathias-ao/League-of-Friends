import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {fixture} from './support/native-ready-fixture.mjs';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db} from '../lib/config/firebase.js';
import {statisticsMetadata} from '../lib/services/statisticsExperienceProjection.js';
import {getStatisticsExperience} from '../lib/queries/getStatisticsExperience.js';
import {getMatchDetail} from '../lib/queries/getMatchDetail.js';
import {playedCivilizations} from '../lib/engines/playedCivilization.js';

// Genuine match facts of a build 188329 duel on Arabia, in which slot 1 played civilization 32 and slot 2 civilization 4.
const [duel]=JSON.parse(readFileSync(new URL('./fixtures/recording-outcomes-188329.json',import.meta.url),'utf8'));
const facts=(mapId=9,change={})=>{const f=structuredClone(duel.matchFacts);f.rules.mapId.value=mapId;f.headerFieldCandidates['de.rms_map_id']=mapId;Object.assign(f.headerFieldCandidates,change);return f;};
const config=(pool,maps={})=>({maps:{pool,selectionMode:'ADMIN',...maps},victory:{conquest:true},additionalSettings:{}});
const official={revision:1,type:'TEAM_WIN',winnerTeam:1,source:'ADMIN_RESOLVED',winningPlayerIds:['ada'],losingPlayerIds:['ben']};
const read=(pool,matchFacts,{maps,matchId='m',settled=true}={})=>statisticsMetadata(matchId,'g',{format:'ONE_V_ONE',status:settled?'COMPLETED':'READY'},
  {players:[],status:settled?'COMPLETED':'READY',gameConfigSnapshot:config(pool,maps),...(settled?{canonicalResult:official}:{})},{sourceHash:'h',matchFacts});

test('Games are compared under the map that was played, whichever maps were announced',()=>{
  const arabia=read(['Arabia'],facts()).contextKey;
  assert.deepEqual(JSON.parse(arabia.slice(arabia.indexOf('{'))).maps,{pool:['Arabia']});
  for(const other of [read(['Arabia','Arena'],facts()),read(['Arena','Arabia'],facts()),read([],facts(),{maps:{selectionMode:'UNRESTRICTED'}}),
    read(['Arabia'],facts(),{maps:{recordingMapIds:{Arabia:9}}})])assert.equal(other.contextKey,arabia,'one group for one map');
  // Another map than announced: under its own map, never under the announced one, also once the Emperor accepted the result.
  const four=read(['Four Lakes'],facts(140)).contextKey,strayed=read(['Four Lakes'],facts(29));
  assert.notEqual(strayed.contextKey,four);assert.equal(strayed.contextKey,read(['Arena'],facts(29)).contextKey);
  assert.deepEqual(strayed.playedMap,{name:'Arena',announced:['Four Lakes'],kind:'OTHER'});assert.equal(strayed.eligible,true);
  // Without a proven map a Game stands alone, even beside another of the same announced map.
  for(const unproven of [facts(9999),facts(null),facts(9,{'de.rms_map_id':29}),facts(9,{'de.rms_mod_id':7}),undefined]){
    const [one,two]=['m1','m2'].map(matchId=>read(['Arabia'],unproven,{matchId}));
    assert.equal(one.playedMap.name,null);assert.notEqual(one.contextKey,two.contextKey);assert.notEqual(one.contextKey,arabia);
    assert.doesNotMatch(one.contextKey,/Arabia/);
  }
});

async function pending(announced,mapId){
  const f=fixture(),sha=bytes=>createHash('sha256').update(bytes).digest('hex'),at=facts(mapId);
  // The synthetic publication gets the played map before it is published, so that its digests cover it.
  const raw=JSON.parse(gunzipSync(f.objects.get(f.candidate.statistics.path)));
  for(const target of [raw.matchFacts,f.candidate.matchFacts])
    Object.assign(target,{rules:{...target.rules,mapId:at.rules.mapId},headerFieldCandidates:{...target.headerFieldCandidates,'de.rms_map_id':mapId}});
  const plain=Buffer.from(JSON.stringify(raw)),bytes=gzipSync(plain);f.objects.set(f.candidate.statistics.path,bytes);
  Object.assign(f.candidate.statistics,{sha256:sha(bytes),bytes:bytes.length,uncompressedSha256:sha(plain),uncompressedBytes:plain.length});
  f.candidate.provenance.projectionRevision=sha(bytes);f.request.expectedArtifactSha256=sha(bytes);
  await f.run();
  const game=f.rows.get('matches/m/games/g'),match=f.rows.get('matches/m'),source=f.rows.get(f.sourcePath);
  Object.assign(match,{status:'ACTIVE',seasonId:'s',eventId:'e'});game.status='AWAITING_CONFIRMATION';delete game.canonicalResult;
  game.gameConfigSnapshot=config(announced);source.ordinaryUploadVersion='AOF_NATIVE_PLAYER_UPLOAD_V1';
  f.rows.set('authLinks/owner',{playerId:'p1'});
  Object.defineProperty(db,'collection',{configurable:true,value:name=>{const all=f.db.collection(name);return {...all,where:()=>all};}});
  Object.defineProperty(db,'runTransaction',{configurable:true,value:work=>f.db.runTransaction(work)});
  return scope=>getStatisticsExperience.run({data:scope,auth:{uid:'owner',token:{}},rawRequest:{}});
}
test('a Game under review joins no comparison by default, and one on another map never',async t=>{
  const before=process.env.AOF_ACTIVE_NATIVE_PLAYER_READS;process.env.AOF_ACTIVE_NATIVE_PLAYER_READS='1';
  t.after(()=>{if(before===undefined)delete process.env.AOF_ACTIVE_NATIVE_PLAYER_READS;else process.env.AOF_ACTIVE_NATIVE_PLAYER_READS=before;});
  for(const [announced,mapId,comparison,provisional] of [[['Four Lakes'],29,'OTHER_MAP',false],[['Four Lakes'],140,'AWAITING_REVIEW',true],[['Four Lakes'],9999,'AWAITING_REVIEW',true]]){
    const answer=await pending(announced,mapId);
    const {games:[own]}=await answer({matchId:'m'});
    assert.equal(own.sourceMeasurementsEligible,true,'the Battle shows its own measurements');
    const {games:[game],awaitingReview}=await answer({eventId:'e'});
    assert.equal(awaitingReview,1);
    assert.deepEqual([game.eligible,game.comparison,game.sourceMeasurementsEligible],[false,comparison,provisional]);
    assert.ok(game.players.every(player=>player.civilization===null),'no civilization before the official result');
    if(comparison==='OTHER_MAP')assert.match(game.contextKey,/"pool":\["Arena"\]/);
  }
});

test('the civilizations played reach the Battle with the official result, joined by player and never by order',async()=>{
  const expected={1:'BULGARIANS',2:'TEUTONS'};
  for(const [ada,ben] of [[1,2],[2,1]]){
    const players=[{playerId:'ada',team:1,slot:1,civilization:null},{playerId:'ben',team:2,slot:2,civilization:null}];
    const source={state:'READY',sourceHash:duel.sourceHash,matchId:'m',gameId:'G1',matchFacts:facts(),playerMapping:[{playerId:'ben',replaySlot:ben,sourceName:'x'},{playerId:'ada',replaySlot:ada,sourceName:'y'}]};
    const show=async(match,game)=>{
      memoryFirestore([['authLinks/ada',{playerId:'ada'}],...['ada','ben'].map(id=>['players/'+id,{membershipStatus:'ACTIVE',role:'PLAYER',steamName:id}]),
        ['matches/m',{format:'ONE_V_ONE',participants:players,seriesRule:{maxGames:1,gamesRequiredToWin:1},...match}],
        ['matches/m/games/G1',{gameNumber:1,players,activeReplayStatisticsId:duel.sourceHash,replayStatisticsState:'READY',replayStatisticsRevision:1,...game}],
        ['matches/m/games/G1/replaySources/'+duel.sourceHash,source]]);
      return (await getMatchDetail.run({auth:{uid:'ada'},data:{matchId:'m'}})).games[0].players;
    };
    const shown=await show({status:'COMPLETED',canonicalResult:official},{status:'COMPLETED',canonicalResult:official});
    assert.deepEqual(shown.map(row=>[row.playerId,row.playedCivilization,row.civilization]),[['ada',expected[ada],null],['ben',expected[ben],null]]);
    assert.ok((await show({status:'READY'},{status:'READY'})).every(row=>!Object.hasOwn(row,'playedCivilization')),'nothing before the result');
    const unknown=structuredClone(source);unknown.matchFacts.players[ada-1].civilization.rawId=9999;
    assert.deepEqual([...playedCivilizations(unknown)],[['ben',expected[ben]]],'an unknown number is not guessed');
  }
});

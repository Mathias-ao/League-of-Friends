import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {encodeReplayStatistics} from '../lib/services/replayStatisticsStorage.js';
import {db} from '../lib/config/firebase.js';
import * as api from '../lib/index.js';

/* The owner's rule (00 §Names): a person is shown by the name chosen in the league, everywhere. One player here has a
 * different name in the league, on Steam and in each recording. No read of a member or of the Emperor may answer with
 * any of the others. The match facts are those of a genuine duel; the league, the names and the recordings are made up. */
process.env.GCLOUD_PROJECT='league-names-test';process.env.AOF_SOCIAL_HISTORY_REVIEW='v1';
const [duel]=JSON.parse(readFileSync(new URL('./fixtures/recording-outcomes-188329.json',import.meta.url),'utf8'));
const at=ms=>Timestamp.fromMillis(ms),pair=[{playerId:'id-ada',team:1,slot:1},{playerId:'id-ben',team:2,slot:2}];
const foreign=/Foreign/;
const people={
  'id-ada':{leagueAlias:'Ada of the Vale',steamName:'Foreign old label A',steamPersonaName:'Foreign Steam A',steamNameHistory:['Foreign Steam earlier A']},
  'id-ben':{leagueAlias:'Ben Hollow',steamName:'Foreign old label B',steamPersonaName:'Foreign Steam B',steamNameHistory:[]},
  'id-emperor':{leagueAlias:'The Emperor',role:'ADMIN'},
};
const config={maps:{pool:['Arabia'],selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
  victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
/** `swapped`: the recording lists the two in the other order. */
function recording(matchId,names,{swapped=false,settled=false,config:settings=config,eventId}){
  const sourceHash=createHash('sha256').update(matchId).digest('hex'),source={replaySha256:sourceHash,canonicalManifestSha256:'c'.repeat(64),extractionRunId:'run'};
  const matchFacts={...structuredClone(duel.matchFacts),source,modelVersion:'AOF_RECORDING_MATCH_FACTS_V1',identityNamespace:'CANONICAL_REPLAY_PLAYER_ID'};
  matchFacts.game.guid='guid-'+matchId;matchFacts.rules.lockTeams={value:true};matchFacts.diplomacy={commandTimelines:{}};
  const ids=swapped?['id-ben','id-ada']:['id-ada','id-ben'];
  const artifact=encodeReplayStatistics({source,scope:{observedUntilMs:600_000},matchFacts,participants:[1,2].map(slot=>({playerId:slot,replaySlot:slot,displayName:names[slot-1]}))});
  const result={revision:1,type:'TEAM_WIN',winnerTeam:1,source:'ADMIN_RESOLVED',winningPlayerIds:['id-ada'],losingPlayerIds:['id-ben'],sourceGameId:'G1'};
  const match={seasonId:'s',eventId,format:'ONE_V_ONE',participants:pair,gameConfigSnapshot:settings,seriesRule:{maxGames:1,gamesRequiredToWin:1},scoringSnapshot:{rules:{act:'WARMUP'}},
    ...(settled?{status:'COMPLETED',completedAt:at(2_000_000),canonicalResult:result}:{status:'READY'})};
  const game={gameNumber:1,players:pair,gameConfigSnapshot:settings,activeReplayStatisticsId:sourceHash,replayStatisticsState:'READY',replayStatisticsRevision:1,
    ...(settled?{status:'COMPLETED',completedAt:at(2_000_000),canonicalResult:result}:{status:'READY',replayParticipantBindings:names.map((name,i)=>({sourceNameNormalized:name.toLowerCase(),playerId:ids[i]}))})};
  const row={state:'READY',sourceHash,matchId,gameId:'G1',matchFacts,replayStatisticsRevision:1,statistics:{path:sourceHash+'.json.gz',...artifact.metadata},
    playerMapping:[1,2].map(slot=>({replaySlot:slot,playerId:ids[slot-1],sourceName:names[slot-1]})),
    ...(settled?{}:{outcomeQualification:{state:'PENDING_ADMIN_REVIEW',reason:'Under review'}})};
  return {rows:[['matches/'+matchId,match],['matches/'+matchId+'/games/G1',game],['matches/'+matchId+'/games/G1/replaySources/'+sourceHash,row]],file:[sourceHash+'.json.gz',artifact.bytes]};
}
function league(battles){
  const files=new Map(battles.map(battle=>battle.file)),player=([id,row])=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:'PLAYER',steamIdentityVersion:'AOF_STEAM_IDENTITY_V1',...row}]];
  const records=memoryFirestore([...Object.entries(people).flatMap(player),['leagueState/singleton',{activeSeasonId:'s'}],['seasons/s',{name:'Now',status:'ACTIVE',activatedAt:at(9)}],
    ['seasons/old',{name:'Before',status:'COMPLETED',activatedAt:at(1),finalSnapshot:{closedAt:at(5),championPlayerIds:['id-ada'],mainEventsPlayed:1,plannedMainEvents:1,emperor:null,
      standings:[{rank:1,playerId:'id-ada',steamName:'Foreign name at the closing',leaguePoints:3},{rank:2,playerId:'id-gone',steamName:'Foreign former name',leaguePoints:1}]}}],
    ...['one','two'].map(id=>['events/'+id,{seasonId:'s',title:'Duel '+id,status:'PUBLISHED',startsAt:at(Date.now()+9e6),warmupMatchIds:['m-'+id]}]),
    ...['id-ada','id-ben'].flatMap(id=>['one','two'].map(e=>['events/'+e+'/participants/'+id,{rsvp:'YES',signupState:'CONFIRMED'}])),
    ['leagueRecords/AR2_REC_CASTLE',{name:'Castle',value:942,unit:'seconds',direction:'MIN',holders:[{playerId:'id-ben',matchId:'m-one',value:942}]}],
    ['players/id-ada/opponentStats/id-ben',{otherPlayerId:'id-ben',matchesTogether:1,wins:1,losses:0}],
    ...battles.flatMap(battle=>battle.rows)]);
  Object.defineProperty(db,'getAll',{configurable:true,value:(...refs)=>Promise.all(refs.map(ref=>ref.get()))});
  Object.defineProperty(db,'doc',{configurable:true,value:path=>{const [name,...rest]=path.split('/');return rest.reduce((ref,part,i)=>i%2?ref.collection(part):ref.doc(part),db.collection(name));}});
  Object.defineProperty(getStorage(),'bucket',{configurable:true,value:()=>({file:path=>({download:async()=>[files.get(path)]})})});
  return records;
}
const one=options=>recording('m-one',['Foreign Rider','Foreign p123'],{settled:true,eventId:'one',...options});
const two=options=>recording('m-two',['Foreign Señor','Foreign Rider'],{swapped:true,eventId:'two',...options});
/** The two recordings in either order of upload and of document. */
const orders=[[one(),two()],[two(),one()]];

test('no read answers with a name from Steam, from a recording or from an older time, for member and Emperor',async()=>{
  for(const battles of orders)for(const uid of ['id-ada','id-ben','id-emperor']){
    league(battles);
    const run=async(name,data={})=>{
      const answer=await api[name].run({auth:{uid,token:{}},data,rawRequest:{}}),text=JSON.stringify(answer);
      assert.doesNotMatch(text,foreign,name+' '+JSON.stringify(data)+' for '+uid);
      // Whoever is named is named by the league, and a player ID is never a name.
      assert.doesNotMatch(text,/"(steamName|name|leagueAlias|challengerName|holder)":"id-/,name);
      return answer;
    };
    const directory=await run('getPlayerSiteDirectory');
    assert.deepEqual(directory.players.map(player=>player.steamName).sort(),['Ada of the Vale','Ben Hollow','The Emperor']);
    assert.deepEqual(directory.pastSeasons[0].standings.map(row=>row.steamName),['Ada of the Vale','Unknown player']);
    await run('getLeagueBootstrap');await run('getMyMembership');await run('getWarRoom');
    for(const eventId of ['one','two'])for(const section of ['essential','roundoff',undefined])await run('getEventDetail',section?{eventId,section}:{eventId});
    for(const playerId of ['id-ada','id-ben'])await run('getPlayerProfile',{playerId});
    for(const matchId of ['m-one','m-two']){
      await run('getMatchDetail',{matchId});
      const replay=await run('getReplayStatistics',{matchId,gameId:'G1'});
      assert.equal(replay.statistics.matchFacts.players.every(row=>Object.hasOwn(row,'civilization')),matchId==='m-one','no civilization before the official result');
      assert.deepEqual(replay.playerMapping.map(row=>Object.keys(row)),[['replaySlot','playerId'],['replaySlot','playerId']]);
    }
    for(const scope of [{matchId:'m-one'},{matchId:'m-two'},{eventId:'one'},{seasonId:'s'}]){
      const {games}=await run('getStatisticsExperience',scope);
      assert.ok(games.length);
      for(const game of games){
        assert.deepEqual(game.players.map(player=>[player.playerId,player.name]).sort(),[['id-ada','Ada of the Vale'],['id-ben','Ben Hollow']]);
        assert.equal(JSON.parse(game.bindingKey).mapping.length,2,'the website still learns which slot belongs to whom');
      }
    }
    await run('getSocialHistory');await run('getPlayerChronicle');
  }
});

test('each Chronicle entry names its own two players, and a Game under review neither opens the story nor has a winner',async()=>{
  for(const battles of orders)for(const [owner,other] of [['id-ada','id-ben'],['id-ben','id-ada']]){
    const records=league(battles),read=async()=>{
      const {chronicle,names}=await api.getPlayerChronicle.run({auth:{uid:owner,token:{}},data:{},rawRequest:{}});
      assert.deepEqual(chronicle.pages.map(page=>page.counterpartPlayerId),[other]);
      return {names,first:chronicle.pages[0].entries[0],second:chronicle.pages[0].entries[1],length:chronicle.pages[0].entries.length};
    };
    const {first,second,length,names}=await read();
    assert.equal(length,2);assert.deepEqual([first.battleId,second.battleId],['m-one','m-two'],'the settled Battle opens the story in either order of upload');
    for(const entry of [first,second])for(const name of ['Ada of the Vale','Ben Hollow'])assert.match(entry.paragraphs.join(' '),new RegExp(name));
    assert.equal(names[other],people[other].leagueAlias);
    assert.equal(second.resultStatus,'UNRESOLVED');assert.equal(second.result.winningPlayerIds,null);
    assert.match(second.paragraphs[0],/the official result is pending\.$/);assert.doesNotMatch(JSON.stringify(second),/first|prevailed|victor/i);
    // A new name reaches what was written before.
    records.set('players/id-ben',{...records.get('players/id-ben'),leagueAlias:'Ben Renamed'});
    const renamed=await read();
    assert.match(JSON.stringify(renamed.first),/Ben Renamed/);assert.doesNotMatch(JSON.stringify(renamed),/Ben Hollow/);
    assert.deepEqual([renamed.first.entryId,renamed.first.sceneId],[first.entryId,first.sceneId]);
  }
});

test('a Game under review alone is one plain line, and Commendations say that they are provisional',async()=>{
  league([two()]);
  const {chronicle}=await api.getPlayerChronicle.run({auth:{uid:'id-ada',token:{}},data:{},rawRequest:{}});
  const [entry]=chronicle.pages[0].entries;
  assert.equal(entry.rubric,'BATTLE LEDGER');assert.equal(entry.title,'Recorded league Battle');assert.doesNotMatch(JSON.stringify(entry),/first/i);
});

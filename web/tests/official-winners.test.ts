import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {act,createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {battlePoints,officialWinners,type EventDetail,type MatchDetail,type MatchRecord} from '../src/domain/league';
import {battleSides,battleState} from '../src/domain/battleRegister';
import {leagueBehind} from '../src/ui/detailNavigation';
import {BattleResultHeading} from '../src/ui/BattleDetails';
import {navigationFixture} from './detail-navigation-fixture.mjs';
// The answers are those of the server's own code, not written by hand.
import {memoryFirestore} from '../../functions/tests/support/memory-firestore.mjs';
import {Timestamp} from '../../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import {getEventDetail} from '../../functions/lib/queries/getEventDetail.js';
import {getMatchDetail} from '../../functions/lib/queries/getMatchDetail.js';
import {getPlayerSiteDirectory} from '../../functions/lib/queries/getPlayerSiteDirectory.js';
import {resolveRecordingResult} from '../../functions/lib/services/recordingResult.js';
import {adminReviewRecordingResult} from '../../functions/lib/commands/results/reviewRecordingResult.js';
import {disputeCanonicalGameResult} from '../../functions/lib/commands/results/disputeCanonicalGameResult.js';

const [duel]=JSON.parse(readFileSync(new URL('../../functions/tests/fixtures/recording-outcomes-188329.json',import.meta.url),'utf8'));
const players=[{playerId:'ada',slot:1,team:1},{playerId:'ben',slot:2,team:2}],hash=duel.sourceHash;
/** A duel on Arabia, won by the second side. Announced for Four Lakes it can only be settled as an exception. */
function league(pool:string[]){
  const config={maps:{pool,selectionMode:'ADMIN'},civilizations:{mode:'UNRESTRICTED',allowed:[],banned:[],customRuleCode:null},
    victory:{conquest:true,wonder:false,relic:false,customRuleCode:null},diplomacyEnabled:false,additionalSettings:{}};
  return memoryFirestore([['leagueState/singleton',{activeSeasonId:'s'}],['seasons/s',{name:'One',status:'ACTIVE'}],
    ['events/e',{status:'PUBLISHED',seasonId:'s',title:'Duel',startsAt:Timestamp.fromMillis(Date.now()+3_600_000)}],
    ...['ada','ben','cleo','emperor'].flatMap(id=>[['authLinks/'+id,{playerId:id}],['players/'+id,{membershipStatus:'ACTIVE',role:id==='emperor'?'ADMIN':'PLAYER',steamName:id}]]),
    ['matches/m',{seasonId:'s',eventId:'e',format:'ONE_V_ONE',participants:players,status:'READY',seriesRule:{maxGames:1,gamesRequiredToWin:1},gameConfigSnapshot:config}],
    ['matches/m/games/G1',{gameNumber:1,status:'READY',players,gameConfigSnapshot:config,activeReplayStatisticsId:hash,replayStatisticsState:'READY',replayStatisticsRevision:1}],
    ['matches/m/games/G1/replaySources/'+hash,{state:'READY',sourceHash:hash,matchId:'m',gameId:'G1',matchFacts:structuredClone(duel.matchFacts),
      playerMapping:players.map(p=>({playerId:p.playerId,replaySlot:p.slot,sourceName:'x'}))}]] as never);
}
const run=(callable:{run:(request:never)=>Promise<unknown>},data:object,uid='cleo')=>callable.run({auth:{uid},data} as never);
async function answers(uid?:string){
  const [list,event,battle]=await Promise.all([run(getPlayerSiteDirectory,{},uid),run(getEventDetail,{eventId:'e',section:'essential'},uid),run(getMatchDetail,{matchId:'m'},uid)]) as [{matches:MatchRecord[]},EventDetail,MatchDetail];
  // Over the wire a field without a value is gone.
  const wire=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
  return {list:wire(list).matches[0],event:wire(event).matches[0],battle:wire(battle)};
}
const everywhere=async(expected:string[]|null,label:string)=>{
  for(const uid of ['ada','cleo','emperor']){
    const {list,event,battle}=await answers(uid);
    for(const [where,match] of Object.entries({list,event,battle:battle.match})){
      assert.deepEqual(officialWinners(match),expected,where+' for '+uid);
      if(match.status==='COMPLETED'||expected)assert.equal(battleState(match,0).label,label,where);
      assert.deepEqual(battleSides(match).sides.map(side=>side.won),expected?[false,true]:[null,null]);
    }
    assert.equal(/OFFICIAL BATTLE RESULT/.test(renderToStaticMarkup(createElement(BattleResultHeading,{data:battle}))),!!expected);
  }
};

test('the winner of an ordinary Battle and of one accepted by exception is read alike from every real answer',async()=>{
  league(['Arabia']);await resolveRecordingResult('m','G1');await everywhere(['ben'],'Completed');
  league(['Four Lakes']);await resolveRecordingResult('m','G1');await everywhere(null,'');
  assert.equal(((await answers('emperor')).list.recordings??[])[0]?.state,'AWAITING_REVIEW');
  await run(adminReviewRecordingResult,{matchId:'m',gameId:'G1',sourceHash:hash,outcome:{type:'TEAM_WIN',winnerTeam:2},reason:'Both played the wrong map.',playedWithinWindow:true,
    mapException:{announcedMaps:['Four Lakes'],recordedMap:'Arabia',otherReasons:[]}},'emperor');
  await everywhere(['ben'],'Completed');
  // Contested again, nobody has won it on any page.
  await run(disputeCanonicalGameResult,{requestId:'dispute-1',matchId:'m',gameId:'G1',category:'WRONG_RESULT',reason:'The other side won this Game.'},'ada');
  await everywhere(null,'Disputed');
  assert.equal(battleState((await answers()).event,0).label,'Disputed');
});

test('points are told only when known, and a pending placement is no zero',()=>{
  const match={matchId:'m',format:'ONE_V_ONE',status:'COMPLETED',participants:[],officialWinningPlayerIds:['ben'],
    scoringBreakdown:[{playerId:'ada',matchCompletion:1,matchWin:0,placement:0,emperor:0,placementState:'NOT_APPLICABLE'}]} as MatchRecord;
  assert.equal(battlePoints(match,'ada'),1);assert.equal(battlePoints(match,'cleo'),null);
  assert.equal(battlePoints({...match,scoringState:'PENDING'},'ada'),null);assert.equal(battlePoints({...match,scoringBreakdown:[]},'ada'),null);
  assert.equal(battlePoints({...match,officialWinningPlayerIds:null},'ada'),null);
  assert.equal(battlePoints({...match,scoringBreakdown:[{...match.scoringBreakdown![0],placementState:'PENDING'}]},'ada'),null);
});

test('the league is read again only when an open detail knows more',async()=>{
  league(['Arabia']);const before=(await answers()).list;
  await resolveRecordingResult('m','G1');const {list,event,battle}=await answers();
  const snapshot=(match:MatchRecord)=>({matches:[match]}) as never;
  assert.ok(leagueBehind(snapshot(before),[event]));assert.ok(leagueBehind(snapshot(before),[battle.match]));
  assert.equal(leagueBehind(snapshot(list),[event]),null);assert.equal(leagueBehind(snapshot(list),[battle.match]),null);
  assert.ok(leagueBehind(snapshot(list),[{...event,result:{...event.result,revision:2}}]),'a corrected result');
  assert.equal(leagueBehind(snapshot({...list,result:{...list.result,revision:3}}),[event]),null,'an older detail never asks');
});

test('a result settled inside the open Battle reaches the profile behind it without a reload',async()=>{
  const ui=await navigationFixture({kind:'player',summaryStatus:'READY'});try{
    const profile=()=>document.querySelector('.profile-battle-record')!,settled=ui.match.match,winner=settled.participants[0].playerId;
    await act(async()=>[...document.querySelectorAll<HTMLButtonElement>('.retainer-niche')].find(niche=>niche.textContent!.includes(settled.participants[0].steamName))?.click());
    await act(async()=>profile().querySelector<HTMLButtonElement>('.battle-line')!.click());
    const id=ui.calls.filter(call=>call.kind==='match').at(-1)!.id,loads=ui.loads(),answer=(change:object)=>({...ui.match,match:{...settled,matchId:id,...change}});
    assert.doesNotMatch(profile().textContent!,/Victory/);
    // The league answers the settled Battle from now on; the open Battle is the first to know.
    const snapshot=ui.snapshot();for(const match of snapshot.matches)if(match.matchId===id)Object.assign(match,{status:'COMPLETED',result:{revision:1,winningPlayerIds:[winner]}});
    await ui.complete('match',answer({status:'COMPLETED',officialWinningPlayerIds:[winner],result:{revision:1,winningPlayerIds:[winner]},scoringState:'PENDING',scoringBreakdown:[]}),ui.calls.filter(call=>call.kind==='match').length-1);
    assert.equal(ui.loads(),loads+1,'the league is read once more');
    assert.match(profile().textContent!,/Victory/);
    assert.ok(document.querySelector('.battle-details'),'the open Battle stays in place meanwhile');
    assert.match(document.querySelector('.battle-detail-header')!.textContent!,/wins.*being calculated/);
    // The second reading that follows the league's own news replaces it in place; it asks for nothing more.
    await ui.complete('match',answer({status:'COMPLETED',officialWinningPlayerIds:[winner],result:{revision:1,winningPlayerIds:[winner]},scoringState:'COMPLETE'}),ui.calls.filter(call=>call.kind==='match').length-1);
    assert.equal(ui.loads(),loads+1);assert.doesNotMatch(document.querySelector('.battle-detail-header')!.textContent!,/being calculated/);
  }finally{await ui.close();}
});

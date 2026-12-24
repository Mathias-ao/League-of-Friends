import test from "node:test";
import assert from "node:assert/strict";
import {computeMatchRewards} from "../lib/engines/rewardEngine.js";
import {normalizeOutcome,winningPlayerIds,assertIndependentConfirmation} from "../lib/engines/resultEngine.js";
import {seasonScoringSnapshot,rankSeasonStandings,maskUnavailableSeasonAwards} from "../lib/engines/seasonPoints.js";
import {verifiedFFAPlacements} from "../lib/engines/ffaPlacements.js";
import {rebuildCompetitionStatistics} from "../lib/engines/statisticsEngine.js";
import {currentOfficialGameOutcome} from "../lib/engines/recordingMatchFacts.js";

const roster=(count=5)=>Array.from({length:count},(_,i)=>({playerId:"p"+(i+1),slot:i+1,team:null}));
const binding=(count=5)=>({sourceStatisticsId:"source-a",replaySha256:"a".repeat(64),rosterIds:roster(count).map(p=>p.playerId),resultRevision:1,policy:"ELIMINATION_ORDER",winnerIds:["p1"]});
const ranked=ranks=>ranks.map((rank,i)=>({playerId:"p"+(i+1),...(rank>3?{state:"NO_PLACE"}:{state:"VERIFIED",place:rank})}));
const evidence=(count=5)=>({modelVersion:"AOF_FFA_PLACEMENTS_V2",qualification:"VERIFIED",policy:"ELIMINATION_ORDER",sourceStatisticsId:"source-a",replaySha256:"a".repeat(64),resultRevision:1,players:ranked(roster(count).map((_,i)=>i+1))});
function match({count=5,winners=["p1"],diplo=true,act="MAIN",emperor=null,format="FFA",placements=null,version="AOF_SEASON_POINTS_V1",...overrides}={}) {
  return {participants:roster(count),format,
    canonicalResult:{type:winners.length>1?"COALITION_WIN":"PLAYER_WIN",winnerPlayerId:winners.length===1?winners[0]:null,winnerTeam:null,winnerPlayerIds:winners,winningPlayerIds:winners,revision:1},
    context:{affectsLeaguePoints:true,affectsGold:true,affectsWarRoomPoints:false},
    scoringSnapshot:seasonScoringSnapshot({modelVersion:version,act,diplomacyEnabled:diplo,placementPolicy:diplo?"NONE":"ELIMINATION_ORDER",emperorPlayerId:emperor}),
    placementEvidence:placements,placementSourceBinding:binding(count),
    goldRewardSnapshot:{matchCompletion:2,matchWin:3},...overrides};
}
const points=row=>Object.values(row.leaguePoints).reduce((a,b)=>a+b,0);
test("main participation and solo victory are 4/10; Gold stays independent",()=>{
  const rows=computeMatchRewards(match());assert.deepEqual(rows.map(points),[10,4,4,4,4]);
  assert.deepEqual(rows[0].gold,{matchCompletion:2,matchWin:3});
});
for(const count of [1,2,3,4,5,6,7])test(count+" diplomatic winners divide one six-point pool",()=>{
  const rows=computeMatchRewards(match({count:8,winners:roster(count).map(p=>p.playerId)}));
  assert.ok(Math.abs(rows.reduce((sum,row)=>sum+row.leaguePoints.matchWin,0)-6)<1e-9);
  assert.equal(rows[0].leaguePoints.matchWin,6/count);assert.equal(points(rows.at(-1)),4);
});
test("warm-up wins total 3 and never award Emperor bonuses",()=>{
  assert.deepEqual(computeMatchRewards(match({count:2,format:"ONE_V_ONE",act:"WARMUP",emperor:"p2"})).map(points),[3,1]);
});
test("each main winner gets Emperor bonus only when Emperor is an opposing loser",()=>{
  assert.deepEqual(computeMatchRewards(match({winners:["p1","p2"],emperor:"p3"})).map(points),[9,9,4,4,4]);
  assert.equal(computeMatchRewards(match({winners:["p1","p2"],emperor:"p2"}))[0].leaguePoints.emperor,0);
  assert.equal(computeMatchRewards(match({emperor:"absent"}))[0].leaguePoints.emperor,0);
});
for(const count of [2,3,4,5,8])test("podium thresholds with "+count+" starters",()=>{
  const rows=computeMatchRewards(match({count,diplo:false,placements:evidence(count)}));
  assert.equal(points(rows[0]),10);assert.equal(points(rows[1]),count>=3?6:4);
  if(count>=3)assert.equal(points(rows[2]),count>=5?5:4);
  assert.equal(rows[0].placementState,"VERIFIED");
});
test("missing finishing order remains pending rather than qualified zero",()=>{
  const rows=computeMatchRewards(match({diplo:false}));
  assert.deepEqual(rows.map(points),[10,4,4,4,4]);assert.ok(rows.every(row=>row.placementState==="PENDING"));
});
test("verified ties share occupied podium bonuses without inflation",()=>{
  const e=evidence();e.players=ranked([1,2,2,4,5]);
  const rows=computeMatchRewards(match({diplo:false,placements:e}));
  assert.equal(rows[1].leaguePoints.placement,1.5);assert.equal(rows[2].leaguePoints.placement,1.5);
});
for(const [field,value] of [["qualification","UNRESOLVED"],["policy","OBJECTIVE_RANK"],["sourceStatisticsId","old"],["replaySha256","wrong"],["resultRevision",2]])test("reject stale placement "+field,()=>{
  const e={...evidence(),[field]:value};assert.equal(verifiedFFAPlacements(e,binding()),null);
  assert.equal(computeMatchRewards(match({diplo:false,placements:e}))[0].placementState,"PENDING");
});
test("invalid roster, order and first-place mismatch cannot establish placements",()=>{
  const open=bestPlace=>({state:"PENDING",bestPlace,reason:"doubt"}),row=(i,change)=>evidence().players.map((p,at)=>at===i?{playerId:p.playerId,...change}:p);
  for(const players of [evidence().players.slice(1),ranked([1,1,1,1,1]),ranked([2,3,4,5,6]),ranked([2,1,3,4,5]),ranked([1,3,4,5,6]),ranked([1,2,2,3,5]),
    row(3,open(2)),ranked([1,2,2,4,5]).with(3,{playerId:"p4",...open(3)}),row(2,open(1)),row(2,{state:"GUESS"}),
    evidence().players.map(p=>({...p,playerId:p.playerId==="p1"?"stranger":p.playerId}))]) {
    assert.equal(verifiedFFAPlacements({...evidence(),players},binding()),null);
  }
});
test("diplomatic FFA ignores placement evidence",()=>{
  const rows=computeMatchRewards(match({placements:evidence()}));
  assert.equal(rows[1].leaguePoints.placement,0);assert.equal(rows[1].placementState,"NOT_APPLICABLE");
});
test("nondiplomatic coalition and malformed snapshots fail closed",()=>{
  assert.throws(()=>computeMatchRewards(match({diplo:false,winners:["p1","p2"]})),/one winner/);
  assert.throws(()=>computeMatchRewards(match({scoringSnapshot:{rules:{modelVersion:"UNKNOWN"}}})),/version/);
  assert.throws(()=>computeMatchRewards(match({winners:["p1","p1"]})),/roster/);
});
test("historical and War Room profiles keep their existing rewards",()=>{
  assert.deepEqual(computeMatchRewards(match({scoringSnapshot:{rules:{matchCompletionPoints:2,matchWinPoints:5}}})).map(points),[7,2,2,2,2]);
  const war=computeMatchRewards(match({context:{affectsWarRoomPoints:true},scoringSnapshot:{rules:{warRoomMatchCompletionPoints:2,warRoomMatchWinPoints:4}}}));
  assert.ok(war.every(row=>points(row)===0));assert.equal(war[0].warRoomPoints.matchWin,4);
});
test("joint winners require explicit diplomacy, unique members and a defeated opponent",()=>{
  const outcome=normalizeOutcome("FFA",roster(),{winnerPlayerIds:["p2","p1"]},{diplomacyEnabled:true});
  assert.deepEqual(outcome,{type:"COALITION_WIN",winnerTeam:null,winnerPlayerId:null,winnerPlayerIds:["p1","p2"]});
  for(const winners of [[],["p1","p1"],["stranger"],roster().map(p=>p.playerId)]) {
    assert.throws(()=>normalizeOutcome("FFA",roster(),{winnerPlayerIds:winners},{diplomacyEnabled:true}));
  }
  assert.throws(()=>normalizeOutcome("FFA",roster(),{winnerPlayerIds:["p1","p2"]},{diplomacyEnabled:false}),/diplomatic/);
  assert.equal(normalizeOutcome("FFA",roster(),{winnerPlayerIds:["p1"]}).type,"PLAYER_WIN");
  assert.throws(()=>normalizeOutcome("ONE_V_ONE",roster(),{winnerPlayerIds:["p1"]}),/only winnerTeam/);
});
test("winning coalition cannot confirm its own claim",()=>{
  const outcome=normalizeOutcome("FFA",roster(),{winnerPlayerIds:["p1","p2"]},{diplomacyEnabled:true});
  assert.throws(()=>assertIndependentConfirmation(roster(),"p1","p2",outcome),/nonwinner/);
  assert.doesNotThrow(()=>assertIndependentConfirmation(roster(),"p1","p3",outcome));
});
test("joint victory stays official and existing statistics count both winners",()=>{
  const m=match({winners:["p1","p2"]}),result={...m.canonicalResult,source:"PLAYER_CONFIRMED"};
  const official=currentOfficialGameOutcome({status:"COMPLETED",players:m.participants,canonicalResult:result},{status:"COMPLETED"});
  assert.equal(official.qualification,"OFFICIAL");assert.deepEqual(official.winnerPlayerIds,["p1","p2"]);
  assert.deepEqual(winningPlayerIds(result,m.participants),["p1","p2"]);
  const rebuilt=rebuildCompetitionStatistics([{matchId:"m1",seasonId:"s1",format:"FFA",participants:m.participants,canonicalResult:result,
    affectsLifetimeStats:true,affectsSeasonStats:true,orderAtMs:1}]);
  assert.equal(rebuilt.lifetime.find(p=>p.playerId==="p1").matchesWon,1);
  assert.equal(rebuilt.lifetime.find(p=>p.playerId==="p2").matchesWon,1);
});
test("standings use main wins, then warm-up wins, and share unresolved rank",()=>{
  const rows=rankSeasonStandings([
    {playerId:"a",steamName:"A",leaguePoints:20,mainEventWins:1,warmupWins:3},
    {playerId:"b",steamName:"B",leaguePoints:20,mainEventWins:2,warmupWins:0},
    {playerId:"c",steamName:"C",leaguePoints:20,mainEventWins:2,warmupWins:1},
    {playerId:"d",steamName:"D",leaguePoints:20,mainEventWins:2,warmupWins:1},
    {playerId:"e",steamName:"E",leaguePoints:19,mainEventWins:5},
  ]);
  assert.deepEqual(rows.map(row=>[row.playerId,row.rank]),[["c",1],["d",1],["b",3],["a",4],["e",5]]);
});
test("disputed and unreconciled awards are masked without deleting history",()=>{
  const rules=seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V1',act:"MAIN",diplomacyEnabled:true,placementPolicy:"NONE",emperorPlayerId:null});
  const rows=[{playerId:"p1",steamName:"P1",leaguePoints:15,mainEventWins:1,warmupWins:1}];
  const ledger=[{playerId:"p1",matchId:"m1",component:"MATCH_COMPLETION",amount:4},{playerId:"p1",matchId:"m1",component:"MATCH_WIN",amount:6}];
  const states=[{matchId:"m1",status:"DISPUTED",scoringSnapshot:rules,canonicalResult:{revision:1},scoringResultRevision:1}];
  assert.equal(maskUnavailableSeasonAwards(rows,states,ledger)[0].leaguePoints,5);
  states[0].status="COMPLETED";states[0].canonicalResult.revision=2;
  assert.equal(maskUnavailableSeasonAwards(rows,states,ledger)[0].mainEventWins,0);
  states[0].scoringResultRevision=2;
  assert.equal(maskUnavailableSeasonAwards(rows,states,ledger)[0].leaguePoints,15);assert.equal(ledger.length,2);
});

const V2="AOF_SEASON_POINTS_V2";
test("version 2: a sole FFA winner earns nine for victory, and only one is allowed without diplomacy",()=>{
  const rows=computeMatchRewards(match({version:V2,diplo:false,placements:evidence()}));
  assert.deepEqual(rows.map(row=>row.leaguePoints.matchWin),[9,0,0,0,0]);assert.deepEqual(rows.map(points),[13,6,5,4,4]);
  assert.deepEqual(computeMatchRewards(match({version:V2,diplo:false,emperor:"p3"})).map(points),[15,4,4,4,4]);
  assert.throws(()=>computeMatchRewards(match({version:V2,diplo:false,winners:["p1","p2"]})),/one winner/);
  const tied=evidence();tied.players[1].place=1;assert.equal(verifiedFFAPlacements(tied,binding()),null);
});
test("version 2: diplomatic winners share nine and each Emperor bonus is added on top",()=>{
  for(const [count,share] of [[1,9],[2,4.5],[3,3]]) {
    const winners=roster(count).map(p=>p.playerId),options={version:V2,count:8,winners};
    assert.deepEqual(computeMatchRewards(match(options)).slice(0,count).map(row=>row.leaguePoints.matchWin),Array(count).fill(share));
    assert.deepEqual(computeMatchRewards(match({...options,emperor:"p8"})).map(points),[...Array(count).fill(4+share+2),...Array(8-count).fill(4)]);
  }
  for(let count=1;count<8;count++) {
    const units=9*840/count;assert.equal(units,Math.round(units),"shares are exact in stored units");
  }
});
test("version 2: 1v1, team and Warmup points equal version 1",()=>{
  for(const [format,count,winners] of [["ONE_V_ONE",2,["p1"]],["TWO_V_TWO",4,["p1","p2"]],["FOUR_V_FOUR",8,["p1","p2","p3","p4"]]])for(const emperor of [null,"p"+count]) {
    const options={format,count,winners,emperor,diplo:null};
    const rows=computeMatchRewards(match({...options,version:V2}));
    assert.deepEqual(rows,computeMatchRewards(match(options)));assert.equal(rows[0].leaguePoints.matchWin,6);
  }
  const warmup={count:2,format:"ONE_V_ONE",act:"WARMUP"};
  assert.deepEqual(computeMatchRewards(match({...warmup,version:V2})),computeMatchRewards(match(warmup)));
});
test("a Season mixing both versions breaks equal points by Main Event wins",()=>{
  const battles=[match({version:V2,diplo:false,winners:["p1"]}),match({version:V2,winners:["p2","p3"]}),match({version:V2,winners:["p2","p4"]}),match({winners:["p3","p5"]})];
  const rows=roster().map(({playerId})=>({playerId,steamName:playerId,leaguePoints:0,mainEventWins:0}));
  for(const battle of battles)computeMatchRewards(battle).forEach((reward,i)=>{rows[i].leaguePoints+=points(reward);rows[i].mainEventWins+=Number(reward.leaguePoints.matchWin>0);});
  assert.deepEqual(rankSeasonStandings(rows).map(row=>[row.playerId,row.leaguePoints,row.rank]),[["p2",25,1],["p1",25,2],["p3",23.5,3],["p4",20.5,4],["p5",19,5]]);
});
test("version 2 awards are masked while disputed or unreconciled",()=>{
  const scoringSnapshot=seasonScoringSnapshot({modelVersion:V2,act:"MAIN",diplomacyEnabled:false,placementPolicy:"ELIMINATION_ORDER",emperorPlayerId:null});
  const rows=[{playerId:"p1",steamName:"P1",leaguePoints:23,mainEventWins:2}];
  const ledger=[{playerId:"p1",matchId:"m2",component:"MATCH_COMPLETION",amount:4},{playerId:"p1",matchId:"m2",component:"MATCH_WIN",amount:9}];
  for(const state of [{status:"DISPUTED",scoringResultRevision:1},{status:"COMPLETED",scoringResultRevision:0}]) {
    const [row]=maskUnavailableSeasonAwards(rows,[{matchId:"m2",scoringSnapshot,canonicalResult:{revision:1},...state}],ledger);
    assert.equal(row.leaguePoints,10);assert.equal(row.mainEventWins,1);
  }
});

test("masking counts a win by exact units, not by a rounding remainder",()=>{
  const {scoringSnapshot}=match(),rows=[{playerId:"p1",steamName:"P1",leaguePoints:10,leaguePointUnits:8400,mainEventWins:1}];
  const ledger=[2520,-1800,-720].map(amountUnits=>({playerId:"p1",matchId:"m1",component:"MATCH_WIN",amountUnits,amount:amountUnits/840}));
  assert.ok(ledger.reduce((sum,row)=>sum+row.amount,0)>0,"the rounded amounts leave a remainder");
  const states=[{matchId:"m1",status:"DISPUTED",scoringSnapshot,canonicalResult:{revision:3},scoringResultRevision:3}];
  assert.equal(maskUnavailableSeasonAwards(rows,states,ledger)[0].mainEventWins,1);
  assert.equal(maskUnavailableSeasonAwards(rows,states,ledger.slice(0,1))[0].mainEventWins,0);
});

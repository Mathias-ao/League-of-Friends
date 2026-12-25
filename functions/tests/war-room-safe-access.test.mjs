import test from "node:test";
import assert from "node:assert/strict";
import { Timestamp } from "firebase-admin/firestore";
import { memoryFirestore } from "./support/memory-firestore.mjs";
import { getWarRoom } from "../lib/queries/getWarRoom.js";
import { getPlayerSiteDirectory } from "../lib/queries/getPlayerSiteDirectory.js";
import { getPlayerProfile } from "../lib/queries/getPlayerProfile.js";
import { createWarRoomChallenge } from "../lib/commands/challenges/createWarRoomChallenge.js";
import { respondToWarRoomChallenge } from "../lib/commands/challenges/respondToWarRoomChallenge.js";

const seasonId = "S1";
const challengeId = "WAR_S1_A_B";
const as = uid => ({auth:{uid},data:{}});
const players = [
  ["authLinks/uid-a",{playerId:"A"}],
  ["authLinks/uid-b",{playerId:"B"}],
  ["authLinks/uid-c",{playerId:"C"}],
  ["players/A",{membershipStatus:"ACTIVE",role:"PLAYER",steamName:"Alice"}],
  ["players/B",{membershipStatus:"ACTIVE",role:"PLAYER",steamName:"Bob"}],
  ["players/C",{membershipStatus:"ACTIVE",role:"PLAYER",steamName:"Cara"}],
];
const opening={version:"AOF_WAR_ROOM_GRAND_OPENING_V1",status:"AUTHORIZED_OPEN",revision:1,
  authorizationRef:"emperor-1",openedAt:Timestamp.fromMillis(500)};
const openData = [
  ...players,
  ["leagueState/singleton",{activeSeasonId:seasonId}],
  ["seasons/S1",{name:"Season One",warRoom:{status:"OPEN"}}],
  ["seasons/S1/rivalries/A_B",{pairId:"A_B",playerOneId:"A",playerTwoId:"B",status:"QUALIFIED",rivalryScore:100}],
  ["seasons/S1/warRoomStandings/A",{warRoomPoints:99}],
  ["challenges/"+challengeId,{seasonId,pairId:"A_B",challengerPlayerId:"A",challengedPlayerId:"B",
    status:"PENDING",challengeRevision:1,createdAt:Timestamp.fromMillis(1000)}],
  ["challenges/WAR_S1_A_C",{seasonId,pairId:"A_C",challengerPlayerId:"A",challengedPlayerId:"C",
    status:"DECLINED",challengeRevision:1,createdAt:Timestamp.fromMillis(2000)}],
  ["challenges/WAR_S0_A_B",{seasonId:"S0",challengerPlayerId:"A",challengedPlayerId:"B",status:"COMPLETED"}],
];

const revealed=openData.map(([path,value])=>path==="leagueState/singleton"?[path,{...value,personalityRevelation:opening}]:[path,value]);

test("Before the Grand Opening, different concealed histories give identical War Room reads and keep their records",async()=>{
  const read=async data=>{const db=memoryFirestore(data),before=[...db.keys()];
    const out=await getWarRoom.run(as("uid-a"));assert.deepEqual([...db.keys()],before);return {...out,generatedAt:null};};
  const quiet=[...players,["leagueState/singleton",{activeSeasonId:seasonId}],["seasons/S1",{name:"Season One",warRoom:{status:"CLOSED"}}]];
  const busy=await read(openData);
  assert.deepEqual(busy,await read(quiet));
  assert.equal(busy.status,"CLOSED");
  assert.deepEqual(busy.viewerChallenges,[]);
});

test("War Room history is participant-private; legacy qualification and standings never unlock",async()=>{
  memoryFirestore(revealed);
  const a=await getWarRoom.run(as("uid-a"));
  assert.equal(a.schemaVersion,"WAR_ROOM_V1");
  assert.equal(a.status,"PENDING_SOURCE");
  assert.deepEqual(a.viewer.qualifiedRivals,[]);
  assert.equal(a.viewer.canChallenge,false);
  assert.equal(a.qualification.status,"PENDING_SOURCE");
  assert.equal(a.qualification.canRespond,false);
  assert.equal(a.standingsStatus,"PENDING_REVIEW");
  assert.deepEqual(a.leaderboard,[]);
  assert.deepEqual(a.rivalries,[]);
  assert.deepEqual(a.viewerChallenges.map(x=>x.challengeId),["WAR_S1_A_C",challengeId]);
  assert.ok(a.viewerChallenges.every(x=>x.canRespond===false&&x.eligibilityReview==="PENDING_SOURCE"));
  const b=await getWarRoom.run(as("uid-b"));
  assert.deepEqual(b.viewerChallenges.map(x=>x.challengeId),[challengeId]);
  const outsider=await getWarRoom.run(as("uid-c"));
  assert.deepEqual(outsider.viewerChallenges.map(x=>x.challengeId),["WAR_S1_A_C"]);
  await assert.rejects(getWarRoom.run({data:{}}),e=>e.code==="unauthenticated");
  await assert.rejects(getWarRoom.run(as("unlinked")),e=>e.code==="permission-denied");
});

test("Neither old QUALIFIED row nor OPEN season enables create/accept/decline; no Game or ledger write",async()=>{
  const db=memoryFirestore(openData),before=new Map(db);
  await assert.rejects(createWarRoomChallenge.run({auth:{uid:"uid-a"},
    data:{requestId:"create-1",challengedPlayerId:"B"}}),e=>e.code==="failed-precondition");
  for(const response of ["ACCEPT","DECLINE"]){
    await assert.rejects(respondToWarRoomChallenge.run({auth:{uid:"uid-b"},
      data:{challengeId,response}}),e=>e.code==="failed-precondition");
  }
  assert.deepEqual([...db.entries()],[...before.entries()]);
  await assert.rejects(createWarRoomChallenge.run({data:{requestId:"no-auth",challengedPlayerId:"B"}}),e=>e.code==="unauthenticated");
  await assert.rejects(respondToWarRoomChallenge.run({auth:{uid:"uid-c"},
    data:{challengeId,response:"ACCEPT"}}),e=>e.code==="failed-precondition");
  // This is a global safety stop, not a stand-in for the later respondent ACL.
  assert.equal(db.has("matches/"+challengeId+"-R1-M1"),false);
  assert.equal([...db.keys()].some(k=>k.startsWith("warRoomPointLedger/")),false);
});

test("Closed season retains only the viewer's original challenge history, not a new permission",async()=>{
  memoryFirestore(revealed.map(([path,value])=>path==="seasons/S1"
    ?[path,{name:"Season One",warRoom:{status:"CLOSED"}}]:[path,value]));
  const result=await getWarRoom.run(as("uid-b"));
  // The legacy season status is not authority either way; an opened War Room stays honestly pending.
  assert.equal(result.status,"PENDING_SOURCE");
  assert.equal(result.viewerChallenges.length,1);
  assert.equal(result.viewerChallenges[0].challengeId,challengeId);
  assert.equal(result.viewer.canChallenge,false);
});

test("A later invitation retains the archived completed Battle, once per revision and only for its pair",async()=>{
  const current={seasonId,pairId:"A_B",challengerPlayerId:"A",challengedPlayerId:"B",
    status:"DECLINED",challengeRevision:2,createdAt:Timestamp.fromMillis(3000)};
  const archived={...current,status:"COMPLETED",challengeRevision:1,matchId:"M-original",
    createdAt:Timestamp.fromMillis(1000),completedAt:Timestamp.fromMillis(2000),
    archivedAt:Timestamp.fromMillis(3000),winningPlayerIds:["A"]};
  const initial=revealed.filter(([path])=>path!=="challenges/"+challengeId).concat([
    ["challenges/"+challengeId,current],
    ["challenges/"+challengeId+"/history/R1",archived],
    // Current revision must not be repeated as an archived record.
    ["challenges/"+challengeId+"/history/R2",current],
    // Never accept a duplicate alias, foreign pair/Season, or spoofed revision.
    ["challenges/"+challengeId+"/history/duplicate-R1",archived],
    ["challenges/"+challengeId+"/history/R3",{...archived,challengeRevision:3}],
    ["challenges/"+challengeId+"/history/R4",{...archived,challengeRevision:4,challengedPlayerId:"C"}],
    ["challenges/"+challengeId+"/history/R5",{...archived,challengeRevision:5,seasonId:"OTHER"}],
  ]);
  const db=memoryFirestore(initial),before=[...db.entries()];
  for(const uid of ["uid-a","uid-b"]){
    const result=await getWarRoom.run(as(uid));
    const rows=result.viewerChallenges.filter(x=>x.challengeId===challengeId);
    assert.deepEqual(rows.map(x=>x.challengeRevision),[2,1]);
    assert.deepEqual(rows.map(x=>x.challengeEntryId),[challengeId+":R2",challengeId+":R1"]);
    assert.deepEqual(rows.map(x=>x.historyState),["CURRENT","ARCHIVED"]);
    assert.equal(rows[1].matchId,"M-original");
    assert.equal(rows[1].status,"COMPLETED");
    assert.equal(rows[1].currentChallengeStatus,"DECLINED");
    assert.equal(rows[1].currentChallengeRevision,2);
    assert.equal(rows[1].archivedAt,"1970-01-01T00:00:03.000Z");
    assert.ok(rows.every(x=>x.eligibilityReview==="PENDING_SOURCE"&&!x.canRespond));
    assert.deepEqual(result.leaderboard,[]);
  }
  const outsider=await getWarRoom.run(as("uid-c"));
  assert.equal(outsider.viewerChallenges.some(x=>x.challengeId===challengeId),false);
  assert.deepEqual([...db.entries()],before,"History reads cannot restore points or mutate source records");
  for(const override of [{seasonId:"OTHER"},{challengedPlayerId:"C"},{challengerPlayerId:"C"},
    {challengeRevision:1.5},{challengeRevision:2}]){
    memoryFirestore(initial.map(([path,value])=>path==="challenges/"+challengeId+"/history/R1"
      ?[path,{...value,...override}]:[path,value]));
    for(const uid of ["uid-a","uid-b"]){
      const result=await getWarRoom.run(as(uid));
      assert.equal(result.viewerChallenges.some(x=>x.matchId==="M-original"),false,
        "Foreign or malformed archived authorization is withheld independently of current pair access");
    }
  }
});

test("The Players tab hears of a trophy only once one has a holder, and never the other one's name",async()=>{
  const trophy=(trophyId,...possessions)=>["seasons/S1/trophies/"+trophyId,{trophyId,possessions}],castle="AR2_TROPHY_SWIFT_ASCENT",wonder="AR2_TROPHY_WONDER";
  const read=async(rows,revelation)=>{
    memoryFirestore([...players,["leagueState/singleton",{activeSeasonId:seasonId,...(revelation?{personalityRevelation:revelation}:{})}],["seasons/S1",{name:"Season One"}],...rows]);
    return getPlayerSiteDirectory.run(as("uid-a"));
  };
  const held={playerId:"B",fromMs:1,atMs:1,score:-965_000},quiet=await read([]);
  assert.equal(Object.hasOwn(quiet,"trophies"),false);
  for(const rows of [[trophy(castle),trophy(wonder)],[trophy(castle,{...held,fromMs:Date.now()+60_000}),trophy(wonder)]])
    assert.deepEqual(await read(rows),quiet,"no trace of a trophy that nobody holds yet");
  const first=(await read([trophy(castle,held),trophy(wonder)])).trophies;
  assert.deepEqual(first,{held:[{name:"Fast Castle",holder:"Bob",record:"Castle Age at 16:05"}],unclaimed:1});
  assert.doesNotMatch(JSON.stringify(first),/wonder/i);
  assert.equal((await read([trophy(castle,held),trophy(wonder,{...held,score:2e6})])).trophies.unclaimed,0);
  assert.equal(Object.hasOwn(await read([trophy(castle,held)],opening),"trophies"),false,"after the opening the War Room shows them");
  memoryFirestore([...openData,trophy(castle,held)]);
  assert.equal(Object.hasOwn(await getWarRoom.run(as("uid-a")),"trophies"),false,"the War Room itself stays sealed");
});

test("Others see every earned honour by its weight, and nothing of a contest before the opening",async()=>{
  const battle=(eventId,matchId)=>({eventId,matchId,gameId:"g",configuration:"1",earnedAtMs:matchId==="duel"?1:2e12});
  const rows=[["events/E1",{title:"The First Muster"}],
    ["players/A/achievements/D",{status:"ACTIVE",tab:"Opening",name:"Drush · Expert",description:"Early Militia.",rank:3,firstAwardedAt:Timestamp.fromMillis(4),rises:[{rank:1,name:"Drush · Initiate",matchId:"m",eventId:"E1",earnedAtMs:3},{rank:3,name:"Drush · Expert",matchId:"duel",eventId:null,earnedAtMs:4}]}],
    ["players/A/achievements/W",{status:"ACTIVE",tab:"Economy",name:"Walls · Elite",rank:4,rises:[{rank:4,name:"Walls · Elite",matchId:"duel",eventId:null,earnedAtMs:4}]}],
    ["players/A/achievements/OLD",{status:"ACTIVE",tab:"Economy",name:"Rebuilt soon",rank:4,rises:[{rank:4,name:"Rebuilt soon",matchId:"duel"}]}],
    ["seasons/S1/trophies/AR2_TROPHY_SWIFT_ASCENT",{trophyId:"AR2_TROPHY_SWIFT_ASCENT",name:"Fast Castle Trophy",possessions:[{playerId:"A",fromMs:7,atMs:1,score:-965_000}]}],
    ["seasons/S1/trophies/AR2_TROPHY_WONDER",{trophyId:"AR2_TROPHY_WONDER",name:"Wonder Trophy",possessions:[{playerId:"A",fromMs:1,atMs:1,score:2e6},{playerId:"B",fromMs:2,atMs:2,score:3e6},{playerId:"A",fromMs:Date.now()+60_000,atMs:3,score:4e6}]}],
    ["players/A/achievements/S",{status:"ACTIVE",tab:"Opening",leagueWide:true,eventId:"E1",name:"A School",achievementId:"AR2_X",description:"How it was won",firstAwardedAt:Timestamp.fromMillis(5)}],
    ["players/A/achievements/C",{status:"ACTIVE",tab:"Opening",leagueWide:true,eventId:null,name:"A contest School",description:"Won there"}],
    ["players/A/achievements/T",{status:"ACTIVE",tab:"Opening",epithet:true,name:"A title of several"}],
    ["players/A/achievements/H",{status:"ACTIVE",tab:"High Distinctions",name:"The Seal of Prosperity",firstAwardedAt:Timestamp.fromMillis(1),battles:[battle(null,"duel"),battle("E1","m"),battle("E1","n")]}],
    ["players/A/achievements/I",{status:"ACTIVE",tab:"High Distinctions",name:"The Gilded Dominion",battles:[battle(null,"duel")]}]];
  const read=async(uid,data)=>{memoryFirestore([...data,...rows]);return getPlayerProfile.run({auth:{uid},data:{playerId:"A"}});};
  const sealed=await read("uid-b",openData);
  const row=({kind,name,rank,firstAwardedAt,battles})=>[kind,name,rank,firstAwardedAt&&Date.parse(firstAwardedAt),...(battles?[battles.map(row=>row.title).join()]:[])];
  assert.deepEqual(sealed.achievements.map(row),[["HIGH_DISTINCTION","The Seal of Prosperity",null,2e12,"The First Muster,The First Muster"],
    ["TROPHY","Fast Castle Trophy",null,7],["RARE","A School",null,5],["DISTINCTION","Drush · Initiate",1,3]]);
  assert.equal(sealed.achievements[2].description,"How it was won");
  assert.doesNotMatch(JSON.stringify(sealed.achievements),/duel|contest|leagueWide|epithet|rises|"S"|AR2_X|title of several|Expert|Elite|soon|Wonder/i);
  assert.equal(Object.hasOwn(sealed,"achievementCollection"),false);
  const open=await read("uid-b",revealed);
  assert.deepEqual(open.achievements.map(({kind,name})=>[kind,name]),[["HIGH_DISTINCTION","The Gilded Dominion"],["HIGH_DISTINCTION","The Seal of Prosperity"],["TROPHY","Fast Castle Trophy"],
    ["RARE","A contest School"],["RARE","A School"],["EPITHET","A title of several"],["DISTINCTION","Walls · Elite"],["DISTINCTION","Drush · Expert"]]);
  const own=(await read("uid-a",openData)).achievementCollection;
  assert.equal(own.find(row=>row.awardId==="S").description,"How it was won");
  assert.equal(own.length,8);assert.equal(own.find(row=>row.awardId==="H").battles.length,3);
});

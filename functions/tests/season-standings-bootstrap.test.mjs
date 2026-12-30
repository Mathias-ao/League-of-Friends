import test from 'node:test';
import {Timestamp} from 'firebase-admin/firestore';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {db as firestore} from '../lib/config/firebase.js';
import {getEventDetail} from '../lib/queries/getEventDetail.js';
import {readEventRoundoff} from '../lib/services/eventRoundoff.js';
import {getLeagueBootstrap} from '../lib/queries/getLeagueBootstrap.js';
import {readSeasonCompetitionRecords} from '../lib/queries/seasonCompetitionRecord.js';
import {processMatchRewards} from '../lib/commands/processing/processMatchRewards.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {SYSTEM_RESULT_PROCESSING_ACTOR as system} from '../lib/services/resultProcessingActor.js';

// Controlled canonical/league authority fixtures. This is not a claim that the
// owner's new staging recordings or their real expected score were inspected.
const sha=value=>createHash('sha256').update(value).digest('hex');
const roster=[{playerId:'a',slot:1,team:1},{playerId:'b',slot:2,team:2}];
const result=(winner,revision=1)=>({revision,type:'TEAM_WIN',source:'PLAYER_CONFIRMED',
  winningPlayerIds:[winner],losingPlayerIds:[winner==='a'?'b':'a']});
function setup(){
  return memoryFirestore([
    ['leagueState/singleton',{activeSeasonId:'s',currentEmperorPlayerId:'emperor'}],
    ['seasons/s',{name:'Controlled Season',status:'ACTIVE'}],
    ...['a','b','emperor'].flatMap(id=>[
      ['players/'+id,{steamName:id,role:id==='emperor'?'ADMIN':'PLAYER',membershipStatus:'ACTIVE',goldBalance:0}],
      ['authLinks/'+id,{playerId:id}],
    ]),
  ]);
}
function addBattle(db,id,act,winner,{event='e1',revision=1,recording=false,stats=true}={}){
  const canonical={...result(winner,revision),sourceGameId:'G1'};
  if(recording)canonical.source='RECORDING_VERIFIED';
  const hash=sha('controlled original '+id),binding=recording?{sourceHash:hash}:undefined;
  db.set('events/'+event,{seasonId:'s',status:'COMPLETED'});
  db.set('matches/'+id,{seasonId:'s',eventId:event,status:'COMPLETED',format:'ONE_V_ONE',
    participants:roster,canonicalResult:canonical,context:{affectsSeasonStats:stats,affectsLeaguePoints:true,affectsGold:true},
    scoringSnapshot:seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V1',act,diplomacyEnabled:false,placementPolicy:'NONE',emperorPlayerId:'emperor'}),
    goldRewardSnapshot:{matchCompletion:1,matchWin:2},activeResultDisputeId:null});
  db.set('matches/'+id+'/games/G1',{gameNumber:1,status:'COMPLETED',players:roster,canonicalResult:canonical,
    ...(recording?{activeReplayStatisticsId:hash,recordingResultBinding:binding,replayStatisticsState:'READY',replayStatisticsRevision:1}:{}),activeResultDisputeId:null});
  if(recording)db.set('matches/'+id+'/games/G1/replaySources/'+hash,
    {state:'READY',matchId:id,gameId:'G1',sourceHash:hash,replayStatisticsRevision:1,
      playerMapping:roster.map((p,i)=>({playerId:p.playerId,replaySlot:i+1})),privateArtifactField:'DO_NOT_PUBLISH'});
  db.set('processingJobs/MATCH_RESULT_'+id+'_R'+revision,
    {status:'PENDING',resultRevision:revision,pendingSteps:['SCORING','GOLD'],completedSteps:[]});
  for(const p of roster)db.set('events/'+event+'/scoringSlots/'+act+'_'+p.playerId,
    {matchId:id,seasonId:'s',playerId:p.playerId,act});
}
const score=id=>processMatchRewards({matchId:id,requestId:'controlled-'+id},system);
const read=(uid='a')=>getLeagueBootstrap.run({auth:{uid},data:{}});
const rows=value=>value.leaderboard.map(p=>[p.playerId,p.leaguePoints,p.wins,p.losses,p.rank]);

test('two Events with Event-owned best warmup ledgers retain the earned 26/10 points and four Battle records',async()=>{
  const db=setup();
  for(const event of ['e1','e2']){
    addBattle(db,event+'m','MAIN','b',{event});await score(event+'m');
    addBattle(db,event+'w','WARMUP','b',{event,recording:true});
    db.set('events/'+event,{...db.get('events/'+event),warmupMatchIds:[event+'w'],warmupPolicy:{scoringPolicy:'AOF_BEST_WARMUP_V1'}});
    db.set('matches/'+event+'w',{...db.get('matches/'+event+'w'),warmupScoringPolicy:'AOF_BEST_WARMUP_V1'});
    await score(event+'w');
  }
  for(const [event,day] of [['e1',1],['e2',2]])db.set('events/'+event,{...db.get('events/'+event),
    startsAt:Timestamp.fromMillis(day*1000),completedAt:Timestamp.fromMillis(day*1000+99)});
  const receipt=await readEventRoundoff('e2','b');
  assert.deepEqual(receipt.viewerStanding,{state:'RANKED',before:1,after:1});
  assert.deepEqual(rows(await read()),[['b',26,4,0,1],['a',10,0,4,2]]);
  const ledger=()=>[...db.entries()].filter(([path])=>path.startsWith('leaguePointLedger/')).map(([,data])=>data);
  assert.ok(ledger().some(row=>row.eventWarmup&&row.matchId===null&&row.sourceMatchId==='e1w'));
  for(const id of ['a','b'])assert.equal(ledger().filter(row=>row.playerId===id).reduce((sum,row)=>sum+row.amountUnits,0),db.get('seasons/s/standings/'+id).leaguePointUnits);
  const before=JSON.stringify(ledger());for(const id of ['e1m','e1w','e2m','e2w'])await score(id);
  assert.equal(JSON.stringify(ledger()),before);
});

test('a correction between the standings Match read and the W–L transaction aborts instead of mixing revisions',async()=>{
  const db=setup();addBattle(db,'main','MAIN','a');
  const {db:firestore}=await import('../lib/config/firebase.js');
  const snapshots=(await firestore.collection('matches').get()).docs.map(doc=>{
    const data=structuredClone(doc.data());return {...doc,data:()=>data};
  });
  db.set('matches/main',{...db.get('matches/main'),activeResultDisputeId:'new-dispute'});
  await assert.rejects(readSeasonCompetitionRecords(snapshots),e=>e.code==='aborted');
});

test('four eligible warmup/main Battles expose unchanged points, tie ranking and canonical Season W–L',async()=>{
  const db=setup();
  const fixtures=[['w1','WARMUP','a','e1'],['m1','MAIN','b','e1'],['w2','WARMUP','b','e2'],['m2','MAIN','a','e2']];
  for(const [id,act,winner,event]of fixtures){addBattle(db,id,act,winner,{event});await score(id);}
  const view=await read();
  assert.deepEqual(rows(view),[['a',18,2,2,1],['b',18,2,2,1]]);
  assert.equal(view.emperor.playerId,'emperor');assert.equal(view.emperor.rank,undefined);
  assert.deepEqual([view.emperor.wins,view.emperor.losses],[0,0]);
  const before=[...db.entries()];await read();
  assert.deepEqual([...db.entries()],before,'bootstrap must not write/reconcile points');
  for(const [id]of fixtures)assert.equal((await score(id)).alreadyProcessed,true);
  assert.deepEqual(rows(await read()),rows(view));
});

test('canonical records are independent of selected warmup point slots and pending reward jobs',async()=>{
  const db=setup();addBattle(db,'first','WARMUP','a');await score('first');
  addBattle(db,'second','WARMUP','b');
  // Only the first Battle has earned points; both canonical statistical
  // Battles count. This avoids deriving W–L from selected scoring counters.
  const view=await read();
  assert.deepEqual(rows(view),[['a',3,1,1,1],['b',1,1,1,2]]);
  db.set('matches/second',{...db.get('matches/second'),context:{affectsSeasonStats:false}});
  assert.deepEqual(rows(await read()),[['a',3,1,0,1],['b',1,0,1,2]]);
});

test('disputed, void, pending and withdrawn recording-bound evidence cannot inflate W–L',async()=>{
  const db=setup();addBattle(db,'recorded','MAIN','a',{recording:true});await score('recorded');
  assert.deepEqual(rows(await read()),[['a',10,1,0,1],['b',4,0,1,2]]);
  const match=db.get('matches/recorded'),game=db.get('matches/recorded/games/G1');
  for(const status of ['VOID','DISPUTED','AWAITING_CONFIRMATION']){
    db.set('matches/recorded',{...match,status});
    assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0&&p.leaguePoints===0));
  }
  db.set('matches/recorded',match);
  const sourcePath='matches/recorded/games/G1/replaySources/'+game.activeReplayStatisticsId;
  const source=db.get(sourcePath);db.set(sourcePath,{...source,state:'WITHDRAWN'});
  assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0));
  db.set(sourcePath,source);db.set('matches/recorded/games/G1',{...game,activeReplayStatisticsId:sha('wrong source')});
  assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0));
  db.set('matches/recorded/games/G1',game);
  for(const change of [{replayStatisticsState:'UNAVAILABLE'},{replayStatisticsRevision:2}]){
    db.set('matches/recorded/games/G1',{...game,...change});
    assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0));
  }
  db.set('matches/recorded/games/G1',game);
  db.set(sourcePath,{...source,playerMapping:[]});
  assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0));db.set(sourcePath,source);
  assert.doesNotMatch(JSON.stringify(await read()),/DO_NOT_PUBLISH/);
});

test('correction uses current canonical winners once; unreconciled awards stay masked while W–L updates',async()=>{
  const db=setup();addBattle(db,'main','MAIN','a');await score('main');
  addBattle(db,'main','MAIN','b',{revision:2});
  const pending=await read();
  assert.ok(pending.leaderboard.every(p=>p.leaguePoints===0));
  assert.deepEqual(pending.leaderboard.map(p=>[p.playerId,p.wins,p.losses]),[['a',0,1],['b',1,0]]);
  await score('main');
  assert.deepEqual(rows(await read()),[['b',10,1,0,1],['a',4,0,1,2]]);
  assert.equal((await score('main')).alreadyProcessed,true);
  const game=db.get('matches/main/games/G1');
  db.set('matches/main/games/G1',{...game,canonicalResult:result('a',1)});
  assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0),'mismatched Game revision is not current Battle authority');
});

test('BO3 counts one Battle, ignores legitimate unused terminal Game and rejects incomplete/stale series',async()=>{
  const db=setup();addBattle(db,'series','MAIN','a');await score('series');
  const match=db.get('matches/series');
  const canonical={...match.canonicalResult,sourceGameId:'G2',seriesGameRevisions:{G1:1,G2:1}};
  db.set('matches/series',{...match,seriesRule:{maxGames:3,gamesRequiredToWin:2},canonicalResult:canonical});
  db.set('matches/series/games/G2',{gameNumber:2,status:'COMPLETED',players:roster,canonicalResult:result('a')});
  db.set('matches/series/games/G3',{gameNumber:3,status:'NO_CONTEST',players:roster,
    canonicalResult:null,activeReplayStatisticsId:null,resolutionReason:'Series decided by G2'});
  assert.deepEqual(rows(await read()),[['a',10,1,0,1],['b',4,0,1,2]]);
  const g2=db.get('matches/series/games/G2');db.delete('matches/series/games/G2');
  assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0));
  db.set('matches/series/games/G2',{...g2,canonicalResult:result('a',2)});
  assert.ok((await read()).leaderboard.every(p=>p.wins===0&&p.losses===0));
});

test('official manual results appear ahead of point processing, and access stays authenticated',async()=>{
  const db=setup();addBattle(db,'manual','MAIN','a');
  const before=(await read()).leaderboard;
  assert.deepEqual(before.map(row=>[row.playerId,row.wins,row.losses,row.leaguePoints]),[['a',1,0,0],['b',0,1,0]]);
  await score('manual');
  assert.equal((await read()).leaderboard.find(p=>p.playerId==='a').wins,1);
  await assert.rejects(getLeagueBootstrap.run({data:{}}),e=>e.code==='unauthenticated');
  await assert.rejects(read('unlinked'),e=>e.code==='permission-denied');
  db.set('players/a',{...db.get('players/a'),membershipStatus:'INACTIVE'});
  await assert.rejects(read(),e=>e.code==='failed-precondition');
});

test('legacy War Room entries neither appear nor displace other activity, before or after the opening',async()=>{
  const entry=(db,id,type,at)=>db.set('activity/'+id,{type,playerIds:['a','b'],occurredAt:Timestamp.fromMillis(at)});
  const feed=async(busy,opened=false)=>{
    const db=setup();
    for(let i=0;i<14;i++)entry(db,'m'+String(i).padStart(2,'0'),'MATCH_RESULT',1000+i);
    if(busy)for(const [i,type] of ['WAR_ROOM_CHALLENGE','WAR_ROOM_CHALLENGE_ACCEPTED','WAR_ROOM_CHALLENGE_DECLINED'].entries())
      entry(db,'w'+i,type,2000+i);
    if(opened)db.set('leagueState/singleton',{...db.get('leagueState/singleton'),personalityRevelation:{
      version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'emperor-1',
      openedAt:Timestamp.fromMillis(500)}});
    return (await read()).activity;
  };
  const sealed=await feed(true);
  assert.equal(sealed.length,12);
  assert.deepEqual(sealed,await feed(false));
  assert.deepEqual(await feed(true,true),sealed);
});

test('each row states its rank before the last settled Event, from the ledger of the Events before it',async()=>{
  const db=setup(),ranks=async()=>Object.fromEntries((await read()).leaderboard.map(row=>[row.playerId,row.rank]));
  const before=async()=>Object.fromEntries((await read()).leaderboard.map(row=>[row.playerId,row.rankBefore]));
  const event=(id,day,change={})=>db.set('events/'+id,{seasonId:'s',status:'COMPLETED',startsAt:Timestamp.fromMillis(day*1000),completedAt:Timestamp.fromMillis(day*1000+9),...change});
  const patch=(path,change)=>db.set(path,{...db.get(path),...change});
  db.set('players/c',{steamName:'c',role:'PLAYER',membershipStatus:'ACTIVE',goldBalance:0});
  const play=async(id,day,winner,act='MAIN',players)=>{
    addBattle(db,id+act,act,winner,{event:id});event(id,day);
    if(players){
      const names=players.map((playerId,i)=>({playerId,slot:i+1,team:i+1})),result={...db.get('matches/'+id+act).canonicalResult,losingPlayerIds:players.filter(name=>name!==winner)};
      for(const path of ['matches/'+id+act,'matches/'+id+act+'/games/G1'])patch(path,{canonicalResult:result,...(path.includes('games')?{players:names}:{participants:names})});
      for(const playerId of players)db.set('events/'+id+'/scoringSlots/'+act+'_'+playerId,{matchId:id+act,seasonId:'s',playerId,act});
    }
    await score(id+act);
  };
  await play('e1',1,'a');
  assert.deepEqual(await before(),{a:null,b:null},'no earlier settled Event');
  await play('e2',2,'b');const afterTwo=await ranks();
  assert.deepEqual(await before(),{a:1,b:2});assert.deepEqual(afterTwo,{a:1,b:1});
  await play('e3',3,'b','MAIN',['b','c']);
  assert.deepEqual(await before(),{...afterTwo,c:null},'the ladder as it stood, shared rank included; a new entrant has none');
  assert.equal(Object.hasOwn((await read()).emperor,'rankBefore'),false);
  assert.deepEqual((await readEventRoundoff('e3','c')).viewerStanding,{state:'BASELINE'},'late entrant');
  assert.deepEqual((await readEventRoundoff('e2','b')).viewerStanding,{state:'RANKED',before:2,after:1});

  // A running Event is on the live ladder, never in the earlier rank.
  addBattle(db,'e4w','WARMUP','a',{event:'e4'});event('e4',4,{status:'ACTIVE',completedAt:null});await score('e4w');
  assert.deepEqual(await before(),{...afterTwo,c:null});
  // One that began earlier but still runs is not mentioned either.
  event('e0',0,{status:'ACTIVE',completedAt:null});addBattle(db,'e0w','WARMUP','b',{event:'e0'});event('e0',0,{status:'ACTIVE',completedAt:null});await score('e0w');
  assert.deepEqual(await before(),{...afterTwo,c:null});
  for(const id of ['e0','e4'])for(const path of [...db.keys()])if(path.includes(id+'w')||path.startsWith('events/'+id))db.delete(path);

  // Reopened, disputed or not yet scored again: the Event before it is the last settled one.
  for(const undo of [()=>event('e3',3,{status:'ACTIVE',completedAt:null}),()=>patch('matches/e3MAIN',{activeResultDisputeId:'d'}),()=>patch('matches/e3MAIN',{scoringState:'PLACEMENTS_PENDING'})]){
    const kept=['events/e3','matches/e3MAIN'].map(path=>[path,db.get(path)]);undo();
    assert.deepEqual(await before(),{a:1,b:2,c:null});
    for(const [path,value] of kept)db.set(path,value);
  }
  // A dispute in an earlier Event holds its points back here as on the ladder.
  const e2=db.get('matches/e2MAIN');patch('matches/e2MAIN',{activeResultDisputeId:'d'});
  assert.deepEqual(await before(),{a:1,b:2,c:null});db.set('matches/e2MAIN',e2);
  // A correction of the first Event moves the rank before the third.
  const result1=result('b',2);for(const path of ['matches/e1MAIN','matches/e1MAIN/games/G1'])patch(path,{canonicalResult:{...result1,sourceGameId:'G1'}});
  db.set('processingJobs/MATCH_RESULT_e1MAIN_R2',{status:'PENDING',resultRevision:2,pendingSteps:['SCORING','GOLD'],completedSteps:[]});
  await score('e1MAIN');
  assert.deepEqual(await before(),{a:2,b:1,c:null});
  // Whoever is Emperor now stands outside both.
  patch('leagueState/singleton',{currentEmperorPlayerId:'b'});
  assert.equal((await before()).a,1);
});

test('a completed Verdict reads only its viewer’s positions at that Event, even after later results',async()=>{
  const db=setup();
  const verdict=(id,viewer='b')=>readEventRoundoff(id,viewer);
  const position=async(id,viewer)=>(await verdict(id,viewer)).viewerStanding;
  const play=async(event,day,winner)=>{
    addBattle(db,event+'main','MAIN',winner,{event});
    await score(event+'main');
    db.set('events/'+event,{...db.get('events/'+event),warmupEnabled:false,
      startsAt:Timestamp.fromMillis(day*1000),completedAt:Timestamp.fromMillis(day*1000+99)});
  };
  await play('one',1,'a');
  assert.deepEqual(await position('one'),{state:'BASELINE'});
  await play('two',2,'b');
  assert.deepEqual(await position('two'),{state:'RANKED',before:2,after:1},'shared first');
  await play('three',3,'b');
  assert.deepEqual(await position('three','a'),{state:'RANKED',before:1,after:2});
  assert.deepEqual(await position('three'),{state:'RANKED',before:1,after:1});
  assert.deepEqual(await position('two'),{state:'RANKED',before:2,after:1},'reopen the older Verdict');
  assert.deepEqual(await position('one'),{state:'BASELINE'});
  assert.equal(await position('two','outsider'),undefined);
  assert.equal((await readEventRoundoff('two')).viewerStanding,undefined);
  const readSection=()=>getEventDetail.run({auth:{uid:'b'},data:{eventId:'two',section:'roundoff'}});
  const section=await readSection();
  assert.deepEqual(section.roundoff.viewerStanding,{state:'RANKED',before:2,after:1});
  assert.equal(Object.hasOwn(section.roundoff,'history'),false);
  const original=Object.getOwnPropertyDescriptor(firestore,'collection');
  Object.defineProperty(firestore,'collection',{configurable:true,value:path=>{
    if(path==='leagueState')throw new Error('Controlled unavailable history');
    return original.value(path);
  }});
  try{
    const degraded=await verdict('two');
    assert.deepEqual(degraded.viewerStanding,{state:'UNAVAILABLE'});
    assert.deepEqual(degraded.points,section.roundoff.points);
    assert.deepEqual(degraded.viewerTreasury,section.roundoff.viewerTreasury);
    assert.equal(degraded.revision,section.roundoff.revision);
  }finally{Object.defineProperty(firestore,'collection',original);}
  assert.deepEqual((await readSection()).roundoff.viewerStanding,{state:'RANKED',before:2,after:1});
  const current=db.get('leagueState/singleton');
  db.set('leagueState/singleton',{...current,currentEmperorPlayerId:'b'});
  assert.deepEqual(await position('two'),{state:'UNRANKED'});
  assert.deepEqual(await position('two','a'),{state:'RANKED',before:1,after:1},'exclude the Emperor from both sides');
  db.set('leagueState/singleton',current);
  const earlier=db.get('matches/onemain');
  db.set('matches/onemain',{...earlier,activeResultDisputeId:'d'});
  const affected=await verdict('two');
  assert.deepEqual(affected.viewerStanding,{state:'UNAVAILABLE'},'withheld evidence is not a first appearance');
  assert.equal(affected.points.find(row=>row.playerId==='b').main,10);
  db.set('matches/onemain',earlier);
  assert.deepEqual(await position('two'),{state:'RANKED',before:2,after:1});
  const first=db.get('events/one');
  db.set('events/one',{...first,status:'PUBLISHED',startsAt:Timestamp.fromMillis(Date.now()+60_000)});
  assert.equal((await verdict('one')).viewerStanding,undefined,'never read through a sealed Verdict');
  db.set('events/one',first);
  const entries=[...db.entries()].filter(([path,row])=>path.startsWith('leaguePointLedger/')&&row.matchId==='onemain');
  assert.ok(entries.length);
  for(const [key] of entries)db.delete(key);
  assert.deepEqual(await position('two'),{state:'UNAVAILABLE'},'a missing prior ledger is not zero points');
  for(const [key,row] of entries)db.set(key,row);
  assert.deepEqual(await position('two'),{state:'RANKED',before:2,after:1});
  // A correction must rebuild the comparison rather than retaining the original win.
  const corrected={...result('b',2),sourceGameId:'G1'};
  for(const path of ['matches/onemain','matches/onemain/games/G1'])db.set(path,{...db.get(path),canonicalResult:corrected});
  db.set('processingJobs/MATCH_RESULT_onemain_R2',{status:'PENDING',resultRevision:2,pendingSteps:['SCORING','GOLD'],completedSteps:[]});
  await score('onemain');
  assert.deepEqual(await position('two'),{state:'RANKED',before:1,after:1});
});

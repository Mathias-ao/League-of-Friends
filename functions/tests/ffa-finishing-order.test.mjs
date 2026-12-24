import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {FFA_LAST_OPPONENT,FFA_RESIGNATION_ORDER,QUALIFIED_FFA_ELIMINATION_ADAPTERS,produceFFAPlacements,shownPlacementReason} from '../lib/engines/ffaPlacementProducer.js';
import {verifiedFFAPlacements} from '../lib/engines/ffaPlacements.js';
import {seasonScoringSnapshot} from '../lib/engines/seasonPoints.js';
import {computeMatchRewards} from '../lib/engines/rewardEngine.js';
import {reconcileFFAPlacementEvidence} from '../lib/triggers/ffaPlacements.js';
// Synthetic evidence in the worker's shape. It tests the wiring and never qualifies the adapter.
const ENABLED=[FFA_RESIGNATION_ORDER],BOTH=[...ENABLED,FFA_LAST_OPPONENT];
const HASH='a'.repeat(64),OTHER='b'.repeat(64),ids=['p1','p2','p3','p4','p5'];
/** Slot 1 wins; `out` lists the others as they left, first to last. */
function facts(hash=HASH,out=[5,4,3,2],over={}) {
  const departures=out.map((n,i)=>({replayPlayerId:n,atMs:(i+1)*10000,operationOrdinal:i,sourceEventId:'op-'+i,disconnected:false,
    lastOwnCommand:{atMs:(i+1)*10000-1}}));
  return {source:{replaySha256:hash},players:[1,2,3,4,5].map(n=>({playerId:n,replaySlot:n})),game:{observedDurationMs:out.length*10000},
    rules:{victoryTypeId:{value:1}},headerFieldCandidates:{'lobby.game_type_id':0},
    result:{eliminationOutcomeEvidence:{adapterVersion:FFA_RESIGNATION_ORDER,sourceHash:hash,limits:[],unprovenPairs:[],
      withoutResignation:[1,2,3,4,5].filter(n=>!out.includes(n)).map(replayPlayerId=>({replayPlayerId,lastOwnCommand:null})),
      diplomacyEnabled:false,restoredGame:false,departures,...over}}};
}
const binding={policy:'ELIMINATION_ORDER',sourceStatisticsId:HASH,replaySha256:HASH,resultRevision:1,rosterIds:ids,winnerIds:['p1'],
  replayPlayerMapping:ids.map((playerId,i)=>({playerId,replayPlayerId:i+1}))};
const pairs=(...rows)=>rows.map(([replayPlayerId,otherReplayPlayerId])=>({replayPlayerId,otherReplayPlayerId}));
/** p1..p5: a proven place, ? for Pending with the best place still possible, - for no place. */
const order=result=>result.qualifiedFFAPlacements.players.map(p=>p.state==='VERIFIED'?p.place:p.state==='PENDING'?'?'+p.bestPlace:'-').join(' ');
const produce=(over,out)=>produceFFAPlacements(facts(HASH,out,over),binding,ENABLED);

test('the resignation order stays off until genuine standard FFA recordings confirm it',()=>{
  assert.deepEqual([...QUALIFIED_FFA_ELIMINATION_ADAPTERS],[]);
  assert.equal(produceFFAPlacements(facts(),binding).state,'PENDING');
});
test('a proven order becomes places behind the official winner',()=>{
  assert.equal(order(produce()),'1 2 3 - -');
  const tied=facts();tied.result.eliminationOutcomeEvidence.departures[2].atMs=40000;
  assert.equal(order(produceFFAPlacements(tied,binding,ENABLED)),'1 ?2 ?2 - -','leaving at the same moment proves no tie');
});
test('each place is proven on its own; an unproven neighbour is never a tie',()=>{
  // Slots left 5, 4, 3, 2. Each pair is [player, other]: nothing shows that player still playing when the other left.
  assert.equal(order(produce({unprovenPairs:pairs([4,5])})),'1 2 3 - -','a doubt behind third place holds back nothing');
  assert.equal(order(produce({unprovenPairs:pairs([3,4])})),'1 2 ?3 ?3 -','third is open between two players, second is proven');
  assert.equal(order(produce({unprovenPairs:pairs([3,5],[3,4])})),'1 2 ?3 ?3 -','slot 5 is behind two players either way');
  const last=facts(HASH,undefined,{unprovenPairs:pairs([2,3],[3,2])});last.result.eliminationOutcomeEvidence.departures[2].atMs=40000;
  assert.equal(order(produceFFAPlacements(last,binding,ENABLED)),'1 ?2 ?2 - -','leaving together without proof is no tie');
});
test('a player beaten long before who leaves last is never second',()=>{
  // Slot 4 resigns, slot 2 is beaten and stays to watch, then slot 3 is beaten, which decides the Game.
  const four={...binding,rosterIds:ids.slice(0,4),replayPlayerMapping:binding.replayPlayerMapping.slice(0,4)};
  const watched=(out,commands)=>{
    const source=facts(HASH,out),evidence=source.result.eliminationOutcomeEvidence;
    source.players=source.players.slice(0,4).map(p=>({...p,isRecorder:p.playerId===1}));
    evidence.withoutResignation=evidence.withoutResignation.filter(e=>e.replayPlayerId<5);
    if(evidence.withoutResignation.length>1)evidence.limits=['RESIGNATION_MISSING'];
    for(const e of [...evidence.departures,...evidence.withoutResignation])e.lastOwnCommand=e.replayPlayerId in commands?{atMs:commands[e.replayPlayerId]}:null;
    return produceFFAPlacements(source,four,BOTH);
  };
  // Left at 10000 (slot 4), 20000 (slot 3) and 30000 (slot 2).
  assert.equal(order(watched([4,3,2],{1:25000,4:9000,2:12000,3:19000})),'1 ?2 ?2 -','slot 3 leaves too, before slot 2');
  assert.equal(order(watched([4,2],{1:25000,4:9000,2:12000,3:19000})),'1 ?2 ?2 ?3','slot 3 never resigns');
  assert.equal(order(watched([4,3,2],{1:25000,4:9000,3:19000})),'1 ?2 ?2 ?3','the last to leave gave no command at all');
  assert.equal(order(watched([4,3,2],{1:25000,4:9000,3:19000,2:21999})),'1 ?2 ?2 -','a last command before slot 3 left proves nothing');
  // The winner's own later commands say nothing about the losers.
  assert.equal(order(watched([4,3,2],{1:29990,4:9000,3:19000,2:22000})),'1 2 3 -');
  assert.equal(order(watched([4,2],{1:29990,4:9000,3:17500,2:19500})),'1 2 ?3 ?3');
  assert.equal(order(watched([4,2],{1:29990,4:9000,3:17501,2:19500})),'1 ?2 ?2 ?3','the margin applies here too');
});
test('a command proves staying only two seconds after the other exit',()=>{
  // Slot 3 left at 30000 and slot 4 at 20000. Only slot 3's last command changes.
  const third=atMs=>{const source=facts();source.result.eliminationOutcomeEvidence.departures[2].lastOwnCommand={atMs};
    return order(produceFFAPlacements(source,binding,ENABLED));};
  assert.equal(third(21999),'1 2 ?3 ?3 -','just under');
  assert.equal(third(22000),'1 2 3 - -','exactly at');
  assert.equal(third(22001),'1 2 3 - -','just over');
  // Slot 3 was beaten at 19900, just before slot 4 left at 20000, but the last command was recorded a second late.
  assert.equal(third(20900),'1 2 ?3 ?3 -','a late-recorded command passes nobody');
  const silent=facts();silent.result.eliminationOutcomeEvidence.departures[3].lastOwnCommand=null;
  assert.equal(order(produceFFAPlacements(silent,binding,ENABLED)),'1 ?2 ?2 ?3 -');
});
test('Warmups show no finishing-order text until the order is switched on',()=>{
  const source={placementQualification:{reason:'doubt'}},match=act=>({scoringSnapshot:rules(act)});
  assert.equal(shownPlacementReason(match('WARMUP'),source),null);
  assert.equal(shownPlacementReason(match('WARMUP'),source,ENABLED),'doubt');
  assert.equal(shownPlacementReason(match('MAIN'),source),'doubt');assert.equal(shownPlacementReason(match('MAIN'),null),null);
});
test('second place is proven when the last resignation ended the Game, even if someone was beaten unseen',()=>{
  // Slots 5 and 3 resigned, slot 4 has no resignation, and slot 2 ended the Game by resigning.
  const beaten=(change=()=>{},recorder=1,adapters=BOTH)=>{
    const source=facts(HASH,[5,3,2],{limits:['RESIGNATION_MISSING']});
    for(const player of source.players)player.isRecorder=player.playerId===recorder;
    change(source,source.result.eliminationOutcomeEvidence);return produceFFAPlacements(source,binding,adapters);
  };
  assert.equal(order(beaten()),'1 2 ?3 ?3 -');
  assert.match(beaten().reason,/beaten without resigning|no recorded resignation/);
  assert.equal(order(beaten(()=>{},4)),'1 2 ?3 ?3 -','another player may have made the recording');
  const refused=(change,recorder)=>assert.match(beaten(change,recorder).reason,/may have been beaten without resigning/);
  assert.equal(beaten(()=>{},1,ENABLED).state,'PENDING','it has a switch of its own');
  refused(()=>{},2);refused(()=>{},null);
  refused((source,evidence)=>{evidence.limits.push('END_NOT_AT_LAST_RESIGNATION');});
  refused(source=>{source.game.observedDurationMs+=1;});
  const both=beaten((source,evidence)=>{evidence.departures[1].atMs=30000;evidence.unprovenPairs=pairs([2,3],[3,2]);});
  assert.equal(order(both),'1 ?2 ?2 ?2 -');
  assert.match(beaten(source=>{source.rules.victoryTypeId.value=0;}).reason,/Wonder, relics or King of the Hill/);
});
/** Firestore refuses an array directly inside an array. */
const storable=(value,inArray=false)=>Array.isArray(value)?!inArray&&value.every(item=>storable(item,true)):
  value===undefined?false:!value||typeof value!=='object'||Object.values(value).every(item=>storable(item));
test('every result can be stored in Firestore',()=>{
  assert.equal(storable({a:[[1]]}),false);
  for(const over of [{},{unprovenPairs:pairs([3,4])},{limits:['NOT_A_FREE_FOR_ALL']},{specialVictory:'WONDER'}])assert.ok(storable(produce(over)));
});
test('a doubtful Game is Pending with the most fundamental reason, never a guess',()=>{
  const reason=(over,change=()=>{})=>{
    const source=facts(HASH,undefined,over);change(source);const result=produceFFAPlacements(source,binding,ENABLED);
    assert.equal(result.state,'PENDING');assert.equal(result.qualifiedFFAPlacements,null);return result.reason;
  };
  assert.match(reason({limits:['END_NOT_AT_LAST_RESIGNATION','RESIGNATION_MISSING']}),/no recorded resignation/);
  assert.match(reason({limits:['DIPLOMACY_NOT_EXCLUDED']}),/teams were not locked/);
  assert.match(reason({limits:['DISCONNECTED_OR_UNREAD_DEPARTURE']}),/disconnected/);
  assert.match(reason({limits:['A_LATER_LIMIT']}),/unknown limit/);
  assert.match(reason({limits:undefined}),/incomplete/);assert.match(reason({sourceHash:OTHER}),/another recording/);
  for(const over of [{restoredGame:true},{diplomacyEnabled:null},{unprovenPairs:[[3,4]]},{unprovenPairs:pairs([1,2])}])assert.match(reason(over),/missing, duplicated or outside/);
  for(const change of [e=>e.pop(),e=>{e[0].disconnected=true;},e=>{e[0].atMs=9e9;},e=>{e[0].replayPlayerId=4;}])
    assert.match(reason({},f=>change(f.result.eliminationOutcomeEvidence.departures)),/missing, duplicated or outside/);
});
test('a special victory leaves no places; one that cannot be ruled out stays Pending',()=>{
  // The worker never writes specialVictory today: no genuine recording shows how to prove one.
  for(const specialVictory of ['WONDER','RELICS','KING_OF_THE_HILL'])
    assert.equal(order(produce({specialVictory,limits:['RESIGNATION_MISSING']})),'1 - - - -');
  assert.equal(order(produce({specialVictory:'SCORE'})),'1 2 3 - -');
  for(const change of [f=>{f.rules.victoryTypeId.value=0;},f=>{f.rules={};},f=>{f.headerFieldCandidates['lobby.game_type_id']=6;},f=>{f.headerFieldCandidates={};}]){
    const source=facts();change(source);const result=produceFFAPlacements(source,binding,ENABLED);
    assert.equal(result.state,'PENDING');assert.match(result.reason,/Wonder, relics or King of the Hill/);
  }
});
test('the official winner decides: a conflict or a shared win gives no places',()=>{
  assert.match(produceFFAPlacements(facts(),{...binding,winnerIds:['p2']},ENABLED).reason,/conflicts with the official winner/);
  assert.match(produceFFAPlacements(facts(),{...binding,winnerIds:['p1','p2']},ENABLED).reason,/exactly one official winner/);
});

const rules=(act,diplomacyEnabled=false)=>seasonScoringSnapshot({modelVersion:'AOF_SEASON_POINTS_V2',act,diplomacyEnabled,
  placementPolicy:act==='MAIN'&&!diplomacyEnabled?'ELIMINATION_ORDER':'NONE',emperorPlayerId:null});
function league(act,{diplomacy=false,match={}}={}) {
  const players=ids.map((playerId,i)=>({playerId,slot:i+1,team:null}));
  const result={revision:1,winningPlayerIds:['p1'],sourceGameId:'G1'},scoringSnapshot=rules(act,diplomacy);
  const source=(hash,matchFacts)=>({state:'READY',matchId:'m',gameId:'G1',sourceHash:hash,matchFacts,
    playerMapping:ids.map((playerId,i)=>({playerId,replaySlot:i+1}))});
  const db=memoryFirestore([['matches/m',{format:'FFA',status:'COMPLETED',participants:players,canonicalResult:result,scoringSnapshot,createdAt:Timestamp.now(),
    gameConfigSnapshot:{diplomacyEnabled:diplomacy,victory:{conquest:true,wonder:false,relic:false,customRuleCode:null}},...match}],
    ['matches/m/games/G1',{status:'COMPLETED',players,canonicalResult:result,activeReplayStatisticsId:HASH}],
    ['matches/m/games/G1/replaySources/'+HASH,source(HASH,facts())],
    ['matches/m/games/G1/replaySources/'+OTHER,source(OTHER,facts(OTHER,[2,3,4,5]))]]);
  const merge=(path,change)=>db.set(path,{...db.get(path),...change});
  return {db,merge,scoringSnapshot,row:(hash=HASH)=>db.get('matches/m/games/G1/replaySources/'+hash),
    settle:adapters=>reconcileFFAPlacementEvidence('m','G1',adapters??ENABLED)};
}
for(const act of ['MAIN','WARMUP'])test(act+': corrections, disputes, withdrawal and replacement rebuild the places',async()=>{
  const {db,merge,row,settle,scoringSnapshot}=league(act),frozen=structuredClone(scoringSnapshot);
  const gamePath='matches/m/games/G1',correct=change=>{const canonicalResult={...db.get(gamePath).canonicalResult,...change};
    merge(gamePath,{canonicalResult});merge('matches/m',{canonicalResult});};
  await settle();const first=structuredClone(row().qualifiedFFAPlacements);
  assert.deepEqual(order(row()),'1 2 3 - -');
  const written=row();await settle();assert.equal(row(),written,'a repeated delivery writes nothing');

  merge(gamePath,{activeResultDisputeId:'d1'});await settle();assert.equal(row().qualifiedFFAPlacements,null);
  merge(gamePath,{activeResultDisputeId:null});correct({revision:2,winningPlayerIds:['p2']});
  await settle();assert.equal(row().qualifiedFFAPlacements,null);assert.match(row().placementQualification.reason,/conflicts/);
  correct({revision:3,winningPlayerIds:['p1']});await settle();
  assert.deepEqual(row().qualifiedFFAPlacements,{...first,resultRevision:3});

  // Another recording of the same Game takes over. Places come from the active recording only.
  merge(gamePath,{activeReplayStatisticsId:OTHER});await settle();
  assert.deepEqual(order(row(OTHER)),'1 - - 3 2');
  const read=(hash,active)=>verifiedFFAPlacements(row(hash).qualifiedFFAPlacements,{...binding,resultRevision:3,sourceStatisticsId:active,replaySha256:active});
  assert.equal(read(HASH,OTHER),null);assert.ok(read(OTHER,OTHER));
  // A withdrawn recording leaves no active source for a reader to bind to.
  merge(gamePath,{activeReplayStatisticsId:null});await settle();assert.equal(read(OTHER,null),null);
  merge(gamePath,{activeReplayStatisticsId:HASH});await settle();assert.deepEqual(row().qualifiedFFAPlacements,{...first,resultRevision:3});
  assert.deepEqual(db.get('matches/m').scoringSnapshot,frozen);
});
test('diplomatic FFAs and Special Warmups never get places, and the released list keeps everything Pending',async()=>{
  const diplomatic=league('MAIN',{diplomacy:true});await diplomatic.settle();
  assert.equal(diplomatic.row().placementQualification,undefined);
  const special=league('WARMUP',{match:{warmupChallenge:{mode:'SPECIAL'}}});await special.settle();
  assert.equal(special.row().placementQualification,undefined);
  const released=league('WARMUP');await reconcileFFAPlacementEvidence('m','G1');
  assert.equal(released.row().placementQualification.state,'PENDING');assert.equal(released.row().qualifiedFFAPlacements,null);
});
test('Season Points pay each proven place, and a later proof adds only its own',()=>{
  const reward=(evidence,act='MAIN')=>computeMatchRewards({format:'FFA',mutualWarmup:act==='WARMUP',participants:ids.map((playerId,i)=>({playerId,slot:i+1,team:null})),
    canonicalResult:{revision:1,winningPlayerIds:['p1']},context:{affectsLeaguePoints:true},scoringSnapshot:rules(act),
    placementEvidence:evidence?.qualifiedFFAPlacements,placementSourceBinding:binding});
  const paid=evidence=>reward(evidence).map(row=>row.leaguePoints.placement+(row.placementState==='PENDING'?'?':'')).join(' ');
  assert.equal(paid(null),'0? 0? 0? 0? 0?');
  assert.equal(paid(produce({unprovenPairs:pairs([3,4])})),'0 2 0? 0? 0');
  assert.equal(paid(produce()),'0 2 1 0 0');
  assert.equal(paid(produce({specialVictory:'WONDER'})),'0 0 0 0 0');
  assert.deepEqual(reward(produce(),'WARMUP'),reward(null,'WARMUP'));
  assert.ok(reward(produce(),'WARMUP').every(row=>row.placementState==='NOT_APPLICABLE'));
});

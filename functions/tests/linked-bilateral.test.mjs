import {bind,world,bound} from './support/recording-history-fixture.mjs';
import {projectSocialEventProgression} from '../lib/integration/socialEventProgression.js';
import {joinDirections} from '../lib/integration/bilateralHistory.js';
import {standard} from './support/game-conditions.mjs';
import {bindingDigest as digest} from '../lib/engines/nativeRecordingIntegration.js';
import assert from 'node:assert/strict';
import {test} from 'node:test';
for(const track of ['RIVALRY','BOND'])test(track+' from 44 synthetic Battles and separate account histories through both Q12 decisions',()=>{
const bond=track==='BOND';
const ids=['p1','p2'];
const make=playerId=>{
 const rows=Array.from({length:44},(_,n)=>bound(n+1,{protective:bond,reverse:n%2===1}));
 for(const row of rows){
  const revision=digest([playerId,row.source.authorityRevision]);
  row.source.authorityRevision=revision;
  for(const c of row.cards)c.sourceAuthority=revision;
  for(const e of row.effects)e.sourceAuthority=revision;
 }
 const current=world(rows,{official:true}),battles=[],orders=[];
 for(const [i,b] of current.battles.entries()){
  const game=b.sources[0],s=game.source,winner=i===43?'p2':'p1';
  s.outcome.winningPlayerIds=[winner];
  Object.assign(current.occurrenceBattles[i].match,{format:'ONE_V_ONE',seriesRule:{maxGames:1},canonicalResult:{winningPlayerIds:[winner]}});
  const roster=s.roster=ids.map((playerId,n)=>({playerId,replaySlot:n+1,teamId:String(n+1)}));
  game.statistics={scope:{observedUntilMs:1800000},gameConditions:standard(2),
   matchFacts:{rules:{lockTeams:{status:'DECODED',value:true}},players:roster.map(p=>({replaySlot:p.replaySlot,lobbyTeamIdRaw:p.replaySlot}))},
   linkedMeasurements:{castles:[{slot:1,at:900000},{slot:2,at:1000000}]},
   participants:roster.map(p=>({replaySlot:p.replaySlot,military:{engagements:{raidEvidence:{initiatedEpisodes:
    [10,100].map(t=>({startedAtMs:t,endedAtMs:t+1,victimPlayerId:3-p.replaySlot}))}}}}))};
  if(bond&&i===43){
   current.occurrenceBattles[i].match.format='TWO_V_ONE';
   roster[1].teamId='1';roster.push({playerId:'p3',replaySlot:3,teamId:'2'});
   game.statistics.matchFacts.players[1].lobbyTeamIdRaw=1;
   game.statistics.matchFacts.players.push({replaySlot:3,lobbyTeamIdRaw:2});
   game.statistics.linkedMeasurements.threats=[{attackId:'attack-1',attackerPlayerId:3,victimPlayerId:1,startedAtMs:1000,endedAtMs:61000,
    operationOrdinal:2,objects:20,attackOrders:1,leftOutOrders:0,unreadTargetOrders:0,ownerStruckHereBeforeAtMs:null,
    support:[{playerId:2,allied:true,firstAtMs:2000,firstAttackOrderAtMs:5000,lastAttackOrderAtMs:35000,
     objects:10,objectsFromOutside:10,objectsStationed:0,objectsOfUnknownOrigin:0,ordersOnSharedGround:0,leftOutOrders:0,unclearOrders:0}],
    defence:{objects:20}}];
  }else if(bond)roster[1].teamId='1';
  battles.push({battleId:b.battleId,eventId:s.eventId,humans:roster.map(p=>p.playerId),officialMain:true,settled:true,result:'r'+i,seasonId:'s1'});
  orders.push({battleId:b.battleId,gameId:s.gameId,order:{event:i+1,battle:1,game:1,key:'k'+i}});
 }
 const h={version:'LINKED_HISTORY_1',complete:true,battles,statements:[],pairOwner:playerId,answers:[]};
 const frame={linkedHistory:h,orders,anchors:battles,times:battles.map((b,i)=>({startMs:i*10,endMs:i*10+5})),policy:{questionCodes:['Q02','Q12','Q11']}};
 const rec=bind(rows,()=>true,playerId);
 const run=()=>projectSocialEventProgression(playerId,current,[],true,rec,frame)[0].history;
 const q=run().questions.find(q=>q.code==='Q11'&&q.track===track&&q.respondent===playerId);
 assert.ok(q);
 h.answers.push({id:q.id,respondent:playerId,choice:'YES',position:[20,2,0,20,0],judgmentRef:'q11',status:'CURRENT'});
 if(bond&&playerId==='p1'){
  const rescue=run().questions.find(q=>q.code==='Q02'&&q.respondent===playerId);
  assert.ok(rescue);
  h.answers.push({id:rescue.id,respondent:playerId,choice:'IMPORTANT',position:[44,2,0,440,0],judgmentRef:'q02',status:'CURRENT'});
 }
 return {frame,run};
};
const dirs=ids.map(make);
const join=()=>joinDirections(...dirs,new Set(['e44']));
join();
for(const [i,d] of dirs.entries()){
 const q=d.run().questions.find(q=>q.code==='Q12');
 assert.equal(q.respondent,ids[i]);
 assert.deepEqual(q.anchor,[44,1,1]);
 d.frame.linkedHistory.answers.push({id:q.id,respondent:ids[i],choice:bond?'YES':'NEITHER',position:[44,2,0,555,0],judgmentRef:'q12',status:'CURRENT'});
}
join();
for(const [i,d] of dirs.entries())assert.equal(d.run().projections.find(p=>p.subject.track===track&&p.subject.fromPlayerId===ids[i]).stage,4);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as evidence from '../lib/engines/recordingEvidence.js';

const coverage=(relations='LOCKED_TEAMS',limits=[],leftOut=0)=>({relations,limits,repeatedOrders:[{playerId:2,read:5,leftOut}]});
const statistics=relations=>({deedEvidence:{version:'AOF_DEED_EVIDENCE_V1',coverage:coverage(relations),attacks:[{}],alliances:[{}],tributes:[]},
  honourEvidence:{version:'AOF_HONOUR_EVIDENCE_V1',kingShelterOrders:[{}],wonders:[{}],
    players:[{playerId:1,ages:[{age:'feudal'}],scouting:null,deletedBuildings:[]}]}});

test('methods without a genuine recording are Pending by default',()=>{
  const locked=statistics('LOCKED_TEAMS'),open=statistics('RECORDED_STANCES');
  assert.deepEqual(evidence.attacks(locked),{status:'QUALIFIED',value:[{}]});
  assert.equal(evidence.attacks(open).reason,'METHOD_NOT_CONFIRMED');
  for(const method of ['alliances','kingShelterOrders','wonders'])assert.equal(evidence[method](locked).reason,'METHOD_NOT_CONFIRMED',method);
  assert.equal(evidence.playerEvidence(locked,1,'deletedTownCenters').status,'PENDING');
  assert.equal(evidence.playerEvidence(locked,1,'ages').value[0].age,'feudal');
});

test('older recordings, unread parts and other versions are Pending, never empty',()=>{
  for(const value of [null,{},{deedEvidence:{version:'OTHER',attacks:[]}}])assert.equal(evidence.attacks(value).status,'PENDING');
  assert.equal(evidence.playerEvidence(statistics(),1,'scouting').status,'PENDING');
  assert.equal(evidence.playerEvidence(statistics(),1,'trade').reason,'EVIDENCE_NOT_RECORDED');
  assert.equal(evidence.playerEvidence(statistics(),9,'ages').status,'PENDING');
});

test('only 100 is a proven handicap',()=>{
  const read=value=>evidence.playedHandicap({players:[{replaySlot:1,handicapPercent:{value,source:'x'}}]},1);
  assert.deepEqual(read(100),{status:'QUALIFIED',value:100});
  assert.equal(read(110).reason,'METHOD_NOT_CONFIRMED');
  assert.equal(read(null).reason,'HANDICAP_UNREAD');
  assert.equal(evidence.playedHandicap({players:[{replaySlot:1}]},1).reason,'HANDICAP_UNREAD');
});

test('no help is claimed only when nothing near the attack points the other way',()=>{
  const around={ordersBefore:0,ordersAfter:0,ordersOnOverlappingGround:0,tributesBefore:0,tributesAfter:0};
  const support=(changes={},near={})=>({playerId:2,orders:0,leftOutOrders:0,tributeSourceEventIds:[],around:{...around,...near},...changes});
  assert.equal(evidence.sentNoHelp(support(),coverage()),true);
  assert.equal(evidence.sentNoHelp(support({orders:1}),coverage()),false);
  assert.equal(evidence.sentNoHelp(support({tributeSourceEventIds:['a']}),coverage()),false);
  for(const key of Object.keys(around))assert.equal(evidence.sentNoHelp(support({},{[key]:1}),coverage()),null,key);
  assert.equal(evidence.sentNoHelp(support({leftOutOrders:1}),coverage()),null);
  assert.equal(evidence.sentNoHelp(support(),coverage('LOCKED_TEAMS',['INCOMPLETE_RECORDING'])),null);
  assert.equal(evidence.sentNoHelp(support(),coverage('LOCKED_TEAMS',[],1)),null);
  assert.equal(evidence.sentNoHelp({...support(),playerId:7},coverage()),null);
});

test('a neighbour who comes to help is not accused from area orders alone',()=>{
  const attack=(targetedOrders,othersFighting)=>({targetedOrders,othersFighting});
  assert.equal(evidence.attackIsAttributed(attack(0,[3]),coverage('RECORDED_STANCES')),false);
  assert.equal(evidence.attackIsAttributed(attack(1,[3]),coverage('RECORDED_STANCES')),true);
  assert.equal(evidence.attackIsAttributed(attack(0,[]),coverage('RECORDED_STANCES')),true);
  assert.equal(evidence.attackIsAttributed(attack(0,[3]),coverage()),true);
});

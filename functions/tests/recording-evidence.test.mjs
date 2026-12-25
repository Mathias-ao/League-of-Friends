import test from 'node:test';
import assert from 'node:assert/strict';
import * as evidence from '../lib/engines/recordingEvidence.js';

const coverage=(relations='LOCKED_TEAMS',limits=[],leftOut=0)=>({relations,limits,repeatedOrders:[{playerId:2,read:5,leftOut}]});
const statistics=relations=>({deedEvidence:{version:'AOF_DEED_EVIDENCE_V1',coverage:coverage(relations),attacks:[{}],alliances:[{}],tributes:[]},
  honourEvidence:{version:'AOF_HONOUR_EVIDENCE_V1',limits:[],unreadPlacements:0,kingShelterOrders:[{}],wonders:[{}],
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
  const noHelp=(row,cover)=>evidence.sentNoHelp({endedAtMs:600_000},row,cover);
  const support=(changes={},near={})=>({playerId:2,leftAtMs:null,orders:0,leftOutOrders:0,unclearOrders:0,tributeSourceEventIds:[],around:{...around,...near},...changes});
  assert.equal(noHelp(support(),coverage()),true);
  assert.equal(noHelp(support({orders:1}),coverage()),false);
  assert.equal(noHelp(support({tributeSourceEventIds:['a']}),coverage()),false);
  for(const key of Object.keys(around))assert.equal(noHelp(support({},{[key]:1}),coverage()),null,key);
  assert.equal(noHelp(support({leftOutOrders:1}),coverage()),null);
  // Units that may have been soldiers were there.
  assert.equal(noHelp(support({unclearOrders:1}),coverage()),null);
  assert.equal(noHelp(support(),coverage('LOCKED_TEAMS',['INCOMPLETE_RECORDING'])),null);
  assert.equal(noHelp(support(),coverage('LOCKED_TEAMS',[],1)),null);
  assert.equal(noHelp({...support(),playerId:7},coverage()),null);
  // An ally who had left could not help. Leaving after the attack changes nothing.
  assert.equal(noHelp(support({leftAtMs:300_000}),coverage()),null);
  assert.equal(noHelp(support({leftAtMs:600_001}),coverage()),true);
});

test('a neighbour who comes to help is not accused from area orders alone',()=>{
  const attack=(targetedOrders,othersFighting)=>({targetedOrders,othersFighting});
  assert.equal(evidence.attackIsAttributed(attack(0,[3]),coverage('RECORDED_STANCES')),false);
  assert.equal(evidence.attackIsAttributed(attack(1,[3]),coverage('RECORDED_STANCES')),true);
  assert.equal(evidence.attackIsAttributed(attack(0,[]),coverage('RECORDED_STANCES')),true);
  assert.equal(evidence.attackIsAttributed(attack(0,[3]),coverage()),true);
});

const opening=(changes={},water=null)=>({openingEvidence:{version:'AOF_OPENING_EVIDENCE_V1',relations:'LOCKED_TEAMS',limits:[],unreadPlacements:0,villagerProof:'OBJECT_NUMBERS',observedUntilMs:1_200_000,terrainKnown:true,water,landings:null,
  players:[{playerId:1,timesKnown:true,fasterBuildings:[87],fasterResearch:false,startingTownCenters:[{instanceId:901,home:true}],
    villagersSeen:[{minute:1,count:1},{minute:3,count:4},{minute:4,count:6}],
    production:[{instanceId:901,unreadOrders:0,unmatchedCancellations:0,runs:[{unitId:83,count:4,eachMs:25_000,startMs:0,endMs:100_000},{technologyId:22,count:1,eachMs:25_000,startMs:100_000,endMs:125_000},
      {unitId:83,count:2,eachMs:25_000,startMs:150_000,endMs:200_000}]},{instanceId:5,unmatchedCancellations:1,runs:[{unitId:4,count:3,eachMs:35_000,startMs:0,endMs:105_000}]}],...changes}]}});

test('Town Center use leaves out research, and a Villager nobody saw counts as idle',()=>{
  // By 3:00 five Villagers were due and four are proven, so 25 seconds more are idle.
  const seen=count=>evidence.townCenterUse(opening({villagersSeen:[{minute:3,count},{minute:4,count:9}]}),1,200_000).value;
  assert.deepEqual(seen(5),{idleMs:25_000,villagerShare:150/175});assert.deepEqual(seen(9),seen(5),'more proven than due changes nothing');
  assert.deepEqual(seen(4),{idleMs:50_000,villagerShare:125/175});assert.deepEqual(seen(0),{idleMs:150_000,villagerShare:25/175});
  // Their real training time.
  const quick=opening();for(const run of quick.openingEvidence.players[0].production[0].runs)if(run.unitId===83)run.eachMs=20_000;
  assert.equal(evidence.townCenterUse(quick,1,200_000).value.idleMs,45_000);
  assert.equal(evidence.townCenterUse(opening({villagersSeen:undefined}),1,200_000).status,'PENDING');
  assert.equal(evidence.townCenterUse(opening(),1,1_200_001).reason,'TIME_NOT_COVERED');
  for(const changes of [{timesKnown:false},{fasterResearch:true}])assert.equal(evidence.townCenterUse(opening(changes),1,200_000).reason,'PRODUCTION_SPEED_UNKNOWN');
  assert.equal(evidence.townCenterUse(opening({startingTownCenters:[{instanceId:901,home:true},{instanceId:2,home:false}]}),1,200_000).reason,'HOME_TOWN_CENTER_UNKNOWN');
  for(const key of ['unreadOrders','unmatchedCancellations']){const unknown=opening();unknown.openingEvidence.players[0].production[0][key]=1;assert.equal(evidence.townCenterUse(unknown,1,200_000).reason,'UNREAD_ORDER');}
  assert.equal(evidence.townCenterUse({},1,200_000).reason,'EVIDENCE_NOT_RECORDED');
  for(const proof of ['OWN_ORDERS',undefined]){const older=opening();older.openingEvidence.villagerProof=proof;assert.equal(evidence.townCenterUse(older,1,200_000).reason,'VILLAGERS_NOT_PROVEN');}
});

test('a dry map has no Docks, unread terrain is Pending, and landings wait for a recording',()=>{
  assert.deepEqual(evidence.docks(opening()),{status:'QUALIFIED',value:null});
  const unread=opening();unread.openingEvidence.terrainKnown=false;
  assert.equal(evidence.docks(unread).reason,'EVIDENCE_NOT_RECORDED');
  assert.deepEqual(evidence.docks(opening({},{bodies:[],docks:[],harassment:[]})).value,{bodies:[],docks:[]});
  for(const method of ['landings','fishHarassment'])assert.equal(evidence[method](opening()).reason,'METHOD_NOT_CONFIRMED');
});

test('a recording with a gap, a restored start or a failed part is Pending',()=>{
  for(const limits of [['INCOMPLETE_RECORDING'],['RESTORED_OR_UNKNOWN_START'],undefined]){
    const honour=statistics();honour.honourEvidence.limits=limits;
    assert.equal(evidence.playerEvidence(honour,1,'ages').reason,'RECORDING_INCOMPLETE');
    const early=opening();early.openingEvidence.limits=limits;
    assert.equal(evidence.townCenterUse(early,1,200_000).reason,'RECORDING_INCOMPLETE');
  }
  // One unread placement holds back what counts placements, and nothing else.
  const unread=opening();unread.openingEvidence.unreadPlacements=1;unread.openingEvidence.players[0].sites=[];
  assert.equal(evidence.openingEvidence(unread,1,'sites').reason,'PLACEMENT_UNREAD');
  assert.equal(evidence.townCenterUse(unread,1,200_000).status,'QUALIFIED');
  assert.equal(evidence.playerEvidence({honourEvidence:{version:null,failure:'TypeError'}},1,'ages').reason,'EVIDENCE_NOT_RECORDED');
});

test('warfare evidence keeps unlocked teams, trade raids, Kings and the Monument Pending',()=>{
  const war=(relations='LOCKED_TEAMS')=>({warfareEvidence:{version:'AOF_WARFARE_EVIDENCE_V1',limits:[],unreadPlacements:0,relations,forwardBuildings:[{}],
    economicStrikes:[{villagerOrders:3}],tradeStrikes:[{tradeOrders:2}],activity:[],relics:[{}],kingAttacks:[],monuments:[]}});
  assert.deepEqual(evidence.economicStrikes(war()).value,[{villagerOrders:3}]);
  assert.equal(evidence.forwardBuildings(war()).value.length,1);
  for(const method of ['forwardBuildings','economicStrikes','warfareActivity'])assert.equal(evidence[method](war('RECORDED_STANCES')).reason,'METHOD_NOT_CONFIRMED',method);
  assert.equal(evidence.relicOrders(war('RECORDED_STANCES')).status,'QUALIFIED');
  for(const method of ['tradeStrikes','kingAttacks','monuments'])assert.equal(evidence[method](war()).reason,'METHOD_NOT_CONFIRMED',method);
  const open=opening({pressure:[]});assert.equal(evidence.openingEvidence(open,1,'pressure').status,'QUALIFIED');
  open.openingEvidence.relations='RECORDED_STANCES';assert.equal(evidence.openingEvidence(open,1,'pressure').reason,'METHOD_NOT_CONFIRMED');
});

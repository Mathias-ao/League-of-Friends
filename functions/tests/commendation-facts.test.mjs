import test from 'node:test';
import assert from 'node:assert/strict';
import {commendationFacts,sites} from '../lib/engines/commendationFacts.js';

const min=60_000;
const placement=(buildingId,x,y,atMs)=>({buildingId,atMs,position:{x,y}});
const placements=(rows,over={})=>({homeAnchor:{method:'initial_town_center'},buildingSectors:{classifiedPlacementCount:rows.length,evidence:rows},...over});
const tribute=(over={})=>({fromPlayerId:1,toPlayerId:2,atMs:1,amounts:{food:100,wood:0,gold:50,stone:0},feeRates:{food:.3,wood:.3,gold:.3,stone:.3},...over});
/** Synthetic: slot 1 trained 20 Villagers of 25 seconds each until Feudal at 10:00, and Villagers from 9:00 on were seen. */
function statistics({tributes=[],relations='LOCKED_TEAMS',limits=[],seen=18,unmatched=0,reached=true,observedUntilMs=40*min}={}){
  const runs=[{unitId:83,startMs:0,eachMs:25_000,count:20,endMs:500_000}];
  return {participants:[{replaySlot:1,mapPresence:placements([placement(82,10,10,5*min),placement(621,50,50,6*min),placement(50,20,20,7*min),placement(50,22,22,8*min),placement(50,23,20,9*min)])}],
    gameConditions:{players:[{replaySlot:1,townCenters:{value:1,source:'test'}}]},
    deedEvidence:{version:'AOF_DEED_EVIDENCE_V1',coverage:{relations,limits},tributes},
    honourEvidence:{version:'AOF_HONOUR_EVIDENCE_V1',limits:[],unreadPlacements:0,players:[{playerId:1,ages:[{age:'feudal',arrivalAtMs:10*min,reached,unclearCancellation:false}]}]},
    openingEvidence:{version:'AOF_OPENING_EVIDENCE_V1',limits:[],unreadPlacements:0,villagerProof:'OBJECT_NUMBERS',relations,observedUntilMs,players:[{playerId:1,timesKnown:true,fasterBuildings:[],fasterResearch:false,
      startingVillagers:3,startingTownCenters:[{instanceId:9,home:true}],production:[{instanceId:9,runs,unreadOrders:0,unmatchedCancellations:unmatched}],
      villagersSeen:[{minute:9,count:seen},{minute:20,count:40},{minute:21,count:60}]}]}};
}

test('placements count once on their own ground, and an incomplete list is unknown',()=>{
  const facts=commendationFacts(statistics(),1,[]);
  assert.deepEqual([facts.farmSites,facts.castlesAtMs,facts.townCentersAtMs,facts.startingTownCenters],[2,[5*min],[6*min],1],'a Farm laid beside another is new, one on top is not');
  const own=over=>({mapPresence:placements([placement(82,1,1,1)],over)}),castle={ids:[82],size:4};
  assert.deepEqual(sites(own({}),castle),[1]);
  assert.equal(sites(own({homeAnchor:{method:'placement_centroid'}}),castle),null);
  assert.equal(sites(own({buildingSectors:{classifiedPlacementCount:2,evidence:[placement(82,1,1,1)]}}),castle),null);
  assert.equal(sites({},castle),null);
});

test('tribute needs an ally of a fixed team, and the fee on top is not counted',()=>{
  const sent=(options,allies=[2])=>commendationFacts(statistics(options),1,allies).tributeToAllies;
  assert.equal(sent({tributes:[tribute(),tribute({fromPlayerId:2,toPlayerId:1})]}),150);
  assert.equal(sent({tributes:[tribute({toPlayerId:3})]}),0,'an enemy');assert.equal(sent({}),0);
  assert.equal(sent({tributes:[tribute()],relations:'UNLOCKED_TEAMS'}),null,'who was an ally is not proven');
  assert.equal(sent({relations:'UNLOCKED_TEAMS'}),0,'nothing was sent');
  for(const options of [{tributes:[tribute({toPlayerId:null})]},{tributes:[tribute({amounts:{food:null,gold:50}})]},{limits:['COMMAND_GAP']}])assert.equal(sent(options),null);
});

test('proven Villagers include the starting ones, and discipline runs until Feudal Age',()=>{
  const facts=options=>commendationFacts(statistics(options),1,[]);
  assert.equal(facts().provenVillagersBy20,43);assert.equal(facts({observedUntilMs:20*min-1}).provenVillagersBy20,null);
  // 500 of 600 seconds could go into Villagers. Two of the 20 due by 9:00 are not proven, so 50 of them count as idle.
  assert.equal(facts().discipline,450/600);assert.equal(facts({seen:20}).discipline,500/600);
  for(const options of [{reached:false},{unmatched:1},{reached:null}])assert.equal(facts(options).discipline,null);
});

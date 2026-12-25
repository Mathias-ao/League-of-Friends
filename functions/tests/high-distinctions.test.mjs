import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHighDistinctions,judgeHighDistinction,publicBattles} from '../lib/engines/highDistinctions.js';
import {projectHonourFacts} from '../lib/engines/honourFacts.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {at,idleNumbers,known,made,pending,played} from './support/honour-games.mjs';

const judge=(id,options,balance=RECOGNITION)=>judgeHighDistinction(played(options),'a','AR2_HIGH_'+id,balance);
/** 117 Villagers from one long queue and three to start with. */
const villagers=count=>known({buildingIds:[109],unitIds:[83],startMs:[0],eachMs:[15_000],counts:[count],unsure:[]});
const seal={production:villagers(117),provenVillagers:known(Array(40).fill(81)),townCentersPlacedAtMs:known([at(15),at(20),at(30)]),housingBy30:known(50),remoteZonesAt30:known(4)};

test('The Seal of Prosperity needs every part of it by 30:00',()=>{
  assert.equal(judge('SEAL_OF_PROSPERITY',{facts:seal}),true);
  assert.equal(judge('SEAL_OF_PROSPERITY',{facts:{...seal,housingBy30:known(null)}}),true,'a civilization without Houses');
  for(const [name,facts] of Object.entries({'119 Villagers':{production:villagers(116)},'a late Town Center':{townCentersPlacedAtMs:known([at(15),at(20),at(30)+1])},'nine Houses':{housingBy30:known(45)},'three settlements':{remoteZonesAt30:known(3)},'too little proven':{provenVillagers:known(Array(40).fill(80))}}))
    assert.equal(judge('SEAL_OF_PROSPERITY',{facts:{...seal,...facts}}),false,name);
  for(const key of Object.keys(seal))assert.equal(judge('SEAL_OF_PROSPERITY',{facts:{...seal,[key]:pending('UNREAD')}}),null,key+' unread');
  assert.equal(judge('SEAL_OF_PROSPERITY',{facts:seal,game:{durationMs:at(29)}}),false);
  for(const conditions of [{startingAge:1},{resources:2},{sharedLandmass:false}])assert.equal(judge('SEAL_OF_PROSPERITY',{facts:seal,conditions}),false);
});

const mark={minute:45,goldPercent:32.5,goldZones:2,goldSpent:4000,tradeCarts:25,markets:1,besideStarts:[]};
const dominion=(over={},options={})=>({facts:{economy:known([{...mark,...over}])},...options,game:{act:'MAIN',...options.game}});
test('The Gilded Dominion needs every part of it by 45:00 in a Main Event',()=>{
  assert.equal(judge('GILDED_DOMINION',dominion()),true);
  for(const [key,value] of [['goldPercent',32.49],['goldZones',1],['goldSpent',3999],['tradeCarts',24],['markets',0]])assert.equal(judge('GILDED_DOMINION',dominion({[key]:value})),false,key);
  for(const key of ['goldPercent','goldZones','goldSpent','tradeCarts'])assert.equal(judge('GILDED_DOMINION',dominion({[key]:null})),null,key+' unread');
  for(const act of ['WARMUP',null])assert.equal(judge('GILDED_DOMINION',dominion({},{game:{act,eventId:'e'}})),false);
  const duel=played(dominion({goldPercent:90}));duel.game.players=duel.game.players.filter(row=>['a','foe'].includes(row.playerId));duel.game.gameConditions.players.length=2;
  assert.equal(judgeHighDistinction(duel,'a','AR2_HIGH_GILDED_DOMINION',RECOGNITION),false,'a duel');
  // Reached early, or in a Game that ended before 45:00.
  assert.equal(judge('GILDED_DOMINION',dominion({minute:30})),true);
  assert.equal(judge('GILDED_DOMINION',dominion({minute:30,markets:0},{game:{durationMs:at(40)}})),null);
  // Two times of measuring never add up.
  assert.equal(judge('GILDED_DOMINION',{...dominion(),facts:{economy:known([{...mark,minute:30,tradeCarts:24},{...mark,goldPercent:30}])}}),false);
});
test('gold beside an ally’s start does not count',()=>{
  const beside=(playerId,goldPercent,options={})=>judge('GILDED_DOMINION',{...dominion({},options),facts:{economy:known([{...mark,goldPercent,besideStarts:playerId&&[{playerIds:[playerId],percent:2}]}]),firstTradeCartSentAtMs:known(1)}});
  assert.deepEqual([beside('ally',34.5),beside('ally',34.49),beside('foe',32.5),beside(null,34.5),beside(null,32.49)],[true,false,true,null,false]);
  assert.deepEqual([beside('foe',34.5,{open:true}),beside('foe',34.49,{open:true}),beside('foe',32.49,{open:true})],[true,null,false],'open teams');
});
test('the influence beside each start is told apart field by field',()=>{
  const part=(kind,atMs,contribution)=>({kind,atMs,contribution}),field=(clusterId,depositCount,...playerContributions)=>({clusterId,depositCount,playerContributions});
  const player=(replaySlot,...clusters)=>({replaySlot,mapPresence:{goldControl:{clusters}}});
  // Beside b's start, beside both starts, and far from any.
  const participants=[player(1,field('x',5,part('mining_camp',9,1)),field('y',5,part('town_center',0,1)),field('z',10,part('mining_camp',9,1),part('mining_camp',at(46),9))),
    player(2,field('x',5,part('town_center',0,3)),field('y',5,part('town_center',0,1)),field('z',10))];
  const facts=goldInfluencePercent=>projectHonourFacts({participants,honourEvidence:{version:'AOF_HONOUR_EVIDENCE_V1',limits:[],unreadPlacements:0,players:[{playerId:1,economy:[{minute:45,goldInfluencePercent,marketSites:0}]}]}},
    [{replaySlot:1,playerId:'a'},{replaySlot:2,playerId:'b'}]).players[0].economy.value[0].besideStarts;
  assert.deepEqual(facts(68.75),[{playerIds:['b'],percent:6.25}]);assert.equal(facts(70),null,'it does not add up');
});
test('alone, trade must have been possible',()=>{
  const ffa=sent=>judge('GILDED_DOMINION',{...dominion({},{open:true}),facts:{economy:known([mark]),firstTradeCartSentAtMs:sent}});
  assert.equal(ffa(known(at(45))),true);
  for(const sent of [known(at(45)+1),known(null),pending('UNREAD')])assert.equal(ffa(sent),null);
});
test('each is earned once in every Battle, contests included, and a correction takes only its own Battle back',()=>{
  const game=(matchId,gameId,atMs,eventId,options={facts:seal})=>{const entry=played({id:matchId,atMs,...options,game:{eventId,...options.game}});entry.game.gameId=gameId;return entry;};
  const games=[game('m2','g1',3,'first'),game('m1','g2',2,'first'),game('m1','g1',1,'first'),game('m4','g1',4,'second',dominion()),game('m5','g1',5,null),game('m6','g1',6,'second',{facts:{...seal,housingBy30:known(45)}})];
  const held=list=>(buildHighDistinctions(list,[RECOGNITION]).get('a')??[]).map(row=>[row.name,row.matchId,...row.battles.map(battle=>[battle.eventId,battle.matchId,battle.gameId].join('/'))]);
  assert.deepEqual(held(games),[['The Seal of Prosperity','m1','first/m1/g1','first/m2/g1','/m5/g1'],['The Gilded Dominion','m4','second/m4/g1']],'two Battles of one Event give two, two Games of one Battle give one');
  games[2].game.eligible=false;
  assert.deepEqual(held(games)[0],['The Seal of Prosperity','m1','first/m1/g2','first/m2/g1','/m5/g1']);
  games[1].game.eligible=false;
  assert.deepEqual(held(games)[0],['The Seal of Prosperity','m2','first/m2/g1','/m5/g1']);
  games[0].game.eligible=games[4].game.eligible=false;assert.equal(held(games).length,1);
  assert.equal(buildHighDistinctions(games,[RECOGNITION]).has('foe'),false);
});
test('The Gilded Dominion counts in a War Room contest of three or more, never in a Duel',()=>{
  const contest={act:null,eventId:null};
  assert.equal(judge('GILDED_DOMINION',dominion({},{game:contest})),true);
  assert.equal(judge('GILDED_DOMINION',dominion({},{game:{act:'WARMUP',eventId:null}})),false);
  const duel=played(dominion({goldPercent:90},{game:contest}));duel.game.players=duel.game.players.filter(row=>['a','foe'].includes(row.playerId));duel.game.gameConditions.players.length=2;
  assert.equal(judgeHighDistinction(duel,'a','AR2_HIGH_GILDED_DOMINION',RECOGNITION),false);
});
test('what others may see: Events always, contests only once the War Room is open, one Event for its Verdict',()=>{
  const battle=(eventId,matchId)=>({eventId,matchId}),award={tab:'High Distinctions',status:'ACTIVE',battles:[battle(null,'d'),battle('e','m'),battle('f','n')]};
  const ids=scope=>publicBattles(award,scope).map(row=>row.matchId);
  assert.deepEqual([ids({warRoomOpen:false}),ids({warRoomOpen:true}),ids({eventId:'e'}),ids({eventId:'x'})],[['m','n'],['d','m','n'],['m'],[]]);
  for(const change of [{tab:'Opening'},{status:'REVOKED'},{ownerOnly:true},{battles:undefined}])assert.deepEqual(publicBattles({...award,...change},{warRoomOpen:true}),[]);
});
test('every number of the two changes a result',()=>{
  const games=[...made];
  for(const id of ['AR2_HIGH_SEAL_OF_PROSPERITY','AR2_HIGH_GILDED_DOMINION'])
    assert.deepEqual(idleNumbers(RECOGNITION,balance=>balance.highDistinctions[id],balance=>JSON.stringify(games.map(entry=>judgeHighDistinction(entry,'a',id,balance)))),[],id);
});

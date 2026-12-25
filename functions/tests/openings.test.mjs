import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDistinctions,judgeGame} from '../lib/engines/distinctions.js';
import {howObtained,TECH} from '../lib/engines/openingTechnologies.js';
import {MILITARY_OPPORTUNITY_188329} from '../lib/engines/personalityV1/militaryOpportunity188329.js';
import {readGameRecords} from '../lib/engines/competitiveRecords.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {buildSchools,judgeSchool} from '../lib/engines/schools.js';
import {at,idleNumbers,known,made,pending,played} from './support/honour-games.mjs';

const EACH=1000;
/** Synthetic: so many of a unit, the last one ready exactly at a time. */
const units=(buildingId,unitId,count,ready)=>({buildingId,unitId,startMs:ready-count*EACH,eachMs:EACH,count});
const production=(runs,unsure=[])=>known({buildingIds:runs.map(r=>r.buildingId),unitIds:runs.map(r=>r.unitId),startMs:runs.map(r=>r.startMs),eachMs:runs.map(r=>r.eachMs),counts:runs.map(r=>r.count),unsure});
const fight=(shown,over={})=>({opponentPlayerId:'foe',startedAtMs:shown-45_000,endedAtMs:shown+15_000,orders:4,opposed:true,units:6,...over});
const MILITIA=[12,74],MAA=[12,75],SCOUT=[101,448],KNIGHT=[101,38],ARCHER=[87,4],XBOW=[87,24],MANGONEL=[49,280],MONK=[104,125],UNIQUE=[82,8],GALLEY=[45,539],FISHER=[45,13],VILLAGER=[109,83];
/** One opening as plain facts, so that a test can change one gate at a time. */
function game({F=at(10),C=null,I=null,d=.99,runs=[],sites={},tech={},fights=[],civ=1,unsure=[],facts={},...rest}){
  const age=arrival=>({startsAtMs:arrival-130_000,arrivalAtMs:arrival,reached:true});
  return played({...rest,facts:{civilizationId:civ,ages:known({...(F?{feudal:age(F)}:{}),...(C?{castle:age(C)}:{}),...(I?{imperial:age(I)}:{})}),disciplineAfterFeudal:known(F?[{minutes:0,share:d}]:[]),disciplineUntilCastle:known(C?d:null),
    production:production(runs,unsure),placedAtMs:known(sites),researchedAtMs:known(tech),militaryActivity:known(fights),...facts}});
}
const ranks=(family,options,balance=RECOGNITION)=>{const {status,value,reason}=judgeGame(game(options),'a','AR2_ACH_'+family,balance);return status==='PENDING'?reason:value===null?'n/a':value.map(v=>v===null?'?':v?1:0).join('');};
/** `base` reaches the rank; every change to it does not. */
function misses(family,rank,base,changes){
  assert.equal(ranks(family,base)[rank],'1',family+' '+rank+' '+ranks(family,base));
  for(const [name,change] of Object.entries(changes))assert.notEqual(ranks(family,{...base,...change})[rank],'1',family+' '+rank+' '+name);
}
const without=(record,key)=>Object.fromEntries(Object.entries(record).filter(([k])=>k!==String(key)));

test('Drush: three Dark Age Militia, and the continuation of each rank',()=>{
  const F=at(11,30),click=F-130_000,sites={12:[at(3)],68:[at(4)]},early=units(...MILITIA,3,at(8,30));
  const first={F:at(13),d:.8,runs:[units(...MILITIA,3,at(10,50))],sites:{12:[at(3)]}};
  misses('DRUSH',0,first,{late:{F:at(13)+1},'two Militia':{runs:[units(...MILITIA,2,at(10,50))]},'ready too late':{runs:[units(...MILITIA,3,at(11)+1)]},'Barracks after the click':{sites:{12:[at(13)-130_000+1]}},discipline:{d:.7999},
    'Men-at-Arms are not Dark Age Militia':{runs:[units(...MAA,3,at(10,50))]},'unread orders':{unsure:[12]}});
  // Militia made after Feudal Age came are none of the Dark Age.
  assert.equal(ranks('DRUSH',{...first,F:at(10,30)})[0],'0');
  const second={F:at(12),runs:[units(...MILITIA,3,at(9,50))],sites:{12:[at(3)]},tech:{[TECH.LOOM]:at(9),[TECH.MEN_AT_ARMS]:at(15)}};
  misses('DRUSH',1,second,{'Loom too late':{tech:{...second.tech,[TECH.LOOM]:at(12)-130_000+1}},'no Loom':{tech:without(second.tech,TECH.LOOM)},'research too late':{tech:{...second.tech,[TECH.MEN_AT_ARMS]:at(15)+1}}});
  misses('DRUSH',1,{...second,tech:{[TECH.LOOM]:at(9)},sites:{12:[at(3)],87:[at(15)]},runs:[second.runs[0],units(...ARCHER,3,at(19))]},{'an Archer late':{runs:[second.runs[0],units(...ARCHER,3,at(19)+1)]},'Range late':{sites:{12:[at(3)],87:[at(15)+1]}}});
  const third={F:at(12),runs:[units(...MILITIA,3,at(9))],sites,tech:{[TECH.LOOM]:at(8)}};
  misses('DRUSH',2,third,{'Mill first':{sites:{12:[at(3)],68:[at(2)]}},'no Mill before the click':{sites:{12:[at(3)]}},'a Militia late':{runs:[units(...MILITIA,3,at(9)+1)]}});
  const flush={F,runs:[early,units(...ARCHER,3,F+at(5)),units(...SCOUT,3,F+at(7))],sites,tech:{[TECH.LOOM]:click},fights:[fight(F+at(7))]};
  misses('DRUSH',3,flush,{'Feudal late':{F:F+1},'five soldiers':{runs:[early,units(...ARCHER,3,F+at(5)),units(...SCOUT,2,F+at(7))]},'two Archers':{runs:[early,units(...ARCHER,2,F+at(5)),units(...SCOUT,4,F+at(7))]},'fight late':{fights:[fight(F+at(7)+1)]},
    'no real opposition':{fights:[fight(F+at(7),{opposed:false})]},'three orders':{fights:[fight(F+at(7),{orders:3})]}});
  misses('DRUSH',3,{...flush,runs:[early,units(...MAA,6,F+at(7))],tech:{...flush.tech,[TECH.MEN_AT_ARMS]:F+at(3)}},{'no Men-at-Arms':{tech:flush.tech}});
  const three={...flush,runs:[early,units(...MAA,3,F+at(7)),units(...SCOUT,3,F+at(7))],tech:{...flush.tech,[TECH.MEN_AT_ARMS]:F+at(3)}};
  misses('DRUSH',3,three,{'two Militia-line':{runs:[early,units(...MAA,2,F+at(7)),units(...SCOUT,4,F+at(7))]}});
  const C=at(17,30),castle={F:at(12),C,runs:[early,units(...KNIGHT,6,C+at(1))],sites:{...sites,101:[C+at(1)]},tech:{[TECH.LOOM]:at(8),[TECH.FORGING]:C+at(3)},fights:[fight(C+at(7))]};
  misses('DRUSH',3,castle,{'Castle late':{C:C+1},'five Knights':{runs:[early,units(...KNIGHT,5,C+at(1))]},'no upgrade':{tech:{[TECH.LOOM]:at(8)}},'fight late':{fights:[fight(C+at(7)+1)]}});
  // Its own limits: the first soldier by C+2:00, not C+1:30 as for an Expert Fast Castle, and the last by C+5:00.
  const from=(first,last=C+at(5))=>({...castle,runs:[early,{...units(...KNIGHT,6,last),startMs:first,eachMs:(last-first)/6}]});
  misses('DRUSH',3,from(C+at(2)),{'first Knight late':from(C+at(2)+1),'last Knight late':from(C+at(2),C+at(5)+1)});
  const award=options=>buildDistinctions([game(options)],[RECOGNITION]).get('a').find(row=>row.awardId==='AR2_ACH_DRUSH');
  assert.deepEqual([award(flush).name,award(castle).name],['Drush Flush · Elite','Drush · Elite']);
  // The record: the last part of the route, here the fighting.
  const read=(options,balance=RECOGNITION)=>{const g=game(options);g.facts.methods={HONOUR:'v1',OPENING:'v1',PLACEMENTS:'v1',REQUESTS:'v1'};g.facts.usualVillagers={};return readGameRecords(g,balance).find(row=>row.recordId==='AR2_REC_DRUSH_FLUSH'&&row.playerId==='a').reading;};
  assert.equal(read(flush).value.value,(F+at(7))/1000);assert.equal(read({...flush,fights:[fight(F+at(6))]}).value.value,(F+at(7))/1000,'the sixth soldier');
  const mixed={...flush,runs:[early,units(...MAA,3,F+at(4)),units(...SCOUT,3,F+at(5)),units(...ARCHER,3,F+at(6,30))],fights:[fight(F+at(5))]};
  assert.equal(read(mixed).value.value,(F+at(6,30))/1000,'no Men-at-Arms, so the third Archer');
  assert.equal(read({...mixed,tech:{...flush.tech,[TECH.MEN_AT_ARMS]:F+at(3)}}).value.value,(F+at(5))/1000);
  assert.equal(read(castle).value,null);
});

test('Scout, Archer and Tower Rush',()=>{
  const F=at(10),eco={[TECH.DOUBLE_BIT_AXE]:F+at(4),[TECH.HORSE_COLLAR]:F+at(4)},scouts=(n,ready)=>units(...SCOUT,n,ready),stable={101:[F+at(1,15)]};
  misses('SCOUT_RUSH',0,{F:at(12),d:.8,runs:[scouts(3,at(18))],sites:{101:[at(14,30)]}},{'two Scouts':{runs:[scouts(2,at(18))]},'Stable late':{sites:{101:[at(14,30)+1]}},'Scout late':{runs:[scouts(3,at(18)+1)]},'Feudal late':{F:at(12)+1}});
  misses('SCOUT_RUSH',1,{F,runs:[scouts(5,F+at(6))],sites:stable,tech:eco},{'no Horse Collar':{tech:without(eco,TECH.HORSE_COLLAR)},'axe late':{tech:{...eco,[TECH.DOUBLE_BIT_AXE]:F+at(4)+1}},'four Scouts':{runs:[scouts(4,F+at(6))]}});
  const deer=(...times)=>({facts:{deerPushedAtMs:known(times)}});
  const third={F,runs:[scouts(6,F+at(5,30))],sites:stable,tech:eco,...deer(at(6))};
  misses('SCOUT_RUSH',2,third,{'no deer':deer(),'deer after Feudal':deer(F+1),'deer unread':{facts:{deerPushedAtMs:pending('X')}}});
  assert.equal(ranks('SCOUT_RUSH',{...third,facts:{deerPushedAtMs:pending('X')}}),'11?0','only the ranks that need deer wait');
  const archers={...third,...deer(at(5),at(6)),runs:[...third.runs,units(...ARCHER,6,F+at(10))],sites:{...stable,87:[F+at(5)]},tech:{...eco,[TECH.FLETCHING]:F+at(10)},fights:[fight(F+at(10))]};
  misses('SCOUT_RUSH',3,archers,{'one deer':deer(at(6)),'five Archers':{runs:[...third.runs,units(...ARCHER,5,F+at(10))]},'no Fletching':{tech:eco},'fight late':{fights:[fight(F+at(10)+1)]},'Range late':{sites:{...stable,87:[F+at(5)+1]}}});
  const C=at(20,30),knights={...third,C,...deer(at(5),at(6)),runs:[...third.runs,units(...KNIGHT,4,C+at(5))],tech:{...eco,[TECH.SCALE_BARDING]:C+at(3)},fights:[fight(C+at(7))]};
  misses('SCOUT_RUSH',3,knights,{'Castle late':{C:C+1},'more Scouts are no Knights':{runs:[...third.runs,units(...SCOUT,4,C+at(5))]},'no upgrade':{tech:eco}});

  const G=at(10,15),range={87:[G+at(1,15)]},K=at(21,30),shots={[TECH.FLETCHING]:G+at(4),[TECH.CROSSBOWMAN]:K+at(1,30),[TECH.BODKIN]:K+at(1,30)};
  misses('ARCHER_RUSH',0,{F:at(12,30),d:.8,runs:[units(...ARCHER,5,at(19,30))],sites:{87:[at(15)]}},{'four':{runs:[units(...ARCHER,4,at(19,30))]},'Skirmishers are no Archers':{runs:[units(87,7,5,at(19,30))]}});
  misses('ARCHER_RUSH',1,{F:at(11,30),runs:[units(...ARCHER,8,at(18,30))],sites:{87:[at(13,30)]},tech:{[TECH.FLETCHING]:at(17,30)}},{'no Fletching':{tech:{}}});
  const elite={F:G,C:K,runs:[units(...ARCHER,12,G+at(7)),units(...XBOW,6,K+at(5))],sites:range,tech:shots,fights:[fight(K+at(7))]};
  misses('ARCHER_RUSH',3,elite,{'Crossbowman late':{tech:{...shots,[TECH.CROSSBOWMAN]:K+at(1,30)+1}},'no Bodkin':{tech:without(shots,TECH.BODKIN)},'five later':{runs:[elite.runs[0],units(...XBOW,5,K+at(5))]},'no fight':{fights:[]}});
  assert.equal(ranks('ARCHER_RUSH',{...elite,fights:[]}),'1110');

  const T=at(10,30),towers=(...rows)=>({facts:{forwardTowers:known(rows.map(([placedAtMs,basePlayerId='foe'])=>({placedAtMs,basePlayerId})))}}),end=T+at(8);
  misses('TOWER_RUSH',0,{F:at(12,30),d:.8,...towers([at(16,30)])},{'first late':towers([at(16,30)+1]),none:towers()});
  misses('TOWER_RUSH',1,{F:T,...towers([T+at(2)],[end])},{'two opponents':towers([T+at(2)],[end,'foe2']),'second late':towers([T+at(2)],[end+1])});
  const support={F:T,C:at(23),...towers([T+at(2,30)],[end],[end]),runs:[units(...MAA,5,T+at(6)),units(...KNIGHT,4,at(28))],tech:{[TECH.MEN_AT_ARMS]:T+at(6)},fights:[fight(end),fight(at(30))]};
  misses('TOWER_RUSH',2,support,{'two Militia-line':{runs:[units(...MAA,2,T+at(6))]},'no research':{tech:{}},'fight late':{fights:[fight(end+1)]}});
  misses('TOWER_RUSH',3,support,{'four Militia-line':{runs:[units(...MAA,4,T+at(6)),support.runs[1]]},'Castle late':{C:at(23)+1},'three later soldiers':{runs:[support.runs[0],units(...KNIGHT,3,at(28))]},'no later fight':{fights:[fight(end)]}});
  // The fifth has until F+8:00, the first three until F+6:00 for Expert.
  assert.equal(ranks('TOWER_RUSH',{...support,runs:[units(...MAA,5,T+at(8)),support.runs[1]]})[3],'1');
});

test('Fast Castle: one complete route, and no mixing of two',()=>{
  const C=at(15,30),early=C+at(2),late=C+at(5),fights=[fight(C+at(7))],all={...{[TECH.FORGING]:early,[TECH.SCALE_BARDING]:early,[TECH.IRON_CASTING]:late}};
  const knights=(n,ready=late)=>({C,runs:[{...units(...KNIGHT,n,ready),startMs:C+at(1,30),eachMs:(ready-C-at(1,30))/n}],sites:{101:[C+at(2,30)]},tech:all,fights});
  assert.equal(ranks('FAST_CASTLE',knights(8)),'1111');
  assert.deepEqual([7,5,3,1].map(n=>ranks('FAST_CASTLE',knights(n))),['1110','1100','1000','0000']);
  misses('FAST_CASTLE',3,knights(8),{'Castle late':{C:C+1},'Stable late':{sites:{101:[C+at(2,30)+1]}},'last Knight late':knights(8,late+1),'one first upgrade':{tech:without(all,TECH.SCALE_BARDING)},'no second upgrade':{tech:without(all,TECH.IRON_CASTING)},'no fight':{fights:[]},discipline:{d:.9399}});
  misses('FAST_CASTLE',0,{...knights(2),C:at(18,30),runs:[units(...KNIGHT,2,at(18,30)+at(3))],sites:{101:[at(18)]},d:.8,tech:{},fights:[]},{'first soldier late':{runs:[{...units(...KNIGHT,2,at(23,30)),startMs:at(21,30)+1}]},'Knights before Castle Age':{runs:[units(...KNIGHT,2,at(18,30))]}});
  const route=(runs,sites,tech)=>({C,runs:runs.map(([kind,n])=>units(...kind,n,C+at(1,20))),sites:Object.fromEntries(sites.map(id=>[id,[C]])),tech:Object.fromEntries(tech.map(([id,when])=>[id,when])),fights});
  // A technology counts for the line it improves: Longbowman, Huskarl, Cataphract, Mangudai and Janissary.
  const T=TECH,castles=(unit,n,...tech)=>route([[[82,unit],n]],[82],tech);
  for(const [unit,first,second,wrongFirst,wrongSecond] of [[8,T.FLETCHING,T.LEATHER_ARCHER,T.SCALE_BARDING,T.IRON_CASTING],[41,T.SCALE_MAIL,T.IRON_CASTING,T.FLETCHING,T.CHAIN_BARDING],[40,T.FORGING,T.CHAIN_BARDING,T.SCALE_MAIL,T.CHAIN_MAIL],
    [11,T.PADDED_ARCHER,T.BODKIN,T.FORGING,T.CHAIN_BARDING],[46,T.PADDED_ARCHER,T.LEATHER_ARCHER,T.FLETCHING,T.BODKIN]]){
    misses('FAST_CASTLE',2,castles(unit,6,[first,early]),{'five':castles(unit,5,[first,early]),'wrong line':castles(unit,6,[wrongFirst,early])});
    misses('FAST_CASTLE',3,castles(unit,8,[second,late]),{'seven':castles(unit,7,[second,late]),'wrong line':castles(unit,8,[wrongSecond,late]),'Petards are not unique':castles(440,8,[second,late])});
  }
  for(const unit of [1001,1126,9999])assert.equal(ranks('FAST_CASTLE',castles(unit,8,[T.FORGING,early],[T.IRON_CASTING,late])),'11??','a unit of unknown line');
  assert.deepEqual([1,2,3,4].map(n=>ranks('FAST_CASTLE',castles(8,n))),['0000','1000','1000','1100']);
  const crossbow=(n,first,second)=>({...route([[ARCHER,n]],[87],[[T.CROSSBOWMAN,first],[T.BODKIN,second]])});
  assert.deepEqual([ranks('FAST_CASTLE',crossbow(6,C+at(3),C+at(3))),ranks('FAST_CASTLE',crossbow(6,C+at(3),C+at(3)+1)),ranks('FAST_CASTLE',crossbow(6,C+at(3)+1,early)),ranks('FAST_CASTLE',crossbow(3,early,early))],['1100','1000','0000','0000']);
  const shots=[[TECH.CROSSBOWMAN,early],[TECH.BODKIN,early]];
  misses('FAST_CASTLE',3,route([[ARCHER,12],[MANGONEL,1]],[87],shots),{'neither armor nor Mangonel':route([[ARCHER,12]],[87],shots),'no Bodkin':route([[ARCHER,12],[MANGONEL,1]],[87],[shots[0]])});
  assert.equal(ranks('FAST_CASTLE',route([[ARCHER,12]],[87],[...shots,[TECH.LEATHER_ARCHER,late]]))[3],'1');
  const monks=[[TECH.SANCTITY,early],[TECH.REDEMPTION,late]];
  misses('FAST_CASTLE',3,route([[MONK,4],[MANGONEL,2]],[104,49],monks),{'one siege unit':route([[MONK,4],[MANGONEL,1]],[104,49],monks),'one Monk technology':route([[MONK,4],[MANGONEL,2]],[104,49],[monks[0]]),'no Workshop':route([[MONK,4],[MANGONEL,2]],[104],monks)});
  assert.equal(ranks('FAST_CASTLE',{...route([[[1806,125],4],[MANGONEL,2]],[1806,49],monks)})[3],'1','the Fortified Church is a Monastery');
  assert.deepEqual([[1,1],[2,1],[3,1],[3,2]].map(([m,s])=>ranks('FAST_CASTLE',route([[MONK,m],[MANGONEL,s]],[104,49],monks))),['1000','1100','1100','1110']);
  // Half of two routes is no route.
  assert.equal(ranks('FAST_CASTLE',route([[KNIGHT,1],[ARCHER,3]],[101,87],shots)),'0000');
});

test('Boom needs Town Centers, Farms and proven Villagers by the same time',()=>{
  const C=at(15,45),after=C+at(5),tech={[TECH.DOUBLE_BIT_AXE]:at(12),[TECH.HORSE_COLLAR]:at(12),[TECH.BOW_SAW]:after,[TECH.HEAVY_PLOW]:after,[TECH.WHEELBARROW]:at(30)};
  const boom=(villagers,farms,by,seen=villagers)=>({C,I:at(32),runs:[units(...VILLAGER,villagers-3,by)],sites:{109:[at(20),at(22)],50:Array(farms).fill(by)},tech,facts:{provenVillagers:known(Array(40).fill(seen-3))}});
  const top=boom(115,45,at(30));
  assert.equal(ranks('BOOM',top),'1111');
  misses('BOOM',3,top,{'114 Villagers':boom(114,45,at(30)),'44 Farms':boom(115,44,at(30)),'too few proven':boom(115,45,at(30),80),'one more Town Center late':{sites:{...top.sites,109:[at(20),at(22)+1]}},'Imperial late':{I:at(32)+1},
    'no extra technology':{tech:without(tech,TECH.WHEELBARROW)},'Heavy Plow late':{tech:{...tech,[TECH.HEAVY_PLOW]:after+1}}});
  assert.equal(ranks('BOOM',boom(115,45,at(30),81))[3],'1','81 of 115 are seven tenths');
  assert.equal(ranks('BOOM',boom(80,30,at(32)))[1],'1');assert.equal(ranks('BOOM',boom(79,30,at(32)))[1],'0');
  misses('BOOM',0,{...boom(60,20,at(35)),C:at(20),sites:{109:[at(22)],50:Array(20).fill(at(35))},d:.8,tech:{[TECH.HORSE_COLLAR]:at(25)}},{'no technology':{tech:{}},'only the starting one':{sites:{50:Array(20).fill(1)}}});
});

test('Water Opening and Fish Boom stop where nothing is confirmed yet',()=>{
  const F=at(10,45),by=F+at(8),C=at(23),naval=(docks,ships)=>({F,C,runs:[units(...GALLEY,ships,by)],sites:{45:[at(6),...Array(docks-1).fill(by)]},tech:{[TECH.WAR_GALLEY]:C+at(2,30)}});
  assert.equal(ranks('WATER_OPENING',naval(3,10)),'111?');assert.equal(ranks('WATER_OPENING',naval(2,10)),'1100');assert.equal(ranks('WATER_OPENING',naval(3,5)),'1000');assert.equal(ranks('WATER_OPENING',naval(1,3)),'1000');
  misses('WATER_OPENING',2,naval(3,9),{'eight ships':naval(3,8),'Fishing Ships are no warships':{runs:[units(...FISHER,9,by)]},'no upgrade':{tech:{}},'Castle late':{C:at(24)+1}});
  const fish=(n,ready,over={})=>({F,runs:[units(...FISHER,n,ready),units(...ARCHER,3,at(17))],sites:{45:[at(6,30)]},tech:{[TECH.DOUBLE_BIT_AXE]:at(12),[TECH.HORSE_COLLAR]:at(12)},...over});
  misses('FISH_BOOM',0,{...fish(3,at(15)),d:.8,F:at(14)},{'Dock late':{sites:{45:[at(8,30)+1]}},'two ships':fish(2,at(15))});
  misses('FISH_BOOM',1,fish(5,at(17)),{'two soldiers':{runs:[units(...FISHER,5,at(17)),units(...ARCHER,2,at(17))]}});assert.equal(ranks('FISH_BOOM',{...fish(5,at(17)),C:at(20),tech:{}})[1],'1','or Castle Age by 20:00');
  const water=(...ships)=>({facts:{water:known({docks:ships.map((_,i)=>({placedAtMs:at(16),waterId:i})),fishing:ships.map((n,i)=>({waterId:i,ships:n}))})}});
  assert.equal(ranks('FISH_BOOM',{...fish(8,at(15)),...water(4,4)}),'11??');assert.equal(ranks('FISH_BOOM',{...fish(8,at(15)),...water(8,1)}),'1100');assert.equal(ranks('FISH_BOOM',{...fish(8,at(15)),...water(8)}),'1100');
});

test('settings and unread evidence',()=>{
  const rush={F:at(12),runs:[units(...SCOUT,3,at(18))],sites:{101:[at(14)]}};
  assert.equal(ranks('SCOUT_RUSH',{...rush,conditions:{treaty:10}}),'n/a');assert.equal(ranks('SCOUT_RUSH',{...rush,conditions:{resources:2}}),'n/a');
  const knights={C:at(18),runs:[units(...KNIGHT,2,at(20))],sites:{101:[at(18)]}};
  assert.equal(ranks('FAST_CASTLE',{...knights,conditions:{treaty:10}})[0],'1','a treaty leaves Fast Castle alone');
  assert.equal(ranks('SCOUT_RUSH',{...rush,facts:{production:pending('X')}}),'?000');
  assert.equal(ranks('SCOUT_RUSH',{...rush,facts:{ages:pending('X')}})[0],'?');
  assert.equal(ranks('SCOUT_RUSH',{...rush,F:null}),'0000','never in Feudal Age');
});

test('free, missing and unknown technologies follow the pinned game data',()=>{
  const F=at(11),rush=(civ,tech={})=>({F,civ,runs:[units(...SCOUT,5,F+at(6))],sites:{101:[F]},tech});
  const axe={[TECH.DOUBLE_BIT_AXE]:F};
  assert.equal(ranks('SCOUT_RUSH',rush(2,axe))[1],'1','Franks get Horse Collar with Feudal Age');assert.equal(ranks('SCOUT_RUSH',rush(1,axe))[1],'0','Britons must research it');
  assert.equal(ranks('SCOUT_RUSH',rush(1,{...axe,[TECH.HORSE_COLLAR]:null}))[1],'?','whether it was completed is unknown');
  assert.equal(ranks('SCOUT_RUSH',rush(53,axe))[1],'?','Khitans have none, so nothing is claimed');for(const civ of [47,99])assert.equal(ranks('SCOUT_RUSH',rush(civ,axe))[1],'?');
  assert.deepEqual([howObtained(32,TECH.LONG_SWORDSMAN),howObtained(4,TECH.LIGHT_CAVALRY),howObtained(1,TECH.LOOM)],['CASTLE','NEVER','RESEARCH']);
  // The table of military opportunity comes from the same source by another way.
  for(const [civ,row] of Object.entries(MILITARY_OPPORTUNITY_188329.civs))for(const id of [TECH.IRON_CASTING,TECH.SCALE_BARDING,TECH.HEAVY_PLOW,TECH.BODKIN,TECH.LEATHER_ARCHER]){
    const listed=Object.values(row.evidence).flat().includes('t'+id);
    if(listed)assert.notEqual(howObtained(Number(civ),id),'NEVER',civ+' '+id);
  }
});

const school=(id,options,balance=RECOGNITION)=>judgeSchool(game(options),'a','AR2_SCHOOL_'+id,balance);
const F=at(12),C=at(22,30);
const club={F,sites:{12:[at(3)]},tech:{[TECH.LOOM]:at(9)},runs:[units(...MILITIA,3,at(9))],fights:[fight(F+at(4),{units:3})]};
const bow={F,C,runs:[units(...ARCHER,12,at(18)),units(...XBOW,4,C+at(5))],tech:{[TECH.FLETCHING]:at(18),[TECH.CROSSBOWMAN]:C+at(2,30),[TECH.BODKIN]:C+at(2,30)},fights:[fight(C+at(7),{units:10})]};
const plough={F,C:at(17),runs:[units(...VILLAGER,102,at(30))],sites:{109:[at(20),at(22)],50:Array(45).fill(at(30))},tech:Object.fromEntries([14,13,202,203].map(id=>[id,at(22)])),facts:{provenVillagers:known(Array(40).fill(71))}};
test('each School holds with every gate and with none missing',()=>{
  const each=(id,base,changes)=>{assert.equal(school(id,base),true,id);for(const [name,change] of Object.entries(changes))assert.notEqual(school(id,{...base,...change}),true,id+' '+name);};
  each('CLUB',club,{'Militia late':{runs:[units(...MILITIA,3,at(9)+1)]},'no Loom':{tech:{}},'Feudal late':{F:F+1},'fight late':{fights:[fight(F+at(4)+1,{units:3})]},discipline:{d:.9399},'no Barracks before the click':{sites:{12:[at(11)]}},
    'Scouts may have fought instead':{runs:[...club.runs,units(...SCOUT,3,F+at(2))]},treaty:{conditions:{treaty:5}}});
  assert.equal(school('CLUB',{...club,runs:[...club.runs,units(...SCOUT,3,F+at(2))]}),null,'who fought is unknown, not disproved');
  assert.equal(school('CLUB',{...club,runs:[...club.runs,units(...SCOUT,1,F+at(2))]}),true,'at least half were Militia');
  each('SWORD_AND_BOW',bow,{'eleven Archers':{runs:[units(...ARCHER,11,at(18)),bow.runs[1]]},'three later':{runs:[bow.runs[0],units(...XBOW,3,C+at(5))]},'no Fletching':{tech:without(bow.tech,TECH.FLETCHING)},'Crossbowman late':{tech:{...bow.tech,[TECH.CROSSBOWMAN]:C+at(2,30)+1}},
    'Castle late':{C:C+1},'no fight':{fights:[]}});
  const infantry={F,C,runs:[units(...MAA,6,at(18)),units(12,77,4,C+at(5))],tech:{[TECH.MEN_AT_ARMS]:at(18),[TECH.SCALE_MAIL]:at(18),[TECH.LONG_SWORDSMAN]:C+at(2,30),[TECH.CHAIN_MAIL]:C+at(2,30)},fights:[fight(C+at(7),{units:8})]};
  each('SWORD_AND_BOW',infantry,{'no Long Swordsman':{tech:without(infantry.tech,TECH.LONG_SWORDSMAN)},'no first armor':{tech:without(infantry.tech,TECH.SCALE_MAIL)},'Dark Age Militia do not count':{runs:[units(...MILITIA,6,F-1),infantry.runs[1]]}});
  const cavalry={F,C,runs:[units(...SCOUT,6,at(18)),units(101,546,4,C+at(5))],tech:{[TECH.FORGING]:at(18),[TECH.LIGHT_CAVALRY]:C+at(2,30)},fights:[fight(C+at(7),{units:8})]};
  each('SWORD_AND_BOW',cavalry,{'no upgrade':{tech:{[TECH.FORGING]:at(18)}},'parts of two routes':{runs:[units(...SCOUT,3,at(18)),units(...ARCHER,6,at(18)),cavalry.runs[1]]}});
  assert.equal(school('SWORD_AND_BOW',{...cavalry,runs:[cavalry.runs[0],units(...KNIGHT,4,C+at(5))],tech:{[TECH.FORGING]:at(18),[TECH.CHAIN_BARDING]:C+at(2,30)}}),true,'the Knight route');
  each('PLOUGH',plough,{'104 Villagers':{runs:[units(...VILLAGER,101,at(30))]},'too few proven':{facts:{provenVillagers:known(Array(40).fill(70))}},'44 Farms':{sites:{...plough.sites,50:Array(44).fill(at(30))}},'no Bow Saw':{tech:without(plough.tech,203)},'two Town Centers':{sites:{...plough.sites,109:[at(20)]}},'Castle late':{C:at(17)+1}});
});

test('Schools come from any Games, name only themselves, and the epithet appears with the last one',()=>{
  const play=(id,options)=>{const g=game(options);g.game={...g.game,matchId:id,orderAtMs:Number(id.slice(1))};return g;};
  const of=games=>(buildSchools(games,[RECOGNITION]).get('a')??[]).map(row=>row.awardId.replace('AR2_',''));
  const games=[play('m3',plough),play('m1',club),play('m2',bow)];
  assert.deepEqual(of([]),[]);assert.deepEqual(of([games[1]]),['SCHOOL_CLUB']);assert.deepEqual(of(games.slice(1)),['SCHOOL_CLUB','SCHOOL_SWORD_AND_BOW']);
  assert.deepEqual(of(games),['SCHOOL_CLUB','SCHOOL_SWORD_AND_BOW','SCHOOL_PLOUGH','EPITHET_THREE_SCHOOLS']);
  const all=buildSchools(games,[RECOGNITION]).get('a');
  assert.deepEqual([all[3].matchId,all[3].configuration],['m3',RECOGNITION.version]);assert.deepEqual(all.map(row=>[row.leagueWide,row.ownerOnly]),[...Array(3).fill([true,undefined]),[undefined,true]],'others see a School, and nothing of the epithet');
  assert.match(all[0].description,/^A war begun in the Dark Age: 3 Militia by 9:00, .*by 12:00 .* than 4:00 after it\.$/);
  // One earned School says nothing of the others.
  const one=JSON.stringify(buildSchools([games[1]],[RECOGNITION]).get('a'));assert.doesNotMatch(one,/Sword|Plough|Three|School(?!_CLUB|S_V4)/);
  // A correction takes a School and the epithet back.
  games[2].game.eligible=false;assert.deepEqual(of(games),['SCHOOL_CLUB','SCHOOL_PLOUGH']);
  const lower={...RECOGNITION,version:'V2',from:'2027-01-01',schools:{...RECOGNITION.schools,AR2_SCHOOL_CLUB:{...RECOGNITION.schools.AR2_SCHOOL_CLUB,militiaBy:at(10)}}};
  const slow=play('m1',{...club,runs:[units(...MILITIA,3,at(9,30))]});
  assert.equal(buildSchools([slow],[RECOGNITION]).size,0);const [late]=buildSchools([slow],[RECOGNITION,lower]).get('a');assert.equal(late.configuration,'V2');assert.match(late.description,/3 Militia by 10:00/,'explained by the numbers that granted it');
});

test('every number of the openings and the Schools changes a result',()=>{
  const at=(entry,share)=>({...entry,facts:{...entry.facts,players:entry.facts.players.map(row=>({...row,disciplineAfterFeudal:known([{minutes:0,share}]),disciplineUntilCastle:known(share)}))}});
  const games=made.flatMap(entry=>[entry,...[.85,.9,.95].map(share=>at(entry,share))]),families=Object.keys(RECOGNITION.distinctions).slice(0,8),idle=[];
  for(const id of families)idle.push(...idleNumbers(RECOGNITION,balance=>balance.distinctions[id],balance=>JSON.stringify(games.map(entry=>judgeGame(entry,'a',id,balance)))).map(path=>id.slice(8)+' '+path));
  for(const id of Object.keys(RECOGNITION.schools))idle.push(...idleNumbers(RECOGNITION,balance=>balance.schools[id],balance=>JSON.stringify(games.map(entry=>judgeSchool(entry,'a',id,balance)))).map(path=>id.slice(4)+' '+path));
  const all=balance=>JSON.stringify([made.map(entry=>families.map(id=>judgeGame(entry,'a',id,balance))),games.map(entry=>judgeGame(entry,'a','AR2_ACH_BOOM',balance))]);
  for(const key of ['discipline','militaryActivity','ecoFeudalByAfterFeudal','ecoCastleByAfterCastle','ecoExtraBy','provenVillagerShare'])
    idle.push(...idleNumbers(RECOGNITION,({shared})=>({[key]:shared[key]}),all,(balance,path,value)=>{path.slice(0,-1).reduce((own,part)=>own[part],balance.shared)[path.at(-1)]=value;}).map(path=>'shared '+path));
  // What still waits for evidence or the owner. The Mangonel beside Crossbowmen is a variation, no gate (14a §3.3).
  assert.deepEqual(idle,['ARCHER_RUSH crossbowMangonel.mangonels','ARCHER_RUSH crossbowMangonel.byAfterCastle',...['activityByAfterCastle','landingBy','followUpBy','followUpMilitary'].map(key=>'WATER_OPENING elite.'+key),
    'FISH_BOOM secondWater.fishingShipsBy',...['forwardDockBy','warships','warshipsBy','landMilitary','landMilitaryBy','harassmentBy'].map(key=>'FISH_BOOM elite.'+key),
    // A level no rank asks for.
    'shared discipline.EXCEPTIONAL']);
});

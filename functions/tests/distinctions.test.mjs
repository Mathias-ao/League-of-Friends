import test from 'node:test';
import assert from 'node:assert/strict';
import {RANK_NAMES,buildDistinctions,distinctNames,judgeGame,versionInForce} from '../lib/engines/distinctions.js';
import {projectHonourFacts} from '../lib/engines/honourFacts.js';
import {RECOGNITION} from '../lib/engines/recognitionBalance.js';
import {DISTINCTION_FAMILIES} from '../lib/engines/recognitionCatalogue.js';
import {standard} from './support/game-conditions.mjs';
import {at,decided,idleNumbers,known,made,pending,played} from './support/honour-games.mjs';

const judge=(family,options,balance=decided)=>judgeGame(played(options),'a','AR2_ACH_'+family,balance);
/** The rank from 0 to 4, or the reason why it is Pending or does not apply. */
const rank=(family,options,balance)=>{const {status,value,reason}=judge(family,options,balance);return status==='PENDING'?reason:value===null?'NOT_JUDGED':value.lastIndexOf(true)+1;};
const m=(over={})=>({opponentPlayerId:'foe',startedAtMs:at(20),endedAtMs:at(20,45),orders:4,opposed:true,...over});
const ages=(feudal,castle)=>known({feudal:{startsAtMs:0,arrivalAtMs:feudal,reached:true},...(castle?{castle:{startsAtMs:0,arrivalAtMs:castle,reached:true}}:{})});

test('every family has a rule, for fixed or for open teams',()=>{
  const without=(id,open)=>{const {status,value}=judgeGame(played({open}),'a',id,decided);return status==='QUALIFIED'&&value===null;};
  for(const {id} of DISTINCTION_FAMILIES)assert.ok(!without(id,false)||!without(id,true),id);
});

test('each bar is met exactly, and just missing it gives the rank below',()=>{
  const steps=(family,options,expected)=>expected.forEach(([values,want])=>assert.equal(rank(family,options(...[values].flat())),want,family+' '+values));
  const up=(family,options,bars,step=1)=>steps(family,options,bars.flatMap((bar,i)=>[[bar,i+1],[bar-step,bars.findLastIndex(other=>other<=bar-step)+1]]));
  const down=(family,options,bars)=>steps(family,options,bars.flatMap((bar,i)=>[[bar,i+1],[bar+1,i]]));
  up('FARMS_AT_20',n=>({facts:{farmsBy20:known(n)}}),[12,16,20,25]);
  up('RESOURCES_AT_20',n=>({facts:{resourcesBy20:known(n)}}),[6500,8500,10500,13000]);
  up('TC_COUNT',n=>({commendation:{townCentersAtMs:Array(n-1).fill(at(30))}}),[4,5,6,7]);
  assert.equal(rank('TC_COUNT',{commendation:{townCentersAtMs:[1,2,at(30)+1]}}),0);
  assert.equal(rank('TC_COUNT',{commendation:{startingTownCenters:3,townCentersAtMs:[1,2]}}),0,'extra starting ones are the map’s');
  up('FISH_TRAPPER',n=>({facts:{fishTraps:known(n)}}),[10,20,35,50]);
  up('GOLD_CONTROL',n=>({values:{goldControl:n*25}}),[1.2,1.35,1.5,1.75],.001);
  assert.equal(rank('GOLD_CONTROL',{values:{goldControl:60},game:{durationMs:at(25)-1}}),0,'a Game under 25 minutes');
  up('WALLS',n=>({facts:{wallsInOwnHalf:known([{atMs:at(20),tiles:n},{atMs:at(20)+1,tiles:500}])}}),[50,75,100,140]);
  up('ECO_ZONES_30',n=>({facts:{remoteZonesAt30:known(n)}}),[2,3,4,6]);
  up('CASTLE_COUNT',n=>({commendation:{castlesAtMs:Array(n).fill(at(56,40))}}),[2,3,5,8]);
  assert.equal(rank('CASTLE_COUNT',{commendation:{castlesAtMs:Array(8).fill(at(56,40)+1)}}),0,'the Game ended before they could stand');
  up('MILITARY_INVESTMENT_20',n=>({values:{army20:n}}),[2000,2750,3500,4500]);
  down('SCOUT_ENEMY',n=>({facts:{scoutArrivalAtMs:known(n)}}),[at(5,30),at(4,30),at(3,30),at(2,30)]);
  assert.equal(rank('SCOUT_ENEMY',{facts:{scoutArrivalAtMs:known(at(3))},all:{mapTiles:168}}),4,'two classes larger: 30 seconds more');
  assert.equal(rank('SCOUT_ENEMY',{facts:{scoutArrivalAtMs:known(at(3)+1)},all:{mapTiles:168}}),3);
  assert.equal(rank('SCOUT_ENEMY',{}),0,'it never got there');
  down('SPIES',n=>({facts:{spiesDoneAtMs:known(n)}}),[at(45),at(35),at(30),at(25)]);
  assert.equal(rank('SPIES',{}),0);
  for(const conditions of [{startingAge:4},{resources:2}])assert.equal(rank('SPIES',{facts:{spiesDoneAtMs:known(at(3))},conditions}),'NOT_JUDGED','a start that makes it early');
  down('TC_IDLE_20',n=>({facts:{townCenterIdleBy20:known({idleMs:n,proven:.9})}}),[at(2,30),at(1,45),at(1),at(0,30)]);
  assert.equal(rank('TC_IDLE_20',{facts:{townCenterIdleBy20:known({idleMs:0,proven:.899})}}),0,'most of it must be proven');
  down('UNDER_20_WIN_TEAM',n=>({game:{durationMs:n},facts:{militaryActivity:known([m({startedAtMs:at(5),endedAtMs:at(6)})])}}),[at(20),at(17),at(14),at(12)]);
  steps('RELIC_TOUCH',(relics,relicsOnMap)=>({values:{relics},all:{relicsOnMap}}),[[[1,5],1],[[2,5],2],[[3,5],3],[[4,5],4],[[1,6],0],[[4,6],3],[[2,2],2],[[0,0],0]]);
  steps('BATTLE_PARTICIPATION_SHARE',(own,team)=>({facts:{teamEngagements:known({own,team})}}),[[[4,10],1],[[3.9,10],0],[[2,2],0],[[6,6],2],[[7,10],3],[[17,20],4],[[11,11],3]]);
});

test('Perfect Dark Age needs the age, the discipline and the proof, and Elite to Feudal goes on for three minutes',()=>{
  const dark=(feudal,share,proven=1,later)=>({facts:{ages:ages(feudal),disciplineAfterFeudal:known([{minutes:0,share,proven},...(later?[{minutes:3,share:later,proven}]:[])])}});
  for(const [options,want] of [[dark(at(12),.94),1],[dark(at(12)+1,.99),0],[dark(at(11),.96),2],[dark(at(10,30),.98),3],[dark(at(10),.99),4],[dark(at(10),.989),3],[dark(at(10),.939),0],[dark(at(10),.99,.89),0]])
    assert.equal(rank('PERFECT_DARK_AGE',options),want);
  const name=later=>buildDistinctions([played(dark(at(10),.99,1,later))],[decided]).get('a')[0];
  assert.deepEqual([name(.98).name,name(.98).variantId],['Perfect Dark Age to Feudal · Elite','AR2_ACH_PERFECT_DARK_AGE__PERFECT_DARK_AGE_TO_FEUDAL']);
  assert.deepEqual([name(.979).name,name(.979).variantId],['Perfect Dark Age · Elite',null]);
  for(const family of ['PERFECT_DARK_AGE','TC_IDLE_20'])assert.equal(rank(family,dark(at(10),.99),RECOGNITION),'OWNER_DECISION');
});

test('Persian Douche and Monk–Siege need every part in one Game',()=>{
  const town=(over={},deleted=at(5),more={})=>({facts:{civilizationId:8,startingTownCenterDeletedAtMs:known(deleted),forwardTownCenters:known([{placedAtMs:at(5),tiles:20,villagersFromMs:null,villagersUntilMs:null,...over}]),...more}});
  for(const [options,want] of [[town(),1],[town({tiles:20.1}),0],[town({placedAtMs:at(5)+1}),0],[town({},at(5)+1),0],[town({},null),0],[town({villagersFromMs:at(7),villagersUntilMs:at(15)-1}),2],
    [{...town({villagersFromMs:at(7),villagersUntilMs:at(15)}),game:{winnerPlayerIds:['foe']}},3],[town({villagersFromMs:at(7),villagersUntilMs:at(15)}),4],[town({},at(5),{civilizationId:2}),0],
    [town({},at(5),{civilizationId:null}),'CIVILIZATION_UNKNOWN'],[{...town(),conditions:{treaty:10}},'NOT_JUDGED']])assert.equal(rank('PERSIAN_DOUCHE',options),want);
  const siege=(castle,units,rows=[],monks=3,made=2)=>({facts:{ages:ages(at(9),castle),monks:known(Array(monks).fill(units)),siege:known(Array(made).fill(units)),militaryActivity:known(rows)}});
  for(const [options,want] of [[siege(at(22),at(28)),1],[siege(at(22),at(28)+1),0],[siege(at(22),at(28),[],2),0],[siege(at(22),at(28),[],3,1),0],[siege(at(20),at(25,30)),2],[siege(at(18,30),at(23,30)),2],
    [siege(at(18,30),at(23,30),[m({startedAtMs:at(25,45),endedAtMs:at(27)})]),3],[siege(at(18,30),at(23,30),[m({startedAtMs:at(25,45)+1,endedAtMs:at(27)})]),2],
    [siege(at(17,30),at(22),[m({startedAtMs:at(22),endedAtMs:at(23)})]),4]])assert.equal(rank('MONK_SIEGE',options),want);
  // Without a reading of the fights only the ranks that need them wait.
  assert.deepEqual(judge('MONK_SIEGE',{facts:{...siege(at(17,30),at(22)).facts,militaryActivity:pending('X')}}).value,[true,true,null,null]);
});

test('trade needs enough units, sent far enough, for long enough, to one ally',()=>{
  const route=(units,lastAtMs,over={})=>({partnerPlayerId:'ally',firstAtMs:at(30),lastAtMs,tiles:50,units,byGatherPoint:true,...over});
  const team=(...rows)=>({facts:{tradeRoutes:known(rows)}});
  for(const [options,want] of [[team(route(10,at(40))),1],[team(route(9,at(40))),0],[team(route(10,at(40)-1)),0],[team(route(10,at(40),{tiles:49.9})),0],[team(route(10,at(40),{partnerPlayerId:'foe'})),0],[team(route(20,at(45))),2],
    [team(route(35,at(50))),3],[team(route(50,at(55))),4],[team(route(6,at(40)),route(4,at(35),{tiles:80})),1],[team(route(6,at(40)),route(6,at(40),{byGatherPoint:false})),0]])assert.equal(rank('SETUP_TRADE_TEAM',options),want);
  assert.equal(buildDistinctions([played(team(route(50,at(55))))],[decided]).get('a').find(row=>row.awardId==='AR2_ACH_SETUP_TRADE_TEAM').name,'Thriving Trade · Elite');
  const allied=(untilMs,over={})=>({open:true,facts:{tradeRoutes:known([route(10,at(40))]),alliances:known([{playerId:'ally',fromMs:at(29),untilMs,helped:true,brokenByThisPlayer:null,...over}])}});
  const longer=(units,until)=>rank('SETUP_TRADE_DIPLO',{open:true,facts:{...allied(until).facts,tradeRoutes:known([route(units,until)])}});
  assert.deepEqual([longer(20,at(45)),longer(35,at(50)),longer(50,at(55)),longer(50,at(55)-1),longer(49,at(55))],[2,3,4,3,3]);
  assert.equal(rank('SETUP_TRADE_DIPLO',allied(at(40))),1);assert.equal(rank('SETUP_TRADE_DIPLO',allied(at(40)-1)),0,'the alliance ended first');
  assert.equal(rank('SETUP_TRADE_DIPLO',allied(at(40),{helped:false})),0,'a truce nobody acted on');
  assert.equal(rank('SETUP_TRADE_DIPLO',team(route(50,at(55)))),'NOT_JUDGED','fixed teams');
});

test('a Forward Castle must have trained units and fought there',()=>{
  const castle=(over={},attack={})=>({facts:{forwardCastles:known([{placedAtMs:at(25),progressPercent:65,attacks:[{startedAtMs:at(26),endedAtMs:at(26,45),orders:4,opposed:true,...attack}],...over}])}});
  for(const [options,want] of [[castle(),1],[castle({placedAtMs:at(25)+1}),0],[castle({placedAtMs:at(18)}),4],[castle({progressPercent:64.9}),0],[castle({attacks:[]}),0],[castle({},{orders:3}),0],[castle({},{endedAtMs:at(26,45)-1}),0],
    [castle({},{opposed:false}),0],[{...castle(),conditions:{sharedLandmass:false}},'NOT_JUDGED'],[{...castle(),conditions:{startingAge:2}},'NOT_JUDGED'],[{...castle(),conditions:{resources:2}},'NOT_JUDGED']])assert.equal(rank('FORWARD_CASTLE',options),want);
});

test('diplomacy ranks need open teams, and what the Council or the Chronicle settles stays Pending',()=>{
  const win=(players,winners)=>{const entry=played({open:true});entry.game.players=Array.from({length:players},(_,i)=>({...entry.game.players[0],playerId:i?'p'+i:'a',team:i+1}));entry.game.gameConditions=standard(players);
    entry.game.winnerPlayerIds=['a',...Array.from({length:winners-1},(_,i)=>'p'+(i+1))];return judgeGame(entry,'a','AR2_ACH_WIN_DIPLO',decided).value.lastIndexOf(true)+1;};
  assert.deepEqual([win(3,1),win(4,3),win(5,3),win(6,4),win(6,3),win(6,1)],[0,1,2,2,3,4]);
  assert.equal(rank('WIN_DIPLO',{}),'NOT_JUDGED','locked teams');assert.equal(rank('WIN_DIPLO',{open:true,game:{winnerPlayerIds:['foe']}}),0);
  const alliance=(over={})=>({playerId:'ally',fromMs:at(5),untilMs:at(15),helped:true,brokenByThisPlayer:'ENEMY',...over});
  const turn=(row,rows=[m({opponentPlayerId:'ally',startedAtMs:at(20),endedAtMs:at(21)})])=>({open:true,facts:{alliances:known([alliance(row)]),militaryActivity:known(rows)}});
  assert.deepEqual(judge('TURN_ON_ALLY',turn()).value,[true,null,null,null]);
  for(const options of [turn({untilMs:at(15)-1}),turn({helped:false}),turn({brokenByThisPlayer:'NEUTRAL'}),turn({brokenByThisPlayer:null}),turn({},[]),turn({},[m({opponentPlayerId:'ally',startedAtMs:at(20)+1,endedAtMs:at(21)})]),{open:true}])
    assert.equal(rank('TURN_ON_ALLY',options),0);
  const neutral=(rows,over={},game={})=>({open:true,facts:{alliances:known(rows),...over},game});
  assert.equal(rank('NEUTRAL_DIPLO',neutral([])),3);assert.equal(rank('NEUTRAL_DIPLO',neutral([],{},{winnerPlayerIds:['foe']})),2);
  assert.equal(rank('NEUTRAL_DIPLO',neutral([],{leftAtMs:at(30)},{winnerPlayerIds:['foe']})),1);assert.equal(rank('NEUTRAL_DIPLO',neutral([],{leftAtMs:at(30)-1},{winnerPlayerIds:['foe']})),0);
  assert.equal(rank('NEUTRAL_DIPLO',neutral([alliance()])),0);assert.equal(rank('NEUTRAL_DIPLO',neutral([alliance({fromMs:at(30),untilMs:at(45)})])),1);
  assert.equal(rank('NEUTRAL_DIPLO',neutral([alliance({helped:false})])),3,'a truce is no alliance');
  assert.equal(rank('NEUTRAL_DIPLO',{open:true,facts:{alliances:pending('METHOD_NOT_CONFIRMED')}}),'METHOD_NOT_CONFIRMED','an unread stance is not neutral');
  // Both attacking the same third player is acting on it too.
  const shared=other=>({open:true,facts:{alliances:known([alliance({helped:false})]),militaryActivity:known([m({startedAtMs:at(10),endedAtMs:at(11)})])},others:{ally:{militaryActivity:known([m({startedAtMs:at(12),endedAtMs:at(13),opponentPlayerId:other})])}}});
  assert.equal(rank('NEUTRAL_DIPLO',shared('foe')),0);assert.equal(rank('NEUTRAL_DIPLO',shared('foe2')),3);
  assert.deepEqual(judge('HOUSE_KING',{open:true,facts:{kingsHoused:known([{ownerPlayerId:'ally',atMs:1}])}}).value,[true,null,null,null]);
  assert.equal(rank('HOUSE_KING',{open:true,facts:{kingsHoused:known([{ownerPlayerId:'a',atMs:1}])}}),0,'their own King');
});

const credit=(family,options)=>{const {status,value,reason}=judge(family,options);return status==='PENDING'?reason:value;};
test('families that add up: what one Battle gives, and its nearest miss',()=>{
  assert.deepEqual([3,2].map(raidsOut=>credit('RAIDS',{values:{raidsOut}})),[1,0]);assert.equal(credit('RAIDS',{values:{raidsOut:9},conditions:{sharedLandmass:false}}),null);
  const help=(over={})=>({facts:{assists:known([{attackMs:at(1),attackers:20,provoked:false,helpers:15,defenders:100,helpedMs:at(0,30),sharedGround:false,...over}])}});
  assert.equal(credit('DEFENSIVE_ASSISTS',help()),1);assert.equal(credit('DEFENSIVE_ASSISTS',help({helpers:5,defenders:15})),1,'a third of the defence');
  for(const over of [{attackMs:at(1)-1},{attackers:19},{provoked:true},{helpers:14},{helpers:0,defenders:0},{helpedMs:at(0,30)-1},{sharedGround:true}])assert.equal(credit('DEFENSIVE_ASSISTS',help(over)),0,JSON.stringify(over));
  const sent=(toPlayerId,amount,over={})=>({facts:{tributesSent:known([{toPlayerId,atMs:at(10),amount}])},...over});
  assert.equal(credit('TRIBUTE_TO_ALLIES',sent('ally',700)),700);assert.equal(credit('TRIBUTE_TO_ALLIES',sent('foe',700)),0);assert.equal(credit('TRIBUTE_TO_ALLIES',sent('ally',5000)),5000);assert.equal(credit('TRIBUTE_TO_ALLIES',sent(null,700)),0);
  assert.equal(credit('TRIBUTE_TO_ALLIES',sent('ally',700,{game:{durationMs:at(10)-1}})),0);
  const open=(untilMs,amount=700)=>({open:true,facts:{...sent('ally',amount).facts,alliances:known([{playerId:'ally',fromMs:0,untilMs,helped:true,brokenByThisPlayer:null}])}});
  assert.equal(credit('TRIBUTE_TO_ALLIES',open(at(10))),700,'only an effective ally is needed');assert.equal(credit('TRIBUTE_TO_ALLIES',open(at(10)-1)),0);
  const paid=(over={},rows=[m({endedAtMs:at(25)})],alliances=[])=>({open:true,facts:{tributesReceived:known([{fromPlayerId:'foe',atMs:at(30),amount:900,...over}]),militaryActivity:known(rows),alliances:known(alliances)}});
  assert.equal(credit('EXTORTION',paid()),900);assert.equal(credit('EXTORTION',paid({atMs:at(30)+1})),0);assert.equal(credit('EXTORTION',paid({fromPlayerId:'foe2'})),0);assert.equal(credit('EXTORTION',paid({},[])),0);
  assert.equal(credit('EXTORTION',paid({},[m({endedAtMs:at(25)})],[{playerId:'foe',fromMs:at(29),untilMs:at(31),helped:false,brokenByThisPlayer:null}])),0,'they had both set Ally');
  assert.deepEqual(credit('ALLY_N_TIMES',{open:true,facts:{alliances:known([['ally',0],['ally',at(20)],['foe',0]].map(([playerId,fromMs])=>({playerId,fromMs,untilMs:fromMs+at(10),helped:true,brokenByThisPlayer:null})))}}),['ally','foe']);
});

const award=(games,family,versions=[decided])=>buildDistinctions(games,versions).get('a')?.find(row=>row.awardId==='AR2_ACH_'+family);
test('a Battle counts once: series Games, a limit for each Battle, and one new counterpart in each',()=>{
  const raid=(id,atMs,gameId='g',over={})=>played({id,atMs,values:{raidsOut:5},game:{gameId,matchId:id,...over}});
  assert.equal(award([raid('m1',1),raid('m1',2,'g2'),raid('m1',3,'g3')],'RAIDS'),undefined,'three Games of one series are one Battle');
  const third=award([raid('m3',3),raid('m1',1),raid('m2',2),raid('m4',4)],'RAIDS');
  assert.deepEqual([third.rankName,third.matchId,third.earnedAtMs],['Initiate','m3',3],'the Battle that completed it, in any order');
  for(const over of [{eligible:false},{affectsLifetime:false},{format:'AI_WARMUP'}])assert.equal(award([raid('m1',1),raid('m2',2),raid('m3',3,'g',over)],'RAIDS'),undefined,JSON.stringify(over));
  const give=(id,amount)=>played({id,atMs:Number(id.slice(1)),facts:{tributesSent:known([{toPlayerId:'ally',atMs:at(10),amount}])}});
  assert.equal(award([give('m1',90000)],'TRIBUTE_TO_ALLIES').rankName,'Practiced','5,000 at most for one Battle');
  assert.equal(award([give('m1',90000),give('m2',90000),give('m3',90000)],'TRIBUTE_TO_ALLIES').rankName,'Expert');
  assert.equal(distinctNames([['x','y'],['x'],['x']]),2);assert.equal(distinctNames([['x','y','z']]),1);assert.equal(distinctNames([['x'],['x','y'],['y','z']]),3);
});

test('the highest rank stands, a correction takes it back, and what is Pending or left out harms nothing',()=>{
  const farms=(id,n,over={})=>played({id,atMs:Number(id.slice(1)),facts:{farmsBy20:typeof n==='number'?known(n):n},...over});
  const games=[farms('m1',13),farms('m2',21),farms('m3',12)],best=award(games,'FARMS_AT_20');
  assert.deepEqual([best.rank,best.rankName,best.name,best.matchId,best.configuration],[3,'Expert','Farms at 20 Minutes · Expert','m2',RECOGNITION.version]);
  assert.equal(award([games[0],games[2]],'FARMS_AT_20').matchId,'m1','the first Game with that rank');
  assert.equal(award([games[0],farms('m2',pending('PLACEMENT_UNREAD')),farms('m3',30,{conditions:{resources:2}})],'FARMS_AT_20').rank,1);
  assert.equal(award([farms('m1',11)],'FARMS_AT_20'),undefined);
  assert.equal(rank('FARMS_AT_20',{facts:{farmsBy20:known(30)},conditions:{population:null}}),4,'an unread setting that does not matter');
  assert.equal(rank('FARMS_AT_20',{facts:{farmsBy20:known(30)},conditions:{resources:null}}),'SETTING_UNREAD');
  assert.equal(rank('WIN_DIPLO',{open:true,conditions:{customScenario:true}}),'NOT_JUDGED');assert.equal(rank('WIN_DIPLO',{open:true,conditions:{population:300}}),1);
  assert.equal(rank('BATTLE_PARTICIPATION_SHARE',{all:{fixedTeams:false}}),'TEAMS_UNKNOWN');
});

test('a lower bar reaches back, a higher one takes nothing away, and the first version that grants a rank is kept',()=>{
  const version=(name,from,farms)=>({...decided,version:name,from,distinctions:{...decided.distinctions,AR2_ACH_FARMS_AT_20:{farms}}});
  const first=version('V1',null,[12,16,20,25]),lower=version('V2','2027-03-01',[10,16,20,25]),higher=version('V3','2027-06-01',[14,18,22,28]);
  const day=text=>Date.parse(text+'T00:00:00Z');
  const farms=(id,when,n)=>played({id,atMs:day(when),facts:{farmsBy20:known(n)}});
  const of=(games,versions)=>{const row=award(games,'FARMS_AT_20',versions);return row&&[row.rank,row.configuration];};
  assert.deepEqual([0,day('2027-03-01')-1,day('2027-03-01'),day('2028-01-01')].map(at_=>versionInForce([first,lower,higher],at_)),[0,0,1,2]);
  assert.equal(of([farms('m1','2027-01-01',10)],[first]),undefined);
  assert.deepEqual(of([farms('m1','2027-01-01',10)],[first,lower]),[1,'V2'],'an earlier Game is judged again');
  assert.deepEqual(of([farms('m1','2027-01-01',12)],[first,lower,higher]),[1,'V1'],'nothing is lost');
  assert.equal(of([farms('m1','2027-07-01',12)],[first,lower,higher]),undefined,'only new Games meet the higher bar');
  assert.deepEqual(of([farms('m1','2027-07-01',14)],[first,lower,higher]),[1,'V3']);
});

test('ranks have the approved names',()=>assert.deepEqual(RANK_NAMES,['Initiate','Practiced','Expert','Elite']));

test('the measures keep what is unread apart from nothing',()=>{
  const facts=projectHonourFacts({participants:[{replaySlot:1}]},[{replaySlot:1,playerId:'a'}]);
  assert.deepEqual([facts.fixedTeams,facts.openTeams],[false,false]);
  for(const [key,value] of Object.entries(facts.players[0]))if(value&&typeof value==='object')assert.equal(value.status,'PENDING',key);
});

test('every number of these families changes a result',()=>{
  const games=[...made],idle=[],awards=games.map(entry=>buildDistinctions([entry],[decided]).get('a')??[]);
  for(const id of Object.keys(RECOGNITION.distinctions).slice(8)){
    // Its award is built too, from the Game that adds most to it and from one that earns the other name.
    const credit=entry=>{const {value}=judgeGame(entry,'a',id,decided);return typeof value==='number'?value:Array.isArray(value)&&typeof value[0]==='string'?value.length:0;};
    const most=games.reduce((a,b)=>credit(b)>credit(a)?b:a),built=[...(credit(most)?[most]:[]),...games.filter((_,i)=>awards[i].some(row=>row.awardId===id&&row.variantId)).slice(0,1)];
    const own=balance=>JSON.stringify([games.map(entry=>judgeGame(entry,'a',id,balance)),built.map(entry=>buildDistinctions([entry],[balance]).get('a')?.find(row=>row.awardId===id))]);
    idle.push(...idleNumbers(decided,balance=>balance.distinctions[id],own).map(path=>id.slice(8)+' '+path));
  }
  const allied=balance=>JSON.stringify(games.map(entry=>['NEUTRAL_DIPLO','DEFENSIVE_ASSISTS'].map(id=>judgeGame(entry,'a','AR2_ACH_'+id,balance))));
  idle.push(...idleNumbers(decided,balance=>balance.shared,allied).filter(path=>/^(effectiveAlliance|significantAssist)/.test(path)));
  assert.deepEqual(idle,[]);
});

test('research whose completion is unknown stays unknown',()=>{
  const facts=(...research)=>projectHonourFacts({participants:[],honourEvidence:{version:'AOF_HONOUR_EVIDENCE_V1',limits:[],unreadPlacements:0,players:[{playerId:1,research}]}},[{replaySlot:1,playerId:'a'}]).players[0];
  const row=(technologyId,done)=>({technologyId,requestedAtMs:5,doneByAtMs:done===null?null:9,done});
  assert.deepEqual(facts(row(22,true),row(14,null),row(13,false),row(408,null)).researchedAtMs.value,{22:5,14:null});
  assert.deepEqual([true,false].map(done=>facts(row(408,done)).spiesDoneAtMs.value),[9,null]);
  assert.equal(facts(row(408,null)).spiesDoneAtMs.status,'PENDING');assert.equal(facts().spiesDoneAtMs.value,null);
});

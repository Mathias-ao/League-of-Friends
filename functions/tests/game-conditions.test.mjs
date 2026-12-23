import test from 'node:test';
import assert from 'node:assert/strict';
import {honourEligibility,cardEligibility} from '../lib/engines/gameConditions.js';
import {standard} from './support/game-conditions.mjs';

test('settings combine independently and never invent defaults',()=>{
  const c=standard(),decision=()=>honourEligibility(c);
  assert.ok(Object.values(decision()).every(d=>d.status==='COUNTS'));
  for(const [key,value,group] of [
    ['speed',1,'Speed of play'],['speed',1.5,'Speed of play'],['population',201,'Totals and rates'],
    ['visibility',1,'Scouting'],['visibility',2,'Scouting'],['treaty',15,'Early military'],
    ['startingAge',1,'Age times'],['resources',2,'Openings']]){
    const before=c[key].value;
    c[key].value=value;
    assert.equal(decision()[group].status,'SWITCHED_OFF');
    assert.ok(decision()[group].setting);
    c[key].value=null;
    assert.equal(decision()[group].status,'PENDING');
    c[key].value=before;
  }
  c.speed.value=2;
  c.treaty.value=5;
  c.players[1].villagers.value=4;
  assert.equal(decision()['Early military'].status,'SWITCHED_OFF');
  assert.equal(decision()['Early economy'].setting,'extra Villagers');
  assert.equal(decision()['Speed of play'].status,'COUNTS');
  c.players[1].usualVillagers.value=4;
  assert.equal(decision()['Age times'].status,'COUNTS');
  c.players[0].townCenters.value=2;
  assert.equal(decision().Openings.setting,'extra Town Centers');
  c.population.value=250;
  assert.equal(cardEligibility('apm',{gameConditions:c,players:c.players}).status,'SWITCHED_OFF');
  assert.equal(decision().Scouting.status,'COUNTS');
});
test('unknown, unlisted and unsupported are distinct',()=>{
  for(const input of [undefined,{},standard(2,0)])assert.ok(Object.values(honourEligibility(input)).every(d=>d.status==='PENDING'));
  for(const key of ['empireWars','turbo','suddenDeath','allTechnologies','cheats','customScenario','dataMod']){
    const c=standard();c[key].value=true;
    const expected=['cheats','customScenario','dataMod'].includes(key)?'SWITCHED_OFF':'PENDING';
    assert.ok(Object.values(honourEligibility(c)).every(d=>d.status===expected));
  }
});

test('synthetic ordinary FFA keeps independent opponents and can earn individual honours',async()=>{
  const {selectBattleShowcase}=await import('../lib/engines/eventRoundoffShowcase.js');
  const {EXPERIENCE_VERSION}=await import('../lib/engines/statisticsExperience.js');
  const participants=[1,2,3].map(team=>({playerId:'p'+team,team}));
  const match={matchId:'m',format:'FFA',status:'COMPLETED',participants};
  const game={...match,gameId:'g',eventId:null,sourceHash:'a'.repeat(64),version:EXPERIENCE_VERSION,
    eligible:true,revision:1,contextKey:'FFA',durationMs:1800000,gameConditions:standard(3),
    players:participants.map(p=>({...p,values:{castle:800000,assistsOut:20},models:{castle:'TEST',assistsOut:'TEST'},responseTimes:[]}))};
  const cards=selectBattleShowcase({match,game});
  assert.ok(cards.some(c=>c.catalogueId.startsWith('castle:')));
  assert.ok(!cards.some(c=>c.catalogueId.startsWith('assistsOut:')));
});

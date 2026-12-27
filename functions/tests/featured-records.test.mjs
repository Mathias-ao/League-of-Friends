import test from 'node:test';
import assert from 'node:assert/strict';
import {Timestamp} from 'firebase-admin/firestore';
import {COMPETITIVE_RECORDS,FEATURED_READINGS,SCHOOLS} from '../lib/engines/recognitionCatalogue.js';
import {memoryFirestore} from './support/memory-firestore.mjs';
import {readFeaturedRecords} from '../lib/services/featuredRecords.js';

const opening={version:'AOF_WAR_ROOM_GRAND_OPENING_V1',status:'AUTHORIZED_OPEN',revision:1,authorizationRef:'synthetic',openedAt:Timestamp.fromMillis(1)};
const row=(recordId,pool,value,playerId,matchId,more={})=>[recordId+(pool==='LAND'?'':'__'+pool),{recordId,pool,name:'stored',unit:'u',value,holders:[{playerId,value,matchId,gameId:'secret'}],...more}];
async function read(rows,open=false,league=[]){
  memoryFirestore([['leagueState/singleton',{activeSeasonId:'s',...(open?{personalityRevelation:opening}:{})}],
    ['players/a',{steamName:'Ann',membershipStatus:'ACTIVE'}],['players/b',{steamName:'Bo',membershipStatus:'ACTIVE'}],
    ...rows.map(([code,data])=>['seasons/s/replayRecords/'+code,data]),...league.map(([code,data])=>['leagueRecords/'+code,data])]);
  return readFeaturedRecords('s');
}

test('all records stand in the order of the catalogue, held or not',async()=>{
  const {season,league}=await read([row('AR2_REC_FARMS','LAND',40,'a','m')]);
  assert.deepEqual(season.map(record=>record.code),[...COMPETITIVE_RECORDS,...FEATURED_READINGS].map(record=>record.id));
  assert.deepEqual(season.find(record=>record.code==='AR2_REC_FARMS'),{code:'AR2_REC_FARMS',name:'Most Farms Placed',tab:'Economy',unit:'u',value:40,holders:[{playerId:'a',name:'Ann',matchId:'m'}]});
  assert.ok(season.some(record=>record.tab==='Competition'));
  for(const record of league)assert.deepEqual([record.value,record.holders,record.condition],[null,[],undefined]);
  assert.deepEqual(season.filter(record=>record.pending).map(record=>record.code),['AR2_REC_SCOUT_CONTACT'],'the only method no recording has confirmed');
});

test('other pools follow their record, only while held and with their condition',async()=>{
  const {season,league}=await read([row('AR2_REC_FARMS','WATER',50,'b','w'),row('AR2_REC_VILLAGERS_20','LAND_EXTRA_VILLAGERS',60,'a','x'),
    row('AR2_REC_SCOUT_CONTACT','LAND_MAP_220',240,'a','l'),row('AR2_REC_SCOUT_CONTACT','LAND_MAP_120',180,'b','k'),row('AR2_REC_SCOUT_CONTACT','WATER_MAP_120',200,'b','n')]);
  const at=id=>season.filter(record=>record.code.split('__')[0]===id).map(record=>[record.name,record.condition,record.value]);
  assert.deepEqual(at('AR2_REC_FARMS'),[['Most Farms Placed',undefined,null],['Most Farms Placed','water maps',50]]);
  assert.deepEqual(at('AR2_REC_VILLAGERS_20').map(record=>record[1]),[undefined,'extra starting Villagers']);
  assert.deepEqual(at('AR2_REC_SCOUT_CONTACT'),[['Earliest Scout Contact','120-tile map',180],['Earliest Scout Contact','220-tile map',240],['Earliest Scout Contact','water maps, 120-tile map',200]],
    'a record that is kept for map sizes only has no ordinary one');
  assert.equal(league.some(record=>record.condition),false);
});

test('nothing of a War Room contest is told before the Grand Opening, and nothing of a School ever',async()=>{
  const event={value:30,holders:[{playerId:'a',value:30,matchId:'event',gameId:'g'}]};
  const rows=[row('AR2_REC_FARMS','LAND',40,'b','duel',{beforeOpening:event}),row('AR2_REC_CASTLES','LAND',9,'b','duel',{beforeOpening:null}),row('AR2_REC_FARMS','WATER',50,'b','duel',{beforeOpening:null})];
  const sealed=await read(rows,false,rows),told=JSON.stringify(sealed);
  assert.doesNotMatch(told,/duel|Bo"|beforeOpening|secret|water/);
  for(const scope of [sealed.season,sealed.league]){
    const at=id=>scope.filter(record=>record.code.startsWith(id)).map(record=>[record.value,record.holders.map(holder=>holder.matchId).join()]);
    assert.deepEqual([at('AR2_REC_FARMS'),at('AR2_REC_CASTLES')],[[[30,'event']],[[null,'']]]);
  }
  const open=await read(rows,true);
  assert.deepEqual(open.season.filter(record=>record.value).map(record=>[record.code,record.value]),[['AR2_REC_FARMS',40],['AR2_REC_FARMS__WATER',50],['AR2_REC_CASTLES',9]]);
  for(const text of [told,JSON.stringify(open)])for(const {id,name} of SCHOOLS)assert.ok(!text.includes(id)&&!text.includes(name));
});

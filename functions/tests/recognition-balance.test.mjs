import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {RECOGNITION,RECOGNITION_VERSIONS,prepareRecognitionBalance,prepareRecognitionVersions} from '../lib/engines/recognitionBalance.js';
import {COMPETITIVE_RECORDS,DISTINCTION_FAMILIES,EPITHETS,FEATURED_READINGS,FEATURED_RECORD_IDS,HIGH_DISTINCTIONS,RETIRED_IDS,
  SCHOOLS,TROPHIES} from '../lib/engines/recognitionCatalogue.js';
import {EVENT_SHOWCASE_METRICS} from '../lib/engines/eventRoundoffCatalogue.js';

const text=readFileSync(new URL('../config/recognition.json',import.meta.url),'utf8');
const file=()=>JSON.parse(text),raw=()=>file().versions[0];
const minutes=(m,s=0)=>(m*60+s)*1000;

test('version 1 is approved, frozen and leaves the open choices undecided',()=>{
  assert.equal(RECOGNITION_VERSIONS.length,1);assert.equal(RECOGNITION.version,'AOF_RECOGNITION_BALANCE_V1');
  assert.deepEqual(RECOGNITION.choices,{ageComparison:null,navalRushFightsCountOnWater:null,concludedEventCards:null});
  assert.deepEqual([RECOGNITION.shared.provenVillagerShare,RECOGNITION.records.fishBoomFishingShips],[null,null]);
  assert.deepEqual([RECOGNITION.highDistinctions.AR2_HIGH_SEAL_OF_PROSPERITY.by,RECOGNITION.highDistinctions.AR2_HIGH_GILDED_DOMINION.by],[minutes(30),minutes(45)]);
  assert.ok(Object.isFrozen(RECOGNITION)&&Object.isFrozen(RECOGNITION.distinctions.AR2_ACH_BOOM.villagers));
  assert.deepEqual(RECOGNITION.distinctions.AR2_ACH_SCOUT_ENEMY.by,[minutes(5,30),minutes(4,30),minutes(3,30),minutes(2,30)]);
  // The Plough is easier than Elite Boom (14a §4.3).
  const boom=RECOGNITION.distinctions.AR2_ACH_BOOM,plough=RECOGNITION.schools.AR2_SCHOOL_PLOUGH;
  assert.ok(plough.villagers<boom.villagers[3]&&plough.castleBy>boom.castleBy[3]&&plough.farms<=boom.farms[3]);
});

test('either answer fits each open choice, and nothing else does',()=>{
  for(const [key,answers] of [['ageComparison',['NORMAL_RESEARCH_TIME','OWN_RESEARCH_TIME']],['navalRushFightsCountOnWater',[true,false]],
    ['concludedEventCards',['KEEP','JUDGE_AGAIN']]]){
    for(const answer of answers){const input=raw();input.choices[key]=answer;assert.equal(prepareRecognitionBalance(input).choices[key],answer);}
    const input=raw();input.choices[key]='MAYBE';assert.throws(()=>prepareRecognitionBalance(input),/must be/);
  }
});

test('missing, unsupported and impossible values fail validation',()=>{
  const boom=input=>input.distinctions.AR2_ACH_BOOM;
  for(const [update,expected] of [
    [input=>{delete input.distinctions.AR2_ACH_BOOM;},/missing/],[input=>{input.active=true;},/unsupported/],
    [input=>{input.version='';},/version/],[input=>{input.from='2027-02-30';},/date/],
    [input=>{boom(input).villagers=[60,80,70,115];},/larger/],[input=>{boom(input).castleBy[1]='21:00';},/smaller/],
    [input=>{boom(input).villagers.pop();},/4 values/],[input=>{boom(input).villagers[0]=null;},/every rank/],
    [input=>{boom(input).villagers[0]=59.5;},/whole number/],[input=>{boom(input).townCentersBy='22:60';},/time/],
    [input=>{boom(input).townCentersBy=1320;},/time/],[input=>{boom(input).townCentersBy='0:00';},/later than/],
    [input=>{boom(input).discipline=['GOOD','BASIC','STRONG','STRONG'];},/never drop/],
    [input=>{input.distinctions.AR2_ACH_RELIC_TOUCH.shareOfMap[3]=1.2;},/at most 1/],
    [input=>{input.commendations.bars.raidsOut=[5,5,9];},/different/],[input=>{input.commendations.timeBars.castle.reverse();},/smaller/],
    [input=>{input.shared.discipline.GOOD=.99;},/increase/],
  ]){const input=raw();update(input);assert.throws(()=>prepareRecognitionBalance(input),expected);}
});

test('an approved version stays, unchanged and in order',()=>{
  const first=prepareRecognitionBalance(raw()),later={...raw(),version:'AOF_RECOGNITION_BALANCE_V2',from:'2027-03-01'};
  const approved={AOF_RECOGNITION_BALANCE_V1:first.fingerprint,AOF_RECOGNITION_BALANCE_V2:prepareRecognitionBalance(later).fingerprint};
  assert.deepEqual(prepareRecognitionVersions({versions:[raw(),later]},approved).map(row=>row.version),Object.keys(approved));
  assert.throws(()=>prepareRecognitionVersions({versions:[later,raw()]},approved),/follow each other/);
  assert.throws(()=>prepareRecognitionVersions({versions:[raw()]},approved),/V2 must stay/);
  assert.throws(()=>prepareRecognitionVersions({versions:[raw(),raw()]}),/unique/);
  assert.throws(()=>prepareRecognitionVersions({versions:[raw(),later]}),/V2 is not approved/);
  const changed=file();changed.versions[0].distinctions.AR2_ACH_BOOM.villagers[0]=59;
  assert.throws(()=>prepareRecognitionVersions(changed),/differs from the approved/);
  assert.throws(()=>prepareRecognitionVersions({...file(),$comment:1}),/text/);
});

test('every identity of the retired registry lives on, unchanged',()=>{
  const families=`DRUSH ARCHER_RUSH SCOUT_RUSH FAST_CASTLE FISH_BOOM WATER_OPENING TOWER_RUSH PERFECT_DARK_AGE PERSIAN_DOUCHE MONK_SIEGE
    RELIC_TOUCH GOLD_CONTROL FARMS_AT_20 RESOURCES_AT_20 WALLS CASTLE_COUNT TC_COUNT TC_IDLE_20 MILITARY_INVESTMENT_20 ECO_ZONES_30 RAIDS
    FORWARD_CASTLE SCOUT_ENEMY DEFENSIVE_ASSISTS BATTLE_PARTICIPATION_SHARE TRIBUTE_TO_ALLIES SETUP_TRADE_TEAM FISH_TRAPPER
    UNDER_20_WIN_TEAM SPIES TURN_ON_ALLY WIN_DIPLO NEUTRAL_DIPLO HOUSE_KING SETUP_TRADE_DIPLO ALLY_N_TIMES EXTORTION`.split(/\s+/);
  const ids=rows=>rows.map(row=>row.id).sort();
  assert.equal(families.length,37);
  assert.deepEqual(ids(DISTINCTION_FAMILIES),[...families,'BOOM'].map(name=>'AR2_ACH_'+name).sort());
  assert.deepEqual(ids(DISTINCTION_FAMILIES.flatMap(row=>row.variant??[])),['DRUSH__DRUSH_FLUSH','FAST_CASTLE__FAST_CASTLE_BOOM',
    'PERFECT_DARK_AGE__PERFECT_DARK_AGE_TO_FEUDAL','SETUP_TRADE_TEAM__THRIVING_TRADE','TURN_ON_ALLY__KING_SLAYER_TREACHERY',
    'WATER_OPENING__NAVAL_RUSH','WIN_DIPLO__LAST_MAN_STANDING'].map(name=>'AR2_ACH_'+name));
  assert.deepEqual(ids(COMPETITIVE_RECORDS),`APM ARCHER_RUSH ASSISTS BATTLES CASTLE CASTLES COMMITTED_20 COMMITTED_GAME DRUSH_FLUSH ECO_ZONES
    FARMS FASTEST_WIN FC_BOOM FEUDAL FISH_BOOM FORWARD GOLD IMPERIAL MAP_EXPLORED_20 RAIDS RELICS SCOUT_CONTACT SCOUT_RUSH VILLAGERS_20
    WALLS_20 WIN_STREAK`.split(/\s+/).map(name=>'AR2_REC_'+name));
  assert.deepEqual(ids(FEATURED_READINGS),['AR2_REC_BATTLE_ECO','AR2_REC_RAID_RESPONSE']);
  assert.deepEqual(ids(EPITHETS),['AR2_EPITHET_THREE_SCHOOLS','AR2_EPITHET_UNBROKEN']);
  assert.equal(RETIRED_IDS.AR2_EPITHET_MASTER_OF_THREE_SCHOOLS,'AR2_EPITHET_THREE_SCHOOLS');
  assert.deepEqual(Object.keys(RETIRED_IDS).filter(id=>id.includes('#')).sort(),['AR2_ACH_ARCHER_RUSH#ELITE','AR2_ACH_DRUSH#ELITE_DISCIPLINED',
    'AR2_ACH_FAST_CASTLE__FAST_CASTLE_BOOM#ELITE','AR2_ACH_SCOUT_RUSH#ELITE']);
  // Fast Castle Boom keeps its ID and is never handed to Boom.
  assert.equal(DISTINCTION_FAMILIES.find(row=>row.id==='AR2_ACH_FAST_CASTLE').variant.reserved,true);
  const all=[DISTINCTION_FAMILIES,DISTINCTION_FAMILIES.flatMap(row=>row.variant??[]),SCHOOLS,COMPETITIVE_RECORDS,FEATURED_READINGS,
    HIGH_DISTINCTIONS,TROPHIES,EPITHETS].flat().map(row=>row.id).concat(Object.keys(RETIRED_IDS));
  assert.equal(new Set(all).size,all.length);
});

test('the numbers and the identities describe the same honours',()=>{
  assert.deepEqual(Object.keys(RECOGNITION.distinctions).sort(),
    DISTINCTION_FAMILIES.map(row=>row.id).filter(id=>id!=='AR2_ACH_HOUSE_KING').sort());
  assert.deepEqual(Object.keys(RECOGNITION.schools),SCHOOLS.map(row=>row.id));
  assert.deepEqual(Object.keys(RECOGNITION.highDistinctions),HIGH_DISTINCTIONS.map(row=>row.id));
  assert.deepEqual(Object.keys(RECOGNITION.trophies),TROPHIES.map(row=>row.id));
  const records=[...COMPETITIVE_RECORDS,...FEATURED_READINGS];
  assert.ok(Object.keys(RECOGNITION.records.minimumGame).every(id=>records.some(row=>row.id===id)));
  assert.deepEqual(Object.values(Object.groupBy(FEATURED_RECORD_IDS,id=>records.find(row=>row.id===id).tab)).map(rows=>rows.length),[3,3,3,3,3]);
  const {bars,timeBars}=RECOGNITION.commendations;
  assert.deepEqual(Object.keys({...bars,...timeBars}).sort(),EVENT_SHOWCASE_METRICS.map(rule=>rule.id).sort());
});

test('no other server file names a hidden School',()=>{
  const src=fileURLToPath(new URL('../src/',import.meta.url));
  const named=readdirSync(src,{recursive:true}).filter(name=>/\.(ts|js)$/.test(name)&&
    /three.?schools|AR2_SCHOOL|\bthe club\b|sword and bow|the plough/i.test(readFileSync(src+name,'utf8')));
  assert.deepEqual(named.sort(),['engines/recognitionBalance.ts','engines/recognitionCatalogue.ts','engines/schools.ts']);
});

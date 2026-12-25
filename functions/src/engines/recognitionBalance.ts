import {readFileSync} from 'node:fs';
import {record} from './eventEconomyBalance.js';
import {bindingDigest} from './nativeRecordingIntegration.js';

/** The numbers of config/recognition.json. What proves a deed stays in code (14a, 14b).
 * Server only: it holds the rules of the hidden Schools, so the website must never import this file. */

// Each reader checks one value and returns it. The shape below is the whole contract of a version.
type Reader<T>=(value:unknown,label:string)=>T;
type Shape={readonly [key:string]:Reader<unknown>|Shape};
type Read<S>=S extends Reader<infer T>?T:{readonly [K in keyof S]:Read<S[K]>};

const refuse=(label:string,what:string):never=>{throw new Error('Recognition '+label+' must be '+what+'.');};
const count:Reader<number>=(value,label)=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=1?value:refuse(label,'a whole number of at least 1');
const amount:Reader<number>=(value,label)=>
  typeof value==='number'&&Number.isFinite(value)&&value>0?value:refuse(label,'a positive number');
const share:Reader<number>=(value,label)=>amount(value,label)<=1?value as number:refuse(label,'a share of at most 1');
/** In-game "minutes:seconds", read as milliseconds. */
const time:Reader<number>=(value,label)=>{
  const [,minutes,seconds]=typeof value==='string'&&/^(\d{1,3}):([0-5]\d)$/.exec(value)||refuse(label,'a time such as "12:30"');
  return (Number(minutes)*60+Number(seconds))*1000||refuse(label,'later than 0:00');
};
const oneOf=<T extends string>(...allowed:T[]):Reader<T>=>(value,label)=>
  allowed.includes(value as T)?value as T:refuse(label,'one of '+allowed.join(', '));
/** Null until the owner decides. Whatever reads it stays Pending and never guesses. */
const decision=<T>(read:Reader<T>):Reader<T|null>=>(value,label)=>value===null?null:read(value,label);
const yesOrNo:Reader<boolean>=(value,label)=>typeof value==='boolean'?value:refuse(label,'true or false');

type Four<T>=readonly [T,T,T,T];
type Three=readonly [number,number,number];
const ordered=(values:readonly unknown[],size:number,read:Reader<number>,direction:1|-1,label:string)=>{
  const known=values.filter(value=>value!==null).map(value=>read(value,label));
  if(values.length!==size||known.some((value,i)=>i>0&&(value-known[i-1])*direction<0))
    refuse(label,`${size} values that get ${direction>0?'larger':'smaller'} or stay equal with each rank`);
  return values.map(value=>value===null?null:read(value,label));
};
const list=(value:unknown,label:string)=>Array.isArray(value)?value as unknown[]:refuse(label,'a list');
/** Initiate, Practiced, Expert, Elite: never easier at a higher rank. */
const ranks=(read:Reader<number>,direction:1|-1):Reader<Four<number>>=>(value,label)=>{
  const values=list(value,label);
  if(values.includes(null))refuse(label,'set for every rank');
  return ordered(values,4,read,direction,label) as unknown as Four<number>;
};
/** Null where the rank does not ask for it. */
const someRanks=(read:Reader<number>,direction:1|-1):Reader<Four<number|null>>=>(value,label)=>
  ordered(list(value,label),4,read,direction,label) as unknown as Four<number|null>;
const more=ranks(count,1),sooner=ranks(time,-1),longer=ranks(time,1),laterMore=someRanks(count,1),laterSooner=someRanks(time,-1);
/** Notable, Exceptional, Extraordinary. */
const bar=(read:Reader<number>,direction:1|-1):Reader<Three>=>(value,label)=>{
  const values=list(value,label);
  if(values.includes(null)||new Set(values).size!==values.length)refuse(label,'three different values');
  return ordered(values,3,read,direction,label) as unknown as Three;
};
const rises=bar(amount,1),falls=bar(time,-1);

const LEVELS=['BASIC','GOOD','STRONG','EXCEPTIONAL'] as const;
export type DisciplineLevel=typeof LEVELS[number];
const level=oneOf(...LEVELS);
const levels:Reader<Four<DisciplineLevel>>=(value,label)=>{
  const values=list(value,label).map(item=>level(item,label));
  if(values.length!==4||values.some((item,i)=>i>0&&LEVELS.indexOf(item)<LEVELS.indexOf(values[i-1])))
    refuse(label,'four levels that never drop with the rank');
  return values as unknown as Four<DisciplineLevel>;
};
const trade={tradeUnits:more,lasting:longer,tiles:count};

const shape={
  choices:{ageComparison:decision(oneOf('NORMAL_RESEARCH_TIME','OWN_RESEARCH_TIME')),
    navalRushFightsCountOnWater:decision(yesOrNo),concludedEventCards:decision(oneOf('KEEP','JUDGE_AGAIN'))},
  shared:{discipline:{BASIC:share,GOOD:share,STRONG:share,EXCEPTIONAL:share},provenVillagerShare:decision(share),
    militaryActivity:{attackOrders:count,lasting:time},ecoFeudalByAfterFeudal:time,ecoCastleByAfterCastle:time,ecoExtraBy:time,
    effectiveAllianceLasts:time,
    significantAssist:{attackLasts:time,attackingObjects:count,helpingObjects:count,helpingShareOfDefence:share,helpLasts:time}},
  // Every family but House an Allied King, whose ranks ask for no number.
  distinctions:{
    AR2_ACH_DRUSH:{militia:more,militiaBy:sooner,feudalBy:laterSooner,discipline:levels,
      practicedFollowUp:{menAtArmsByAfterFeudal:time,rangeByAfterFeudal:time,archers:count,archersByAfterFeudal:time},
      drushFlush:{feudalBy:time,activityByAfterFeudal:time,landMilitary:count,landMilitaryByAfterFeudal:time,archers:count,
        militiaLine:count,menAtArmsByAfterFeudal:time},
      drushFastCastle:{castleBy:time,productionByAfterCastle:time,unitsByAfterCastle:time,activityByAfterCastle:time}},
    AR2_ACH_SCOUT_RUSH:{feudalBy:sooner,stableByAfterFeudal:sooner,scouts:more,scoutsByAfterFeudal:sooner,discipline:levels,deerPushes:laterMore,
      archerContinuation:{rangeByAfterFeudal:time,archers:count,archersByAfterFeudal:time,fletchingByAfterFeudal:time,activityByAfterFeudal:time},
      castleContinuation:{castleBy:time,cavalry:count,cavalryByAfterCastle:time,upgradeByAfterCastle:time,activityByAfterCastle:time}},
    AR2_ACH_ARCHER_RUSH:{feudalBy:sooner,rangeByAfterFeudal:sooner,archers:more,archersByAfterFeudal:time,fletchingByAfterFeudal:laterSooner,
      castleBy:laterSooner,crossbowAndBodkinByAfterCastle:laterSooner,laterRanged:laterMore,laterRangedByAfterCastle:time,
      activityByAfterCastle:laterSooner,discipline:levels,crossbowMangonel:{mangonels:count,byAfterCastle:time}},
    // The Elite deadline is later than the Expert one because it asks for more units.
    AR2_ACH_TOWER_RUSH:{feudalBy:sooner,firstTowerByAfterFeudal:sooner,towers:more,towersByAfterFeudal:time,militiaLine:laterMore,
      militiaLineByAfterFeudal:someRanks(time,1),menAtArmsByAfterFeudal:time,discipline:levels,expertActivityByAfterFeudal:time,
      elite:{castleBy:time,landMilitary:count,landMilitaryByAfterCastle:time,activityByAfterCastle:time}},
    AR2_ACH_FAST_CASTLE:{castleBy:sooner,firstMilitaryByAfterCastle:sooner,buildingsByAfterCastle:time,unitsByAfterCastle:time,
      technologyByAfterCastle:sooner,eliteSecondTechnologyByAfterCastle:time,activityByAfterCastle:laterSooner,discipline:levels,
      routes:{knights:more,uniqueUnits:more,crossbows:more,eliteMangonels:count,monks:more,siege:more}},
    AR2_ACH_BOOM:{castleBy:sooner,townCenters:more,townCentersBy:time,villagers:more,farms:more,checkpoint:sooner,
      initiateTechnologyByAfterCastle:time,eliteImperialBy:time,discipline:levels},
    AR2_ACH_WATER_OPENING:{dockBy:sooner,feudalBy:sooner,docks:more,warships:more,docksAndWarshipsByAfterFeudal:time,
      warGalleyByAfterCastle:laterSooner,castleBy:laterSooner,discipline:levels,
      elite:{activityByAfterCastle:time,landingBy:time,followUpBy:time,followUpMilitary:count}},
    // Later checkpoints ask for more Fishing Ships.
    AR2_ACH_FISH_BOOM:{dockBy:sooner,fishingShips:more,fishingShipsBy:longer,discipline:levels,
      practiced:{landMilitary:count,landMilitaryBy:time,castleBy:time},
      secondWater:{dockBy:time,fishingShipsEach:count,fishingShipsBy:time},
      elite:{forwardDockBy:time,warships:count,warshipsBy:time,landMilitary:count,landMilitaryBy:time,harassmentBy:time}},
    AR2_ACH_PERFECT_DARK_AGE:{feudalBy:sooner,disciplineShare:ranks(share,1),toFeudal:{disciplineShare:share,continuesAfterFeudal:time}},
    AR2_ACH_PERSIAN_DOUCHE:{tilesFromEnemyTownCenter:count,deletedAndPlacedBy:time,expertStillTrainingAt:time},
    AR2_ACH_MONK_SIEGE:{castleBy:sooner,unitsByAfterCastle:sooner,monks:count,siege:count,activityByAfterCastle:laterSooner},
    AR2_ACH_FARMS_AT_20:{farms:more},
    AR2_ACH_RESOURCES_AT_20:{resources:more},
    AR2_ACH_TC_COUNT:{townCenters:more,by:time},
    AR2_ACH_FISH_TRAPPER:{fishTraps:more},
    AR2_ACH_TRIBUTE_TO_ALLIES:{tribute:more,perBattle:count},
    AR2_ACH_SETUP_TRADE_TEAM:trade,
    AR2_ACH_SETUP_TRADE_DIPLO:trade,
    AR2_ACH_RELIC_TOUCH:{shareOfMap:ranks(share,1),relics:more},
    AR2_ACH_GOLD_CONTROL:{equalShare:ranks(amount,1),minimumGame:time},
    AR2_ACH_WALLS:{tiles:more,by:time},
    AR2_ACH_ECO_ZONES_30:{zones:more},
    AR2_ACH_SCOUT_ENEMY:{by:sooner,perLargerMapClass:time},
    AR2_ACH_CASTLE_COUNT:{castles:more,within:time,gameLastsAfterPlacement:time},
    AR2_ACH_MILITARY_INVESTMENT_20:{resources:more},
    AR2_ACH_RAIDS:{battles:more,raidsPerBattle:count},
    AR2_ACH_FORWARD_CASTLE:{by:sooner,enemyProgressPercent:count},
    AR2_ACH_DEFENSIVE_ASSISTS:{battles:more},
    AR2_ACH_BATTLE_PARTICIPATION_SHARE:{share:ranks(share,1),episodes:more},
    AR2_ACH_SPIES:{by:sooner},
    AR2_ACH_UNDER_20_WIN_TEAM:{within:sooner},
    AR2_ACH_WIN_DIPLO:{players:more,expertWinningShare:share},
    AR2_ACH_TURN_ON_ALLY:{activityWithinAfterBreak:time},
    AR2_ACH_NEUTRAL_DIPLO:{players:more,initiateLasting:time},
    AR2_ACH_ALLY_N_TIMES:{counterparts:more},
    AR2_ACH_EXTORTION:{tribute:more,perBattle:count,withinAfterActivity:time},
    AR2_ACH_TC_IDLE_20:{idle:sooner},
  },
  schools:{
    AR2_SCHOOL_CLUB:{militia:count,militiaBy:time,feudalBy:time,discipline:level,activityByAfterFeudal:time},
    AR2_SCHOOL_SWORD_AND_BOW:{feudalPhaseBy:time,militiaLine:count,scouts:count,archers:count,castleBy:time,castleTechnologyByAfterCastle:time,
      laterUnits:count,laterUnitsByAfterCastle:time,activityByAfterCastle:time,discipline:level},
    AR2_SCHOOL_PLOUGH:{castleBy:time,townCenters:count,townCentersBy:time,villagers:count,villagersBy:time,farms:count,farmsBy:time,
      technologiesByAfterCastle:time,discipline:level},
  },
  records:{minimumGame:{AR2_REC_FARMS:time,AR2_REC_COMMITTED_GAME:time,AR2_REC_RAIDS:time,AR2_REC_ASSISTS:time,AR2_REC_BATTLES:time,
    AR2_REC_GOLD:time,AR2_REC_APM:time},drushAndRushUnits:count,fastCastleBoomTownCenters:count,fishBoomFishingShips:decision(count)},
  commendations:{rateMinutes:count,rateMinimumGame:time,placementsWithin:time,apmMinimumPlay:time,responses:count,perCategory:count,
    bars:{goldControl:rises,raidsOut:rises,battlesFought:rises,assistsOut:rises,cooperation:rises,tributeSent:rises,army20:rises,
      villagers20:rises,farmsPlaced:rises,villagerRequests:rises,townCenters:rises,unitRequests:rises,castles:rises,forward:rises,
      expansions:rises,apm:rises},
    timeBars:{castle:falls,imperial:falls,response:falls},villagerRequestsDiscipline:level},
  highDistinctions:{
    AR2_HIGH_LAST_STANDARD:{victories:more},
    AR2_HIGH_SEAL_OF_PROSPERITY:{by:time,villagers:count,additionalTownCenters:count,housing:count,remoteZones:count},
    AR2_HIGH_GILDED_DOMINION:{by:time,equalShare:amount,remoteGoldZones:count,tradeCarts:count,markets:count,gold:count},
  },
  trophies:{
    AR2_TROPHY_SWIFT_ASCENT:{castleBy:time,maturityDays:count,maturityBattles:count,maturityRetainers:count},
    AR2_TROPHY_WONDER:{completedHalfPoints:count,personalVictoryHalfPoints:count,alliedVictoryHalfPoints:count,raceVictoryHalfPoints:count},
  },
  epithets:{AR2_EPITHET_UNBROKEN:{victories:count}},
};

/** One version. Times are milliseconds; lists run from Initiate to Elite, or from Notable to Extraordinary. */
export type RecognitionBalance=Read<typeof shape>&{readonly version:string;readonly from:string|null;readonly fingerprint:string};

function readShape(value:unknown,expected:Shape,label:string):Record<string,unknown>{
  const row=record(value,Object.keys(expected),'Recognition '+label);
  return Object.freeze(Object.fromEntries(Object.entries(expected).map(([key,part])=>{
    const name=label+'.'+key,read=typeof part==='function'?part(row[key],name):readShape(row[key],part,name);
    return [key,Array.isArray(read)?Object.freeze(read):read];
  })));
}

/** The only approval check: the versions the owner approved and the exact numbers approved. Awards name the
 * version that granted them, so an entry never changes once a release has carried it. */
const approved:Readonly<Record<string,string>>=Object.freeze({
  // Owner, 20 and 22 December 2026 (14a, 14b). Open choices hold null.
  AOF_RECOGNITION_BALANCE_V1:'33d74ef628d7225fb76b8fe880e111925c8f3f4fc7b1d4597c5e4e086e386be9',
});

export function prepareRecognitionBalance(input:unknown):RecognitionBalance{
  const raw=record(input,['version','from',...Object.keys(shape)],'Recognition version');
  if(typeof raw.version!=='string'||!/^[A-Z0-9_]{1,80}$/.test(raw.version))throw new Error('Recognition requires a version.');
  if(raw.from!==null&&(typeof raw.from!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw.from)||
    new Date(raw.from+'T00:00:00Z').toJSON()?.slice(0,10)!==raw.from))throw new Error('Recognition start must be a date such as "2027-03-01".');
  const {version,from,...numbers}=raw,read=readShape(numbers,shape,'numbers') as Read<typeof shape>;
  const {BASIC,GOOD,STRONG,EXCEPTIONAL}=read.shared.discipline;
  if(!(BASIC<GOOD&&GOOD<STRONG&&STRONG<EXCEPTIONAL))throw new Error('Recognition discipline levels must increase.');
  return Object.freeze({...read,version,from:from as string|null,fingerprint:bindingDigest(raw)});
}

/** Every version stays, in order. A Game is judged by the version in force when it was played and by each later one,
 * so a lower bar reaches back and a higher one takes nothing away (14b §1). */
export function prepareRecognitionVersions(input:unknown,fingerprints=approved):readonly RecognitionBalance[]{
  const raw=record(input,['versions'],'Recognition file',['$comment']);
  if(raw.$comment!==undefined&&typeof raw.$comment!=='string')throw new Error('Recognition comment must be text.');
  const versions=list(raw.versions,'versions').map(prepareRecognitionBalance);
  for(const {version,fingerprint} of versions){
    if(!Object.hasOwn(fingerprints,version))throw new Error('Recognition version '+version+' is not approved.');
    if(fingerprints[version]!==fingerprint)
      throw new Error('Recognition '+version+' differs from the approved numbers; its fingerprint is '+fingerprint+'.');
  }
  const names=versions.map(row=>row.version),missing=Object.keys(fingerprints).filter(version=>!names.includes(version));
  if(missing.length)throw new Error('Recognition '+missing.join(', ')+' must stay in the file.');
  if(new Set(names).size!==names.length)throw new Error('Recognition versions must be unique.');
  if(versions.some((row,i)=>i===0?row.from!==null:row.from===null||row.from<=(versions[i-1].from??'')))
    throw new Error('Recognition versions must follow each other: the first has no start date and each later one starts later.');
  return Object.freeze(versions);
}

export const loadRecognitionVersions=()=>
  prepareRecognitionVersions(JSON.parse(readFileSync(new URL('../../config/recognition.json',import.meta.url),'utf8')));
/** Read once when the Functions load, so a bad file stops the build or the deployment and never an award. */
export const RECOGNITION_VERSIONS=loadRecognitionVersions();
/** The newest version. */
export const RECOGNITION=RECOGNITION_VERSIONS.at(-1)!;

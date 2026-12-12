import {bindingDigest} from '../nativeRecordingIntegration.js';

export const LIVING_AXES={
  PROSPEROUS_MILITARIST:['Prosperous','Militarist'],
  CAUTIOUS_DARING:['Cautious','Daring'],
  TRADITIONALIST_INNOVATOR:['Traditionalist','Innovator'],
  SETTLER_EXPANSIONIST:['Settler','Expansionist'],
} as const;
export type LivingAxis=keyof typeof LIVING_AXES;
export const IDENTITY_NAMES={
  CAVALRY:['Knight','Cavalier','Paladin'], MOUNTED_ARCHERS:['Horse Archer','Steppe Rider','Mangudai'],
  ELEPHANTS:['Battle Elephant','War Elephant','Sovereign Elephant'],
  CAMELS:['Camel Rider','Mamluk','Imperial Camel'], INFANTRY:['Footman','Man-at-Arms','Vanguard'],
  ARCHERS:['Bowman','Yeoman','Arbalestier'], LEVIED:['Conscript','Levy','Warden'],
  UNIQUE:['Specialist','Chosen','Paragon'], MONKS:['Friar','Monk','Bishop'],
  SIEGE:['Sapper','Engineer','Artillerist'], ECONOMY:['Settler','Guildsman','Tycoon'],
} as const;
export type Tradition=keyof typeof IDENTITY_NAMES;
export type MilitaryTradition=Exclude<Tradition,'ECONOMY'>;
type MilitaryRule=readonly [meaningful:number,substantial:number,minimumShare:number,strongFocus:number];
const military:Record<MilitaryTradition,MilitaryRule>={
  CAVALRY:[10,20,.15,.50], MOUNTED_ARCHERS:[10,20,.15,.50], ELEPHANTS:[4,8,.15,.50],
  CAMELS:[10,20,.15,.50], INFANTRY:[15,30,.15,.50], ARCHERS:[15,30,.15,.50],
  LEVIED:[30,60,.35,.65], UNIQUE:[5,10,.20,.50], MONKS:[3,6,.10,.40], SIEGE:[4,8,.10,.40],
};
const defaults={
  version:'AOF_LIVING_HISTORY_BALANCE_V1' as const,
  revision:1, careerWeight:.75, recentPersonalityBattles:3, minimumProfileGames:3,
  minimumProfileBattles:3, minimumComparableBattles:2, minimumStrategicPlacements:4,
  minimumEconomicPlacements:6, earlyCommitmentWeight:.7, earlyShareBounds:[.1,.5],
  wholeShareBounds:[.1,.6], diversityWeight:.6, minimumMilitaryRequests:30,
  minimumIntervalRequests:10, transitionMultiplier:2, variabilityIqr:40,
  strongFocusQuantityFraction:.75, tierMarks:[3,10,25], affinityBattles:8,
  minimumAffinityOpportunities:3, favouredMinimumUse:2, military,
  // Rows are maps, not tuples: the approval record holds this configuration and
  // Firestore rejects an array directly inside an array.
  economy:[
    {villagers:45,additionalTownCentres:2,eligiblePlacements:4,maximumMilitaryShare:1.25,mark:1},
    {villagers:50,additionalTownCentres:0,eligiblePlacements:6,maximumMilitaryShare:.5,mark:1},
    {villagers:35,additionalTownCentres:1,eligiblePlacements:4,maximumMilitaryShare:1.25,mark:.5},
  ],
  meaningfulEconomyPlacementAlternative:6,
};
export type LivingHistoryConfig=typeof defaults;
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const within=(value:unknown,min:number,max:number):value is number=>
  typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const integer=(value:unknown,min=1,max=1000)=>within(value,min,max)&&Number.isSafeInteger(value);
const keysMatch=(value:unknown,expected:object)=>object(value)&&
  Object.keys(value).length===Object.keys(expected).length&&Object.keys(expected).every(key=>Object.hasOwn(value,key));
const increasing=(values:unknown,length:number,min:number,max:number)=>Array.isArray(values)&&
  values.length===length&&values.every((value,index)=>within(value,min,max)&&(!index||values[index-1]<value));
function freeze<T>(value:T):T{
  if(value&&typeof value==='object'){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

/** Design values are versioned separately from authorization and proof. */
export function validateLivingHistoryConfig(value:unknown):LivingHistoryConfig{
  const invalid=()=>{throw Error('LIVING_HISTORY_BALANCE_INVALID');};
  if(!keysMatch(value,defaults))return invalid();
  const c=value as LivingHistoryConfig;
  const positive=['recentPersonalityBattles','minimumProfileGames','minimumProfileBattles',
    'minimumComparableBattles','minimumStrategicPlacements','minimumEconomicPlacements',
    'minimumMilitaryRequests','minimumIntervalRequests','affinityBattles','minimumAffinityOpportunities',
    'favouredMinimumUse','meaningfulEconomyPlacementAlternative'] as const;
  if(c.version!==defaults.version||!integer(c.revision,1,Number.MAX_SAFE_INTEGER)||
    !positive.every(key=>integer(c[key]))||c.minimumProfileGames<3||c.minimumProfileBattles<3||
    c.minimumComparableBattles<2||c.minimumProfileBattles<c.minimumComparableBattles||
    c.minimumAffinityOpportunities>c.affinityBattles||c.favouredMinimumUse>c.affinityBattles||
    ![c.careerWeight,c.earlyCommitmentWeight,c.diversityWeight].every(x=>within(x,0,1))||
    !within(c.strongFocusQuantityFraction,.01,1)||!within(c.transitionMultiplier,.01,10)||
    !within(c.variabilityIqr,0,100)||!increasing(c.earlyShareBounds,2,0,1)||
    !increasing(c.wholeShareBounds,2,0,1)||!increasing(c.tierMarks,3,1,1000)||
    !keysMatch(c.military,military)||!Object.values(c.military).every(rule=>Array.isArray(rule)&&
      rule.length===4&&integer(rule[0])&&integer(rule[1])&&rule[0]<=rule[1]&&
      within(rule[2],.01,1)&&within(rule[3],rule[2],1))||
    !Array.isArray(c.economy)||c.economy.length!==3||!c.economy.every((rule,i)=>keysMatch(rule,defaults.economy[0])&&
      integer(rule.villagers)&&integer(rule.additionalTownCentres,0)&&integer(rule.eligiblePlacements)&&
      within(rule.maximumMilitaryShare,0,10)&&rule.mark===(i===2?.5:1)))return invalid();
  return freeze(structuredClone(c));
}
export const LIVING_HISTORY_BALANCE=validateLivingHistoryConfig(defaults);
export const LIVING_HISTORY_BALANCE_DIGEST=bindingDigest(LIVING_HISTORY_BALANCE);

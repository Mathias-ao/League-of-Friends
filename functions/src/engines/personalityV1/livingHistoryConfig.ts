import {readFileSync} from 'node:fs';
import {record} from '../eventEconomyBalance.js';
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
interface EconomyRule {villagers:number;additionalTownCentres:number;eligiblePlacements:number;maximumMilitaryShare:number;mark:number}
/** Exactly what the owner's approval record holds. */
export interface LivingHistoryConfig {
  version:'AOF_LIVING_HISTORY_BALANCE_V1';
  revision:number;careerWeight:number;recentPersonalityBattles:number;minimumProfileGames:number;
  minimumProfileBattles:number;minimumComparableBattles:number;minimumStrategicPlacements:number;forwardShareMultiplier:number;
  minimumEconomicPlacements:number;earlyCommitmentWeight:number;earlyShareBounds:number[];
  wholeShareBounds:number[];diversityWeight:number;minimumMilitaryRequests:number;
  minimumIntervalRequests:number;transitionMultiplier:number;variabilityIqr:number;
  strongFocusQuantityFraction:number;tierMarks:number[];affinityBattles:number;
  minimumAffinityOpportunities:number;favouredMinimumUse:number;military:Record<MilitaryTradition,MilitaryRule>;
  // Rows are maps, not tuples: Firestore rejects an array directly inside an array.
  economy:EconomyRule[];
  meaningfulEconomyPlacementAlternative:number;
}
const CONFIGURATION_KEYS:readonly (keyof LivingHistoryConfig)[]=['version','revision','careerWeight',
  'recentPersonalityBattles','minimumProfileGames','minimumProfileBattles','minimumComparableBattles',
  'minimumStrategicPlacements','forwardShareMultiplier','minimumEconomicPlacements','earlyCommitmentWeight','earlyShareBounds',
  'wholeShareBounds','diversityWeight','minimumMilitaryRequests','minimumIntervalRequests','transitionMultiplier',
  'variabilityIqr','strongFocusQuantityFraction','tierMarks','affinityBattles','minimumAffinityOpportunities',
  'favouredMinimumUse','military','economy','meaningfulEconomyPlacementAlternative'];
const MILITARY_KEYS=Object.keys(IDENTITY_NAMES).filter(key=>key!=='ECONOMY');
const ECONOMY_KEYS:readonly (keyof EconomyRule)[]=['villagers','additionalTownCentres','eligiblePlacements','maximumMilitaryShare','mark'];
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const within=(value:unknown,min:number,max:number):value is number=>
  typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const integer=(value:unknown,min=1,max=1000)=>within(value,min,max)&&Number.isSafeInteger(value);
const keysMatch=(value:unknown,expected:readonly string[]):value is Record<string,unknown>=>object(value)&&
  Object.keys(value).length===expected.length&&expected.every(key=>Object.hasOwn(value,key));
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
  if(!keysMatch(value,CONFIGURATION_KEYS))return invalid();
  const c=value as unknown as LivingHistoryConfig;
  const positive=['recentPersonalityBattles','minimumProfileGames','minimumProfileBattles',
    'minimumComparableBattles','minimumStrategicPlacements','minimumEconomicPlacements',
    'minimumMilitaryRequests','minimumIntervalRequests','affinityBattles','minimumAffinityOpportunities',
    'favouredMinimumUse','meaningfulEconomyPlacementAlternative'] as const;
  if(c.version!=='AOF_LIVING_HISTORY_BALANCE_V1'||!integer(c.revision,1,Number.MAX_SAFE_INTEGER)||
    !positive.every(key=>integer(c[key]))||c.minimumProfileGames<3||c.minimumProfileBattles<3||
    c.minimumComparableBattles<2||c.minimumProfileBattles<c.minimumComparableBattles||
    c.minimumAffinityOpportunities>c.affinityBattles||c.favouredMinimumUse>c.affinityBattles||
    ![c.careerWeight,c.earlyCommitmentWeight,c.diversityWeight].every(x=>within(x,0,1))||
    !within(c.strongFocusQuantityFraction,.01,1)||!within(c.transitionMultiplier,.01,10)||!within(c.forwardShareMultiplier,1,100)||
    !within(c.variabilityIqr,0,100)||!increasing(c.earlyShareBounds,2,0,1)||
    !increasing(c.wholeShareBounds,2,0,1)||!increasing(c.tierMarks,3,1,1000)||
    !keysMatch(c.military,MILITARY_KEYS)||!Object.values(c.military).every(rule=>Array.isArray(rule)&&
      rule.length===4&&integer(rule[0])&&integer(rule[1])&&rule[0]<=rule[1]&&
      within(rule[2],.01,1)&&within(rule[3],rule[2],1))||
    !Array.isArray(c.economy)||c.economy.length!==3||!c.economy.every((rule,i)=>keysMatch(rule,ECONOMY_KEYS)&&
      integer(rule.villagers)&&integer(rule.additionalTownCentres,0)&&integer(rule.eligiblePlacements)&&
      within(rule.maximumMilitaryShare,0,10)&&rule.mark===(i===2?.5:1)))return invalid();
  return freeze(structuredClone(c));
}

type Bands={maturity:'earlyTendencyFrom'|'emergingFrom'|'establishedFrom'|'matureFrom';
  tendency:'strongLeftBelow'|'leaningLeftBelow'|'mixedUpTo'|'leaningRightUpTo';
  affinity:'occasionalFrom'|'practisedFrom'|'favouredFrom'};
export interface PersonalityBalance {
  readonly version:string;
  readonly fingerprint:string;
  /** The numbers the approval record must hold. Living History reads the record, never this copy. */
  readonly configuration:LivingHistoryConfig;
  /** Not in the approval record: these take effect with a release. */
  readonly bands:{readonly [K in keyof Bands]:Readonly<Record<Bands[K],number>>}&{readonly variableFromBattles:number};
  /** When and how a measured value is shown (08 §10.3, §10.5). Never part of the measurement or of the record. */
  readonly presentation:{readonly minimumComparableBattles:number;readonly declaredPrior:DeclaredPrior;
    /** When the owner's leaf may set declared and measured play side by side. Both must lean clearly. */
    readonly laterPlay:Readonly<{fromBattles:number;leftUpTo:number;rightFrom:number}>};
  readonly minimumObservedMinutes:Readonly<{prosperousMilitarist:number;economy:number}>;
}
export interface DeclaredPrior {readonly inscription:string;
  /** The place on the 0–100 scale of answers A to D. A reversed question lists its answers the other way round. */
  readonly anchors:readonly number[];readonly reversed:readonly string[];readonly axes:Readonly<Record<LivingAxis,readonly string[]>>;
  /** The weight of a full declaration at the first shown value; it falls evenly to nothing at goneFromBattles. */
  readonly largestWeight:number;readonly goneFromBattles:number}
/** The version in use and the fingerprint of exactly its numbers. This check is in addition to the
 * owner's approval record, which alone decides the configuration that players' results use. */
const approved:Readonly<Record<string,string>>=Object.freeze({
  // Owner, 26 December 2026 (08 §10.3, §10.5): three comparable Battles before a value shows, the small declared part, and
  // the private comparison with later play.
  AOF_PERSONALITY_V4:'e9177070522e242a853df3095965896d138b3514451a97e0acc27cec71ac83e6',
});
const bandKeys={maturity:['earlyTendencyFrom','emergingFrom','establishedFrom','matureFrom'],
  tendency:['strongLeftBelow','leaningLeftBelow','mixedUpTo','leaningRightUpTo'],
  affinity:['occasionalFrom','practisedFrom','favouredFrom']} as const;

export function preparePersonalityBalance(input:unknown):PersonalityBalance{
  const raw=record(input,['version','configuration','bands','presentation','minimumObservedMinutes'],'Personality balance',['$comment']);
  if(raw.$comment!==undefined&&typeof raw.$comment!=='string')throw Error('Personality comment must be text.');
  if(typeof raw.version!=='string'||!/^[A-Z0-9_]{1,80}$/.test(raw.version))throw Error('Personality requires a version.');
  const configuration=validateLivingHistoryConfig(raw.configuration);
  const bands=record(raw.bands,[...Object.keys(bandKeys),'variableFromBattles'],'Personality bands');
  for(const [name,keys] of Object.entries(bandKeys)){
    const row=record(bands[name],keys,'Personality '+name+' bands'),limits=keys.map(key=>row[key]);
    if(!increasing(limits,keys.length,name==='maturity'?1:0,name==='maturity'?1000:100)||
      name==='maturity'&&!limits.every(limit=>integer(limit)))throw Error('Personality '+name+' bands must increase within their range.');
  }
  if(!integer(bands.variableFromBattles))throw Error('Personality variableFromBattles must be a whole number of at least 1.');
  const presentation=record(raw.presentation,['minimumComparableBattles','declaredPrior','laterPlay'],'Personality presentation');
  const prior=record(presentation.declaredPrior,['inscription','anchors','reversed','axes','largestWeight','goneFromBattles'],'Personality declared prior');
  const axes=record(prior.axes,Object.keys(LIVING_AXES),'Personality declared axes'),questions=Object.values(axes).flat();
  const later=record(presentation.laterPlay,['fromBattles','leftUpTo','rightFrom'],'Personality later play');
  if(!integer(later.fromBattles,5)||!within(later.leftUpTo,0,49)||!within(later.rightFrom,51,100)||!integer(presentation.minimumComparableBattles,3)||!integer(prior.goneFromBattles,(presentation.minimumComparableBattles as number)+1)||
    prior.inscription!=='AOF_FIRST_INSCRIPTION_V3'||!increasing(prior.anchors,4,0,100)||!within(prior.largestWeight,0,.1)||
    !Object.values(axes).every(row=>Array.isArray(row)&&row.length===2)||new Set(questions).size!==8||
    !questions.every(id=>typeof id==='string'&&/^Q[1-8]$/.test(id))||
    !Array.isArray(prior.reversed)||!prior.reversed.every(id=>questions.includes(id)))
    throw Error('Personality presentation is invalid.');
  // The recording worker measures the first 20 and 30 minutes, so a shorter Game cannot fill either window.
  const minutes=record(raw.minimumObservedMinutes,['prosperousMilitarist','economy'],'Personality observed minutes');
  if(!integer(minutes.prosperousMilitarist,20)||!integer(minutes.economy,30))
    throw Error('Personality observed minutes must cover the measured 20 and 30 minutes.');
  const balance={version:raw.version,configuration,bands,presentation,minimumObservedMinutes:minutes};
  return freeze(structuredClone({...balance,fingerprint:bindingDigest(balance)})) as unknown as PersonalityBalance;
}
/** Refuses an unapproved version, and the approved version with other numbers. */
export function approvedPersonalityBalance(input:unknown):PersonalityBalance{
  const balance=preparePersonalityBalance(input);
  if(!Object.hasOwn(approved,balance.version))throw Error('Personality version '+balance.version+' is not approved.');
  if(approved[balance.version]!==balance.fingerprint)
    throw Error('Personality '+balance.version+' differs from the approved numbers; its fingerprint is '+balance.fingerprint+'.');
  return balance;
}
export function loadPersonalityBalance():PersonalityBalance{
  return approvedPersonalityBalance(JSON.parse(readFileSync(new URL('../../../config/personality.json',import.meta.url),'utf8')));
}
/** Read once when the Functions load, so a bad file stops the build or the deployment and never a profile. */
export const PERSONALITY_BALANCE=loadPersonalityBalance();
export const LIVING_HISTORY_BALANCE=PERSONALITY_BALANCE.configuration;
export const LIVING_HISTORY_BALANCE_DIGEST=bindingDigest(LIVING_HISTORY_BALANCE);

export type ShowcaseTier='SPECIAL'|'EXTRAORDINARY'|'EXCEPTIONAL'|'NOTABLE';
export type ShowcaseCategory='Victory'|'History'|'Support'|'Development'|'Army'|'Pressure'|'Economy'|'Territory'|'Execution';
export type ShowcaseEmblem='crown'|'laurel'|'axes'|'shield'|'swords'|'coins'|'castle'|'tower'|'helmet'|'wheat'|'villager'|'settlement'|'banner'|'compass'|'hourglass'|'hand'|'pickaxe';
/** RATE: per 30 minutes over the longer Games. BEST: the best single Game. TOTAL: the whole Event. AVERAGE: weighted by
 * the length of each Game. MEDIAN: of all responses together. A Battle card reads its one Game the same way (14b §4). */
export type Judged='RATE'|'BEST'|'TOTAL'|'AVERAGE'|'MEDIAN';
export interface ShowcaseSource {matchId:string;gameId?:string;revision:number;sourceHash?:string;model?:string;act?:string|null;role?:'EVENT'|'HISTORY';}
/** One Commendation, ready to show. The website receives these and never the bars. */
export interface EventShowcaseItem {
  id:string;catalogueId:string;rank:number;tier:ShowcaseTier;category:ShowcaseCategory;emblem:ShowcaseEmblem;
  title:string;value:string;detail:string;playerIds:string[];sources:ShowcaseSource[];
  /** The result of its Game is still under review. The card describes the play and is no award yet. */
  provisional?:true;
}
export interface MetricRule {
  id:string;title:string;category:ShowcaseCategory;emblem:ShowcaseEmblem;family:string;
  judged:Judged;unit:string;meaning:string;
  lower?:boolean;teamOnly?:boolean;checkpoint?:number;
  /** Records that say the same. They never stand beside this card. */
  records?:readonly string[];
}
/** The 19 measures. Their bars are the Commendations in recognition.json. */
export const EVENT_SHOWCASE_METRICS:readonly MetricRule[]=[
  {id:'goldControl',title:'Gold-field influence',category:'Territory',emblem:'pickaxe',family:'gold',judged:'BEST',records:['AR2_REC_GOLD'],unit:'× equal share',meaning:'Influence over the gold fields through buildings, against an equal share for every player. Not mined gold or proven ownership.'},
  {id:'raidsOut',title:'Raiding campaign',category:'Pressure',emblem:'axes',family:'raids',judged:'RATE',records:['AR2_REC_RAIDS'],unit:'detected raids',meaning:'Detected raids started. Not kills, damage or proven success.'},
  {id:'battlesFought',title:'Battle-hardened',category:'Army',emblem:'helmet',family:'battle-participation',judged:'RATE',records:['AR2_REC_BATTLES'],unit:'detected engagements',meaning:'Detected engagements taken part in. Not proven victories.'},
  {id:'assistsOut',title:'At the defence of allies',category:'Support',emblem:'shield',family:'defence',judged:'RATE',records:['AR2_REC_ASSISTS'],unit:'defensive assists',teamOnly:true,meaning:'Detected help inside an ally’s attacked base. Not proven rescues.'},
  {id:'cooperation',title:'A united offensive',category:'Support',emblem:'swords',family:'cooperation',judged:'RATE',unit:'cooperative attacks',teamOnly:true,meaning:'Detected attacks on the same opponent together with an ally.'},
  {id:'tributeSent',title:'The alliance supplied',category:'Support',emblem:'coins',family:'tribute',judged:'TOTAL',unit:'resources sent to allies',teamOnly:true,meaning:'Resources ordered as tribute to allies of the same team. The fee came on top and is not counted.'},
  {id:'castle',title:'Castle ascent',category:'Development',emblem:'castle',family:'age',judged:'BEST',records:['AR2_REC_CASTLE'],unit:'',lower:true,meaning:'Castle Age by its research time, from a standard start.'},
  {id:'imperial',title:'Imperial ascent',category:'Development',emblem:'tower',family:'age',judged:'BEST',records:['AR2_REC_IMPERIAL'],unit:'',lower:true,meaning:'Imperial Age by its research time, from a standard start.'},
  {id:'army20',title:'An army taking shape',category:'Army',emblem:'banner',family:'army',judged:'BEST',unit:'resources by 20:00',checkpoint:1_200_000,meaning:'Resources ordered into military units by 20:00, at base cost. Not the value of a surviving army.'},
  {id:'villagers20',title:'An early workforce',category:'Economy',emblem:'villager',family:'workforce',judged:'BEST',records:['AR2_REC_VILLAGERS_20'],unit:'Villagers by 20:00 ≈',checkpoint:1_200_000,meaning:'Starting Villagers and those ordered by 20:00, most of them proven by later orders. Not surviving Villagers.'},
  {id:'farmsPlaced',title:'The granaries',category:'Economy',emblem:'wheat',family:'farms',judged:'RATE',records:['AR2_REC_FARMS'],unit:'Farm sites',meaning:'Farms placed on new ground. A Farm laid again is the same site.'},
  {id:'villagerRequests',title:'Villager muster',category:'Economy',emblem:'villager',family:'workforce',judged:'RATE',unit:'Villagers ordered',meaning:'Villagers ordered in Games with a well-used Town Center until Feudal Age. Not surviving Villagers.'},
  {id:'townCenters',title:'Expanding realm',category:'Economy',emblem:'settlement',family:'town-centers',judged:'BEST',unit:'Town Centers started or placed',meaning:'Starting Town Centers and those placed in the first hour, each on its own ground. Not surviving Town Centers.'},
  {id:'unitRequests',title:'The military muster',category:'Army',emblem:'helmet',family:'army',judged:'RATE',unit:'military units ordered',meaning:'Military units ordered. Not surviving units.'},
  {id:'castles',title:'Castle foundations',category:'Territory',emblem:'castle',family:'fortification',judged:'BEST',records:['AR2_REC_CASTLES'],unit:'Castle sites',meaning:'Castles placed in the first hour, each on its own ground. Not completed or surviving Castles.'},
  {id:'forward',title:'Beyond the frontier',category:'Territory',emblem:'banner',family:'fortification',judged:'BEST',records:['AR2_REC_FORWARD'],unit:'forward placements',meaning:'Buildings placed at least 65% of the way towards an opponent’s base. Not completed buildings.'},
  {id:'expansions',title:'A widening domain',category:'Territory',emblem:'compass',family:'expansion',judged:'BEST',records:['AR2_REC_ECO_ZONES'],unit:'expansion zones',meaning:'Groups of buildings placed away from home. Not lasting ownership.'},
  {id:'response',title:'Under pressure',category:'Execution',emblem:'hourglass',family:'response',judged:'MEDIAN',records:['AR2_REC_RAID_RESPONSE'],unit:'seconds median response ≈',lower:true,meaning:'The usual time to answer a detected raid.'},
  {id:'apm',title:'Relentless command',category:'Execution',emblem:'hand',family:'apm',judged:'AVERAGE',records:['AR2_REC_APM'],unit:'raw APM',meaning:'Recorded actions for each minute of play. Not a measure of effect.'},
];
export interface CatalogueEntry {id:string;accomplishmentId:string;rank:number;tier:ShowcaseTier;title:string;emblem:ShowcaseEmblem;}
const special:CatalogueEntry[]=[
  {id:'emperor:SPECIAL',accomplishmentId:'emperor',rank:1,tier:'SPECIAL',title:'The Emperor defeated',emblem:'crown'},
  {id:'league-record:EXTRAORDINARY',accomplishmentId:'league-record',rank:2,tier:'EXTRAORDINARY',title:'A league record broken',emblem:'laurel'},
  {id:'greatBattles:EXTRAORDINARY',accomplishmentId:'greatBattles',rank:3,tier:'EXTRAORDINARY',title:'In the great engagements',emblem:'swords'},
  {id:'season-record:EXCEPTIONAL',accomplishmentId:'season-record',rank:23,tier:'EXCEPTIONAL',title:'A Season record broken',emblem:'laurel'},
  {id:'greatBattles:EXCEPTIONAL',accomplishmentId:'greatBattles',rank:24,tier:'EXCEPTIONAL',title:'In the great engagement',emblem:'swords'},
  {id:'unbeaten:EXCEPTIONAL',accomplishmentId:'unbeaten',rank:25,tier:'EXCEPTIONAL',title:'An unbeaten campaign',emblem:'laurel'},
  {id:'personal-best:NOTABLE',accomplishmentId:'personal-best',rank:45,tier:'NOTABLE',title:'A personal breakthrough',emblem:'laurel'},
];
/** All 64, with their fixed ranks. */
export const EVENT_SHOWCASE_CATALOGUE:readonly CatalogueEntry[]=[...special,...(['EXTRAORDINARY','EXCEPTIONAL','NOTABLE'] as const).flatMap((tier,t)=>EVENT_SHOWCASE_METRICS.map((m,i)=>({id:`${m.id}:${tier}`,accomplishmentId:m.id,rank:[4,26,46][t]+i,tier,title:m.title,emblem:m.emblem})))].sort((a,b)=>a.rank-b.rank);

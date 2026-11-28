/** Current AoE2 DE identity/compatibility reference, never replay proof or DLC entitlement.
 * Primary installed civilizations.json + Constants.xs, inspected 2026-11-28.
 * Historical AoF IDs (HINDUSTANIS, MAGYARS) are retained; numeric IDs are unchanged.
 * Chronicles are selectable in custom multiplayer with the appropriate Civilization Set.
 * Antiquity Mode and Return of Rome are separate and are not enabled by this catalogue. */
export const CIVILIZATION_IDENTITY_VERSION='AOF_CIVILIZATION_IDENTITY_2026_11_28' as const;
export const CIVILIZATION_IDENTITY_SOURCE=Object.freeze({
  kind:'AOE2_DE_INSTALLED_GAME_REFERENCE',
  inspectedAt:'2026-11-28',
  metadataPath:'resources/_common/dat/civilizations.json',
  metadataSha256:'04e19a8d86262cf94195b3ebd47f4e1cd0bed24d4e95231d973b478376a05226',
  constantsPath:'resources/_common/xs/Constants.xs',
  constantsSha256:'de458442125510d0ce6d5d8269e750f4f6bfbf865db03050575946f4fb5c55c3',
  officialRelease:'https://www.ageofempires.com/news/the-viking-sagas-available-now-for-age-of-empires-ii-definitive-edition/',
  civilizationSets:'https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-128442/',
  chronicles:'https://support.ageofempires.com/hc/en-us/articles/31839163606932-Chronicles-Expansions-FAQ'
});
export type CivilizationSet='AOE2'|'CHRONICLES'|'ALL';
export interface CivilizationIdentity {
  readonly id:string;readonly gameId:number;readonly name:string;readonly era:'base'|'antiquity';
  /** Release provenance only. Game DLC ownership/access remains independently required. */
  readonly release:string|null;readonly sourceHelpStringId:number;
}
export const civilizationIdentities:readonly CivilizationIdentity[]=Object.freeze([
  Object.freeze({"id":"BRITONS","gameId":1,"name":"Britons","era":"base","release":null,"sourceHelpStringId":120150}),
  Object.freeze({"id":"FRANKS","gameId":2,"name":"Franks","era":"base","release":null,"sourceHelpStringId":120151}),
  Object.freeze({"id":"GOTHS","gameId":3,"name":"Goths","era":"base","release":null,"sourceHelpStringId":120152}),
  Object.freeze({"id":"TEUTONS","gameId":4,"name":"Teutons","era":"base","release":null,"sourceHelpStringId":120153}),
  Object.freeze({"id":"JAPANESE","gameId":5,"name":"Japanese","era":"base","release":null,"sourceHelpStringId":120154}),
  Object.freeze({"id":"CHINESE","gameId":6,"name":"Chinese","era":"base","release":null,"sourceHelpStringId":120155}),
  Object.freeze({"id":"BYZANTINES","gameId":7,"name":"Byzantines","era":"base","release":null,"sourceHelpStringId":120156}),
  Object.freeze({"id":"PERSIANS","gameId":8,"name":"Persians","era":"base","release":null,"sourceHelpStringId":120157}),
  Object.freeze({"id":"SARACENS","gameId":9,"name":"Saracens","era":"base","release":null,"sourceHelpStringId":120158}),
  Object.freeze({"id":"TURKS","gameId":10,"name":"Turks","era":"base","release":null,"sourceHelpStringId":120159}),
  Object.freeze({"id":"VIKINGS","gameId":11,"name":"Vikings","era":"base","release":null,"sourceHelpStringId":120160}),
  Object.freeze({"id":"MONGOLS","gameId":12,"name":"Mongols","era":"base","release":null,"sourceHelpStringId":120161}),
  Object.freeze({"id":"CELTS","gameId":13,"name":"Celts","era":"base","release":null,"sourceHelpStringId":120162}),
  Object.freeze({"id":"SPANISH","gameId":14,"name":"Spanish","era":"base","release":null,"sourceHelpStringId":120163}),
  Object.freeze({"id":"AZTECS","gameId":15,"name":"Aztecs","era":"base","release":null,"sourceHelpStringId":120164}),
  Object.freeze({"id":"MAYANS","gameId":16,"name":"Mayans","era":"base","release":null,"sourceHelpStringId":120165}),
  Object.freeze({"id":"HUNS","gameId":17,"name":"Huns","era":"base","release":null,"sourceHelpStringId":120166}),
  Object.freeze({"id":"KOREANS","gameId":18,"name":"Koreans","era":"base","release":null,"sourceHelpStringId":120167}),
  Object.freeze({"id":"ITALIANS","gameId":19,"name":"Italians","era":"base","release":null,"sourceHelpStringId":120168}),
  Object.freeze({"id":"HINDUSTANIS","gameId":20,"name":"Hindustanis","era":"base","release":null,"sourceHelpStringId":120169}),
  Object.freeze({"id":"INCAS","gameId":21,"name":"Incas","era":"base","release":null,"sourceHelpStringId":120170}),
  Object.freeze({"id":"MAGYARS","gameId":22,"name":"Magyars","era":"base","release":null,"sourceHelpStringId":120171}),
  Object.freeze({"id":"SLAVS","gameId":23,"name":"Slavs","era":"base","release":null,"sourceHelpStringId":120172}),
  Object.freeze({"id":"PORTUGUESE","gameId":24,"name":"Portuguese","era":"base","release":null,"sourceHelpStringId":120173}),
  Object.freeze({"id":"ETHIOPIANS","gameId":25,"name":"Ethiopians","era":"base","release":null,"sourceHelpStringId":120174}),
  Object.freeze({"id":"MALIANS","gameId":26,"name":"Malians","era":"base","release":null,"sourceHelpStringId":120175}),
  Object.freeze({"id":"BERBERS","gameId":27,"name":"Berbers","era":"base","release":null,"sourceHelpStringId":120176}),
  Object.freeze({"id":"KHMER","gameId":28,"name":"Khmer","era":"base","release":null,"sourceHelpStringId":120177}),
  Object.freeze({"id":"MALAY","gameId":29,"name":"Malay","era":"base","release":null,"sourceHelpStringId":120178}),
  Object.freeze({"id":"BURMESE","gameId":30,"name":"Burmese","era":"base","release":null,"sourceHelpStringId":120179}),
  Object.freeze({"id":"VIETNAMESE","gameId":31,"name":"Vietnamese","era":"base","release":null,"sourceHelpStringId":120180}),
  Object.freeze({"id":"BULGARIANS","gameId":32,"name":"Bulgarians","era":"base","release":null,"sourceHelpStringId":120181}),
  Object.freeze({"id":"TATARS","gameId":33,"name":"Tatars","era":"base","release":null,"sourceHelpStringId":120182}),
  Object.freeze({"id":"CUMANS","gameId":34,"name":"Cumans","era":"base","release":null,"sourceHelpStringId":120183}),
  Object.freeze({"id":"LITHUANIANS","gameId":35,"name":"Lithuanians","era":"base","release":null,"sourceHelpStringId":120184}),
  Object.freeze({"id":"BURGUNDIANS","gameId":36,"name":"Burgundians","era":"base","release":null,"sourceHelpStringId":120185}),
  Object.freeze({"id":"SICILIANS","gameId":37,"name":"Sicilians","era":"base","release":null,"sourceHelpStringId":120186}),
  Object.freeze({"id":"POLES","gameId":38,"name":"Poles","era":"base","release":null,"sourceHelpStringId":120187}),
  Object.freeze({"id":"BOHEMIANS","gameId":39,"name":"Bohemians","era":"base","release":null,"sourceHelpStringId":120188}),
  Object.freeze({"id":"DRAVIDIANS","gameId":40,"name":"Dravidians","era":"base","release":null,"sourceHelpStringId":120189}),
  Object.freeze({"id":"BENGALIS","gameId":41,"name":"Bengalis","era":"base","release":null,"sourceHelpStringId":120190}),
  Object.freeze({"id":"GURJARAS","gameId":42,"name":"Gurjaras","era":"base","release":null,"sourceHelpStringId":120191}),
  Object.freeze({"id":"ROMANS","gameId":43,"name":"Romans","era":"base","release":null,"sourceHelpStringId":120192}),
  Object.freeze({"id":"ARMENIANS","gameId":44,"name":"Armenians","era":"base","release":null,"sourceHelpStringId":120193}),
  Object.freeze({"id":"GEORGIANS","gameId":45,"name":"Georgians","era":"base","release":null,"sourceHelpStringId":120194}),
  Object.freeze({"id":"ACHAEMENIDS","gameId":46,"name":"Achaemenids","era":"antiquity","release":"CHRONICLES_BATTLE_FOR_GREECE","sourceHelpStringId":120195}),
  Object.freeze({"id":"ATHENIANS","gameId":47,"name":"Athenians","era":"antiquity","release":"CHRONICLES_BATTLE_FOR_GREECE","sourceHelpStringId":120196}),
  Object.freeze({"id":"SPARTANS","gameId":48,"name":"Spartans","era":"antiquity","release":"CHRONICLES_BATTLE_FOR_GREECE","sourceHelpStringId":120197}),
  Object.freeze({"id":"SHU","gameId":49,"name":"Shu","era":"base","release":"THE_THREE_KINGDOMS","sourceHelpStringId":120198}),
  Object.freeze({"id":"WU","gameId":50,"name":"Wu","era":"base","release":"THE_THREE_KINGDOMS","sourceHelpStringId":120199}),
  Object.freeze({"id":"WEI","gameId":51,"name":"Wei","era":"base","release":"THE_THREE_KINGDOMS","sourceHelpStringId":120200}),
  Object.freeze({"id":"JURCHENS","gameId":52,"name":"Jurchens","era":"base","release":"THE_THREE_KINGDOMS","sourceHelpStringId":120201}),
  Object.freeze({"id":"KHITANS","gameId":53,"name":"Khitans","era":"base","release":"THE_THREE_KINGDOMS","sourceHelpStringId":120202}),
  Object.freeze({"id":"MACEDONIANS","gameId":54,"name":"Macedonians","era":"antiquity","release":"CHRONICLES_ALEXANDER_THE_GREAT","sourceHelpStringId":120203}),
  Object.freeze({"id":"THRACIANS","gameId":55,"name":"Thracians","era":"antiquity","release":"CHRONICLES_ALEXANDER_THE_GREAT","sourceHelpStringId":120204}),
  Object.freeze({"id":"PURU","gameId":56,"name":"Puru","era":"antiquity","release":"CHRONICLES_ALEXANDER_THE_GREAT","sourceHelpStringId":120205}),
  Object.freeze({"id":"MUISCA","gameId":57,"name":"Muisca","era":"base","release":"THE_LAST_CHIEFTAINS","sourceHelpStringId":120206}),
  Object.freeze({"id":"MAPUCHE","gameId":58,"name":"Mapuche","era":"base","release":"THE_LAST_CHIEFTAINS","sourceHelpStringId":120207}),
  Object.freeze({"id":"TUPI","gameId":59,"name":"Tupi","era":"base","release":"THE_LAST_CHIEFTAINS","sourceHelpStringId":120208}),
  Object.freeze({"id":"SAXONS","gameId":60,"name":"Saxons","era":"base","release":"THE_VIKING_SAGAS","sourceHelpStringId":120209}),
  Object.freeze({"id":"VARANGIANS","gameId":61,"name":"Varangians","era":"base","release":"THE_VIKING_SAGAS","sourceHelpStringId":120210}),
  Object.freeze({"id":"DANES","gameId":62,"name":"Danes","era":"base","release":"THE_VIKING_SAGAS","sourceHelpStringId":120211}),
]);
const identityMap=new Map(civilizationIdentities.map(row=>[row.id,row]));
/** Case-insensitive lookup preserves historical title-case draft identifiers. */
export function civilizationIdentity(value:unknown):CivilizationIdentity|null{
  if(typeof value!=='string')return null;
  return identityMap.get(value.trim().toUpperCase())??null;
}
export function compatibleCivilizations(set:CivilizationSet='AOE2'):readonly CivilizationIdentity[]{
  if(!['AOE2','CHRONICLES','ALL'].includes(set))throw new Error('Unsupported civilization set.');
  return civilizationIdentities.filter(row=>set==='ALL'||row.era===(set==='AOE2'?'base':'antiquity'));
}
/** This is an announced game setting, not a claim about observed replay settings. */
export function civilizationSetFromConfig(configuration:{additionalSettings?:Record<string,unknown>|null}):CivilizationSet{
  const selected=configuration.additionalSettings?.civilizationSet;
  if(selected===undefined)return 'AOE2';
  if(selected!=='AOE2'&&selected!=='CHRONICLES'&&selected!=='ALL')throw new Error('Unsupported civilization set. Choose AoE2, Chronicles or All.');
  return selected;
}
export function maximumCivilizationRoster(style:string):number{
  if(style==='ONE_V_ONE')return 2;
  if(style==='TWO_V_TWO')return 4;
  if(style==='BIG_TEAM'||style==='FFA')return 8;
  throw new Error('Unsupported Event format.');
}
/** Return of Rome is a separate dataset; its numeric IDs overlap AoE2 IDs.
 * Kept as a reference inventory only. No AoF Event mode is authorized by it. */
export const returnOfRomeIdentities=Object.freeze([
  ['ROR_EGYPTIANS',1,'Egyptians'],['ROR_GREEKS',2,'Greeks'],['ROR_BABYLONIANS',3,'Babylonians'],
  ['ROR_ASSYRIANS',4,'Assyrians'],['ROR_MINOANS',5,'Minoans'],['ROR_HITTITES',6,'Hittites'],
  ['ROR_PHOENICIANS',7,'Phoenicians'],['ROR_SUMERIANS',8,'Sumerians'],['ROR_PERSIANS',9,'Persians'],
  ['ROR_SHANG',10,'Shang'],['ROR_YAMATO',11,'Yamato'],['ROR_CHOSON',12,'Choson'],
  ['ROR_ROMANS',13,'Romans'],['ROR_CARTHAGINIANS',14,'Carthaginians'],['ROR_PALMYRANS',15,'Palmyrans'],
  ['ROR_MACEDONIANS',16,'Macedonians'],['ROR_LAC_VIET',17,'Lac Viet']
].map(([id,gameId,name])=>Object.freeze({id:id as string,gameId:gameId as number,name:name as string,dataset:'RETURN_OF_ROME' as const})));

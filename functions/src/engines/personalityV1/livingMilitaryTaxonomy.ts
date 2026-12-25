import type {MilitaryFamily,MilitaryUnit} from './livingHistoryMeasures.js';

/**
 * Explicit conventional subset of the pinned AoE2 DE build-185872/188329 v2 catalogues
 * (identical unit IDs).
 * Unknown military IDs and naval commitments invalidate the shared denominator.
 * The Unique tag is explicit, never inferred from regional availability.
 */
export const LIVING_MILITARY_TAXONOMY='AOF_LIVING_MILITARY_3';
/** Every warship and Transport Ship in the 188329 catalogue. No tradition or family is defined for them,
 * so a Game with one cannot be measured for military variety. Fishing Ships and Trade Cogs are not military. */
const ships=new Set([21,250,420,442,527,528,529,532,533,539,545,691,831,832,1004,1006,1103,1104,1302,1750,1795,1948,2626,2627,2628,2633]);
export const livingShip=(id:unknown)=>typeof id==='number'&&ships.has(id);
const units=new Map<number,MilitaryUnit>();
function add(tradition:MilitaryUnit['tradition'],family:MilitaryFamily,ids:readonly number[],unique=false){
  for(const id of ids){
    if(units.has(id))throw Error('DUPLICATE_LIVING_MILITARY_ID');
    units.set(id,{tradition,family,unique});
  }
}
add('CAVALRY','MELEE_CAVALRY',[38,283,569,1370,1372,1813]);
add('CAVALRY','MELEE_CAVALRY',[40,553,755,757,886,887,876,878,1225,1227,1254,1255,1228,1230,
  1234,1236,1655,1657,1790,1792,1803,1805],true);
add('MOUNTED_ARCHERS','MOUNTED_RANGED',[39,474]);
add('MOUNTED_ARCHERS','MOUNTED_RANGED',[11,561,827,829,1126,1128,1231,1233,1759,1761],true);
add('MOUNTED_ARCHERS','GUNPOWDER',[771,773],true);
add('ELEPHANTS','MELEE_CAVALRY',[1132,1134]);
add('ELEPHANTS','MOUNTED_RANGED',[873,875]);
add('ELEPHANTS','MELEE_CAVALRY',[239,558],true);
add('ELEPHANTS','MOUNTED_RANGED',[1120,1122],true);
add('CAMELS','MELEE_CAVALRY',[207,329,330,1755]);
add('CAMELS','MELEE_CAVALRY',[282,556],true);
add('CAMELS','MOUNTED_RANGED',[1007,1009],true);
add('INFANTRY','INFANTRY',[74,75,77,473,567,1793,751,752,753]);
add('INFANTRY','INFANTRY',[25,41,232,281,291,531,534,554,555,560,692,694,725,726,
  759,761,879,881,1013,1015,1016,1018,1123,1125,1658,1659,1660,1661,1701,1703,
  1735,1737,1741,1743,1747,1749],true);
add('ARCHERS','FOOT_ARCHERS',[4,24,185,492]);
add('ARCHERS','FOOT_ARCHERS',[8,73,530,559,763,765,866,868,1129,1131,1800,1802],true);
add('ARCHERS','GUNPOWDER',[5]);
add('ARCHERS','GUNPOWDER',[46,557],true);
add('LEVIED','INFANTRY',[93,358,359,1786,1787,1788]);
add('LEVIED','FOOT_ARCHERS',[6,7,1155]);
add('LEVIED','MOUNTED_RANGED',[1010,1012]);
add('LEVIED','MELEE_CAVALRY',[441,448,546,1707]);
add('MONKS','MONKS',[125]);
add('MONKS','MONKS',[775,1811],true);
add('SIEGE','SIEGE',[36,279,280,331,422,542,548,550,588,1105,1258,1709,1744,1746,1904,1907]);
add('SIEGE','SIEGE',[1001,1003,1704,1706],true);

// Version 2 additions (spec 08 section 12), reproducible from pinned primary
// data at aoe2techtree e56728e7: functional class and gold cost select the
// tradition; the Unique tag requires exactly one civilization holding the unit
// (regional units held by several civilizations are never Unique). Never-trained
// forms take their trained form's classification (unpacked Trebuchet, dismounted
// Konnik, melee-mode Ratha). Genuinely ambiguous units remain unclassified and
// fail closed until a design decision: see docs/replay-foundation/military-taxonomy-v2.md.
add('SIEGE','SIEGE',[42,440,1942]);
add('INFANTRY','INFANTRY',[1901,1903,2552,2554,2703,2704]);
add('INFANTRY','INFANTRY',[882,1699,1920,1922,1959,1961,1974,2582,2584,2586,2587,
  2705,2706,2711,2712],true);
add('MOUNTED_ARCHERS','MOUNTED_RANGED',[2700,2701]);
add('MOUNTED_ARCHERS','MOUNTED_RANGED',[1738,1740,1952,2569,2571],true);
add('CAVALRY','MELEE_CAVALRY',[1944,1946]);
add('CAVALRY','MELEE_CAVALRY',[1252,1253,1751,1753,1908,1910,1949,1951,2566,2568,2708,2709],true);
add('ARCHERS','FOOT_ARCHERS',[1968,1970,2562,2564,2579,2581],true);
// v3: owner-approved spec 08 section 12 decisions for the former design questions
// (docs/replay-foundation/military-taxonomy-v2.md). Classification alone does not
// establish availability or qualified production.
add('CAVALRY','MELEE_CAVALRY',[869,871,1954,1978],true);
add('CAVALRY','MELEE_CAVALRY',[1570]);
add('MOUNTED_ARCHERS','MOUNTED_RANGED',[1260,1962,1980],true);
add('SIEGE','SIEGE',[1263,1923],true);
add('ARCHERS','GUNPOWDER',[1911],true);
add('INFANTRY','INFANTRY',[1966],true);
add('LEVIED','INFANTRY',[2550,2588]);

/** Build-exact V1_2 entity catalogues (file SHA-256). Unit, technology and
 * building IDs are identical between them; only reference costs may differ. */
export const LIVING_CATALOG_SHA256:Readonly<Record<number,string>>=Object.freeze({
  185872:'4d6f17ad6872e7ad54ef8aa92a4528f8aa4afeb638f1f63237d6c4605d40b629',
  188329:'c4f66aaf19643c78c807b67e46cd3ee5ac7aaac41184c174a1508d412169f2a7',
});
export function livingCatalogSha256(build:number|null):string|null{
  return build!==null&&Object.hasOwn(LIVING_CATALOG_SHA256,build)?LIVING_CATALOG_SHA256[build]:null;
}
/** What kind of soldier a unit is. Undefined for one this table does not know. */
export const militaryFamily=(unitId:number)=>units.get(unitId)?.family;
export function livingMilitaryUnit(build:number|null,catalog:unknown,unitId:number){
  return livingCatalogSha256(build)&&catalog==='AOF_ENTITY_CATALOG_V1_2'?units.get(unitId)??null:null;
}

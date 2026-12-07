import type {MilitaryFamily,MilitaryUnit} from './livingHistoryMeasures.js';

/**
 * Explicit conventional subset of the pinned AoE2 DE build-185872 v2 catalogue.
 * Unknown military IDs and naval commitments invalidate the shared denominator.
 * The Unique tag is explicit, never inferred from regional availability.
 */
export const LIVING_MILITARY_TAXONOMY='AOF_LIVING_MILITARY_185872_1';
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

export function livingMilitaryUnit(build:number|null,catalog:unknown,unitId:number){
  return build===185872&&catalog==='AOF_ENTITY_CATALOG_V1_2'?units.get(unitId)??null:null;
}

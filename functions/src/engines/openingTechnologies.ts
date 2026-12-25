/** Which technologies of the openings a civilization lacks or gets by itself, for game build 188329. From the pinned
 * SiegeEngineers/aoe2techtree commit e56728e7: availability from data/data.json (SHA-256 e21b3d22…), free ones from the
 * bonus texts in data/locales/en/strings.json (SHA-256 94f3077c…), the source of the worker's production speeds. */
export const TECH={LOOM:22,DOUBLE_BIT_AXE:202,BOW_SAW:203,HORSE_COLLAR:14,HEAVY_PLOW:13,WHEELBARROW:213,HAND_CART:249,GOLD_MINING:55,GOLD_SHAFT_MINING:182,STONE_MINING:278,
  FORGING:67,IRON_CASTING:68,SCALE_MAIL:74,CHAIN_MAIL:76,SCALE_BARDING:81,CHAIN_BARDING:82,FLETCHING:199,BODKIN:200,PADDED_ARCHER:211,LEATHER_ARCHER:212,
  MEN_AT_ARMS:222,LONG_SWORDSMAN:207,LIGHT_CAVALRY:254,CROSSBOWMAN:100,SANCTITY:231,REDEMPTION:316,FERVOR:252,WAR_GALLEY:34} as const;
export type OpeningTechnology=typeof TECH[keyof typeof TECH];
export const OPENING_TECHNOLOGIES:readonly number[]=Object.values(TECH);

/** Civilizations of other game modes are not in the source, so nothing is known about them. */
const LAST=62,UNKNOWN=[46,47,48,54,55,56];
const LACKED_BY:Readonly<Partial<Record<OpeningTechnology,readonly number[]>>>={
  14:[53],13:[53],182:[3,4,14,16,19,24,31,35,38,40,45,53,61],68:[49],76:[33],81:[15,16,21,57,58,59],82:[15,16,21,29,57,58,59],212:[30],231:[8,11,12,27,32,33,43,49,61],
  316:[1,2,3,6,8,11,12,13,16,17,18,22,24,25,31,33,34,37,40,49,51,52,53,58,61],252:[21,23,29,31,40,58,59,60],222:[21,57,58,59],207:[21,52,57,58,59],254:[4,15,16,21,57,58,59],100:[14,32],
};
/** Franks: Mill. Burmese: Lumber Camp. Bohemians: Mining Camp. Vikings: Wheelbarrow and Hand Cart. Magyars: melee attack. Malay: infantry
 * armor. Koreans: archer armor. Bulgarians: Militia line. Turks: Scout line. Each comes with its age. */
const FREE_WITH_FEUDAL:Readonly<Record<number,readonly number[]>>={2:[14],30:[202],39:[55,278],11:[213],22:[67],29:[74],18:[211],32:[222]};
const FREE_WITH_CASTLE:Readonly<Record<number,readonly number[]>>={2:[13],30:[203],39:[182],11:[249],22:[68],29:[76],18:[212],32:[207],10:[254]};

/** How a civilization gets a technology: by research, by itself with an age, not at all, or unknown. */
export function howObtained(civilizationId:number|null,technology:OpeningTechnology):'RESEARCH'|'FEUDAL'|'CASTLE'|'NEVER'|null{
  if(civilizationId===null||civilizationId<1||civilizationId>LAST||UNKNOWN.includes(civilizationId))return null;
  if(LACKED_BY[technology]?.includes(civilizationId))return 'NEVER';
  return FREE_WITH_FEUDAL[civilizationId]?.includes(technology)?'FEUDAL':FREE_WITH_CASTLE[civilizationId]?.includes(technology)?'CASTLE':'RESEARCH';
}

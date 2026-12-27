/** The Historical Event Insignia Library: names and families. The drawings are in `ui/insigniaDrawings.tsx` and load on their own.
 * The Emperor may choose what the server accepts (`EVENT_TILE_ICONS`); an insignia says nothing about rules or civilizations. */
export const INSIGNIA_FAMILIES:readonly {name:string;insignias:Readonly<Record<string,string>>}[]=[
  {name:'Land & Harvest',insignias:{grapes:'Grapes',wheat:'Wheat',olive:'Olive branch',maize:'Maize',blossom:'Cherry blossom',rose:'Rose',chrysanthemum:'Chrysanthemum',lotus:'Lotus',bamboo:'Bamboo',trees:'Forest',snowflake:'Snowflake'}},
  {name:'Architecture & Empire',insignias:{castle:'Castle',tower:'Watchtower',gate:'City gate',temple:'Temple',column:'Column',pagoda:'Pagoda',torii:'Shrine gate',pyramid:'Pyramid','stepped-temple':'Stepped temple',crown:'Crown'}},
  {name:'War & Conquest',insignias:{swords:'Crossed swords',shield:'Shield',spears:'Spears',helmet:'Crested helmet',bow:'War bow',axe:'Battle axe',standard:'Campaign standard',trebuchet:'Trebuchet',flame:'Flame',skull:'Skull'}},
  {name:'Journeys & Geography',insignias:{ship:'Cog',trireme:'Trireme',horse:'Horse',mountain:'Mountain',waves:'Great wave',anchor:'Anchor',compass:'Compass rose',tent:'Campaign tent',yurt:'Steppe tent',wheel:'Chariot wheel'}},
  {name:'Beasts & Heraldry',insignias:{eagle:'Eagle',lion:'Lion',dragon:'Dragon',jaguar:'Jaguar',serpent:'Serpent',wolf:'Wolf',elephant:'War elephant',feather:'Feather',lily:'Fleur-de-lis'}},
  {name:'Myth & Ceremony',insignias:{sun:'Sun',moon:'Crescent moon',star:'Star',scarab:'Scarab',ankh:'Ankh',key:'Key',wreath:'Laurel wreath',scroll:'Scroll',gem:'Jewel',trophy:'Chalice'}},
];
const names:Readonly<Record<string,string>>=Object.assign({},...INSIGNIA_FAMILIES.map(family=>family.insignias));
export const insigniaName=(id:string|null|undefined):string|null=>id&&Object.hasOwn(names,id)?names[id]:null;
/** The families with only the insignias in `accepted`; none stays empty. */
export const insigniaFamilies=(accepted:readonly string[])=>INSIGNIA_FAMILIES.map(({name,insignias})=>
  ({name,insignias:Object.entries(insignias).filter(([id])=>accepted.includes(id)).map(([id,title])=>({id,title}))})).filter(family=>family.insignias.length);

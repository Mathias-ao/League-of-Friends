/** How an Event looks in the Season's timeline. Shared by the editor, the commands and the player site; presentation only. */
export const EVENT_TILE_ICONS=['swords','shield','castle','ship','crown','moon','snowflake','gem','mountain','flame','skull','sun','trees','tent','wheat','trophy',
  'grapes','olive','maize','blossom','rose','chrysanthemum','lotus','bamboo','tower','gate','temple','column','pagoda','torii',
  'pyramid','stepped-temple','spears','helmet','bow','axe','standard','trebuchet','trireme','horse','waves','anchor','compass','yurt','wheel',
  'eagle','lion','dragon','jaguar','serpent','wolf','elephant','feather','lily','star','scarab','ankh','key','wreath','scroll'] as const;
export type EventTileIcon=typeof EVENT_TILE_ICONS[number];
/** What players may see of an Event that is still a draft. Nothing, unless the Emperor chooses to tease it. */
export const EVENT_TEASERS=['HIDDEN','ICON','TITLE'] as const;
export type EventTeaser=typeof EVENT_TEASERS[number];
/** Pictures that come with the site. */
export const EVENT_ARTWORK=[{path:'/artwork/event-lombardia.png',name:'The War for Lombardia'},{path:'/artwork/season-fiefdom.png',name:'The Fiefdom'},{path:'/artwork/test.png',name:'The Watch at Dusk'}] as const;

/** The two pictures of an Event (guide: docs/design/event-pictures.md). `minWidth` is the smallest original, `width` what is
 * kept. An original may miss the proportions by `EVENT_PICTURE_TOLERANCE`; the edges are then trimmed evenly. */
export const EVENT_PICTURES={
  tile:{name:'Tile',ratio:[1,1],minWidth:1024,width:1024},
  banner:{name:'Banner',ratio:[16,9],minWidth:1280,width:1920},
} as const;
export type EventPictureKind=keyof typeof EVENT_PICTURES;
export const EVENT_PICTURE_TOLERANCE=.05;
export const EVENT_PICTURE_TYPES=['image/png','image/jpeg','image/webp'] as const;
export const EVENT_PICTURE_FILE_BYTES=20*1024*1024;
/** The stored JPEG. */
export const EVENT_PICTURE_BYTES=2*1024*1024;
export const isPictureKind=(value:unknown):value is EventPictureKind=>value==='tile'||value==='banner';
export const pictureHeight=(kind:EventPictureKind,width:number)=>Math.round(width*EVENT_PICTURES[kind].ratio[1]/EVENT_PICTURES[kind].ratio[0]);

export const isTileIcon=(value:unknown):value is EventTileIcon=>(EVENT_TILE_ICONS as readonly unknown[]).includes(value);
export const isTeaser=(value:unknown):value is EventTeaser=>(EVENT_TEASERS as readonly unknown[]).includes(value);
const uploaded=/^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[a-z0-9._-]+\/o\/eventArtwork%2F(?:tile|banner)-[0-9a-f]{64}\.jpg\?alt=media&token=[0-9a-f-]{36}$/;
/** A picture of the site or one uploaded here; never a foreign host, which would learn who opens the page. */
export const isEventArtwork=(value:unknown):value is string=>typeof value==='string'&&
  (EVENT_ARTWORK.some(picture=>picture.path===value)||uploaded.test(value));
export const EVENT_MOTTO_LENGTH=120;
/** The sentence below the title. Empty is none; undefined is refused: too long, or more than one line. */
export function eventMotto(value:unknown):string|null|undefined{
  if(value===null||value===undefined)return null;
  if(typeof value!=='string')return undefined;
  const motto=value.trim();
  return motto.length>EVENT_MOTTO_LENGTH||/[\p{Cc}\u2028\u2029]/u.test(motto)?undefined:motto||null;
}
/** Changing only these changes nothing that a player agreed to. */
export const EVENT_TILE_FIELDS:readonly string[]=['artworkUrl','bannerUrl','tileIcon','teaser','motto'];

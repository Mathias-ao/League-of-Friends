/** How an Event looks in the Season's timeline. Shared by the editor, the commands and the player site; presentation only. */
export const EVENT_TILE_ICONS=['swords','shield','castle','ship','crown','moon','snowflake','gem','mountain','flame','skull','sun','trees','tent','wheat','trophy'] as const;
export type EventTileIcon=typeof EVENT_TILE_ICONS[number];
/** What players may see of an Event that is still a draft. Nothing, unless the Emperor chooses to tease it. */
export const EVENT_TEASERS=['HIDDEN','ICON','TITLE'] as const;
export type EventTeaser=typeof EVENT_TEASERS[number];
/** Pictures that come with the site. Any other one is an HTTPS link. */
export const EVENT_ARTWORK=[{path:'/artwork/event-lombardia.png',name:'The War for Lombardia'},{path:'/artwork/season-fiefdom.png',name:'The Fiefdom'},{path:'/artwork/test.png',name:'The Watch at Dusk'}] as const;

export const isTileIcon=(value:unknown):value is EventTileIcon=>(EVENT_TILE_ICONS as readonly unknown[]).includes(value);
export const isTeaser=(value:unknown):value is EventTeaser=>(EVENT_TEASERS as readonly unknown[]).includes(value);
export const isEventArtwork=(value:unknown):value is string=>typeof value==='string'&&value.length<=2000&&
  (EVENT_ARTWORK.some(picture=>picture.path===value)||/^https:\/\/[^\s"'\\]+$/.test(value));
/** Changing only these changes nothing that a player agreed to. */
export const EVENT_TILE_FIELDS:readonly string[]=['artworkUrl','tileIcon','teaser'];

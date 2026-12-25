/** Every recognition identity, in one place. Stored awards, artwork and history name these IDs, so an ID is never
 * changed, reused or removed. It replaces the design-era registry of October 2026 (kept in git history).
 * Server only: it names the hidden Schools, so the website must never import this file. */

export type RecognitionTab='Opening'|'Economy'|'Military'|'Map Presence'|'Execution'|'Diplomacy'|'Competition';
export interface DistinctionFamily {
  readonly id:string;readonly name:string;readonly tab:RecognitionTab;
  /** One Game must hold everything, or qualifying Battles add up. */
  readonly progress:'BEST_GAME'|'BATTLES';
  readonly games:'ANY'|'FIXED_TEAM'|'DIPLOMACY';
  readonly variant?:{readonly id:string;readonly name:string;
    /** Kept for earlier provenance only. Nothing new earns it. */
    readonly reserved?:true};
}
const family=(id:string,name:string,tab:RecognitionTab,games:DistinctionFamily['games']='ANY',
  more:Pick<DistinctionFamily,'variant'>&{progress?:DistinctionFamily['progress']}={}):DistinctionFamily=>
  Object.freeze({id,name,tab,progress:'BEST_GAME',games,...more});

/** The 38 families of 14a and 14b, four ranks each. */
export const DISTINCTION_FAMILIES:readonly DistinctionFamily[]=Object.freeze([
  family('AR2_ACH_DRUSH','Drush','Opening','ANY',{variant:{id:'AR2_ACH_DRUSH__DRUSH_FLUSH',name:'Drush Flush'}}),
  family('AR2_ACH_ARCHER_RUSH','Archer Rush','Opening'),
  family('AR2_ACH_SCOUT_RUSH','Scout Rush','Opening'),
  // Fast Castle Boom is played for its economy, so Boom recognises it now (14a §5).
  family('AR2_ACH_FAST_CASTLE','Fast Castle','Opening','ANY',{variant:{id:'AR2_ACH_FAST_CASTLE__FAST_CASTLE_BOOM',name:'Fast Castle Boom',reserved:true}}),
  family('AR2_ACH_BOOM','Boom','Opening'),
  family('AR2_ACH_FISH_BOOM','Fish Boom','Opening'),
  family('AR2_ACH_WATER_OPENING','Water Opening','Opening','ANY',{variant:{id:'AR2_ACH_WATER_OPENING__NAVAL_RUSH',name:'Naval Rush'}}),
  family('AR2_ACH_TOWER_RUSH','Tower Rush','Opening'),
  family('AR2_ACH_PERFECT_DARK_AGE','Perfect Dark Age','Opening','ANY',{variant:{id:'AR2_ACH_PERFECT_DARK_AGE__PERFECT_DARK_AGE_TO_FEUDAL',name:'Perfect Dark Age to Feudal'}}),
  family('AR2_ACH_PERSIAN_DOUCHE','Persian Douche','Opening'),
  family('AR2_ACH_MONK_SIEGE','Monk–Siege','Opening'),
  family('AR2_ACH_RELIC_TOUCH','Relic Touch','Map Presence'),
  family('AR2_ACH_GOLD_CONTROL','Gold Control','Map Presence'),
  family('AR2_ACH_FARMS_AT_20','Farms at 20 Minutes','Economy'),
  family('AR2_ACH_RESOURCES_AT_20','Resources Committed at 20','Economy'),
  family('AR2_ACH_WALLS','Walls','Map Presence'),
  family('AR2_ACH_CASTLE_COUNT','Castle Count','Military'),
  family('AR2_ACH_TC_COUNT','Town Center Count','Economy'),
  family('AR2_ACH_TC_IDLE_20','Town Center Idle at 20','Execution'),
  family('AR2_ACH_MILITARY_INVESTMENT_20','Military Investment at 20','Military'),
  family('AR2_ACH_ECO_ZONES_30','Eco Zones at 30','Map Presence'),
  family('AR2_ACH_RAIDS','Raids Performed','Military','ANY',{progress:'BATTLES'}),
  family('AR2_ACH_FORWARD_CASTLE','Forward Castle','Military'),
  family('AR2_ACH_SCOUT_ENEMY','Scout Enemy','Map Presence'),
  family('AR2_ACH_DEFENSIVE_ASSISTS','Defensive Assists','Military','FIXED_TEAM',{progress:'BATTLES'}),
  family('AR2_ACH_BATTLE_PARTICIPATION_SHARE','Part of Battles %','Military','FIXED_TEAM'),
  family('AR2_ACH_TRIBUTE_TO_ALLIES','Tribute to Allies','Economy','FIXED_TEAM',{progress:'BATTLES'}),
  family('AR2_ACH_SETUP_TRADE_TEAM','Set Up Trade','Economy','FIXED_TEAM',{variant:{id:'AR2_ACH_SETUP_TRADE_TEAM__THRIVING_TRADE',name:'Thriving Trade'}}),
  family('AR2_ACH_FISH_TRAPPER','Fish Trapper','Economy','FIXED_TEAM'),
  family('AR2_ACH_UNDER_20_WIN_TEAM','Win in Under 20 Minutes','Competition','FIXED_TEAM'),
  family('AR2_ACH_SPIES','Research Spies','Military','FIXED_TEAM'),
  family('AR2_ACH_TURN_ON_ALLY','Turn on Ally','Diplomacy','DIPLOMACY',{variant:{id:'AR2_ACH_TURN_ON_ALLY__KING_SLAYER_TREACHERY',name:'King Slayer Treachery'}}),
  family('AR2_ACH_WIN_DIPLO','Win Diplomacy Game','Competition','DIPLOMACY',{variant:{id:'AR2_ACH_WIN_DIPLO__LAST_MAN_STANDING',name:'Last Man Standing'}}),
  family('AR2_ACH_NEUTRAL_DIPLO','Neutral','Diplomacy','DIPLOMACY'),
  family('AR2_ACH_HOUSE_KING','House an Allied King','Diplomacy','DIPLOMACY'),
  family('AR2_ACH_SETUP_TRADE_DIPLO','Set Up Trade in Diplomacy','Economy','DIPLOMACY'),
  family('AR2_ACH_ALLY_N_TIMES','Successfully Ally N Times','Diplomacy','DIPLOMACY',{progress:'BATTLES'}),
  family('AR2_ACH_EXTORTION','Extortion','Diplomacy','DIPLOMACY',{progress:'BATTLES'}),
]);

/** The three hidden Schools (14a §4). Never named or hinted at to a player who has not earned that School. */
export const SCHOOLS=Object.freeze([
  Object.freeze({id:'AR2_SCHOOL_CLUB',name:'The Club'}),
  Object.freeze({id:'AR2_SCHOOL_SWORD_AND_BOW',name:'The Sword and Bow'}),
  Object.freeze({id:'AR2_SCHOOL_PLOUGH',name:'The Plough'}),
]);

export interface CompetitiveRecord {
  readonly id:string;readonly name:string;readonly tab:RecognitionTab;readonly best:'LOWEST'|'HIGHEST';
}
const best=(id:string,name:string,tab:RecognitionTab,direction:CompetitiveRecord['best']):CompetitiveRecord=>
  Object.freeze({id,name,tab,best:direction});
/** The 26 competitive records of 14b §3. */
export const COMPETITIVE_RECORDS:readonly CompetitiveRecord[]=Object.freeze([
  best('AR2_REC_DRUSH_FLUSH','Fastest Drush Flush','Opening','LOWEST'),
  best('AR2_REC_SCOUT_RUSH','Fastest Scout Rush','Opening','LOWEST'),
  best('AR2_REC_ARCHER_RUSH','Fastest Archer Rush','Opening','LOWEST'),
  best('AR2_REC_FEUDAL','Fastest Feudal Age','Opening','LOWEST'),
  best('AR2_REC_CASTLE','Fastest Castle Age','Opening','LOWEST'),
  best('AR2_REC_IMPERIAL','Fastest Imperial Age','Opening','LOWEST'),
  best('AR2_REC_FC_BOOM','Fastest Fast Castle Boom','Opening','LOWEST'),
  best('AR2_REC_FISH_BOOM','Fastest Fish Boom','Opening','LOWEST'),
  best('AR2_REC_FARMS','Most Farms Placed','Economy','HIGHEST'),
  best('AR2_REC_VILLAGERS_20','Highest Villager Queue Estimate at 20','Economy','HIGHEST'),
  best('AR2_REC_COMMITTED_20','Most Resources Committed at 20','Economy','HIGHEST'),
  best('AR2_REC_COMMITTED_GAME','Most Resources Committed in One Game','Economy','HIGHEST'),
  best('AR2_REC_RAIDS','Most Detected Raids Initiated','Military','HIGHEST'),
  best('AR2_REC_ASSISTS','Most Qualified Defensive Assists','Military','HIGHEST'),
  best('AR2_REC_CASTLES','Most Castle Placement Orders','Military','HIGHEST'),
  best('AR2_REC_BATTLES','Most Detected Engagement Battles','Military','HIGHEST'),
  best('AR2_REC_SCOUT_CONTACT','Earliest Scout Contact','Map Presence','LOWEST'),
  best('AR2_REC_WALLS_20','Most Unique Wall Tile Orders at 20','Map Presence','HIGHEST'),
  // Formerly Map Explored. Orders cannot show which fog was lifted.
  best('AR2_REC_MAP_EXPLORED_20','Ground Covered at 20','Map Presence','HIGHEST'),
  best('AR2_REC_FORWARD','Most Forward Building Placements','Map Presence','HIGHEST'),
  best('AR2_REC_GOLD','Highest Gold Infrastructure Influence','Map Presence','HIGHEST'),
  best('AR2_REC_RELICS','Most Unique Relic Touches','Map Presence','HIGHEST'),
  best('AR2_REC_ECO_ZONES','Most Economic Expansion Zones','Map Presence','HIGHEST'),
  best('AR2_REC_APM','Highest Average Full-Game APM','Execution','HIGHEST'),
  best('AR2_REC_WIN_STREAK','Longest Official Season Win Streak','Competition','HIGHEST'),
  best('AR2_REC_FASTEST_WIN','Fastest Official Win','Competition','LOWEST'),
]);
/** Two measures that are featured without being among the 26. */
export const FEATURED_READINGS:readonly CompetitiveRecord[]=Object.freeze([
  best('AR2_REC_RAID_RESPONSE','Fastest Raid Response','Execution','LOWEST'),
  best('AR2_REC_BATTLE_ECO','Most Economy Actions in Skirmishes','Execution','HIGHEST'),
]);
/** Three for each Statistics tab (14b §3). */
export const FEATURED_RECORD_IDS:readonly string[]=Object.freeze([
  'AR2_REC_FEUDAL','AR2_REC_CASTLE','AR2_REC_IMPERIAL',
  'AR2_REC_FARMS','AR2_REC_VILLAGERS_20','AR2_REC_COMMITTED_GAME',
  'AR2_REC_RAIDS','AR2_REC_ASSISTS','AR2_REC_BATTLES',
  'AR2_REC_FORWARD','AR2_REC_GOLD','AR2_REC_RELICS',
  'AR2_REC_APM','AR2_REC_RAID_RESPONSE','AR2_REC_BATTLE_ECO',
]);

/** High Distinctions with their own numbers. The eight warfare medals get their IDs with F6. */
export const HIGH_DISTINCTIONS=Object.freeze([
  Object.freeze({id:'AR2_HIGH_LAST_STANDARD',name:'The Last Standard'}),
  Object.freeze({id:'AR2_HIGH_SEAL_OF_PROSPERITY',name:'The Seal of Prosperity'}),
  Object.freeze({id:'AR2_HIGH_GILDED_DOMINION',name:'The Gilded Dominion'}),
]);
export const TROPHIES=Object.freeze([
  Object.freeze({id:'AR2_TROPHY_SWIFT_ASCENT',name:'Fast Castle Trophy'}),
  Object.freeze({id:'AR2_TROPHY_WONDER',name:'Wonder Trophy'}),
]);
export const EPITHETS=Object.freeze([
  Object.freeze({id:'AR2_EPITHET_UNBROKEN',name:'The Unbroken'}),
  // Hidden like the Schools until all three are earned.
  Object.freeze({id:'AR2_EPITHET_THREE_SCHOOLS',name:'Master of the Three Schools'}),
]);

/** Identities of earlier designs. None was ever granted, and none may be used again: `now` is what replaced it. */
export const RETIRED_IDS:Readonly<Record<string,string|null>>=Object.freeze({
  AR2_EPITHET_MASTER_OF_THREE_SCHOOLS:'AR2_EPITHET_THREE_SCHOOLS',
  // The old title asked for Elite openings; the Schools replaced them.
  'AR2_ACH_DRUSH#ELITE_DISCIPLINED':null,
  'AR2_ACH_SCOUT_RUSH#ELITE':null,
  'AR2_ACH_ARCHER_RUSH#ELITE':null,
  'AR2_ACH_FAST_CASTLE__FAST_CASTLE_BOOM#ELITE':null,
});

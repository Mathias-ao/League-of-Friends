import type {GameConfiguration,MatchPlanningConfig} from '../domain/types.js';
import {maximumCivilizationRoster} from '../domain/civilizationCatalogue.js';
import {validateEventCivilizationPool} from './civilizationDraftEngine.js';
/** Announced AoE2 lobby values. These never assert replay/source qualification.
 * Labels verified against installed DE key-value strings on 2026-11-28 (map
 * style 30280, resources 9736-40, reveal 9755-58, ages 4201-05, treaty 9328).
 * Omitted values retain the existing unspecified/game-default semantics. */
export const eventSettingOptions={
 mapStyle:['STANDARD','REAL_WORLD','SPECIAL','CUSTOM'],
 mapSize:['TINY','SMALL','MEDIUM','NORMAL','LARGE','GIANT','LUDICROUS'],
 resources:['STANDARD','LOW','MEDIUM','HIGH','ULTRA_HIGH','INFINITE'],
 population:[25,50,75,100,125,150,175,200,250,300,400,500],
 gameSpeed:['SLOW','CASUAL','NORMAL','FAST'],
 revealMap:['NORMAL','EXPLORED','ALL_VISIBLE','NO_FOG'],
 startingAge:['DARK_AGE','FEUDAL_AGE','CASTLE_AGE','IMPERIAL_AGE','POST_IMPERIAL_AGE'],
 endingAge:['DARK_AGE','FEUDAL_AGE','CASTLE_AGE','IMPERIAL_AGE','POST_IMPERIAL_AGE'],
 treatyLength:[0,5,10,15,20,30,60],civilizationSet:['AOE2','CHRONICLES','ALL']
} as const;
export function validateEventGameSettings(config:GameConfiguration,style:string,warmup=false){
 if(!config||!config.maps||!Array.isArray(config.maps.pool)||config.maps.pool.length>30||
  !['ADMIN','RANDOM','PLAYER_CHOICE','UNRESTRICTED'].includes(config.maps.selectionMode)||
  config.maps.pool.some(value=>typeof value!=='string'||!value.trim()||value.length>80)||
  config.maps.selectionMode!=='UNRESTRICTED'&&!config.maps.pool.length)throw Error('Choose valid announced Locations and map selection.');
 if(!config.victory||typeof config.victory.conquest!=='boolean'||typeof config.victory.wonder!=='boolean'||typeof config.victory.relic!=='boolean')throw Error('Choose a supported victory condition.');
 if(config.diplomacyEnabled!==false&&(style!=='FFA'||config.diplomacyEnabled!==true||warmup))
   throw Error('Diplomacy requires an announced Free-for-all format.');
 if(!config.civilizations||!['DRAFT','UNRESTRICTED','RANDOM','ALLOWED_LIST','BANNED_LIST','TEAM_THEME','CUSTOM'].includes(config.civilizations.mode))throw Error('Unsupported civilization configuration.');
 if(warmup&&(config.maps.pool.length!==1||config.civilizations.mode!=='UNRESTRICTED'||!config.victory.conquest||config.victory.wonder||config.victory.relic||config.victory.customRuleCode))throw Error('Human warmups require one map, unrestricted civilizations and conquest victory.');
 if(!config.additionalSettings||typeof config.additionalSettings!=='object'||Array.isArray(config.additionalSettings))throw Error('Invalid additional game settings.');
 for(const [key,value] of Object.entries(config.additionalSettings)){
  const options=eventSettingOptions[key as keyof typeof eventSettingOptions] as readonly unknown[]|undefined;
  if(!options||!options.includes(value))throw Error('Unsupported additional game setting: '+key+'.');
 }
 const ages=eventSettingOptions.startingAge,start=config.additionalSettings.startingAge,end=config.additionalSettings.endingAge;
 if(start&&end&&ages.indexOf(start as typeof ages[number])>ages.indexOf(end as typeof ages[number]))throw Error('Ending Age cannot precede Starting Age.');
 validateEventCivilizationPool(config,maximumCivilizationRoster(style));
}
export function validateEventPlanning(config:MatchPlanningConfig,style:string){
 if(!config||!['RANDOM','ELO_BALANCED'].includes(config.pairingMode??'RANDOM')||
  ![null,2,3,4].includes(config.preferredTeamSize)||typeof config.prioritizeLargestTeams!=='boolean'||typeof config.allowAsymmetricTeams!=='boolean'||
  !['BALANCED','VARIETY'].includes(config.philosophy)||!Number.isFinite(config.balanceWeight)||config.balanceWeight<0||config.balanceWeight>1)throw Error('Review the supported team planning options.');
 maximumCivilizationRoster(style);
}

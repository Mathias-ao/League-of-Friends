import {readFileSync} from 'node:fs';
import {eventEconomyDigest} from './eventEconomy.js';

/** The numbers of config/season-points.json. What counts, settlement and corrections stay in code. */
export interface SeasonPointsBalance {
  readonly version:string;
  readonly fingerprint:string;
  readonly warmup:Readonly<{participation:number;victory:number}>;
  readonly mainEvent:Readonly<{participation:number;againstEmperor:number;
    victory:Readonly<{duelOrTeam:number;ffa:number;diplomaticFfaPool:number}>}>;
  readonly placement:Readonly<Record<'second'|'third',Readonly<{minimumStarters:number;points:number}>>>;
}
/** The only approval check: owner-approved versions and the exact numbers approved. A stored Match names
 * its version, so an approved entry never changes: other numbers need a new version and the owner's approval. */
const approved=Object.freeze({
  // The amounts live before versions had their own file (spec 01, "Established V1").
  AOF_SEASON_POINTS_V1:'e9074ac9f796b90827851df177e311dd57661197e0c6c275ddd57090ad05332e',
  // Owner decision, 23 December 2026: an FFA win pays 9 and diplomatic winners share 9, for future Events only.
  AOF_SEASON_POINTS_V2:'51bbc4d2eddac20ba0c84678d941dc823a211f6d2cc713cc06777b45d5bab87f',
});
export type SeasonPointsVersion=keyof typeof approved;
export const isSeasonPointsVersion=(value:unknown):value is SeasonPointsVersion=>
  typeof value==='string'&&Object.hasOwn(approved,value);

function record(value:unknown,fields:readonly string[],label:string,optional:readonly string[]=[]) {
  if(typeof value!=='object'||value===null||Array.isArray(value))throw new Error(label+' must be an object.');
  const row=value as Record<string,unknown>;
  if(fields.some(field=>!Object.hasOwn(row,field))||Object.keys(row).some(key=>!fields.includes(key)&&!optional.includes(key))) {
    throw new Error(label+' contains missing or unsupported fields.');
  }
  return row;
}
/** Settlement recognises a participation or a win by its positive points, so zero is invalid. */
function whole(value:unknown,label:string,minimum=1,maximum=Number.MAX_SAFE_INTEGER):number {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<minimum||value>maximum) {
    throw new Error(label+' must be a whole number of at least '+minimum+(maximum===8?' and at most 8.':'.'));
  }
  return value;
}

export function prepareSeasonPointsBalance(input:unknown):SeasonPointsBalance {
  const raw=record(input,['version','warmup','mainEvent','placement'],'Season Points balance',['$comment']);
  if(Object.hasOwn(raw,'$comment')&&typeof raw.$comment!=='string')throw new Error('Season Points comment must be text.');
  if(typeof raw.version!=='string'||!/^[A-Z0-9_]{1,80}$/.test(raw.version))throw new Error('Season Points require a version.');
  const warmup=record(raw.warmup,['participation','victory'],'Warmup points');
  const mainEvent=record(raw.mainEvent,['participation','victory','againstEmperor'],'Main Event points');
  const victory=record(mainEvent.victory,['duelOrTeam','ffa','diplomaticFfaPool'],'Main Event victory');
  const placement=record(raw.placement,['second','third'],'Placement points');
  const place=(name:'second'|'third',position:number)=>{
    const row=record(placement[name],['minimumStarters','points'],'Placement '+name);
    return Object.freeze({minimumStarters:whole(row.minimumStarters,'Placement '+name+' starters',position,8),
      points:whole(row.points,'Placement '+name+' points')});
  };
  const balance={version:raw.version,
    warmup:Object.freeze({participation:whole(warmup.participation,'Warmup participation'),victory:whole(warmup.victory,'Warmup victory')}),
    mainEvent:Object.freeze({participation:whole(mainEvent.participation,'Main Event participation'),
      victory:Object.freeze({duelOrTeam:whole(victory.duelOrTeam,'1v1 or team victory'),ffa:whole(victory.ffa,'FFA victory'),
        diplomaticFfaPool:whole(victory.diplomaticFfaPool,'Diplomatic FFA victory pool')}),againstEmperor:whole(mainEvent.againstEmperor,'Victory against the Emperor')}),
    placement:Object.freeze({second:place('second',2),third:place('third',3)})};
  return Object.freeze({...balance,fingerprint:eventEconomyDigest([balance])});
}

/** Refuses a version the owner has not approved, and an approved version with other numbers. */
export function approvedSeasonPointsBalance(input:unknown):SeasonPointsBalance {
  const balance=prepareSeasonPointsBalance(input);
  if(!isSeasonPointsVersion(balance.version))throw new Error('Season Points version '+balance.version+' is not approved.');
  if(approved[balance.version]!==balance.fingerprint) {
    throw new Error('Season Points '+balance.version+' differ from the approved numbers; its fingerprint is '+balance.fingerprint+'.');
  }
  return balance;
}

export interface SeasonPointsConfiguration {
  /** What a new Event stores. Settlement never reads it. */
  readonly current:SeasonPointsVersion;
  readonly versions:Readonly<Record<SeasonPointsVersion,SeasonPointsBalance>>;
}
/** Every approved version must be present, because stored Matches keep settling and correcting with theirs. */
export function prepareSeasonPointsConfiguration(input:unknown):SeasonPointsConfiguration {
  const raw=record(input,['current','versions'],'Season Points file',['$comment']);
  if(Object.hasOwn(raw,'$comment')&&typeof raw.$comment!=='string')throw new Error('Season Points comment must be text.');
  if(!Array.isArray(raw.versions))throw new Error('Season Points versions must be a list.');
  const versions=Object.fromEntries(raw.versions.map(approvedSeasonPointsBalance).map(balance=>[balance.version,balance]));
  const missing=Object.keys(approved).filter(version=>!Object.hasOwn(versions,version));
  if(missing.length)throw new Error('Season Points '+missing.join(', ')+' must stay in the file.');
  if(raw.versions.length!==Object.keys(versions).length)throw new Error('Season Points versions must be unique.');
  if(!isSeasonPointsVersion(raw.current))throw new Error('Season Points current version is not approved.');
  return Object.freeze({current:raw.current,versions:Object.freeze(versions) as SeasonPointsConfiguration['versions']});
}

export function loadSeasonPointsConfiguration():SeasonPointsConfiguration {
  return prepareSeasonPointsConfiguration(JSON.parse(readFileSync(new URL('../../config/season-points.json',import.meta.url),'utf8')));
}
/** Read once when the Functions load, so a bad file stops the build or the deployment and never a settlement. */
const configuration=loadSeasonPointsConfiguration();
export const CURRENT_SEASON_POINTS_VERSION=configuration.current;
export const SEASON_POINTS=configuration.versions;

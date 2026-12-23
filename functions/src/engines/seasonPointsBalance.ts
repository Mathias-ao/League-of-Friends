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
/** Owner-approved versions and the exact numbers approved. A stored Match names its version,
 * so an approved entry never changes: other numbers need a new version and the owner's approval. */
const approved:Readonly<Record<string,string>>=Object.freeze({
  AOF_SEASON_POINTS_V1:'e9074ac9f796b90827851df177e311dd57661197e0c6c275ddd57090ad05332e',
});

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
  if(!Object.hasOwn(approved,balance.version))throw new Error('Season Points version '+balance.version+' is not approved.');
  if(approved[balance.version]!==balance.fingerprint) {
    throw new Error('Season Points '+balance.version+' differ from the approved numbers; its fingerprint is '+balance.fingerprint+'.');
  }
  return balance;
}

export function loadSeasonPointsBalance():SeasonPointsBalance {
  return approvedSeasonPointsBalance(JSON.parse(readFileSync(new URL('../../config/season-points.json',import.meta.url),'utf8')));
}
/** Read once when the Functions load, so a bad file stops the build or the deployment and never a settlement. */
export const SEASON_POINTS=loadSeasonPointsBalance();

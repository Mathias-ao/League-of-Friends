import {readFileSync} from 'node:fs';
import {eventEconomyDigest} from './eventEconomy.js';
import {record} from './eventEconomyBalance.js';

const duelFields=['fee','minimumRivalryStage','responseDays','maximumProposedTimes','maximumPendingOutgoing',
  'maximumActivePerRetainer','completionDays','extensionDays','rescheduledPlayHours','lateRecordingDays'] as const;
export interface WarRoomBalance {
  readonly version:string;
  readonly fingerprint:string;
  readonly requiredSettledEvents:number;
  readonly formalDuel:Readonly<Record<typeof duelFields[number],number>>;
}
/** The version in use and the fingerprint of exactly its numbers. */
const approved:Readonly<Record<string,string>>=Object.freeze({
  AOF_WAR_ROOM_BALANCE_V1:'9c70cc00d7db06494c62491ad7195f46d04dce62667d809d471b98d08daa6988',
});
const whole=(value:unknown,label:string)=>{
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<1)throw new Error(label+' must be a positive whole number.');
  return value;
};

export function prepareWarRoomBalance(input:unknown):WarRoomBalance{
  const raw=record(input,['version','requiredSettledEvents','formalDuel'],'War Room balance',['$comment']);
  if(Object.hasOwn(raw,'$comment')&&typeof raw.$comment!=='string')throw new Error('War Room comment must be text.');
  if(typeof raw.version!=='string'||!/^[A-Z0-9_]{1,80}$/.test(raw.version))throw new Error('War Room balance requires a version.');
  const duel=record(raw.formalDuel,duelFields,'Formal Duel');
  const formalDuel=Object.freeze(Object.fromEntries(duelFields.map(field=>[field,whole(duel[field],'Formal Duel '+field)])) as
    Record<typeof duelFields[number],number>);
  if(formalDuel.minimumRivalryStage>5)throw new Error('Formal Duel minimumRivalryStage must be a stage from 1 to 5.');
  const balance={version:raw.version,requiredSettledEvents:whole(raw.requiredSettledEvents,'Settled Events'),formalDuel};
  return Object.freeze({...balance,fingerprint:eventEconomyDigest([balance])});
}
/** Refuses an unapproved version, and the approved version with other numbers. */
export function approvedWarRoomBalance(input:unknown):WarRoomBalance{
  const balance=prepareWarRoomBalance(input);
  if(!Object.hasOwn(approved,balance.version))throw new Error('War Room version '+balance.version+' is not approved.');
  if(approved[balance.version]!==balance.fingerprint)
    throw new Error('War Room '+balance.version+' differs from the approved numbers; its fingerprint is '+balance.fingerprint+'.');
  return balance;
}
export const loadWarRoomBalance=():WarRoomBalance=>
  approvedWarRoomBalance(JSON.parse(readFileSync(new URL('../../config/war-room.json',import.meta.url),'utf8')));
/** Read once when the Functions load, so a bad file stops the build or the deployment and never a Duel. */
export const WAR_ROOM=loadWarRoomBalance();

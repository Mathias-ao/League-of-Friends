import {eventEconomyDigest} from './eventEconomy.js';
import {EVENT_TIMING_DEFAULTS,type EventTimingDefaults} from './eventTimingDefaults.js';

/** The version in use and the fingerprint of exactly its numbers. Server only: the website shares the defaults, not this lock. */
const approved:Readonly<Record<string,string>>=Object.freeze({
  AOF_EVENT_TIMING_V1:'dc92168071289bf0a7cd19697237feadfb7da3003228c1c27f3f0e67ff0252b2',
});
export function approvedEventTiming(defaults:EventTimingDefaults){
  const fingerprint=eventEconomyDigest([defaults]);
  if(!Object.hasOwn(approved,defaults.version))throw new Error('Event timing version '+defaults.version+' is not approved.');
  if(approved[defaults.version]!==fingerprint)
    throw new Error('Event timing '+defaults.version+' differs from the approved numbers; its fingerprint is '+fingerprint+'.');
  return {version:defaults.version,fingerprint};
}
/** Checked once when the Functions load. */
export const EVENT_TIMING_APPROVAL=approvedEventTiming(EVENT_TIMING_DEFAULTS);

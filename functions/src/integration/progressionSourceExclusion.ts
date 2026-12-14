import {HttpsError} from 'firebase-functions/v2/https';
import {isolatedStagingProject} from '../config/stagingProject.js';

/** EU staging only: recordings that are valid league evidence (results, ratings,
 * Gold, Statistics, Event deeds) but are not the bound players' own play, so they
 * must not measure personal progression. Unset means no exclusion. A malformed or
 * misplaced value fails closed rather than silently admitting the sources. */
export const PROGRESSION_EXCLUSION_SETTING='AOF_EU_PROGRESSION_EXCLUDED_SOURCES';
const SHA=/^[a-f0-9]{64}$/;

export function progressionExcludedSources(env:NodeJS.ProcessEnv):ReadonlySet<string> {
  const raw=env[PROGRESSION_EXCLUSION_SETTING];
  if(raw===undefined||raw==='')return new Set();
  const unavailable=()=>new HttpsError('failed-precondition','Progression source exclusion is misconfigured.');
  // EU staging or a demo emulator project; every other project refuses.
  if(!isolatedStagingProject(env))throw unavailable();
  const hashes=raw.split(',');
  if(hashes.length>64||hashes.some(hash=>!SHA.test(hash))||new Set(hashes).size!==hashes.length)throw unavailable();
  return new Set(hashes);
}

/** Single-recording private readers: an excluded recording has no personal evidence. */
export function assertProgressionSource(env:NodeJS.ProcessEnv,sourceHash:string){
  if(progressionExcludedSources(env).has(sourceHash))
    throw new HttpsError('failed-precondition','This recording is not admitted for personal progression.');
}

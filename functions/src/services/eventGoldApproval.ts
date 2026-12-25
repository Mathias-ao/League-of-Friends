/** Which Event Gold policy a Season may use. The release names the approved policies; opening a Season is the
 * Emperor's approval of the current one for that Season (owner, 24 December 2026). The Season that the release
 * settings name keeps working from those settings. */
import {HttpsError} from 'firebase-functions/v2/https';
import {loadEventEconomyBalance,verifyEventEconomyBalanceSnapshot,type EventEconomyBalance} from '../engines/eventEconomyBalance.js';

type Season=FirebaseFirestore.DocumentData|undefined;
const settling=()=>(process.env.AOF_EVENT_GOLD_SETTLEMENT_FINGERPRINTS??'').split(',').map(value=>value.trim());
const namedByRelease=(seasonId:unknown)=>typeof seasonId==='string'&&!!seasonId&&seasonId===process.env.AOF_EVENT_GOLD_SEASON;
const approvedFor=(season:Season):string[]=>Array.isArray(season?.goldApproval?.fingerprints)?season!.goldApproval.fingerprints:[];

function releasePolicy():EventEconomyBalance|null{
  if(!process.env.AOF_EVENT_GOLD_FINGERPRINT)return null;
  const balance=loadEventEconomyBalance();
  if(balance.fingerprint!==process.env.AOF_EVENT_GOLD_FINGERPRINT)
    throw new Error('Configured Event economy release fingerprint does not match the balance file.');
  return balance;
}

/** The policy an opening may approve: the release's current one, and only if the release also settles it. */
export function approvableGoldPolicy():EventEconomyBalance|null{
  const balance=releasePolicy();
  return balance&&settling().includes(balance.fingerprint)?balance:null;
}

/** The policy for a new Event. Existing Events never acquire one. */
export function eventGoldPolicy(seasonId:string,season?:Season):EventEconomyBalance|null{
  const approved=approvedFor(season);
  if(!namedByRelease(seasonId)&&!approved.length)return null;
  const balance=releasePolicy();
  if(!balance||namedByRelease(seasonId)||approved.includes(balance.fingerprint))return balance;
  throw new HttpsError('failed-precondition','This Season was opened with another Gold policy than the current release. The release settings must name the Season first.');
}

/** An Event settles under the policy it stores, which the release must still settle and its own Season must have approved. */
export function permitsGoldSettlement(seasonId:unknown,season:Season,fingerprint:string):boolean{
  const release=settling();
  return release.every(value=>/^[a-f0-9]{64}$/.test(value))&&release.includes(fingerprint)&&
    (namedByRelease(seasonId)||approvedFor(season).includes(fingerprint));
}

export const openingApproval=(balance:EventEconomyBalance)=>({source:'SEASON_OPENING' as const,policyId:balance.policy.policyId,
  fingerprints:[balance.fingerprint],policy:verifyEventEconomyBalanceSnapshot(balance)});
/** Kept at closing: every policy this Season was allowed, at its opening or by the release settings since. A
 * reopened Season then still settles its Events after those settings have moved on to another Season. */
export function closingApproval(seasonId:string,season:Season){
  const release=namedByRelease(seasonId)?settling().filter(Boolean):[],opened=approvedFor(season);
  const fingerprints=[...new Set([...opened,...release])];
  return fingerprints.length?{...(season?.goldApproval??{source:'RELEASE_SETTINGS' as const}),fingerprints}:null;
}

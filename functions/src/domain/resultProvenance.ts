import {bindingDigest} from '../engines/nativeRecordingIntegration.js';

/** What a stored result was built from. `evidence` is a recording's fingerprint, or a digest of the official
 * results counted. Null means that part does not apply or cannot be shown. */
export interface ResultProvenance {
  evidence:string|null;
  processorRevision:string|null;
  /** The version of the numbers and rules applied. */
  configuration:string;
}

export function officialResultsEvidence(battles:readonly {matchId:string;canonicalResult:{revision:number}}[]):string {
  return bindingDigest(battles.map(battle=>[battle.matchId,battle.canonicalResult.revision]).sort(([a],[b])=>a<b?-1:1));
}

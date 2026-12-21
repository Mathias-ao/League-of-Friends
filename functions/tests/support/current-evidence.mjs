import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publishEvidence} from '../../lib/services/evidenceWriter.js';

// Header and outcome observations from private current-188329 index 6.
// Only use the header context for controlled projections. Their actions,
// league authority, roster identities and processor pins are synthetic.
export const [duel]=JSON.parse(readFileSync(new URL('../fixtures/recording-outcomes-188329.json',import.meta.url)));
assert.equal(duel.sourceHash,'e7e05bb7a3ad984a616af4e79abb7774b9a201975cf4f437ce0634ebed65b7ee');
export const build=duel.matchFacts.headerFieldCandidates['de.build'];
export const version=duel.matchFacts.game.recordingVersion;
export const mapId=duel.matchFacts.rules.mapId.value;

// A controlled projection is repacked before publication. Bind its final
// digests, then let the test exercise mutations against that exact revision.
export function bindProjection(f,source,raw) {
  const write=(ref,row)=>f.rows.set(ref.path,row);
  publishEvidence({set:write,create:write},f.db,source,raw.coverage,f.input.env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION);
}

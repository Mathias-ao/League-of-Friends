import assert from 'node:assert/strict';
import {gameKey,replayDigest} from '../../lib/services/evidenceReconciliation.js';

/** Isolated emulator fixture: replace a published source together with the
 * payload digest of its active revision, as one corrected publication would.
 * Writing the source alone is tampering, and every reader withholds it. */
export async function republishSource(db,ref,row){
  const head=db.collection('gameEvidence').doc(gameKey(row.matchId,row.gameId));
  const {activeRevision}=(await head.get()).data();
  assert.equal(activeRevision,row.layer2Revision);
  const revision=head.collection('revisions').doc('R'+activeRevision);
  assert.equal((await revision.get()).data().schemaVersion,2);
  await db.batch().set(ref,row).update(revision,{payloadDigest:replayDigest(row)}).commit();
}

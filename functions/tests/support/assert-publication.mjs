import {joinReplay} from '../../lib/services/evidenceReconciliation.js';
import assert from 'node:assert/strict';

export function checkPublication(t,revision){
 const heads=[...t.rows].filter(([p])=>p.startsWith('gameEvidence/')&&p.split('/').length===2);
 assert.equal(heads.length,1);
 const [[path,head]]=heads;
 assert.equal(head.activeRevision,revision);
 const record=joinReplay(t.rows.get(path+'/revisions/R'+revision),t.rows.get(t.sourcePath));
 assert.equal(record.state,'READY');
 assert.equal(record.fingerprint,t.sourceHash+':'+t.candidate.processorRevision);
 assert.deepEqual(record.coverage,{commands:'available',measure:'insufficient_evidence'});
 assert.deepEqual(record.slotMapping,t.candidate.playerMapping);
 assert.deepEqual(record.factsRef,t.candidate.statistics);
 assert.equal(record.gameBuild,188329);
 assert.equal(record.saveVersion,68.9);
 return path;
}

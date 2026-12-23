/** One indexed payload per source or declaration. Revision records bind it
 * by digest. Archive the prior declaration before its next replacement. */
import {randomUUID} from 'node:crypto';
import {hash,payloadDigest,replayDigest,reconcileReplay} from './evidenceReconciliation.js';
import {supportedRecording} from './evidenceReconciliation.js';
import type {DocumentReference, Firestore, Transaction} from 'firebase-admin/firestore';
import {declarations, replayEvidence} from './evidenceReader.js';

type Data = FirebaseFirestore.DocumentData;
function gameRef(db:Firestore, matchId:string, gameId:string) {
  return db.collection('gameEvidence').doc(hash([matchId,gameId]));
}

function replayRecord(source:Data, coverage:unknown, approvedProcessor:string | undefined) {
  const {matchId,gameId,sourceHash,processorRevision,statistics,replayStatisticsRevision:revision} = source;
  const evidence = replayEvidence(sourceHash,source);
  const supportedVersion = supportedRecording(evidence.gameBuild,evidence.saveVersion);
  const reason = !supportedVersion ? 'UNSUPPORTED_BUILD' :
    !evidence.fingerprint || processorRevision !== approvedProcessor ? 'PROCESSOR' :
    !statistics?.path || !/^[0-9a-f]{64}$/.test(statistics.sha256 ?? '') ||
    !/^[1-9][0-9]*$/.test(statistics.generation ?? '') || !Number.isSafeInteger(statistics.bytes) ||
    statistics.bytes < 1 || !source.playerMapping?.length || !coverage ? 'INCOMPLETE' : null;
  const binding = {schemaVersion:1, matchId, gameId, revision, originalSha256:sourceHash,
    processorRevision:processorRevision ?? null,
    gameGuid:evidence.gameGuid ?? null, gameBuild:evidence.gameBuild ?? null, saveVersion:evidence.saveVersion ?? null};
  return reason ? {...binding,state:'PENDING',reason} :
    {...binding,state:'READY',fingerprint:evidence.fingerprint,coverage};

}

export function publishEvidence(tx:Transaction, db:Firestore, source:Data, coverage:unknown,
                                approvedProcessor:string | undefined) {
  const record = replayRecord(source,coverage,approvedProcessor);
  const {matchId,gameId,revision} = record;
  const ref = gameRef(db,matchId,gameId);
  // The source is already queryable and carries its pinned generation,
  // mapping and event metadata. Never store those fields a second time.
  tx.create(ref.collection('revisions').doc('R'+revision),{
    ...record,schemaVersion:2,payloadDigest:replayDigest(source),
  });
  tx.set(ref,{matchId,gameId,revision,activeRevision:revision});
}

// Optional supplemental evidence has its own selection fence. Clearing
// it does not replace the Game's published facts or imply a measured zero.
export function selectSupplement(tx:Transaction,db:Firestore,scope:Data,candidate:Data | null,
                                 coverage:unknown,processor:string | undefined) {
  const {matchId,gameId,sourceHash,revision} = scope;
  const ref = gameRef(db,matchId,gameId).collection('evidenceEnrichmentSelections').doc(sourceHash);
  const record = candidate ? replayRecord({...candidate,matchId,gameId,sourceHash,state:'READY',
    replayStatisticsRevision:revision,extraction:{revision:candidate.extractionRevision}},coverage,processor) : null;
  tx.create(ref.collection('selections').doc('R'+revision),{...scope,record});
  // The established Game control remains the only mutable selection pointer.
}

// Admin imports lack a verified original, tuple and processor. Keep their
// payload and mapping distinct from qualified recording observations.
export function importEvidence(tx:Transaction,db:Firestore,id:string,row:Data) {
  const ref = gameRef(db,row.matchId,row.gameId).collection('imports').doc(id);
  tx.create(ref,{schemaVersion:2,state:'PENDING',reason:'UNVERIFIED_IMPORT',
    gameBuild:null,saveVersion:null,payloadDigest:payloadDigest(row)});
}

// Re-select the immutable prior binding. A pre-migration revision can be
// absent, in which case there is no evidence to serve from this store.
export function restoreEvidence(tx:Transaction,db:Firestore,matchId:string,gameId:string,
                                revision:number,prior:Data | undefined) {
  const ref=gameRef(db,matchId,gameId);
  let activeRevision=prior?.layer2Revision ?? null;
  if (prior && !prior.layer2Revision) {
    // Reconcile an older rollback target at the rollback's own revision.
    // Never point to an assumed or absent R<n>.
    activeRevision=revision;
    tx.create(ref.collection('revisions').doc('R'+revision),
      reconcileReplay(matchId,gameId,prior.sourceHash,prior,revision));
  }
  tx.set(ref,{matchId,gameId,revision,activeRevision});
}

export function holdEvidence(tx:Transaction,db:Firestore,record:Data,original:Data,reason="UNSUPPORTED_BUILD") {
  const {matchId,gameId,sourceHash} = record;
  // A held submission must never displace a previously published Game.
  tx.set(gameRef(db,matchId,gameId).collection('held').doc(sourceHash),{
    schemaVersion:1,matchId,gameId,originalSha256:sourceHash,original,state:'PENDING',reason,
    gameBuild:record.gameBuild ?? null,saveVersion:record.saveVersion ?? null,
  });
}

/** Commands supply the prior snapshot already read in this transaction.
 * Updates here replace top-level fields. No dotted paths or transforms. */
export function declare(tx:Transaction, db:Firestore, key:keyof typeof declarations,
                        actor:string|null, prior?:Data, action?:string) {
  function bind(ref:DocumentReference,payload:Data) {
    const subject = ref.path;
    const {kind,visibility} = declarations[key].from({data:()=>payload});
    const head = db.collection('declarationEvidence').doc(hash(subject));
    const duel = key === 'duel';
    const revision = duel ? payload.revision : payloadDigest(payload);
    const supersedes = duel ? (revision > 1 ? revision-1 : null) : prior ? payloadDigest(prior) : null;
    const state = payload.withdrawnAt ? 'WITHDRAWN' : payload.status ?? payload.state ?? 'RECORDED';
    const sourceBinding = {path:subject,action:action ?? null,binding:payload.sourceBinding ?? null};
    const event = head.collection('revisions').doc(randomUUID());
    if (prior) {
      // Content-addressed because the same answer can recur. The append-only
      // event (with its Firestore create time) distinguishes each occurrence.
      tx.set(head.collection('history').doc(payloadDigest(prior)),{payload:prior});
    }
    tx.create(event,{schemaVersion:2,kind,subject,actor,revision,supersedes,state,visibility,
      sourceBinding,payloadDigest:payloadDigest(payload)});
    tx.set(head,{subject,revision,eventId:event.id});
  }
  return {
    create(ref:DocumentReference,value:Data) {
      tx.create(ref,value);
      bind(ref,value);
    },
    set(ref:DocumentReference,value:Data,options?:{merge:boolean}) {
      if (options) tx.set(ref,value,options);
      else tx.set(ref,value);
      bind(ref,options?.merge ? {...prior,...value} : value);
    },
    update(ref:DocumentReference,patch:Data) {
      tx.update(ref,patch);
      bind(ref,{...prior,...patch});
    },
  };
}

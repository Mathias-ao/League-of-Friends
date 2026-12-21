/** Write-only shadows. Both stores commit or abort with the original command.
 * No query, read fallback, client permission or change to admission lives here. */
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import type {DocumentReference, Firestore, Transaction} from 'firebase-admin/firestore';
import {declarations, replayEvidence} from './evidenceReader.js';

type Data = FirebaseFirestore.DocumentData;
const supported: {gameBuild:number; saveVersion:number}[] =
  JSON.parse(readFileSync(new URL('./supported-builds.json', import.meta.url), 'utf8'));
const hash = (value:unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function gameRef(db:Firestore, matchId:string, gameId:string) {
  return db.collection('gameEvidence').doc(hash([matchId,gameId]));
}

function replayRecord(source:Data, coverage:unknown, approvedProcessor:string | undefined) {
  const {matchId,gameId,sourceHash,processorRevision,statistics,replayStatisticsRevision:revision} = source;
  const evidence = replayEvidence(sourceHash,source);
  const supportedVersion = supported.some(b => b.gameBuild === evidence.gameBuild &&
    b.saveVersion === evidence.saveVersion);
  const reason = !supportedVersion ? 'VERSION' :
    !evidence.fingerprint || processorRevision !== approvedProcessor ? 'PROCESSOR' :
    !statistics?.path || !/^[0-9a-f]{64}$/.test(statistics.sha256 ?? '') ||
    !/^[1-9][0-9]*$/.test(statistics.generation ?? '') || !Number.isSafeInteger(statistics.bytes) ||
    statistics.bytes < 1 || !source.playerMapping?.length || !coverage ? 'INCOMPLETE' : null;
  const binding = {schemaVersion:1, matchId, gameId, revision, originalSha256:sourceHash,
    original:source.originalRecording ?? null, processorRevision:processorRevision ?? null,
    gameGuid:evidence.gameGuid ?? null, gameBuild:evidence.gameBuild ?? null, saveVersion:evidence.saveVersion ?? null};
  return reason ? {...binding,state:'PENDING',reason} :
    {...binding,state:'READY',fingerprint:evidence.fingerprint,factsRef:statistics,coverage,
      slotMapping:source.playerMapping,opponentMapping:source.opponentMapping ?? [],recordedEvents:source.recordedEvents ?? null,
      extraction:source.extraction ?? source.canonical ?? null};
}

export function publishEvidence(tx:Transaction, db:Firestore, source:Data, coverage:unknown,
                                approvedProcessor:string | undefined) {
  const record = replayRecord(source,coverage,approvedProcessor);
  const {matchId,gameId,revision} = record;
  const ref = gameRef(db,matchId,gameId);
  tx.create(ref.collection('revisions').doc('R'+revision),record);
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
  tx.set(ref,{revision,selectedPackageId:scope.selectedPackageId});
}

// Admin imports lack a verified original, tuple and processor. Keep their
// payload and mapping distinct from qualified recording observations.
export function importEvidence(tx:Transaction,db:Firestore,id:string,row:Data) {
  const ref = gameRef(db,row.matchId,row.gameId).collection('imports').doc(id);
  tx.create(ref,{schemaVersion:1,state:'PENDING',reason:'UNVERIFIED_IMPORT',
    gameBuild:null,saveVersion:null,payload:row});
}

// Re-select the immutable prior binding. A pre-migration revision can be
// absent, in which case there is no evidence to serve from this store.
export function restoreEvidence(tx:Transaction,db:Firestore,matchId:string,gameId:string,
                                revision:number,prior:Data | undefined) {
  tx.set(gameRef(db,matchId,gameId),{matchId,gameId,revision,activeRevision:prior?.replayStatisticsRevision ?? null});
}

export function holdEvidence(tx:Transaction,db:Firestore,record:Data,original:Data) {
  const {matchId,gameId,sourceHash} = record;
  // A held submission must never displace a previously published Game.
  tx.set(gameRef(db,matchId,gameId).collection('held').doc(sourceHash),{
    schemaVersion:1,matchId,gameId,originalSha256:sourceHash,original,state:'PENDING',reason:'VERSION',
    gameBuild:record.gameBuild ?? null,saveVersion:record.saveVersion ?? null,
  });
}

// Firestore orders map keys and stores dates as microsecond timestamps.
// Use the persisted representation to link a later update to its predecessor.
function canonical(value:any):unknown {
  if (value instanceof Date) return {time:value.getTime()*1000};
  if (typeof value?.toMillis === 'function')
    return {time:value.seconds*1000000+Math.floor(value.nanoseconds/1000)};
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return {map:Object.keys(value).sort().map(key => [key,canonical(value[key])])};
  return value;
}

/** Commands supply the prior snapshot already read in this transaction.
 * Updates here replace top-level fields. No dotted paths or transforms. */
export function declare(tx:Transaction, db:Firestore, key:keyof typeof declarations,
                        actor:string|null, prior?:Data, action?:string) {
  function mirror(ref:DocumentReference,payload:Data) {
    const subject = ref.path;
    const {kind,visibility} = declarations[key].from({data:()=>payload});
    const head = db.collection('declarationEvidence').doc(hash(subject));
    const duel = key === 'duel';
    const revision = duel ? payload.revision : hash(canonical(payload));
    const supersedes = duel ? (revision > 1 ? revision-1 : null) : prior ? hash(canonical(prior)) : null;
    const state = payload.withdrawnAt ? 'WITHDRAWN' : payload.status ?? payload.state ?? 'RECORDED';
    const sourceBinding = {path:subject,action:action ?? null,binding:payload.sourceBinding ?? null};
    const event = head.collection('revisions').doc(randomUUID());
    tx.create(event,{schemaVersion:1,kind,subject,actor,revision,supersedes,state,visibility,sourceBinding,payload});
    tx.set(head,{subject,revision,eventId:event.id});
  }
  return {
    create(ref:DocumentReference,value:Data) {
      tx.create(ref,value);
      mirror(ref,value);
    },
    set(ref:DocumentReference,value:Data,options?:{merge:boolean}) {
      if (options) tx.set(ref,value,options);
      else tx.set(ref,value);
      mirror(ref,options?.merge ? {...prior,...value} : value);
    },
    update(ref:DocumentReference,patch:Data) {
      tx.update(ref,patch);
      mirror(ref,{...prior,...patch});
    },
  };
}

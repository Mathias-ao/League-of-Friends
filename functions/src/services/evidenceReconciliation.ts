/** Read-only normalization for records written before 3a. A missing
 * binding is different from a broken binding. Never fabricate a processor,
 * visibility, timestamp, actor or measured value for an imported row. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import type {DocumentSnapshot} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';

const supported: {gameBuild:number; saveVersion:number}[] =
  JSON.parse(readFileSync(new URL('./supported-builds.json', import.meta.url), 'utf8'));

export function supportedRecording(build:unknown,save:unknown){
  return supported.some(b=>b.gameBuild===build && b.saveVersion===save);
}

type Data = FirebaseFirestore.DocumentData;
export const hash = (value:unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function canonical(value:any):unknown {
  if (value instanceof Date) return {time:value.getTime()*1000};
  if (typeof value?.toMillis === 'function')
    return {time:value.seconds*1000000+Math.floor(value.nanoseconds/1000)};
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return {map:Object.keys(value).sort().map(key => [key,canonical(value[key])])};
  return value;
}
export const payloadDigest = (row:Data) => hash(canonical(row));

export class BindingMismatch extends HttpsError {
  constructor(){super('failed-precondition','Evidence pending verification.');}
}
export function conflict():never {throw new BindingMismatch();}

export function gameKey(matchId:string,gameId:string) {
  return hash([matchId,gameId]);
}

// Only immutable observations belong to the digest. Official outcome,
// review, placement and experience are independently revised projections.
export function replayDigest(source:Data) {
  const {matchId,gameId,sourceHash,processorRevision,originalRecording,matchFacts,
    recordedEvents,statistics,extraction,canonical,playerMapping,opponentMapping}=source;
  return payloadDigest([matchId,gameId,sourceHash,processorRevision,originalRecording,matchFacts,
    recordedEvents,statistics,extraction,canonical,playerMapping,opponentMapping]);
}

export function reconcileReplay(matchId:string,gameId:string,sourceId:string,row:Data,revision:number) {
  if (row.matchId!==matchId || row.gameId!==gameId || row.sourceHash!==sourceId ||
      !Number.isSafeInteger(revision) || revision<1) conflict();
  return {schemaVersion:2,matchId,gameId,revision,originalSha256:sourceId,
    processorRevision:row.processorRevision??null,gameGuid:row.matchFacts?.game?.guid??null,
    gameBuild:row.matchFacts?.headerFieldCandidates?.['de.build']??null,
    saveVersion:row.matchFacts?.game?.recordingVersion?.save_version??null,
    payloadDigest:replayDigest(row),state:'PENDING',reason:'UNVERIFIED_PREDECESSOR'};
}

export function reconcileDeclaration(subject:string,kind:string,visibility:string,payload:Data) {
  const digest=payloadDigest(payload);
  return {schemaVersion:2,subject,kind,visibility,actor:null,revision:digest,supersedes:null,
    state:payload.withdrawnAt?'WITHDRAWN':payload.status??payload.state??'RECORDED',
    sourceBinding:{path:subject,action:'RECONCILED',binding:payload.sourceBinding??null},
    payloadDigest:digest};
}

// History is ordered by the commit of a specific event. A content digest
// alone is not unique when a declaration goes from A to B and back to A.
export function eventOrder(a:DocumentSnapshot,b:DocumentSnapshot) {
  const x=a.createTime,y=b.createTime;
  if (!x || !y) conflict();
  return x.seconds-y.seconds || x.nanoseconds-y.nanoseconds || a.id.localeCompare(b.id);
}

// Revisions bind a single indexed payload. The subject path is derived
// from the authenticated lookup, never supplied by a declaration.
export async function resolveDeclaration(snapshot:DocumentSnapshot,kind:string,visibility:string,
  tx?:FirebaseFirestore.Transaction|((ref:FirebaseFirestore.DocumentReference)=>Promise<DocumentSnapshot>),firestore=snapshot.ref?.firestore) {
  const payload=snapshot.data();
  if (!payload) return undefined;
  const subject=snapshot.ref.path;
  const get=(ref:FirebaseFirestore.DocumentReference)=>typeof tx==='function'?tx(ref):tx?tx.get(ref):ref.get();
  const headRef=firestore.collection('declarationEvidence').doc(hash(subject));
  const head=(await get(headRef)).data();
  if (!head) return {...reconcileDeclaration(subject,kind,visibility,payload),payload};
  if (head.subject!==subject || !head.eventId) conflict();
  const record=(await get(headRef.collection('revisions').doc(head.eventId))).data();
  if (!record || record.subject!==subject || record.kind!==kind || record.visibility!==visibility ||
      record.revision!==head.revision || record.sourceBinding?.path!==subject) conflict();
  return joinDeclaration(record,payload);
}

export async function resolveReplay(snapshot:DocumentSnapshot,
  read:(ref:FirebaseFirestore.DocumentReference)=>Promise<DocumentSnapshot>,firestore=snapshot.ref?.firestore) {
  const row=snapshot.data();
  if (!row) return null;
  const path=snapshot.ref.path.split('/');
  const [,matchId,,gameId,,sourceId]=path;
  const ref=firestore.collection('gameEvidence').doc(gameKey(matchId,gameId));
  const head=(await read(ref)).data();
  if (!head) {
    if (row.layer2Revision) conflict();
    if (!row.matchId || !row.gameId || !row.sourceHash) return null;
    return reconcileReplay(matchId,gameId,sourceId,row,row.replayStatisticsRevision??1);
  }
  if (head.matchId!==matchId || head.gameId!==gameId || head.activeRevision==null) conflict();
  const revision=(await read(ref.collection('revisions').doc('R'+head.activeRevision))).data();
  if (!revision || revision.matchId!==matchId || revision.gameId!==gameId ||
      revision.originalSha256!==sourceId || revision.revision!==head.activeRevision ||
      row.sourceHash!==sourceId || row.matchId!==matchId || row.gameId!==gameId) conflict();
  if (row.layer2Revision!=null && (row.layer2Revision!==revision.revision ||
      row.replayStatisticsRevision!==revision.revision || revision.schemaVersion!==2)) conflict();
  return joinReplay(revision,row);
}

// Join the binding and its indexed payload only after checking integrity.
// Projection fields remain on the payload and never supply admission.
export function joinReplay(record:Data,row:Data) {
  if (![1,2].includes(record.schemaVersion) ||
      record.schemaVersion===2 && record.payloadDigest!==replayDigest(row)) conflict();
  if (record.originalSha256!==row.sourceHash || record.matchId!==row.matchId || record.gameId!==row.gameId) conflict();
  if (record.state!=='READY') return {state:record.state,reason:record.reason,original:row.originalRecording??null};
  if (!/^[a-f0-9]{64}$/.test(row.sourceHash) || !/^[a-f0-9]{64}$/.test(row.processorRevision) ||
      row.originalRecording && row.originalRecording.sha256!==row.sourceHash) conflict();
  if (record.processorRevision!==row.processorRevision ||
      record.fingerprint!==row.sourceHash+':'+row.processorRevision ||
      record.gameBuild!==row.matchFacts?.headerFieldCandidates?.['de.build'] ||
      record.saveVersion!==row.matchFacts?.game?.recordingVersion?.save_version ||
      record.gameGuid!==(row.matchFacts?.game?.guid??null) || !record.coverage) conflict();
  const {matchId,gameId,revision,originalSha256,processorRevision,fingerprint,gameBuild,saveVersion,gameGuid,coverage,state}=record;
  return {matchId,gameId,revision,originalSha256,processorRevision,fingerprint,gameBuild,saveVersion,gameGuid,coverage,state,
    original:row.originalRecording??null,factsRef:row.statistics,slotMapping:row.playerMapping,
    opponentMapping:row.opponentMapping??[],recordedEvents:row.recordedEvents??null,extraction:row.extraction??row.canonical??null};
}

export function joinDeclaration(record:Data,payload:Data) {
  // 3a content revisions already bound the indexed payload. Ignore the
  // retired shadow payload, including when its bytes are still retained.
  if (record.schemaVersion===1 && record.kind==='DUEL_CONTRACT') {
    if (record.revision!==payload.revision) conflict();
    return {payload};
  }
  const expected=record.schemaVersion===1?record.revision:record.payloadDigest;
  if (expected!==payloadDigest(payload)) conflict();
  return {payload};
}

export function joinImport(record:Data|undefined,payload:Data) {
  if (record?.schemaVersion===2) joinDeclaration(record,payload);
  return payload;
}

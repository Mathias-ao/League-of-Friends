/**
 * Server-only access to today's evidence. No global cache. Reads participate
 * in the caller's transaction or checkpoint set, including revalidation.
 * A storage reference is never itself authority to reveal or settle a fact.
 */
import {BindingMismatch,resolveDeclaration,resolveReplay,gameKey,supportedRecording} from './evidenceReconciliation.js';
import {HttpsError} from 'firebase-functions/v2/https';
import type {DocumentReference, DocumentSnapshot, Transaction} from 'firebase-admin/firestore';
import {activeNativeStatisticsSource, NATIVE_SHARED_DELIVERY} from '../engines/activeNativeStatisticsSource.js';
import {decodeNativeDetailArtifact, type NativeDetailArtifact, type NativeDetailBinding} from '../engines/nativeStatisticsDetail.js';
import {decodeReplayStatistics} from './replayStatisticsStorage.js';
import {digest} from '../engines/nativeRecordingIntegration.js';
import * as logger from 'firebase-functions/logger';

type Data = FirebaseFirestore.DocumentData;
type Read = (ref: DocumentReference) => Promise<DocumentSnapshot>;
const sha = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);

export function replayFingerprint(original: unknown, revision: unknown): string | null {
  return sha(original) && sha(revision) ? original + ':' + revision : null;
}

// For writes, multi-document snapshots, superseded revisions and correction fences.
export function replayRef(game: DocumentReference, sourceId: string) {
  return game.collection('replaySources').doc(sourceId);
}
export const replayPath = (matchId:string, gameId:string, sourceId:string) =>
  'matches/'+matchId+'/games/'+gameId+'/replaySources/'+sourceId;

/** Distinguish an unavailable input from a measured zero. The fingerprint
 * identifies bytes and producer, never permission or per-measure qualification.
 * Older rows without producer identity retain their existing legacy gates. */
export function replayEvidence(sourceId:string, row:Data | undefined) {
  if (row?.state !== 'READY' || (row.sourceHash != null && row.sourceHash !== sourceId))
    return {kind:'REPLAY' as const, state:'PENDING' as const, fingerprint:null, source:null};
  const facts = row.matchFacts;
  return {kind:'REPLAY' as const, state:'READY' as const, source:row,
    fingerprint:replayFingerprint(row.sourceHash, row.processorRevision),
    gameBuild:facts?.headerFieldCandidates?.['de.build'] ?? null,
    saveVersion:facts?.game?.recordingVersion?.save_version ?? null,
    gameGuid:facts?.game?.guid ?? null};
}

/** The names every recording of a Game holds, current or replaced, with the player each was given to. For the Emperor's
 * review of names alone: they are evidence of what was seen, never of who somebody is. */
export async function readRecordedNames(game:DocumentReference){
  return (await game.collection('replaySources').select('playerMapping').get()).docs.map(row=>({sourceId:row.id,
    names:(row.data().playerMapping??[]) as {replaySlot:number;sourceName:string;playerId:string}[]}));
}

type DeclarationScope={snapshot:DocumentSnapshot;kind:string;visibility:DeclarationVisibility};
export function readEvidence(game:DocumentReference,sourceId:string,authority?:Transaction|Read):ReturnType<typeof readReplay>;
export function readEvidence(input:DeclarationScope,authority?:Transaction|Read):ReturnType<typeof resolveDeclaration>;
export async function readEvidence(scope:DocumentReference|DeclarationScope,
                                   key?:string|Transaction|Read,authority?:Transaction|Read){
  if('snapshot' in scope)return resolveDeclaration(scope.snapshot,scope.kind,scope.visibility,key as Transaction|Read);
  return readReplay(scope,key as string,authority);
}

async function readReplay(game:DocumentReference, sourceId:string, authority?:Transaction | Read) {
  const ref = replayRef(game, sourceId);
  const snapshot = await (typeof authority === 'function' ? authority(ref)
    : authority ? authority.get(ref) : ref.get());
  const row=snapshot.data();
  const evidence=replayEvidence(sourceId,row);
  const read:Read=typeof authority==='function'?authority:authority?r=>authority.get(r):r=>r.get();
  function pending(reason:string) {
    // Consumers taking a snapshot for a checkpoint must not see the
    // mismatched payload either. The underlying ref remains a read fence.
    const unavailable={id:snapshot.id,ref,exists:false,data:()=>undefined};
    return {ref,snapshot:unavailable,row:undefined,binding:{state:'PENDING',reason},...replayEvidence(sourceId,undefined)};
  }
  if (row?.state==='READY' && row.originalRecording?.sha256 && row.originalRecording.sha256!==sourceId)
    return pending('CORRUPT_ORIGINAL');
  if (row?.state==='READY' && !evidence.source) return pending('MISMATCH');
  let binding:Data|null=null;
  try {
    if (evidence.source && snapshot.ref?.firestore) binding=await resolveReplay(snapshot,read);
  } catch(error) {
    if (error instanceof BindingMismatch) return pending('MISMATCH');
    throw error;
  }
  if (binding?.state==='PENDING' && binding.reason!=='UNVERIFIED_PREDECESSOR') return pending(binding.reason==='VERSION'?'UNSUPPORTED_BUILD':binding.reason);
  if(evidence.source && (evidence.gameBuild!=null || evidence.saveVersion!=null) &&
      !supportedRecording(evidence.gameBuild,evidence.saveVersion))return pending('UNSUPPORTED_BUILD');
  // Pre-cutover inputs still pass through their independent legacy gates.
  // Never claim a verified fingerprint for a source without one.
  return {ref,snapshot,row,binding,...evidence};
}

// Held submissions never override an active source. Only the current receipt
// for this Game is authoritative, never a retained historical hold.
export async function readHeldEvidence(match:DocumentReference,game:DocumentReference,tx:Transaction){
  const current=(await tx.get(match.collection('recordingUpload').doc('current'))).data();
  if(current?.gameId!==game.id || !current?.uploadId)return false;
  const receipt=(await tx.get(game.collection('recordingIngress').doc(current.uploadId))).data();
  const held=receipt?.state==='PENDING_VERSION' && receipt.gameId===game.id && receipt.matchId===match.id &&
    sha(receipt.sourceHash) && receipt.original?.sha256===receipt.sourceHash;
  return held?(receipt.status==='UNSUPPORTED_GAME_SETTINGS'?'UNSUPPORTED_GAME_SETTINGS':'UNSUPPORTED_BUILD'):false;
}

export function isNativeEvidence(source:Data) {
  return source.nativePublicationVersion !== undefined ||
    source.recordedEvents?.datasetVersion === 'AOF_RECORDED_EVENTS_V1' ||
    source.statistics?.projectionDeliveryVersion === NATIVE_SHARED_DELIVERY;
}

// Native-looking evidence must never fall back to a legacy read on rejection.
export function qualifyReplay(matchId:string, gameId:string, match:Data, game:Data,
                              sourceId:string, source:Data | null | undefined, enabled:boolean, allowPending:boolean) {
  if (source?.state !== 'READY') return {kind:'PENDING' as const};
  if (!isNativeEvidence(source)) return {kind:'LEGACY' as const};
  const native = activeNativeStatisticsSource(matchId,gameId,match,game,sourceId,source,enabled,allowPending);
  return native ? {kind:'NATIVE' as const,native} : {kind:'PENDING' as const};
}

/** Storage repeats a request that gets no answer, but not one whose connection breaks off halfway through the file. Such
 * a passing error (a text code) is read again. A refusal (an HTTP status) is final. The log names no Game or player. */
async function download(file:any):Promise<Buffer> {
  const started=Date.now();
  for (let attempt=1;;attempt++) {
    try { return (await file.download())[0]; }
    catch (error) {
      const code=(error as {code?:unknown})?.code, again=typeof code==='string' && attempt<3 && Date.now()-started<10_000;
      logger.warn('Stored recording could not be read',{code:code??null,attempt,again});
      if (!again) throw error;
      await new Promise(resolve=>setTimeout(resolve,200*attempt));
    }
  }
}

/** Always pin native generations. Keep transport and verification errors
 * distinguishable so each existing callable can retain its error contract. */
export async function readNativeArtifact(bucket:any, meta:Data, binding:NativeDetailBinding,
                                         onDownloadError?:()=>Error) {
  let bytes:Buffer;
  try { bytes = await download(bucket.file(meta.path,{generation:String(meta.generation)})); }
  catch (error) { throw onDownloadError ? onDownloadError() : error; }
  return decodeNativeDetailArtifact(bytes,meta as NativeDetailArtifact,binding);
}

export async function readLegacyArtifact(bucket:any, meta:Data, pinGeneration:boolean, onInvalid:()=>Error) {
  const file = pinGeneration && meta.generation
    ? bucket.file(meta.path,{generation:String(meta.generation)}) : bucket.file(meta.path);
  const bytes = await download(file);
  try { return decodeReplayStatistics(bytes,meta); }
  catch { throw onInvalid(); }
}

export async function readRetainedArtifact(bucket:any, meta:Data):Promise<Buffer> {
  let bytes:Buffer;
  try { bytes = await download(bucket.file(meta.path,{generation:String(meta.generation)})); }
  catch { throw new HttpsError('data-loss','Pinned native source artifact could not be read.'); }
  if (bytes.length !== meta.bytes || digest(bytes) !== meta.sha256) {
    logger.error('Stored recording differs from its record',{bytes:bytes.length,expectedBytes:meta.bytes});
    throw new HttpsError('data-loss','Pinned native source artifact failed integrity verification.');
  }
  return bytes;
}

// Publication and enrichment have an independent compressed-byte budget.
export async function readImmutable(bucket:any, entry:Data, maxBytes:number) {
  if (!Number.isSafeInteger(entry.bytes) || entry.bytes<1 || entry.bytes>maxBytes)
    throw new HttpsError('failed-precondition','Native artifact exceeds publication limits.');
  return readRetainedArtifact(bucket,entry);
}

export async function readEnrichedStatistics(bucket:any, selected:Data, sourceId:string) {
  const bytes=await readImmutable(bucket,selected.statistics,48*1024*1024);
  return decodeNativeDetailArtifact(bytes,selected.statistics as NativeDetailArtifact,{
    sourceHash:sourceId,eventsSha256:selected.recordedEvents.sha256,extractionRunId:selected.extractionRevision,
  });
}

// Existing commands batch reads, use query limits and write through the same
// refs. Keep that transaction shape. Labels are internal, never access grants.
export type DeclarationVisibility = 'OWNER' | 'PARTICIPANTS' | 'RESTRICTED' | 'LEAGUE';
function declaration<K extends string>(kind:K, store:string, visibility:DeclarationVisibility) {
  function from<T>(snapshot:{data():T}) {
    return {kind, visibility, payload:snapshot.data()};
  }
  async function verified(snapshot:DocumentSnapshot,tx?:Transaction|Read) {
    if (snapshot.ref?.firestore) {
      // An incomplete inscription cannot open the book, even if a stale
      // completion binding is still present.
      if (kind==='FIRST_INSCRIPTION' && snapshot.data()?.status!=='COMPLETED') return from(snapshot);
      await readEvidence({snapshot,kind,visibility},tx);
    }
    return from(snapshot);
  }
  async function checked<T extends DocumentSnapshot|FirebaseFirestore.QuerySnapshot=DocumentSnapshot>(pending:Promise<T>,tx?:Transaction) {
    const snapshot=await pending;
    if ('docs' in snapshot) await Promise.all(snapshot.docs.map(d=>verified(d,tx)));
    else await verified(snapshot,tx);
    return snapshot;
  }
  return {
    store, from, verified, checked,
    collection:(parent:Pick<DocumentReference,'collection'>) => parent.collection(store),
    path:(id:string) => store+'/'+id,
    async read(ref:DocumentReference, tx?:Transaction) {
      return verified(tx ? await tx.get(ref) : await ref.get(),tx);
    },
  };
}

export const declarations = {
  result:declaration('RESULT_CLAIM','resultSubmissions','PARTICIPANTS'),
  dispute:declaration('RESULT_DISPUTE','resultDisputes','RESTRICTED'),
  occurrence:declaration('OCCURRENCE_DECISION','occurrence','RESTRICTED'),
  witness:declaration('OCCURRENCE_ATTESTATION','occurrenceAttestations','RESTRICTED'),
  roundTable:declaration('ROUND_TABLE','warmupChallenges','RESTRICTED'),
  reckoning:declaration('RECKONING','battleReckonings','RESTRICTED'),
  // F13 owns the switch to LEAGUE. Never take visibility from submitted data.
  council:declaration('COUNCIL_SPEECH','privateCouncil','RESTRICTED'),
  seal:declaration('COUNCIL_SEAL','privateCouncil','OWNER'),
  chronicle:declaration('CHRONICLE_RESPONSE','socialV1InvitationSlots','RESTRICTED'),
  inscription:declaration('FIRST_INSCRIPTION','chronicleInscriptions','OWNER'),
  challenge:declaration('CHALLENGE','challenges','PARTICIPANTS'),
  duel:declaration('DUEL_CONTRACT','warRoomContracts','RESTRICTED'),
};

export function occurrenceRef(match:DocumentReference) {
  return declarations.occurrence.collection(match).doc('current');
}

export function occurrencePath(matchId:string) {
  return 'matches/'+matchId+'/occurrence/current';
}

// Preserve published keys exactly. Some callers already reject GUIDs over
// 500 bytes. Result resolution and reviewed publication cap the encoded key.
// Journal entries already contain the encoded key and must never be re-encoded.
const claims = 'recordingGameClaims';
export function gameClaimKey(guid:string, mode:'full'|'capped') {
  const hex=Buffer.from(guid).toString('hex');
  return mode==='capped' ? hex.slice(0,1000) : hex;
}

export function gameClaimRef(db:FirebaseFirestore.Firestore, key:string) {
  return db.collection(claims).doc(key);
}

export function gameClaimPath(guid:string) {
  return claims+'/'+gameClaimKey(guid,'full');
}

// Selected enrichment remains separate from native publication. It is never a fallback for a failed native read.
const gameStores = {
  validation:'nativeReplayValidations', publication:'nativeReplayPublications',
  supplements:'evidenceEnrichments', selection:'evidenceEnrichmentControl',
} as const;

export function evidenceStore(game:DocumentReference, kind:keyof typeof gameStores) {
  return game.collection(gameStores[kind]);
}

import {isOriginalAt,type OriginalRecording} from '../engines/originalRecording.js';
import {holdEvidence} from './evidenceWriter.js';
import {readEvidence} from './evidenceReader.js';
import {createHash,randomUUID} from 'node:crypto';
import {Timestamp,type Firestore,type Transaction,type DocumentReference} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {normalizeReplayName} from './steamProfile.js';
import {seasonIsClosed,assertSeasonOpen} from './seasonLock.js';
import {assertMatchPlayOpened,matchPlayWindow} from './eventTiming.js';
export function assertRecordingBattleOpen(match:any,game:any){
 if(!match||!game||!['READY','ACTIVE','AWAITING_CONFIRMATION','COMPLETED','DISPUTED'].includes(match.status)||
  ['CANCELLED','VOID','SUPERSEDED','REMAKE','NO_CONTEST'].includes(game.status)||match.replacementMatchId||match.supersededAt||match.supersededByMatchIds?.length)
  throw new HttpsError('failed-precondition','This original Battle is cancelled, superseded or unavailable for recording submission. Open the current assignment; do not retarget an old recording.');
}
export type RecordingActor={authUid:string;playerId:string;role:string};
export type RecordingAuthority={match:any;game:any;window:ReturnType<typeof matchPlayWindow>};
export type RecordingIngressLease={owner:string;ref:DocumentReference;sourceHash:string;expiresAt?:number};
const authorityDigest=({match,game,window}:RecordingAuthority)=>createHash('sha256').update(JSON.stringify({
 window,
 match:Object.fromEntries(['seasonId','eventId','format','participants','gameConfigSnapshot','scoringSnapshot','playOpensAt','playClosesAt','timingPolicy','startersConfirmedBy','recordingPolicy'].map(key=>[key,match[key]??null])),
 game:Object.fromEntries(['players','gameConfigSnapshot','replayParticipantBindings'].map(key=>[key,game[key]??null]))
})).digest('hex');
export const DEFERRED_RECORDING_INGRESS='AOF_RECORDING_UPLOAD_V1';
const LEASE_MS=7*60_000;
type RecordingState='RECEIVING'|'RECEIVED'|'PROCESSING'|'READY'|'PENDING_VERSION'|'FAILED'|'CANCELLED';
interface RecordingSubmission {
  modelVersion:typeof DEFERRED_RECORDING_INGRESS;
  state:RecordingState;
  status?:string;
  actor:RecordingActor;
  actorUid:string;
  matchId:string;
  gameId:string;
  fileName:string;
  mode:'NATIVE_UPLOAD_V1'|'LEGACY';
  sourceHash:string;
  /** Null after names were confirmed, until the reading starts. */
  authorityDigest:string|null;
  original:OriginalRecording|null;
  receivedAt:Timestamp;
  owner:string|null;
  leaseUntil:Timestamp|null;
  attempts:number;
  message?:string|null;
  /** Why it failed. Receipts from before 28 December 2026 have none. */
  failureCode?:RecordingFailureCode|null;
  /** The names in a recording that recognised nobody. Server only, for the Emperor's review. */
  recordedNames?:RecordedName[]|null;
}
export interface RecordedName {replaySlot:number;sourceName:string}
/** One name in a recording, confirmed by the Emperor for one Game. It never recognises anyone in another Game. */
export interface NameBinding {sourceName?:string;sourceNameNormalized:string;playerId:string}
/** The starter a name of a recording was confirmed for. Capitals and spaces make no difference, unless two starters of the
 * Game are told apart by nothing else: then only the exact spelling is confirmed. */
export function confirmedStarter(bindings:readonly NameBinding[]|undefined,sourceName:string):string|undefined{
  const alike=(bindings??[]).filter(name=>name.sourceNameNormalized===normalizeReplayName(sourceName));
  return (alike.length>1?alike.find(name=>name.sourceName===sourceName.trim()):alike[0])?.playerId;
}
/** Whether the names confirmed for a Game give a name of this recording to somebody else than its mapping does. */
export const namesContradict=(bindings:readonly NameBinding[]|undefined,mapping:readonly {sourceName:string;playerId:string}[]|undefined)=>
  (mapping??[]).some(row=>(confirmedStarter(bindings,row.sourceName)??row.playerId)!==row.playerId);
/** The names of the newest upload of a Game, if it recognised nobody. */
export async function unrecognisedNames(tx:Transaction,db:Firestore,matchId:string,gameId:string):Promise<string[]>{
  const record=(await currentReceipt(ref=>tx.get(ref),db,matchId))?.data() as RecordingSubmission|undefined;
  return record?.gameId===gameId?(record.recordedNames??[]).map(row=>row.sourceName):[];
}
export type RecordingFailureCode='NAMES_UNRESOLVED'|'ROSTER_DIFFERS'|'INTERRUPTED'|'INVALID_FILE'|'PROCESSING_FAILED';
const active=(record:RecordingSubmission)=>['RECEIVING','RECEIVED','PROCESSING'].includes(record.state);
const pointer=(db:Firestore,matchId:string)=>db.collection('matches').doc(matchId).collection('recordingUpload').doc('current');
const receiptRef=(db:Firestore,matchId:string,gameId:string,id:string)=>db.collection('matches').doc(matchId)
  .collection('games').doc(gameId).collection('recordingIngress').doc(id);
function receipt(id:string,record:RecordingSubmission,actor:RecordingActor){
  const ownsUpload=actor.role==='ADMIN'||actor.authUid===record.actorUid;
  return {success:true,uploadId:id,matchId:record.matchId,gameId:record.gameId,state:record.state,
    ...(record.state==='PENDING_VERSION'?{status:record.status??'UNSUPPORTED_BUILD',availability:'PENDING'}:{}),
    receivedAt:record.receivedAt.toMillis(),...(ownsUpload?{fileName:record.fileName}:{}),canCancel:active(record)&&ownsUpload,
    message:record.message??null};
}

/** Late Special review can use a retained original when the native parser
 * could not publish it. The original proves no measurements on its own. */
export async function currentSpecialReviewOriginal(matchRef:DocumentReference,gameId:string,match:any,game:any,tx?:Transaction){
  if(match.warmupChallenge?.mode!=='SPECIAL'||!['READY','ACTIVE','AWAITING_CONFIRMATION'].includes(match.status)||
    match.canonicalResult||game.canonicalResult||game.activeReplayStatisticsId||
    match.activeResultDisputeId||game.activeResultDisputeId)return null;
  const window=matchPlayWindow(match);
  if(!window.opensAt||!window.closesAt)return null;
  const read=(ref:DocumentReference)=>tx?tx.get(ref):ref.get();
  const head=(await read(matchRef.collection('recordingUpload').doc('current'))).data();
  if(head?.gameId!==gameId||typeof head.uploadId!=='string')return null;
  const record=(await read(matchRef.collection('games').doc(gameId).collection('recordingIngress').doc(head.uploadId))).data() as RecordingSubmission|undefined;
  const original=record?.original;
  if(record?.modelVersion!==DEFERRED_RECORDING_INGRESS||!['FAILED','PENDING_VERSION'].includes(record.state)||record.mode!=='NATIVE_UPLOAD_V1'||
    record.attempts<1||record.matchId!==matchRef.id||record.gameId!==gameId||!original||
    !/^[a-f0-9]{64}$/.test(record.sourceHash)||record.sourceHash!==original.sha256||
    !isOriginalAt(original,`native-replay-evidence/${matchRef.id}/${gameId}/${record.sourceHash}/source.aoe2record`)||
    !/^\d+$/.test(original.generation)||record.authorityDigest!==authorityDigest({match,game,window}))return null;
  return {uploadId:head.uploadId as string,fileName:record.fileName,original,window};
}

/** A bound, immutable original admits testimony while the parser runs. */
export async function hasCurrentDurableRecordingOriginal(matchRef:DocumentReference,match:any,tx:Transaction) {
  const head=(await tx.get(matchRef.collection('recordingUpload').doc('current'))).data();
  if (typeof head?.gameId!=='string' || typeof head.uploadId!=='string' ||
      !head.gameId || !head.uploadId || head.gameId.includes('/') || head.uploadId.includes('/')) return false;
  const gameRef=matchRef.collection('games').doc(head.gameId);
  const [gameSnapshot,receiptSnapshot]=await Promise.all([
    tx.get(gameRef),tx.get(gameRef.collection('recordingIngress').doc(head.uploadId)),
  ]);
  const game=gameSnapshot.data(),record=receiptSnapshot.data() as RecordingSubmission|undefined;
  const original=record?.original;
  if (!game || ['CANCELLED','VOID','SUPERSEDED','REMAKE','NO_CONTEST'].includes(game.status) ||
      record?.modelVersion!==DEFERRED_RECORDING_INGRESS || !['RECEIVED','PROCESSING','READY'].includes(record.state) ||
      record.matchId!==matchRef.id || record.gameId!==gameRef.id || !original ||
      !/^[a-f0-9]{64}$/.test(record.sourceHash) || record.sourceHash!==original.sha256 ||
      typeof original.generation!=='string' || !/^\d+$/.test(original.generation) ||
      !Number.isSafeInteger(original.bytes) || original.bytes<1) return false;
  const key=`${matchRef.id}/${gameRef.id}/${record.sourceHash}`;
  if (!isOriginalAt(original,`native-replay-evidence/${key}/source.aoe2record`) &&
      !isOriginalAt(original,`replay-evidence/${key}/original-recording`)) return false;
  if (record.authorityDigest!==authorityDigest({match,game,window:matchPlayWindow(match)})) return false;
  return record.state!=='READY' || await isCurrentRecordingSource(tx,matchRef.id,gameSnapshot);
}

async function isCurrentRecordingSource(tx:Transaction,matchId:string,gameSnapshot:FirebaseFirestore.DocumentSnapshot) {
  const game=gameSnapshot.data();
  const hash=game?.activeReplayStatisticsId;
  if (!game || !['READY','AWAITING_CONFIRMATION','COMPLETED'].includes(game.status) ||
      game.activeResultDisputeId || typeof hash!=='string' || !/^[a-f0-9]{64}$/.test(hash) ||
      game.replayStatisticsState!=='READY' || !Number.isSafeInteger(game.replayStatisticsRevision) ||
      game.replayStatisticsRevision<1) return false;
  const source=(await readEvidence(gameSnapshot.ref,hash,tx)).source;
  return source?.state==='READY' && source.matchId===matchId && source.gameId===gameSnapshot.id &&
    source.sourceHash===hash && source.replayStatisticsRevision===game.replayStatisticsRevision;
}

/** Older synchronous imports can have a published source without an original receipt. */
export async function hasCurrentPublishedRecording(matchRef:DocumentReference,tx:Transaction) {
  const games=await tx.get(matchRef.collection('games'));
  const ready=await Promise.all(games.docs.map(game=>isCurrentRecordingSource(tx,matchRef.id,game)));
  return ready.some(Boolean);
}

async function playWindow(tx:Transaction,db:Firestore,match:any){
 const event=match.scoringSnapshot?.rules?.act==='WARMUP'&&!(match.playOpensAt instanceof Timestamp)&&match.eventId
  ?(await tx.get(db.collection('events').doc(match.eventId))).data():undefined;
 return matchPlayWindow(match,event);
}
async function readAuthority(db:Firestore,tx:Transaction,matchId:string,gameId:string,actor:RecordingActor){
 const matchRef=db.collection('matches').doc(matchId),gameRef=matchRef.collection('games').doc(gameId);
 const [match,game,player,link]=await Promise.all([tx.get(matchRef),tx.get(gameRef),tx.get(db.collection('players').doc(actor.playerId)),tx.get(db.collection('authLinks').doc(actor.authUid))]);
 assertRecordingBattleOpen(match.data(),game.data());
 if(player.data()?.membershipStatus!=='ACTIVE'||link.data()?.playerId!==actor.playerId||
  !(game.data()?.players??[]).some((p:any)=>p.playerId===actor.playerId)&&player.data()?.role!=='ADMIN'||actor.role==='ADMIN'&&player.data()?.role!=='ADMIN')throw new HttpsError('permission-denied','Recording authority changed. Sign in and open the original Battle again.');
 const battle=match.data()!,round=game.data()!;
 const window=await playWindow(tx,db,battle);
 assertMatchPlayOpened({playOpensAt:window.opensAt});
 return {match:battle,game:round,window,gameRef};
}
/** Store exactly one live receipt per Battle. The Game-side receipt joins the existing
 * evidence fence and survives failure or cancellation, protecting possible offline play. */
export async function beginRecordingSubmission(db:Firestore,input:{
  matchId:string;gameId:string;actor:RecordingActor;fileName:string;sourceHash:string;receivedAt:number;
  mode:RecordingSubmission['mode'];deferred:boolean;preflight:RecordingAuthority;
}){
  const {matchId,gameId,actor,sourceHash,preflight,deferred}=input,id=randomUUID();
  const current=pointer(db,matchId),ref=receiptRef(db,matchId,gameId,id);
  return db.runTransaction(async tx=>{
    const [authority,head]=await Promise.all([readAuthority(db,tx,matchId,gameId,actor),tx.get(current)]);
    if(authorityDigest(authority)!==authorityDigest(preflight))
      throw new HttpsError('aborted','Battle orders changed while the recording was sent. Open the original Battle again.');
    if(authority.game.canonicalResult&&authority.game.activeReplayStatisticsId!==sourceHash&&!(actor.role==='ADMIN'&&authority.game.activeResultDisputeId))
      throw new HttpsError('failed-precondition','Open a correction before replacing an accepted recording.');
    const headData=head.data(),previousRef=headData?receiptRef(db,matchId,headData.gameId,headData.uploadId):null;
    const previous=previousRef?(await tx.get(previousRef)).data() as RecordingSubmission|undefined:undefined;
    // A held player submission must not short-circuit an authorized correction.
    const correction=actor.role==='ADMIN'&&authority.game.activeResultDisputeId;
    if(!correction&&previous?.state==='PENDING_VERSION'&&previous.gameId===gameId&&previous.sourceHash===sourceHash)
      return {receipt:receipt(previousRef!.id,previous,actor),lease:null};
    if(previous&&active(previous)){
      const currentLease=previous.state==='RECEIVED'||!!previous.original||Number(previous.leaseUntil?.toMillis())>Date.now();
      if(currentLease){
        if(deferred&&previous.gameId===gameId&&previous.sourceHash===sourceHash)
          return {receipt:receipt(previousRef!.id,previous,actor),lease:null};
        throw new HttpsError('already-exists','A recording is already being processed for this Battle.');
      }
      tx.update(previousRef!,{state:'FAILED',failureCode:'INTERRUPTED',finishedAt:Timestamp.now(),message:'The upload was interrupted. You can try the original recording again.'});
    }
    if(deferred&&previous?.state==='READY'&&previous.gameId===gameId&&previous.sourceHash===sourceHash&&authority.game.activeReplayStatisticsId===sourceHash)
      return {receipt:receipt(previousRef!.id,previous,actor),lease:null};
    // Only a deferred upload can wait. One read at once would be published behind the lock.
    if(!deferred)await assertSeasonOpen(row=>tx.get(row),authority.match.seasonId,db);
    const owner=randomUUID(),expiresAt=Date.now()+LEASE_MS;
    const record:RecordingSubmission={modelVersion:DEFERRED_RECORDING_INGRESS,
      state:deferred?'RECEIVING':'PROCESSING',matchId,gameId,
      actor:{authUid:actor.authUid,playerId:actor.playerId,role:actor.role},actorUid:actor.authUid,
      fileName:input.fileName,sourceHash,mode:input.mode,original:null,authorityDigest:authorityDigest(authority),
      receivedAt:Timestamp.fromMillis(input.receivedAt),owner,
      leaseUntil:Timestamp.fromMillis(expiresAt),attempts:deferred?0:1};
    tx.create(ref,record);
    tx.set(current,{gameId,uploadId:id});
    return {receipt:receipt(id,record,actor),lease:{owner,ref,sourceHash,expiresAt}};
  });
}

/** Attach the exact immutable generation after storage succeeds. Reserving
 * first makes the original Battle roster ineligible for replacement even
 * while Storage is writing. Cancellation and expiry fence this transition. */
export async function attachRecordingOriginal(db:Firestore,lease:RecordingIngressLease,actor:RecordingActor,original:OriginalRecording){
  return db.runTransaction(async tx=>{
    const record=(await tx.get(lease.ref)).data() as RecordingSubmission|undefined;
    if(record?.state!=='RECEIVING'||record.owner!==lease.owner||record.actorUid!==actor.authUid||
      record.sourceHash!==original.sha256||record.sourceHash!==lease.sourceHash||
      !(Number(record.leaseUntil?.toMillis())>Date.now()))throw new HttpsError('aborted','The recording receipt changed before it could be saved.');
    const [head,authority]=await Promise.all([
      tx.get(pointer(db,record.matchId)),readAuthority(db,tx,record.matchId,record.gameId,actor),
    ]);
    if(head.data()?.uploadId!==lease.ref.id||head.data()?.gameId!==record.gameId||
      record.authorityDigest!==authorityDigest(authority))throw new HttpsError('aborted','Battle orders changed while the recording was sent.');
    const updated={state:'RECEIVED' as const,original,owner:null,leaseUntil:null};
    tx.update(lease.ref,updated);
    return receipt(lease.ref.id,{...record,...updated},actor);
  });
}

const HELD_BY_SEASON='Recording saved. This Season is closed. It will be read if the Season is reopened.';
async function currentReceipt(read:(ref:DocumentReference)=>Promise<FirebaseFirestore.DocumentSnapshot>,db:Firestore,matchId:string){
  const head=(await read(pointer(db,matchId))).data();
  if(typeof head?.gameId!=='string'||typeof head.uploadId!=='string')return null;
  const row=await read(receiptRef(db,matchId,head.gameId,head.uploadId));
  return row.exists?row:null;
}
/** What a page may tell about the newest upload of a Battle. Never its file name or uploader. */
export interface UploadState {gameId:string;sourceHash:string;state:'PROCESSING'|'PENDING_VERSION'|'FAILED';code:string|null}
export async function currentUploadState(db:Firestore,matchId:string):Promise<UploadState|null>{
  const record=(await currentReceipt(ref=>ref.get(),db,matchId))?.data() as RecordingSubmission|undefined;
  if(!record||record.state==='READY'||record.state==='CANCELLED')return null;
  const {gameId,sourceHash}=record,at=(state:UploadState['state'],code:string|null=null)=>({gameId,sourceHash,state,code});
  if(record.state==='PENDING_VERSION')return at('PENDING_VERSION',record.status==='UNSUPPORTED_GAME_SETTINGS'?'SETTINGS_UNSUPPORTED':'VERSION_UNSUPPORTED');
  if(record.state==='FAILED')return at('FAILED',record.failureCode??'OTHER');
  // Nobody is working on an upload that broke off before its file was saved.
  return record.state==='RECEIVING'&&!(Number(record.leaseUntil?.toMillis())>Date.now())?at('FAILED','INTERRUPTED'):at('PROCESSING');
}
/** A recording that is being received or read, whose result a closing Season would miss. */
export async function pendingRecording(read:(ref:DocumentReference)=>Promise<FirebaseFirestore.DocumentSnapshot>,db:Firestore,matchId:string){
  const record=(await currentReceipt(read,db,matchId))?.data() as RecordingSubmission|undefined;
  // An upload that broke off holds no original, and its lease shows that nobody is working on it.
  return !!record&&active(record)&&(!!record.original||Number(record.leaseUntil?.toMillis())>Date.now());
}
/** Clearing the message is the write that starts the normal processing. */
export async function releaseSeasonRecording(db:Firestore,matchId:string){
  await db.runTransaction(async tx=>{
    const row=await currentReceipt(ref=>tx.get(ref),db,matchId);
    if(row?.data()?.state==='RECEIVED'&&row.data()!.message===HELD_BY_SEASON)tx.update(row.ref,{message:null});
  });
}

/** Names were confirmed: a kept original that waited for them, or that they now contradict, is read again without another
 * upload. Reads first; the returned step writes. Null when nothing has to be read again. */
export async function rereadAfterNames(tx:Transaction,db:Firestore,matchId:string,gameId:string,game:any,activeMapping:any[]|undefined){
  const row=await currentReceipt(ref=>tx.get(ref),db,matchId),record=row?.data() as RecordingSubmission|undefined;
  if(!row||!record||record.gameId!==gameId)return null;
  if(active(record)&&(record.original||Number(record.leaseUntil?.toMillis())>Date.now()))
    throw new HttpsError('failed-precondition','A recording of this Battle is being read. Confirm the names when it has finished.');
  const waited=record.state==='FAILED'&&record.failureCode==='NAMES_UNRESOLVED';
  const contradicted=record.state==='READY'&&record.sourceHash===game.activeReplayStatisticsId&&namesContradict(game.replayParticipantBindings,activeMapping);
  if(!record.original||record.mode!=='NATIVE_UPLOAD_V1'||!waited&&!contradicted)return null;
  // The digest depends on the key order of stored maps, so it is only ever taken from what was read: at the claim.
  return ()=>{tx.update(row.ref,{state:'RECEIVED',attempts:0,owner:null,leaseUntil:null,message:null,failureCode:null,authorityDigest:null});};
}

/** Reclaim after a timed-out invocation. Live duplicate deliveries retry later. */
export async function claimRecordingSubmission(db:Firestore,ref:DocumentReference){
  const owner=randomUUID(),now=Date.now();
  return db.runTransaction(async tx=>{
    const record=(await tx.get(ref)).data() as RecordingSubmission|undefined;
    if(!record||record.modelVersion!==DEFERRED_RECORDING_INGRESS||!record.original||!active(record))return null;
    const head=(await tx.get(pointer(db,record.matchId))).data();
    if(head?.uploadId!==ref.id||head.gameId!==record.gameId)return null;
    if(record.state==='PROCESSING'&&Number(record.leaseUntil?.toMillis())>now)
      throw new HttpsError('aborted','The recording has an active processing lease.');
    // Keep the original waiting behind the Season's lock. Reopening releases it. The message is written once,
    // because every write to a waiting receipt calls this again.
    const matchRef=db.collection('matches').doc(record.matchId),match=(await tx.get(matchRef)).data();
    if(await seasonIsClosed(row=>tx.get(row),match?.seasonId,db)){
      if(record.state==='RECEIVED'&&record.message!==HELD_BY_SEASON)tx.update(ref,{message:HELD_BY_SEASON});
      return null;
    }
    const attempts=record.attempts+1;
    if(attempts>3){
      tx.update(ref,{state:'FAILED',failureCode:'INTERRUPTED',finishedAt:Timestamp.fromMillis(now),message:'Processing was interrupted. Try the original recording again.'});
      return null;
    }
    const expiresAt=now+LEASE_MS;
    let digest=record.authorityDigest;
    if(!digest){
      const game=(await tx.get(matchRef.collection('games').doc(record.gameId))).data();
      if(!match||!game)return null;
      digest=authorityDigest({match,game,window:await playWindow(tx,db,match)});
    }
    tx.update(ref,{state:'PROCESSING',owner,attempts,leaseUntil:Timestamp.fromMillis(expiresAt),authorityDigest:digest});
    return {record:{...record,attempts,authorityDigest:digest},lease:{ref,owner,sourceHash:record.sourceHash,expiresAt}};
  });
}

/** Terminal for trigger delivery. Only an owner-authorized operation may later
 * move a retained receipt back to RECEIVED, with a fresh attempt budget. */
export async function holdRecordingVersion(db:Firestore,lease:RecordingIngressLease,saved?:OriginalRecording,settings=false){
  return db.runTransaction(async tx=>{
    const record=(await tx.get(lease.ref)).data() as RecordingSubmission|undefined;
    if(record?.state!=='PROCESSING'||record.owner!==lease.owner||record.sourceHash!==lease.sourceHash)return null;
    const original=record.original??saved;
    if(!original||original.sha256!==record.sourceHash)throw new HttpsError('data-loss','Missing retained recording.');
    const held={state:'PENDING_VERSION' as const,status:settings?'UNSUPPORTED_GAME_SETTINGS':'UNSUPPORTED_BUILD',owner:null,leaseUntil:null,original,
      message:settings?"Recording saved. Unsupported game settings. The Emperor can confirm the result.":"Your recording is saved. This game version isn't supported yet."};
    tx.update(lease.ref,held);
    holdEvidence(tx,db,record,original,held.status);
    return receipt(lease.ref.id,{...record,...held},record.actor);
  });
}

export async function failRecordingSubmission(db:Firestore,lease:RecordingIngressLease,message:string,retry=false,failureCode:RecordingFailureCode='PROCESSING_FAILED',recordedNames?:RecordedName[]){
  return db.runTransaction(async tx=>{
    const record=(await tx.get(lease.ref)).data();
    if(!record||!['PROCESSING','RECEIVING'].includes(record.state)||record.owner!==lease.owner)return false;
    tx.update(lease.ref,retry?{state:'RECEIVED',owner:null,leaseUntil:null}:{state:'FAILED',failureCode,...(recordedNames?{recordedNames}:{}),message,finishedAt:Timestamp.now()});
    return true;
  });
}

export async function currentRecordingSubmission(db:Firestore,matchId:string,actor:RecordingActor,cancelId?:string){
  return db.runTransaction(async tx=>{
    const matchRef=db.collection('matches').doc(matchId);
    const [match,player,link,head]=await Promise.all([tx.get(matchRef),tx.get(db.collection('players').doc(actor.playerId)),
      tx.get(db.collection('authLinks').doc(actor.authUid)),tx.get(pointer(db,matchId))]);
    if(!match.exists||player.data()?.membershipStatus!=='ACTIVE'||player.data()?.role!==actor.role||
      link.data()?.playerId!==actor.playerId||actor.role!=='ADMIN'&&
      !(match.data()?.participants??[]).some((p:{playerId:string})=>p.playerId===actor.playerId))
      throw new HttpsError('permission-denied','An active Battle participant or the Emperor is required.');
    const headData=head.data();
    if(!headData)return null;
    const ref=receiptRef(db,matchId,headData.gameId,headData.uploadId);
    const record=(await tx.get(ref)).data() as RecordingSubmission|undefined;
    if(!record)return null;
    if(!cancelId){
      if(record.state==='RECEIVING'&&!(Number(record.leaseUntil?.toMillis())>Date.now())){
        const message='The recording was interrupted before receipt. Try the original recording again.';
        tx.update(ref,{state:'FAILED',failureCode:'INTERRUPTED',message,finishedAt:Timestamp.now()});
        return receipt(ref.id,{...record,state:'FAILED',message},actor);
      }
      return receipt(ref.id,record,actor);
    }
    if(cancelId!==ref.id)throw new HttpsError('failed-precondition','This recording submission has been replaced.');
    if(record.actorUid!==actor.authUid&&actor.role!=='ADMIN')
      throw new HttpsError('permission-denied','Only the uploader or the Emperor may cancel this submission.');
    if(!active(record))return receipt(ref.id,record,actor);
    tx.update(ref,{state:'CANCELLED',finishedAt:Timestamp.now(),leaseUntil:null});
    return receipt(ref.id,{...record,state:'CANCELLED'},actor);
  });
}
/** What became of one's own upload of exactly this file for this Game, for a page that lost the answer: the newest receipt,
 * also when another upload has replaced it since. Null: nothing was received
 * from this player. If another player had already sent the same file, only the newest upload of the Battle tells of it. */
export async function ownRecordingSubmission(db:Firestore,matchId:string,gameId:string,sourceHash:string,actor:RecordingActor){
  // First as everyone may ask. It also ends an upload that broke off, and refuses who may not ask at all.
  await currentRecordingSubmission(db,matchId,actor);
  const rows=await db.collection('matches').doc(matchId).collection('games').doc(gameId).collection('recordingIngress').where('sourceHash','==',sourceHash).get();
  const own=rows.docs.map(row=>({id:row.id,record:row.data() as RecordingSubmission}))
    .filter(({record})=>record.modelVersion===DEFERRED_RECORDING_INGRESS&&record.actorUid===actor.authUid)
    .sort((a,b)=>b.record.receivedAt.toMillis()-a.record.receivedAt.toMillis()||(a.id<b.id?1:-1))[0];
  return own?receipt(own.id,own.record,actor):null;
}
/** A durable reservation precedes worker/storage work. Failed or timed-out
 * ingress remains evidence of possible play; expiry alone never permits redraw. */
export async function reserveLegacyRecordingIngress(db:Firestore,matchId:string,gameId:string,actor:RecordingActor,sourceHash:string,preflight?:RecordingAuthority){
 const owner=randomUUID(),ref=db.collection('matches').doc(matchId).collection('games').doc(gameId).collection('recordingIngress').doc(owner);
 await db.runTransaction(async tx=>{const authority=await readAuthority(db,tx,matchId,gameId,actor);
  if(preflight&&authorityDigest(preflight)!==authorityDigest(authority))throw new HttpsError('aborted','Original Battle authority changed before recording reservation. Open the original Battle again and retry.');
  tx.create(ref,{owner,sourceHash,actorUid:actor.authUid,authorityDigest:authorityDigest(authority),state:'PROCESSING',startedAt:Timestamp.now(),modelVersion:'AOF_LEGACY_RECORDING_INGRESS_1'});});
 return {owner,ref,sourceHash};
}
export async function readOwnedRecordingIngress(db:Firestore,tx:Transaction,matchId:string,gameId:string,actor:RecordingActor,ingress:RecordingIngressLease){
 const authority=await readAuthority(db,tx,matchId,gameId,actor),snapshot=await tx.get(ingress.ref),record=snapshot.data();
 if(record?.owner!==ingress.owner||record?.sourceHash!==ingress.sourceHash||record?.actorUid!==actor.authUid||record?.state!=='PROCESSING')throw new HttpsError('aborted','Recording ingress authority changed; preserve the original and retry.');
 if(record.modelVersion===DEFERRED_RECORDING_INGRESS&&!(Number(record.leaseUntil?.toMillis())>Date.now()))
   throw new HttpsError('aborted','Recording processing lease expired.');
 if(record.authorityDigest!==authorityDigest(authority))throw new HttpsError('aborted','Original Battle roster, configuration or playing window changed during analysis. Preserve the original recording and retry its reviewed path.');
 return {...authority,original:record.original??null};
}

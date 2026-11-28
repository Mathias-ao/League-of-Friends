import {createHash,randomUUID} from 'node:crypto';
import {Timestamp,type Firestore,type Transaction,type DocumentReference} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {assertMatchPlayOpened,matchPlayWindow} from './eventTiming.js';
export function assertRecordingBattleOpen(match:any,game:any){
 if(!match||!game||!['READY','ACTIVE','AWAITING_CONFIRMATION','COMPLETED','DISPUTED'].includes(match.status)||
  ['CANCELLED','VOID','SUPERSEDED','REMAKE','NO_CONTEST'].includes(game.status)||match.replacementMatchId||match.supersededAt||match.supersededByMatchIds?.length)
  throw new HttpsError('failed-precondition','This original Battle is cancelled, superseded or unavailable for recording submission. Open the current assignment; do not retarget an old recording.');
}
type Actor={authUid:string;playerId:string;role:string};
type RecordingAuthority={match:any;game:any;window:ReturnType<typeof matchPlayWindow>};
const authorityDigest=({match,game,window}:RecordingAuthority)=>createHash('sha256').update(JSON.stringify({
 window,
 match:Object.fromEntries(['seasonId','eventId','format','participants','gameConfigSnapshot','scoringSnapshot','playOpensAt','playClosesAt','timingPolicy','startersConfirmedBy'].map(key=>[key,match[key]??null])),
 game:Object.fromEntries(['players','gameConfigSnapshot','replayParticipantBindings'].map(key=>[key,game[key]??null]))
})).digest('hex');
async function readAuthority(db:Firestore,tx:Transaction,matchId:string,gameId:string,actor:Actor){
 const matchRef=db.collection('matches').doc(matchId),gameRef=matchRef.collection('games').doc(gameId);
 const [match,game,player,link]=await Promise.all([tx.get(matchRef),tx.get(gameRef),tx.get(db.collection('players').doc(actor.playerId)),tx.get(db.collection('authLinks').doc(actor.authUid))]);
 assertRecordingBattleOpen(match.data(),game.data());
 if(player.data()?.membershipStatus!=='ACTIVE'||link.data()?.playerId!==actor.playerId||
  !(game.data()?.players??[]).some((p:any)=>p.playerId===actor.playerId)&&player.data()?.role!=='ADMIN'||actor.role==='ADMIN'&&player.data()?.role!=='ADMIN')throw new HttpsError('permission-denied','Recording authority changed. Sign in and open the original Battle again.');
 const battle=match.data()!,round=game.data()!;
 const event=battle.scoringSnapshot?.rules?.act==='WARMUP'&&!(battle.playOpensAt instanceof Timestamp)&&battle.eventId
  ?(await tx.get(db.collection('events').doc(battle.eventId))).data():undefined;
 const window=matchPlayWindow(battle,event);
 assertMatchPlayOpened({playOpensAt:window.opensAt});
 return {match:battle,game:round,window,gameRef};
}
/** A durable reservation precedes worker/storage work. Failed or timed-out
 * ingress remains evidence of possible play; expiry alone never permits redraw. */
export async function reserveLegacyRecordingIngress(db:Firestore,matchId:string,gameId:string,actor:Actor,sourceHash:string,preflight?:RecordingAuthority){
 const owner=randomUUID(),ref=db.collection('matches').doc(matchId).collection('games').doc(gameId).collection('recordingIngress').doc(owner);
 await db.runTransaction(async tx=>{const authority=await readAuthority(db,tx,matchId,gameId,actor);
  if(preflight&&authorityDigest(preflight)!==authorityDigest(authority))throw new HttpsError('aborted','Original Battle authority changed before recording reservation. Open the original Battle again and retry.');
  tx.create(ref,{owner,sourceHash,actorUid:actor.authUid,authorityDigest:authorityDigest(authority),state:'PROCESSING',startedAt:Timestamp.now(),modelVersion:'AOF_LEGACY_RECORDING_INGRESS_1'});});
 return {owner,ref,sourceHash};
}
export async function readOwnedRecordingIngress(db:Firestore,tx:Transaction,matchId:string,gameId:string,actor:Actor,ingress:{owner:string;ref:DocumentReference;sourceHash:string}){
 const authority=await readAuthority(db,tx,matchId,gameId,actor),snapshot=await tx.get(ingress.ref),record=snapshot.data();
 if(record?.owner!==ingress.owner||record?.sourceHash!==ingress.sourceHash||record?.actorUid!==actor.authUid||record?.state!=='PROCESSING')throw new HttpsError('aborted','Recording ingress authority changed; preserve the original and retry.');
 if(record.authorityDigest!==authorityDigest(authority))throw new HttpsError('aborted','Original Battle roster, configuration or playing window changed during analysis. Preserve the original recording and retry its reviewed path.');
 return authority;
}

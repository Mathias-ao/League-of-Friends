import {createHash} from 'node:crypto';
import type {DocumentSnapshot,QuerySnapshot,Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import type {AuthenticatedPlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {collections,leagueStateDocumentId} from '../domain/collections.js';

const digest=(values:unknown[])=>createHash('sha256').update(JSON.stringify(values)).digest('hex');
const revision=(row:DocumentSnapshot)=>[row.ref.path,row.updateTime?.seconds,row.updateTime?.nanoseconds];

// Use the same snapshots for authorising the write and freezing the scoring identity.
// The UID and document revisions also invalidate an old review after relinking.
export async function formationAuthority(tx:Transaction,actor:AuthenticatedPlayer){
  const [link,player,league]=await Promise.all([
    tx.get(db.collection(collections.authLinks).doc(actor.authUid)),
    tx.get(db.collection(collections.players).doc(actor.playerId)),
    tx.get(db.collection(collections.leagueState).doc(leagueStateDocumentId)),
  ]);
  if(link.data()?.playerId!==actor.playerId||player.data()?.membershipStatus!=='ACTIVE'||player.data()?.role!==actor.role)
    throw new HttpsError('permission-denied','League access changed. Sign in again.');
  const designated=league.data()?.currentEmperorPlayerId;
  const reviewer=designated===actor.playerId;
  const admin=actor.role==='ADMIN';
  let configured=reviewer;
  if(admin&&!reviewer&&typeof designated==='string'&&designated&&!designated.includes('/'))
    configured=(await tx.get(db.collection(collections.players).doc(designated))).data()?.membershipStatus==='ACTIVE';
  return {reviewer,admin,configured,league,revision:digest([actor.playerId,...[link,player,league].map(revision)])};
}

/** Warmups support no office. Only a live designation may be frozen on a new agreement.
 * Existing agreements retain their original identity even when the office changes. */
export async function warmupEmperor(tx:Transaction,league:DocumentSnapshot){
  const id=league.data()?.currentEmperorPlayerId;
  if(id==null)return null;
  if(typeof id!=='string'||!id||id.includes('/')||
    (await tx.get(db.collection(collections.players).doc(id))).data()?.membershipStatus!=='ACTIVE')
    throw new HttpsError('failed-precondition',resolveDesignation);
  return id;
}

export const resolveDesignation='Ask the league owner to designate an active Emperor before continuing.';
export function requireReviewer(authority:Awaited<ReturnType<typeof formationAuthority>>){
  if(!authority.reviewer)throw new HttpsError('permission-denied',authority.admin&&!authority.configured?
    resolveDesignation:'Only the designated Emperor may review a draw.');
}

export function attendanceRevision(roster:QuerySnapshot){
  return digest(roster.docs.map(row=>[row.id,row.data().rsvp,row.data().signupState,row.data().attendanceStatus])
    .sort(([a],[b])=>a.localeCompare(b)));
}

// A comparison token, never a permission grant. Even a change to the same plan ID
// requires another read. Include the current attendance for legacy plans too.
export function reviewRevision(authority:string,plan:DocumentSnapshot,roster:QuerySnapshot){
  return digest([authority,revision(plan),attendanceRevision(roster)]);
}

export function requireReviewed(expected:unknown,authority:string,plan:DocumentSnapshot,roster:QuerySnapshot){
  if(expected!==reviewRevision(authority,plan,roster))
    throw new HttpsError('aborted','The draw or your access changed. Refresh and review the current draw.');
}

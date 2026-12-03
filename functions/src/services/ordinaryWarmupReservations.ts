import type {DocumentReference,Transaction} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {scoringSlotId} from '../engines/seasonPoints.js';

export function readOrdinaryReservations(tx: Transaction, eventRef: DocumentReference, ids: string[]) {
  return Promise.all(ids.map(id => tx.get(eventRef.collection('ordinaryWarmupReservations').doc(id))));
}

export async function readOrdinaryWarmupRelease(tx: Transaction, eventRef: DocumentReference, seasonId: string,
  ids: string[], challengeId: string, matchId: string) {
  const [reservations,slots,selections] = await Promise.all([
    readOrdinaryReservations(tx,eventRef,ids),
    Promise.all(ids.map(id => tx.get(eventRef.collection('scoringSlots').doc(scoringSlotId('WARMUP',id))))),
    Promise.all(ids.map(id => tx.get(eventRef.collection('warmupSelections').doc(id)))),
  ]);
  if (reservations.some(row => row.data()?.challengeId !== challengeId || row.data()?.matchId !== matchId)) {
    throw new HttpsError('failed-precondition','This Warmup reservation needs review.');
  }
  const exactSlots = slots.filter((slot,index) => {
    const row = slot.data();
    return row?.matchId === matchId && row?.playerId === ids[index] && row?.seasonId === seasonId && row?.act === 'WARMUP';
  });
  const selectedMatchIds = new Set<string>(selections.map(row => row.data()?.selected?.matchId).filter(Boolean));
  return {
    selectedMatchIds,
    release: () => {
      for (const row of [...reservations,...exactSlots]) tx.delete(row.ref);
    },
  };
}

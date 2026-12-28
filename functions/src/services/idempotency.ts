import { Timestamp, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { db } from "../config/firebase.js";
import { collections } from "../domain/collections.js";

export interface IdempotencyRecord {
  operation: string;
  actorUid: string;
  createdAt: Timestamp;
  /** What the operation created, so that a repeated request can be answered with it. */
  createdId?: string;
}

const reference = (key: string) => {
  if (!key || key.length < 8 || key.length > 200) {
    throw new HttpsError("invalid-argument", "A valid idempotency key is required.");
  }
  return db.collection(collections.idempotencyKeys).doc(key);
};

/** What the same request of the same account created before. Null for a new request, and for every other account or
 * operation, which `reserveIdempotencyKey` then refuses. */
export async function createdBefore(transaction: Transaction, key: string, operation: string, actorUid: string): Promise<string | null> {
  const data = (await transaction.get(reference(key))).data() as Partial<IdempotencyRecord> | undefined;
  return data?.operation === operation && data.actorUid === actorUid ? data.createdId ?? null : null;
}

export async function reserveIdempotencyKey(
  transaction: Transaction,
  key: string,
  operation: string,
  actorUid: string,
  createdId?: string,
): Promise<void> {
  const ref = reference(key);
  const existing = await transaction.get(ref);

  if (existing.exists) {
    const data = existing.data() as Partial<IdempotencyRecord>;
    if (data.operation !== operation || data.actorUid !== actorUid) {
      throw new HttpsError("already-exists", "This idempotency key is already reserved for another operation.");
    }
    throw new HttpsError("already-exists", "This operation has already been submitted.");
  }

  transaction.create(ref, {
    operation,
    actorUid,
    createdAt: Timestamp.now(),
    ...(createdId ? { createdId } : {}),
  });
}

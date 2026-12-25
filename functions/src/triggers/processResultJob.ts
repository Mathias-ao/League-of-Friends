import { seasonIsClosed } from "../services/seasonLock.js";
import { randomUUID } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { db } from "../config/firebase.js";
import { collections } from "../domain/collections.js";
import { processAchievements } from "../commands/processing/processAchievements.js";
import { processActivity } from "../commands/processing/processActivity.js";
import { processMatchRewards } from "../commands/processing/processMatchRewards.js";
import { processPowerRatings } from "../commands/processing/processPowerRatings.js";
import { processRecords } from "../commands/processing/processRecords.js";
import { processRivalries } from "../commands/processing/processRivalries.js";
import { processStatistics } from "../commands/processing/processStatistics.js";
import { SYSTEM_RESULT_PROCESSING_ACTOR } from "../services/resultProcessingActor.js";
import { BEST_WARMUP_POLICY,reconcileBestWarmups } from "../services/bestWarmup.js";
import { decodeResultJobEvent } from "../services/recordingReceiptEvent.js";

interface ResultProcessingJob {
  type?: string;
  status?: string;
  matchId?: string;
  seasonId?: string | null;
  resultRevision?: number;
  pendingSteps?: string[];
  completedSteps?: string[];
  automation?: {
    status?: string;
    eventId?: string;
    attempts?: number;
    startedAt?: Timestamp | null;
    leaseExpiresAt?: Timestamp | null;
    completedAt?: Timestamp | null;
    lastError?: string | null;
    runId?: string;
    failingSince?: Timestamp | null;
    reopened?: boolean;
    updatedAt?: Timestamp;
  } | null;
  createdAt?: Timestamp;
}

const LEASE_MS = 10 * 60 * 1000;
/** A job whose temporary failures last this long needs the Emperor, not another attempt. */
const FAILING_LIMIT_MS = 72 * 60 * 60 * 1000;
/** Delivery retries wait at most ten minutes, so an hour of silence means they have ended. */
const DELIVERY_SILENCE_MS = 60 * 60 * 1000;
const MATCH_RESULT_TYPES = new Set(["MATCH_RESULT_ACCEPTED", "MATCH_RESULT_CORRECTED"]);

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 2000);
  return String(error).slice(0, 2000);
}

function isPermanentPipelineError(error: unknown): boolean {
  if(error instanceof AggregateError)return error.errors.every(isPermanentPipelineError);
  if (!(error instanceof HttpsError)) return false;
  return [
    "invalid-argument",
    "failed-precondition",
    "not-found",
    "permission-denied",
  ].includes(error.code);
}

async function readJob(jobRef: FirebaseFirestore.DocumentReference): Promise<ResultProcessingJob | null> {
  const snapshot = await jobRef.get();
  return snapshot.exists ? snapshot.data() as ResultProcessingJob : null;
}

async function claimJob(
  jobRef: FirebaseFirestore.DocumentReference,
  eventId: string,
): Promise<{ claimed: boolean; matchId: string | null; revision: number | null; runId: string }> {
  const runId = randomUUID();
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(jobRef);
    if (!snapshot.exists) return { claimed: false, matchId: null, revision: null, runId };

    const job = snapshot.data() as ResultProcessingJob;
    if (!MATCH_RESULT_TYPES.has(job.type ?? "")) {
      return { claimed: false, matchId: null, revision: null, runId };
    }
    if (!job.matchId || !Number.isInteger(job.resultRevision)) {
      const lastError = `Result processing job ${snapshot.id} is missing matchId or resultRevision.`;
      const updatedAt = Timestamp.now();
      transaction.set(jobRef, { automation: { status: "PAUSED", lastError, updatedAt }, lastError, updatedAt }, { merge: true });
      return { claimed: false, matchId: null, revision: null, runId };
    }
    if (job.status === "COMPLETED" || job.status === "BLOCKED" || job.status === "SUPERSEDED") {
      return { claimed: false, matchId: job.matchId, revision: job.resultRevision ?? null, runId };
    }

    // Left as it is, the job runs after the owner reopens the Season.
    if (await seasonIsClosed((ref) => transaction.get(ref), job.seasonId)) {
      return { claimed: false, matchId: job.matchId, revision: job.resultRevision ?? null, runId };
    }

    const now = Timestamp.now();
    const automation = job.automation ?? {};
    const leaseExpiresAt = automation.leaseExpiresAt;
    if (
      automation.status === "RUNNING" &&
      leaseExpiresAt instanceof Timestamp &&
      leaseExpiresAt.toMillis() > now.toMillis()
    ) {
      throw new HttpsError("aborted", "Result processing for this Battle is already running.");
    }

    // A run that never reported back was cut off. Count that as failing, so it cannot repeat forever.
    const failingSince = automation.failingSince ?? (automation.status === "RUNNING" ? now : null);
    if (failingSince && automation.status === "RUNNING" && now.toMillis() - failingSince.toMillis() > FAILING_LIMIT_MS &&
        !eventId.startsWith("ADMIN_RETRY_")) {
      const lastError = "Result processing is repeatedly cut off before it finishes.";
      transaction.set(jobRef, { automation: { status: "PAUSED", leaseExpiresAt: null, lastError, updatedAt: now }, lastError, updatedAt: now }, { merge: true });
      return { claimed: false, matchId: job.matchId, revision: job.resultRevision ?? null, runId };
    }

    transaction.set(jobRef, {
      automation: {
        status: "RUNNING",
        failingSince,
        reopened: false,
        runId,
        eventId,
        attempts: Number(automation.attempts ?? 0) + 1,
        startedAt: automation.startedAt instanceof Timestamp ? automation.startedAt : now,
        leaseExpiresAt: Timestamp.fromMillis(now.toMillis() + LEASE_MS),
        completedAt: null,
        lastError: null,
        updatedAt: now,
      },
      updatedAt: now,
    }, { merge: true });

    return { claimed: true, matchId: job.matchId, revision: job.resultRevision ?? null, runId };
  });
}

async function markAutomationComplete(jobRef: FirebaseFirestore.DocumentReference, runId: string): Promise<void> {
  const now = Timestamp.now();
  await db.runTransaction(async (transaction) => {
    if ((await transaction.get(jobRef)).data()?.automation?.runId !== runId) return;
    transaction.set(jobRef, {
      automation: {
        status: "COMPLETED",
        leaseExpiresAt: null,
        completedAt: now,
        lastError: null,
        failingSince: null,
        updatedAt: now,
      },
      updatedAt: now,
    }, { merge: true });
  });
}

async function markAutomationFailure(
  jobRef: FirebaseFirestore.DocumentReference,
  matchId: string,
  revision:number|null,
  error: unknown,
  runId: string,
): Promise<boolean> {
  const now = Timestamp.now();
  const message = errorMessage(error);
  return db.runTransaction(async (transaction) => {
    const matchRef=db.collection(collections.matches).doc(matchId);
    const [snapshot,match]=await Promise.all([transaction.get(jobRef),transaction.get(matchRef)]);
    const job=snapshot.data() as ResultProcessingJob|undefined;
    // Another run owns the job now, or a dispute or correction has taken it over.
    if (!job||job.automation?.runId!==runId) return false;
    if (['SUPERSEDED','BLOCKED','COMPLETED'].includes(job.status??'')) {
      transaction.set(jobRef, {automation:{status:'STOPPED',leaseExpiresAt:null,updatedAt:now}}, { merge: true });
      return false;
    }
    const failingSince=job.automation.failingSince??now;
    const paused=isPermanentPipelineError(error)&&!job.automation.reopened||now.toMillis()-failingSince.toMillis()>FAILING_LIMIT_MS;
    transaction.set(jobRef, {
      automation: {
        status: paused ? "PAUSED" : "RETRYING",
        leaseExpiresAt: null,
        lastError: message,
        failingSince,
        updatedAt: now,
      },
      lastError: message,
      updatedAt: now,
    }, { merge: true });
    if(match.exists&&(match.data()?.canonicalResult?.revision??1)===revision)transaction.set(matchRef, {
      processingState: "PENDING",
      updatedAt: now,
    }, { merge: true });
    return !paused;
  });
}

async function pendingSteps(jobRef: FirebaseFirestore.DocumentReference): Promise<string[]> {
  const job = await readJob(jobRef);
  return Array.isArray(job?.pendingSteps) ? job!.pendingSteps! : [];
}

async function hasAnyPending(
  jobRef: FirebaseFirestore.DocumentReference,
  steps: string[],
): Promise<boolean> {
  const pending = new Set(await pendingSteps(jobRef));
  return steps.some((step) => pending.has(step));
}

function systemInput(eventId: string, step: string, matchId: string) {
  return {
    requestId: `AUTO_${eventId}_${step}`,
    matchId,
  };
}

export async function runResultProcessingJob(jobRef:FirebaseFirestore.DocumentReference,eventId:string) {
    const claim = await claimJob(jobRef, eventId);
    if (!claim.claimed || !claim.matchId) return;

    const matchId = claim.matchId;
    try {
      const failures:unknown[]=[];
      if (await hasAnyPending(jobRef, ["SCORING", "GOLD"])) {
        try{await processMatchRewards(systemInput(eventId,"REWARDS",matchId),SYSTEM_RESULT_PROCESSING_ACTOR);}
        catch(error){failures.push(error);}
      }
      if (await hasAnyPending(jobRef, ["STATISTICS"])) {
        try{await processStatistics(systemInput(eventId,"STATISTICS",matchId),SYSTEM_RESULT_PROCESSING_ACTOR);}
        catch(error){failures.push(error);}
      }
      if(failures.length===1)throw failures[0];
      if(failures.length>1)throw new AggregateError(failures,failures.map(errorMessage).join(' | ').slice(0,2000));
      if (await hasAnyPending(jobRef, ["POWER_RATING"])) {
        await processPowerRatings(
          systemInput(eventId, "POWER_RATING", matchId),
          SYSTEM_RESULT_PROCESSING_ACTOR,
          claim.revision,
        );
      }
      if (await hasAnyPending(jobRef, ["ACHIEVEMENTS"])) {
        await processAchievements(
          systemInput(eventId, "ACHIEVEMENTS", matchId),
          SYSTEM_RESULT_PROCESSING_ACTOR,
        );
      }
      if (await hasAnyPending(jobRef, ["RIVALRIES"])) {
        await processRivalries(
          systemInput(eventId, "RIVALRIES", matchId),
          SYSTEM_RESULT_PROCESSING_ACTOR,
        );
      }
      if (await hasAnyPending(jobRef, ["RECORDS"])) {
        await processRecords(
          systemInput(eventId, "RECORDS", matchId),
          SYSTEM_RESULT_PROCESSING_ACTOR,
        );
      }
      const match=(await db.collection(collections.matches).doc(matchId).get()).data();
      if(match?.warmupScoringPolicy===BEST_WARMUP_POLICY&&match.eventId)await reconcileBestWarmups(match.eventId);
      if (await hasAnyPending(jobRef, ["ACTIVITY"])) {
        await processActivity(
          systemInput(eventId, "ACTIVITY", matchId),
          SYSTEM_RESULT_PROCESSING_ACTOR,
        );
      }

      const remaining = await pendingSteps(jobRef);
      if (remaining.length > 0) {
        throw new Error(`Automatic result pipeline stopped with pending steps: ${remaining.join(", ")}.`);
      }

      await markAutomationComplete(jobRef, claim.runId);
    } catch (error) {
      if (await markAutomationFailure(jobRef, matchId, claim.revision, error, claim.runId)) throw error;
      console.error(
        `Automatic result pipeline paused for ${matchId}: ${errorMessage(error)}`,
      );
    }
}

/** True when nobody else will run this unfinished job: its Battle returned from a dispute, or the trigger's
 * delivery is spent. A paused job waits for the Emperor. */
export function resultJobStranded(job:ResultProcessingJob,nowMs:number):boolean {
  if(job.status!=='PENDING'||!MATCH_RESULT_TYPES.has(job.type??''))return false;
  const {status,leaseExpiresAt,updatedAt}=job.automation??{};
  switch(status){
    case 'PAUSED':return false;
    case 'RUNNING':return (leaseExpiresAt?.toMillis()??0)+DELIVERY_SILENCE_MS<=nowMs;
    case 'RETRYING':return (updatedAt?.toMillis()??0)+DELIVERY_SILENCE_MS<=nowMs;
    case undefined:return (job.createdAt?.toMillis()??0)+DELIVERY_SILENCE_MS<=nowMs;
    default:return true;
  }
}

/** Runs stranded jobs one at a time, oldest first. The lease keeps a second runner out, so an overlap is harmless. */
export async function resumeResultProcessingJobs(startWithinMs=120_000):Promise<void> {
  const started=Date.now(),pending=await db.collection(collections.processingJobs).where('status','==','PENDING').get();
  const age=(row:FirebaseFirestore.DocumentSnapshot)=>row.data()?.createdAt?.toMillis()??0;
  const stranded=pending.docs.filter(row=>resultJobStranded(row.data() as ResultProcessingJob,started)).sort((a,b)=>age(a)-age(b));
  for(const row of stranded){
    if(Date.now()-started>startWithinMs)return;
    try{await runResultProcessingJob(row.ref,'RESUME_'+randomUUID());}
    catch(error){console.error('Resumed result processing will retry',row.id,errorMessage(error));}
  }
}
const resultJobTrigger=onDocumentCreated({document:"processingJobs/{jobId}",region:"europe-west1",retry:true,timeoutSeconds:540,memory:'1GiB'},async event=>{
  if(event.data)await runResultProcessingJob(event.data.ref,event.id);
});

export const processResultJob=Object.assign(
  (event:Parameters<typeof resultJobTrigger>[0])=>resultJobTrigger(decodeResultJobEvent(event)),
  resultJobTrigger,
);

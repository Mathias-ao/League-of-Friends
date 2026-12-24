/** The owner's list of recording processors whose Games count for Relationships, Reputation and Personality.
 * A release adds its processor and never removes one, so what a Game earned stays (design 08 §4.5). */
import {HttpsError} from 'firebase-functions/v2/https';
import {EU_STAGING_PROJECT} from '../config/stagingProject.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';

export const APPROVED_PROCESSORS_PATH='privatePilotApprovals/AOF_APPROVED_PROCESSORS_V1';
export const APPROVED_PROCESSORS_VERSION='AOF_APPROVED_PROCESSORS_1';
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const decision=/^https:\/\/github\.com\/Mathias-ao\/League-of-Friends\/(?:issues|pull)\/[1-9][0-9]*#issuecomment-[1-9][0-9]*$/;
const row=(value:any)=>sha(value?.processorRevision)&&typeof value.approvalRef==='string'&&decision.test(value.approvalRef);

/** Null when this is not the owner's record. A mistyped entry does not count and hides no other processor. */
export function listedProcessors(record:any):ReadonlySet<string>|null{
  if(record?.version!==APPROVED_PROCESSORS_VERSION||record.status!=='APPROVED'||record.project!==EU_STAGING_PROJECT||
    !Array.isArray(record.processors))return null;
  return new Set<string>(record.processors.filter(row).map((value:any)=>value.processorRevision));
}

/** Adds one processor with the owner's decision. It never changes or removes an entry. For scripts/approve-processor.mjs. */
export async function approveProcessor(db:any,processorRevision:string,approvalRef:string):Promise<'ADDED'|'ALREADY_LISTED'>{
  const entry={processorRevision,approvalRef},ref=db.doc(APPROVED_PROCESSORS_PATH);
  if(!row(entry))throw Error('Give the full processor revision and the link to the owner’s approval comment.');
  return db.runTransaction(async(tx:any)=>{
    const record=(await tx.get(ref)).data();
    const listed=record===undefined?new Set<string>():listedProcessors(record);
    if(!listed)throw Error('The stored list is not a valid approval record. Nothing was changed.');
    if(listed.has(processorRevision))return 'ALREADY_LISTED';
    tx.set(ref,{version:APPROVED_PROCESSORS_VERSION,status:'APPROVED',project:EU_STAGING_PROJECT,
      processors:[...(record?.processors??[]),entry]});
    return 'ADDED';
  });
}

export type ApprovedProcessors={approves:(processor:unknown)=>processor is string;revalidate:(tx:any)=>Promise<void>};
/** Without the record only the pinned processor counts, as before the list existed. */
export async function loadApprovedProcessors(db:any,env:NodeJS.ProcessEnv,read=(ref:any)=>ref.get()):Promise<ApprovedProcessors>{
  const ref=db.doc(APPROVED_PROCESSORS_PATH),token=(snap:any)=>bindingDigest([snap.data()??null,snap.updateTime??null]);
  const snapshot=await read(ref),record=snapshot.data(),before=token(snapshot);
  const pinned=env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION;
  const processors=record===undefined||record===null?new Set(sha(pinned)?[pinned]:[]):listedProcessors(record);
  if(!processors)throw new HttpsError('failed-precondition','The list of approved recording processors is invalid.');
  return {approves:(processor):processor is string=>sha(processor)&&processors.has(processor),
    revalidate:async tx=>{if(token(await tx.get(ref))!==before)
      throw new HttpsError('aborted','The list of approved recording processors changed. Refresh.');}};
}

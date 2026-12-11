/** The Emperor's explicit, permanent, league-wide Grand Opening (design 12 §3). Default off; never
 * automatic; one record, written only when the readiness the Emperor was shown is still current. */
import {Timestamp} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {isolatedStagingProject} from '../../config/stagingProject.js';
import {leagueStateDocumentId} from '../../domain/collections.js';
import {GRAND_OPENING_VERSION,grandOpening} from '../../domain/grandOpening.js';
import {writeAdminAudit} from '../../services/audit.js';
import {loadPersonalityAuthority,loadSocialAuthority,type LoadAuthority} from '../../services/disclosureAuthorities.js';
import {readDuelCapability} from '../../services/duelEligibility.js';
import {readOpeningReadiness,type CoverageProbe} from '../../services/grandOpeningReadiness.js';
import {probeRevelationCoverage} from '../../services/openingCoverage.js';

export const OPENING_CONFIRMATION='OPEN_THE_WAR_ROOM';
type Actor={authUid:string;playerId:string};
type Context={db:any;bucket?:any;env:NodeJS.ProcessEnv;
  /** Isolated server-test boundary, never callable input. */
  challengesAvailable?:boolean;authorities?:LoadAuthority[];probe?:()=>Promise<CoverageProbe>};
const revelationEnabled=(env:NodeJS.ProcessEnv)=>
  env.AOF_RETAINER_REVELATION_V1==='v1'&&env.AOF_RETAINER_DISCLOSURE_V1==='v1';
const probe=(context:Context)=>context.probe?context.probe():
  probeRevelationCoverage({db:context.db,bucket:context.bucket,env:context.env});
const challenges=async(context:Context,read:(target:any)=>Promise<any>)=>context.challengesAvailable??
  !!await readDuelCapability({db:context.db,bucket:context.bucket,env:context.env},read);
const live=(context:Context)=>Promise.all((context.authorities??[loadSocialAuthority,loadPersonalityAuthority])
  .map(load=>load(context.db,context.env)));

function project(env:NodeJS.ProcessEnv){
  const id=env.AOF_GRAND_OPENING_V1==='v1'?isolatedStagingProject(env):null;
  if(!id)throw new HttpsError('failed-precondition','The Grand Opening is not enabled.');
  return id;
}
const keys=(data:unknown,expected:string[])=>!!data&&typeof data==='object'&&!Array.isArray(data)&&
  Object.keys(data).sort().join()===[...expected].sort().join();
const stateRef=(database:any)=>database.collection('leagueState').doc(leagueStateDocumentId);

export async function readGrandOpeningReadiness(context:Context,data:unknown){
  const projectId=project(context.env);
  if(!keys(data,[]))throw new HttpsError('invalid-argument','Readiness takes no arguments.');
  const opening=grandOpening((await stateRef(context.db).get()).data()?.personalityRevelation);
  const readiness=await readOpeningReadiness({db:context.db,projectId,
    challengesAvailable:await challenges(context,target=>target.get()),read:target=>target.get(),
    probe:await probe(context),revelationEnabled:revelationEnabled(context.env),authorities:await live(context)});
  return {...opening,...readiness};
}

export async function openGrandWarRoom(context:Context,actor:Actor,data:any){
  const projectId=project(context.env);
  if(!keys(data,['confirm','readinessRevision'])||data.confirm!==OPENING_CONFIRMATION||typeof data.readinessRevision!=='string')
    throw new HttpsError('invalid-argument','Confirm the opening against the readiness you reviewed.');
  // Reading every history is too large for the transaction; its counts are part of the reviewed revision,
  // and the transaction re-reads the authorities, Events, Games and sources they rest on.
  const proven=grandOpening((await stateRef(context.db).get()).data()?.personalityRevelation).open?null:await probe(context);
  return context.db.runTransaction(async(tx:any)=>{
    const ref=stateRef(context.db),current=(await tx.get(ref)).data();
    // The reigning Emperor only, re-read here so a revoked role cannot complete an opening.
    const player=(await tx.get(context.db.collection('players').doc(actor.playerId))).data();
    const link=(await tx.get(context.db.collection('authLinks').doc(actor.authUid))).data();
    if(link?.playerId!==actor.playerId||player?.role!=='ADMIN'||player.membershipStatus!=='ACTIVE'||current?.currentEmperorPlayerId!==actor.playerId)
      throw new HttpsError('permission-denied','Only the reigning Emperor may open the War Room.');
    const existing=current?.personalityRevelation;
    const already=grandOpening(existing);
    // Permanent: a repeated command reports the one opening and changes nothing.
    if(already.open)return {open:true,openedAt:already.openedAt,alreadyOpen:true};
    // A record that exists but no longer authorizes was withdrawn or damaged; it is not overwritten here.
    if(existing!=null)throw new HttpsError('failed-precondition','An earlier opening record needs review.');
    const authorities=await live(context);
    if(!proven)throw new HttpsError('aborted','The opening state changed. Review it again.');
    const readiness=await readOpeningReadiness({db:context.db,projectId,authorities,probe:proven,
      revelationEnabled:revelationEnabled(context.env),challengesAvailable:await challenges(context,target=>tx.get(target)),
      read:target=>tx.get(target)});
    for(const authority of authorities)await authority?.revalidate?.(tx);
    if(readiness.revision!==data.readinessRevision)
      throw new HttpsError('aborted','Readiness changed since you reviewed it. Review it again.');
    if(readiness.blockers.length)
      throw new HttpsError('failed-precondition','The War Room is not ready: '+readiness.blockers.join(', '));
    const openedAt=Timestamp.now();
    const record={version:GRAND_OPENING_VERSION,status:'AUTHORIZED_OPEN',revision:1,
      authorizationRef:'grand-opening:'+readiness.revision,openedAt};
    tx.set(ref,{personalityRevelation:record},{merge:true});
    tx.create(context.db.collection('grandOpenings').doc('v1'),{...record,authorizedByPlayerId:actor.playerId,coverage:readiness.coverage});
    writeAdminAudit(tx,{actorUid:actor.authUid,actorPlayerId:actor.playerId,action:'OPEN_WAR_ROOM',
      targetType:'leagueState',targetId:leagueStateDocumentId,after:{authorizationRef:record.authorizationRef}});
    return {open:true,openedAt:openedAt.toDate().toISOString(),alreadyOpen:false};
  });
}

const heavy={...callableOptions,timeoutSeconds:540,memory:'1GiB' as const,secrets:['REPLAY_WORKER_AUTH_TOKEN']};
const hosted=()=>{const project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return {db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),env:process.env};};
export const adminGetGrandOpeningReadiness=onCall(heavy,async request=>{
  await requireAdmin(request);
  return readGrandOpeningReadiness(hosted(),request.data??{});
});
export const adminOpenWarRoom=onCall(heavy,async request=>{
  const actor=await requireAdmin(request);
  return openGrandWarRoom(hosted(),actor,request.data);
});

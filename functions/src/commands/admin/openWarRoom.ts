/** The Emperor's explicit, permanent, league-wide Grand Opening (design 12 §3). Default off; never
 * automatic; one record, written only when the readiness the Emperor was shown is still current. */
import {Timestamp} from 'firebase-admin/firestore';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireAdmin} from '../../auth/authorization.js';
import {db} from '../../config/firebase.js';
import {callableOptions} from '../../config/runtime.js';
import {isolatedStagingProject} from '../../config/stagingProject.js';
import {leagueStateDocumentId} from '../../domain/collections.js';
import {GRAND_OPENING_VERSION,grandOpening} from '../../domain/grandOpening.js';
import {writeAdminAudit} from '../../services/audit.js';
import {loadPersonalityAuthority,loadSocialAuthority,type LoadAuthority} from '../../services/disclosureAuthorities.js';
import {readOpeningReadiness} from '../../services/grandOpeningReadiness.js';
import {warRoomMutationsApproved} from '../challenges/warRoomMutationGate.js';

export const OPENING_CONFIRMATION='OPEN_THE_WAR_ROOM';
type Actor={authUid:string;playerId:string};
type Context={db:any;env:NodeJS.ProcessEnv;
  /** Isolated server-test boundary, never callable input. */
  challengesAvailable?:boolean;authorities?:LoadAuthority[]};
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
    challengesAvailable:context.challengesAvailable??warRoomMutationsApproved(),read:target=>target.get(),
    authorities:await live(context)});
  return {...opening,...readiness};
}

export async function openGrandWarRoom(context:Context,actor:Actor,data:any){
  const projectId=project(context.env);
  if(!keys(data,['confirm','readinessRevision'])||data.confirm!==OPENING_CONFIRMATION||typeof data.readinessRevision!=='string')
    throw new HttpsError('invalid-argument','Confirm the opening against the readiness you reviewed.');
  return context.db.runTransaction(async(tx:any)=>{
    const ref=stateRef(context.db),current=(await tx.get(ref)).data();
    // The reigning Emperor only, re-read here so a revoked role cannot complete an opening.
    const player=(await tx.get(context.db.collection('players').doc(actor.playerId))).data();
    if(player?.role!=='ADMIN'||player.membershipStatus!=='ACTIVE'||current?.currentEmperorPlayerId!==actor.playerId)
      throw new HttpsError('permission-denied','Only the reigning Emperor may open the War Room.');
    const existing=current?.personalityRevelation;
    const already=grandOpening(existing);
    // Permanent: a repeated command reports the one opening and changes nothing.
    if(already.open)return {open:true,openedAt:already.openedAt,alreadyOpen:true};
    // A record that exists but no longer authorizes was withdrawn or damaged; it is not overwritten here.
    if(existing!=null)throw new HttpsError('failed-precondition','An earlier opening record needs review.');
    const authorities=await live(context);
    const readiness=await readOpeningReadiness({db:context.db,projectId,authorities,
      challengesAvailable:context.challengesAvailable??warRoomMutationsApproved(),read:target=>tx.get(target)});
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

export const adminGetGrandOpeningReadiness=onCall(callableOptions,async request=>{
  await requireAdmin(request);
  return readGrandOpeningReadiness({db,env:process.env},request.data??{});
});
export const adminOpenWarRoom=onCall(callableOptions,async request=>{
  const actor=await requireAdmin(request);
  return openGrandWarRoom({db,env:process.env},actor,request.data);
});

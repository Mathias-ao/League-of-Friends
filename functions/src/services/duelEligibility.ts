/** Whether an issuer may challenge a Retainer now (design 12 §4). Its own default-off authority,
 * separate from publication and from private previews: a provisioned approval must name this challenge
 * kind and the exact social authority it makes actionable. The answer is delivered inside the same
 * transaction that re-reads every source, so a correction cannot slip between judgement and write. */
import {HttpsError} from 'firebase-functions/v2/https';
import {isolatedStagingProject} from '../config/stagingProject.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import {FORMAL_DUEL_MINIMUM_STAGE} from '../domain/formalDuel.js';
import {grandOpening} from '../domain/grandOpening.js';
import {readMyCommonSocialHistory} from '../queries/getMyCommonSocialHistory.js';
import {loadSocialAuthority,namesAuthority,type LoadAuthority} from './disclosureAuthorities.js';

export const DUEL_APPROVAL_ID='AOF_WAR_ROOM_FORMAL_DUEL_V1';
export type DuelContext={db:any;bucket:any;env:NodeJS.ProcessEnv;
  /** Isolated server-test boundaries, never callable input. */
  history?:typeof readMyCommonSocialHistory;socialAuthority?:LoadAuthority};
export type Qualification={decisionRef:string;socialPolicyRevision:string;stage:number};

const closed=()=>new HttpsError('failed-precondition','Formal Duels are not open.');
export const unqualified=()=>new HttpsError('failed-precondition','This challenge is not currently available.');

export function duelProject(env:NodeJS.ProcessEnv){
  const project=env.AOF_WAR_ROOM_DUEL_V1==='v1'?isolatedStagingProject(env,false):null;
  if(!project)throw closed();
  return project;
}

/** Capability only: reveals nothing about any Retainer. */
export async function readDuelApproval(context:DuelContext,read:(ref:any)=>Promise<any>){
  const project=duelProject(context.env);
  const [league,approvalRow]=await Promise.all([
    read(context.db.collection('leagueState').doc(leagueStateDocumentId)),
    read(context.db.collection('privatePilotApprovals').doc(DUEL_APPROVAL_ID))]);
  const approval=approvalRow.data();
  const live=await (context.socialAuthority??loadSocialAuthority)(context.db,context.env);
  const ref=approval?.decisionRef;
  if(!grandOpening(league.data()?.personalityRevelation).open||approval?.version!==DUEL_APPROVAL_ID||
    approval.status!=='APPROVED'||approval.projectId!==project||approval.kind!=='FORMAL_DUEL'||
    typeof ref!=='string'||!ref.trim()||/(PLACEHOLDER|PENDING|TODO|CODE[_ -]?ONLY)/i.test(ref)||
    !namesAuthority(approval,live))throw closed();
  return {decisionRef:ref,socialPolicyRevision:live!.names.socialPolicyRevision,leagueState:league.data(),live:live!};
}

/** Runs `commit` only when the issuer's current directed Rivalry is verified at III or higher; stage III
 * itself requires the independent reciprocal Events. Pending, unread and peak-only standing never pass. */
export async function withDuelQualification<T>(context:DuelContext,issuerId:string,opponentId:string,
  commit:(tx:any,qualification:Qualification)=>Promise<T>):Promise<T>{
  await readDuelApproval(context,ref=>ref.get());
  const links=(await context.db.collection('authLinks').where('playerId','==',issuerId).get()).docs;
  if(links.length!==1)throw unqualified();
  let outcome:{value:T}|null=null;
  await (context.history??readMyCommonSocialHistory)({db:context.db,bucket:context.bucket,env:context.env,
    actor:{authUid:links[0].id,playerId:issuerId},request:{},
    admit:async(tx:any,view:any)=>{
      const row=view.rows.find((r:any)=>r.track==='RIVALRY'&&r.direction==='OUTGOING'&&r.otherPlayerId===opponentId);
      if(view.ownerPlayerId!==issuerId||row?.progression!=='PRIVATE_PREVIEW'||
        !(row.stage>=FORMAL_DUEL_MINIMUM_STAGE))throw unqualified();
      const approval=await readDuelApproval(context,ref=>tx.get(ref));
      await approval.live.revalidate?.(tx);
      outcome={value:await commit(tx,{decisionRef:approval.decisionRef,
        socialPolicyRevision:approval.socialPolicyRevision,stage:row.stage})};
    }});
  if(!outcome)throw unqualified();
  return (outcome as {value:T}).value;
}

/** What one Retainer may see of another (design 12 §3.2): the earned identity, and after the Grand
 * Opening the Personality and Reputation summaries. Relationships, Hostility, Chronicle, testimony and
 * evidence have no path through here. Default off; requires the explicit disclosure approval, which
 * names the exact authorities it publishes, checked before and after the read. */
import {getStorage} from 'firebase-admin/storage';
import {HttpsError,onCall} from 'firebase-functions/v2/https';
import {requireLeaguePlayer} from '../auth/authorization.js';
import {db} from '../config/firebase.js';
import {callableOptions} from '../config/runtime.js';
import {isolatedStagingProject} from '../config/stagingProject.js';
import {leagueStateDocumentId} from '../domain/collections.js';
import {DISCLOSURE_APPROVAL_PATH,disclosureApproved} from '../domain/disclosureApproval.js';
import {grandOpening} from '../domain/grandOpening.js';
import {projectRetainerStanding} from '../domain/retainerStanding.js';
import {loadPersonalityAuthority,loadSocialAuthority,namesAuthority,type LoadAuthority} from '../services/disclosureAuthorities.js';
import {readMyCommonSocialHistory} from './getMyCommonSocialHistory.js';
import {readMyLivingHistory} from './getMyLivingHistory.js';

export const RETAINER_SUMMARY_VERSION='AOF_RETAINER_SUMMARY_V1' as const;
const KINDS=['IDENTITY','PERSONALITY','REPUTATION'] as const;
type Kind=typeof KINDS[number];
type Input={db:any;bucket:any;env:NodeJS.ProcessEnv;actor:{authUid:string;playerId:string};request:any;
  /** Isolated server-test boundaries, never callable input. */
  history?:typeof readMyCommonSocialHistory;living?:typeof readMyLivingHistory;
  socialAuthority?:LoadAuthority;personalityAuthority?:LoadAuthority};

const sealed=()=>new HttpsError('failed-precondition','That Retainer summary is not open.');
const doc=(database:any,path:string)=>{const [collection,id]=path.split('/');return database.collection(collection).doc(id);};

export async function readRetainerSummary(input:Input){
  const project=input.env.AOF_RETAINER_DISCLOSURE_V1==='v1'?isolatedStagingProject(input.env,false):null;
  if(!project)throw sealed();
  const request=input.request,keys=request&&typeof request==='object'?Object.keys(request).sort().join():'';
  if(keys!=='playerId,summary'||!KINDS.includes(request.summary)||
    typeof request.playerId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(request.playerId))
    throw new HttpsError('invalid-argument','Name one Retainer and one summary.');
  const kind=request.summary as Kind,playerId=request.playerId as string;

  const authority=async()=>{
    const [approvalRow,leagueRow,viewerRow,targetRow,viewerLink,targetLinks]=await Promise.all([
      doc(input.db,DISCLOSURE_APPROVAL_PATH).get(),
      input.db.collection('leagueState').doc(leagueStateDocumentId).get(),
      input.db.collection('players').doc(input.actor.playerId).get(),
      input.db.collection('players').doc(playerId).get(),
      input.db.collection('authLinks').doc(input.actor.authUid).get(),
      input.db.collection('authLinks').where('playerId','==',playerId).get()]);
    const approval=approvalRow.data(),reveal=leagueRow.data()?.personalityRevelation;
    if(!disclosureApproved(approval,project)||viewerRow.data()?.membershipStatus!=='ACTIVE'||
      targetRow.data()?.membershipStatus!=='ACTIVE'||viewerLink.data()?.playerId!==input.actor.playerId)throw sealed();
    // Earned identity is discoverable before the opening; Personality and Reputation are not.
    if(kind!=='IDENTITY'&&!grandOpening(reveal).open)throw sealed();
    // The approval publishes only the authority it names; a changed policy or calibration closes the read.
    const live=await (kind==='REPUTATION'?input.socialAuthority??loadSocialAuthority:
      input.personalityAuthority??loadPersonalityAuthority)(input.db,input.env);
    if(!namesAuthority(approval,live))throw sealed();
    return JSON.stringify([approval.decisionRef,live!.names,targetLinks.docs.map((row:any)=>row.id),kind==='IDENTITY'?null:[reveal.revision,reveal.authorizationRef]]);
  };

  const before=await authority();
  const links=(await input.db.collection('authLinks').where('playerId','==',playerId).get()).docs;
  const base={version:RETAINER_SUMMARY_VERSION,playerId,summary:kind};
  let result:Record<string,unknown>;
  if(links.length!==1)result={...base,state:'PENDING'};
  else{
    // The existing owner readers run for the named Retainer; only the allowlisted summary leaves.
    const owner={db:input.db,bucket:input.bucket,env:input.env,actor:{authUid:links[0].id,playerId},request:{}};
    if(kind==='REPUTATION'){
      const view=await (input.history??readMyCommonSocialHistory)(owner);
      if(view.ownerPlayerId!==playerId)throw sealed();
      result={...base,state:'AVAILABLE',reputation:projectRetainerStanding(view).reputation};
    }else{
      const view=await (input.living??readMyLivingHistory)(owner);
      if(view.ownerPlayerId!==playerId)throw sealed();
      if(kind==='IDENTITY'){
        const chosen=view.identities.find(identity=>identity.id===view.selectedIdentityId);
        result=chosen?{...base,state:'AVAILABLE',identity:{id:chosen.id,name:chosen.name}}:{...base,state:'PENDING'};
      }else result=view.personality.status==='REVEALED'?
        {...base,state:'AVAILABLE',
        // Explicit fields: evidence counts and anything the engine adds later stay private.
        sliders:view.personality.sliders.map(({axis,labels,status,value,maturity,variable})=>
          ({axis,labels,status,value,maturity,variable}))}:{...base,state:'PENDING'};
    }
  }
  if(await authority()!==before)throw sealed();
  return result;
}

export const getRetainerSummary=onCall({...callableOptions,timeoutSeconds:120,memory:'1GiB',secrets:['REPLAY_WORKER_AUTH_TOKEN']},async request=>{
  const actor=await requireLeaguePlayer(request),project=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
  return readRetainerSummary({db,bucket:getStorage().bucket(process.env.REPLAY_BUCKET||project+'.appspot.com'),
    actor,request:request.data,env:process.env});
});

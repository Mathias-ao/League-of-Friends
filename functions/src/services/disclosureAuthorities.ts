/** The live authorities a disclosure approval has to name, read once here so the opening readiness and
 * the summary read can never disagree. An authority that cannot be loaded is simply unavailable. */
import {HttpsError} from 'firebase-functions/v2/https';
import {loadPracticalPersonalityRuntime} from '../engines/personalityV1/practicalPolicy.js';
import {loadEuTestSocialPolicy} from '../integration/euTestSocialPolicy.js';

export interface LiveAuthority {names:Record<string,string>;revalidate?:(tx:any)=>Promise<void>}
export type LoadAuthority=(db:any,env:NodeJS.ProcessEnv)=>Promise<LiveAuthority|null>;
const absent=(error:unknown)=>{if(error instanceof HttpsError)return null;throw error;};

export const loadSocialAuthority:LoadAuthority=async(db,env)=>{
  try{const policy=await loadEuTestSocialPolicy(db,env);
    return {names:{socialPolicyRevision:policy.revision},revalidate:policy.revalidate};}
  catch(error){return absent(error);}
};
export const loadPersonalityAuthority:LoadAuthority=async(db,env)=>{
  try{
    const ref=db.collection('privatePilotApprovals').doc('AOF_LIVING_HISTORY_PERSONALITY_V1');
    const digest=(await ref.get()).data()?.configurationDigest;
    if(typeof digest!=='string'||!digest)return null;
    const practical=await loadPracticalPersonalityRuntime(db,env);
    return {names:{personalityConfigurationDigest:digest,personalityRuntimeRevision:practical?.revision??'NONE'},
      revalidate:async tx=>{await practical?.revalidate(tx);
        if((await tx.get(ref)).data()?.configurationDigest!==digest)
          throw new HttpsError('aborted','Personality authority changed. Retry.');}};
  }catch(error){return absent(error);}
};
export const namesAuthority=(approval:any,live:LiveAuthority|null)=>
  !!live&&Object.entries(live.names).every(([key,value])=>!!value&&approval?.[key]===value);

/** The live authorities a disclosure approval has to name, read once here so the opening readiness and
 * the summary read can never disagree. An authority that cannot be loaded is simply unavailable. */
import {HttpsError} from 'firebase-functions/v2/https';
import {loadEuTestSocialPolicyV1} from '../integration/euTestSocialPolicy.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import {loadLivingHistoryRuntime} from '../queries/getMyLivingHistory.js';

export interface LiveAuthority {names:Record<string,string>;revalidate?:(tx:any)=>Promise<void>}
export type LoadAuthority=(db:any,env:NodeJS.ProcessEnv)=>Promise<LiveAuthority|null>;
const absent=(error:unknown)=>{if(error instanceof HttpsError)return null;throw error;};

export const loadSocialAuthority:LoadAuthority=async(db,env)=>{
  try{const policy=await loadEuTestSocialPolicyV1(db,env);
    return {names:{socialPolicyRevision:policy.revision},revalidate:policy.revalidate};}
  catch(error){return absent(error);}
};
export const loadPersonalityAuthority:LoadAuthority=async(db,env)=>{
  // The same loader the profile uses: flag, project, approval status, authorization and configuration.
  try{const runtime=await loadLivingHistoryRuntime({db,env});
    return {names:{personalityConfigurationDigest:bindingDigest(runtime.config),
      personalityRuntimeRevision:runtime.pinned?.revision??'NONE'},revalidate:runtime.revalidate};}
  catch(error){return absent(error);}
};
export const namesAuthority=(approval:any,live:LiveAuthority|null)=>
  !!live&&Object.entries(live.names).every(([key,value])=>!!value&&approval?.[key]===value);

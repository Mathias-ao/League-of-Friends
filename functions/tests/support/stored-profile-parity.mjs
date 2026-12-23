/** The stored answer must equal a complete fresh read, and serving it must touch no recording and no worker. */
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readMyPersonalityHistory} from '../../lib/queries/getMyPersonalityHistory.js';
import {readMyLivingHistory} from '../../lib/queries/getMyLivingHistory.js';
import {readMyCommonSocialHistory} from '../../lib/queries/getMyCommonSocialHistory.js';

export const readers={history:readMyPersonalityHistory,living:readMyLivingHistory,social:readMyCommonSocialHistory};
export const RELEASE='a'.repeat(40);
export const stored=input=>({...input,env:{...input.env,AOF_DEPLOY_GIT_SHA:RELEASE}});
const forbidden=name=>()=>assert.fail('A stored profile must not use the '+name);
export const serving=input=>({...stored(input),bucket:{file:forbidden('recordings')},derive:forbidden('worker')});
export const slot=async(input,kind)=>(await input.db.doc('finishedProfiles/'+input.actor.playerId).get()).data()?.[kind];
export const entry=async(input,kind)=>JSON.parse(gunzipSync((await slot(input,kind)).payload));

export async function assertStoredParity(input,{kinds=Object.keys(readers),measure=async run=>({value:await run()})}={}){
  const report={};
  await input.db.doc('finishedProfiles/'+input.actor.playerId).delete();
  for(const kind of kinds){
    const read=readers[kind];
    // No release revision: the product computes everything and stores nothing.
    const fresh=await measure(()=>read({...input,env:{...input.env,AOF_DEPLOY_GIT_SHA:undefined}}));
    assert.equal(await slot(input,kind),undefined);
    const rebuilt=await measure(()=>read(stored(input)));
    assert.ok(await slot(input,kind),kind+' was not stored');
    const served=await measure(()=>read(serving(input)));
    assert.deepEqual(rebuilt.value,fresh.value);assert.deepEqual(served.value,fresh.value);
    report[kind]={fresh,rebuilt,served};
  }
  return report;
}

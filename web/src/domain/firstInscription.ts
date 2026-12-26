/** Owner-private First Inscription (design 11 section 3) as the client sees it: wording, answered ids, the opening
 * passage and dates. Mechanical mappings, declared leanings and measured Personality never reach the client. */
export type {WirePrompt as FirstInscriptionPrompt} from '../../../functions/src/engines/firstInscriptionV3';
import type {WirePrompt as FirstInscriptionPrompt} from '../../../functions/src/engines/firstInscriptionV3';
export interface FirstInscriptionState{
  version:string;status:'NOT_STARTED'|'IN_PROGRESS'|'COMPLETED';revision:number;bookLocked:boolean;
  prompts:FirstInscriptionPrompt[];answered:{promptId:string;answerId:string}[];remaining:string[];
  declaration:{openingPassage:string;inscribedAtMs:number}|null;
}
/** The ceremony is shown only when the server reports an incomplete inscription; null means the feature is off. */
export const ceremonyRequired=(state:FirstInscriptionState|null|undefined)=>!!state&&state.status!=='COMPLETED';
/** Whether the ceremony machinery applies at all: a synchronous capability read, so a build without the feature never
 * paints a blocking overlay, not even for one frame. */
export const inscriptionApplies=(repository:{firstInscriptionAvailable?():boolean;firstInscription?:unknown},membership:string,loading:boolean)=>
  !loading&&membership==='ACTIVE'&&repository.firstInscriptionAvailable?.()===true&&typeof repository.firstInscription==='function';
export const answerFor=(state:FirstInscriptionState,promptId:string)=>state.answered.find(a=>a.promptId===promptId)?.answerId??null;
/** First unanswered prompt, or the last prompt once every prompt is answered, so resuming lands where the Retainer left off. */
export function resumeIndex(state:FirstInscriptionState){
  const index=state.prompts.findIndex(p=>!answerFor(state,p.id));
  return index<0?state.prompts.length:index;
}
export type CeremonyStep={kind:'welcome'}|{kind:'prompt';index:number}|{kind:'seal'}|{kind:'done'};
export function nextStep(state:FirstInscriptionState,step:CeremonyStep):CeremonyStep{
  if(step.kind==='welcome')return {kind:'prompt',index:resumeIndex(state)>=state.prompts.length?0:resumeIndex(state)};
  if(step.kind==='prompt')return step.index+1<state.prompts.length?{kind:'prompt',index:step.index+1}:{kind:'seal'};
  return step;
}
export function previousStep(state:FirstInscriptionState,step:CeremonyStep):CeremonyStep{
  if(step.kind==='seal')return {kind:'prompt',index:state.prompts.length-1};
  if(step.kind==='prompt')return step.index>0?{kind:'prompt',index:step.index-1}:{kind:'welcome'};
  return step;
}
export const sealReady=(state:FirstInscriptionState)=>state.remaining.length===0;

import type {LivingHistoryPlayer} from '../domain/livingHistoryPlayer.js';
import type {DeclaredAnswers} from '../engines/firstInscriptionV3.js';
import {PERSONALITY_BALANCE,type LivingAxis} from '../engines/personalityV1/livingHistoryConfig.js';
import {tendencyOf,type personalitySeries} from '../engines/personalityV1/livingHistoryMeasures.js';

type Measured=ReturnType<typeof personalitySeries>;
type Published=Extract<LivingHistoryPlayer['personality'],{status:'REVEALED'}>['sliders'][number];
const {minimumComparableBattles:shownFrom,declaredPrior:prior}=PERSONALITY_BALANCE.presentation;

/** What a sealed V3 inscription says about one axis: the mean place of its settled answers. Null means nothing was
 * settled, which is no midpoint. Server-only: neither the place nor the count may leave in a response. */
export function declaredOn(axis:LivingAxis,answers:DeclaredAnswers|null){
  const places=prior.axes[axis].flatMap(question=>{
    const place='ABCD'.indexOf(answers?.[question]?.slice(question.length)||'U');
    return place<0?[]:[prior.anchors[prior.reversed.includes(question)?3-place:place]];
  });
  return places.length?{value:places.reduce((sum,n)=>sum+n,0)/places.length,settled:places.length}:null;
}

/** The only way a Personality value leaves the server (08 §10.3, §10.5), for its owner and for everyone else. The measured
 * series goes in untouched and stays internal. Below the evidence gate nothing but the neutral state goes out. */
export function publishPersonality(measured:readonly Measured[],answers:DeclaredAnswers|null):
  {sliders:Published[];includesDeclaration:boolean}{
  let includesDeclaration=false;
  const sliders=measured.map((row):Published=>{
    const n=row.comparableBattles;
    if(row.status!=='READY'||row.value===null||n<shownFrom)return {...row,
      status:row.status==='CONTEXT_LIMITED'?'CONTEXT_LIMITED' as const:'DEVELOPING' as const,
      value:null,maturity:'DEVELOPING' as const,tendency:null,variable:false};
    const declared=declaredOn(row.axis,answers);
    const weight=declared?prior.largestWeight*Math.max(0,Math.min(1,(prior.goneFromBattles-n)/(prior.goneFromBattles-shownFrom)))*
      declared.settled/prior.axes[row.axis].length:0;
    // Exactly the measured value once the declaration has faded.
    if(weight)includesDeclaration=true;
    const value=declared&&weight?Math.max(0,Math.min(100,row.value+weight*(declared.value-row.value))):row.value;
    return {...row,value,tendency:tendencyOf(value)};
  });
  return {sliders,includesDeclaration};
}

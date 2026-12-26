import type {LivingHistoryPlayer} from '../domain/livingHistoryPlayer.js';
import type {DeclaredAnswers} from '../engines/firstInscriptionV3.js';
import {PERSONALITY_BALANCE,type LivingAxis} from '../engines/personalityV1/livingHistoryConfig.js';
import {tendencyOf,type CohortMeasurement,type personalitySeries} from '../engines/personalityV1/livingHistoryMeasures.js';

type Measured=ReturnType<typeof personalitySeries>;
type DatedMeasured=ReturnType<typeof personalitySeries<CohortMeasurement&{battle:{playedAtMs:number}}>>;
type Published=Extract<LivingHistoryPlayer['personality'],{status:'REVEALED'}>['sliders'][number];
const {minimumComparableBattles:shownFrom,declaredPrior:prior,laterPlay}=PERSONALITY_BALANCE.presentation;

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
  const sliders=measured.map(({cohort:_,...row}):Published=>{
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

/** Said at the First Inscription, and seen in the recordings, for the left and the right of each axis. The second half names
 * only what is measured (11 §3.4): never courage, a missed chance, a motive or a result. */
const words:Record<LivingAxis,{said:[string,string];seen:[string,string]}>={
  PROSPEROUS_MILITARIST:{said:['spoke for prosperity before arms','spoke for arms before prosperity'],
    seen:['the treasury has more often gone to the economy first','soldiers have more often taken an early share of the treasury']},
  CAUTIOUS_DARING:{said:['spoke for guarded ground','spoke readily of venture'],
    seen:['the strategic works have more often risen on guarded home ground','the strategic works have more often risen far forward']},
  TRADITIONALIST_INNOVATOR:{said:['kept faith with familiar armies','spoke for new and changing armies'],
    seen:['the armies have more often kept to the same kinds of troops','the armies have more often changed in composition']},
  SETTLER_EXPANSIONIST:{said:['imagined one close heartland','imagined a realm spread wide'],
    seen:['the settlements have more often stayed close together','the settlements have more often spread wide']},
};
/** The owner's private comparison of the sealed words with later play (08 §10.5). It uses the measured value, never the
 * published one, which already holds a little of the declaration. Every comparable Battle must be later than the sealing.
 * Whatever is mixed, variable, unsettled or too young is simply not said. Rebuilt with every read, never appended. */
export function reflectOnLaterPlay(measured:readonly DatedMeasured[],
  sealed:{answers:DeclaredAnswers;name:string;atMs:number}|null):{axis:LivingAxis;text:string;throughMs:number}[]{
  const side=(value:number)=>value<=laterPlay.leftUpTo?0:value>=laterPlay.rightFrom?1:null;
  return sealed?measured.flatMap(row=>{
    if(row.status!=='READY'||row.value===null||row.variable||row.comparableBattles<laterPlay.fromBattles)return [];
    const declared=declaredOn(row.axis,sealed.answers),said=declared&&side(declared.value),seen=side(row.value);
    const played=row.cohort.map(item=>item.battle.playedAtMs);
    if(said===null||seen===null||!played.every(at=>at>sealed.atMs))return [];
    const {said:claims,seen:deeds}=words[row.axis];
    return [{axis:row.axis,throughMs:Math.max(...played),
      text:sealed.name+' '+claims[said]+(said===seen?'; in the Battles since, ':'; yet in the Battles since, ')+deeds[seen]+'.'}];
  }):[];
}

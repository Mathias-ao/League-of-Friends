import {IDENTITY_NAMES,LIVING_AXES,PERSONALITY_BALANCE,type LivingAxis,type LivingHistoryConfig,type MilitaryTradition,
  type Tradition} from './livingHistoryConfig.js';
import type {LivingAffinity} from '../../domain/livingHistoryPlayer.js';

export type Observation={status:'QUALIFIED';value:number}|{status:'PENDING'|'UNAVAILABLE'|'LEFT_OUT';value:null};
export const pending:Observation={status:'PENDING',value:null};
/** A setting made the measure unfair in this Game (02). The Battle's other Games still count. */
export const leftOut:Observation={status:'LEFT_OUT',value:null};
const unavailable:Observation={status:'UNAVAILABLE',value:null};
export const measured=(value:number):Observation=>({status:'QUALIFIED',value});
export const livingAxes=Object.keys(LIVING_AXES) as LivingAxis[];
export const traditions=Object.keys(IDENTITY_NAMES) as Tradition[];
const {bands}=PERSONALITY_BALANCE;
const average=(values:readonly number[])=>values.reduce((sum,n)=>sum+n,0)/values.length;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function percentile(values:readonly number[],fraction:number){
  const sorted=[...values].sort((a,b)=>a-b);
  const index=(sorted.length-1)*fraction, lower=Math.floor(index);
  return sorted[lower]+(sorted[Math.ceil(index)]-sorted[lower])*(index-lower);
}
const normalized=(value:number,bounds:readonly number[])=>clamp((value-bounds[0])/(bounds[1]-bounds[0]));
export const militaryFamilies=['INFANTRY','FOOT_ARCHERS','MELEE_CAVALRY','MOUNTED_RANGED','SIEGE',
  'MONKS','GUNPOWDER','NAVAL'] as const;
export type MilitaryFamily=typeof militaryFamilies[number];
export type FamilyOpportunity=Readonly<{whole:readonly MilitaryFamily[];intervals:Readonly<Record<string,readonly MilitaryFamily[]>>}>;
export type MilitaryUnit={tradition:Exclude<MilitaryTradition,'UNIQUE'>;family:MilitaryFamily;unique:boolean};
export type MilitaryRequest={unit:MilitaryUnit;quantity:number;interval:number;by30:boolean};

/** Shares must already be reconciled in each source window. */
export function prosperousMilitarist(early:number,whole:number,c:LivingHistoryConfig){
  return 100*(c.earlyCommitmentWeight*normalized(early,c.earlyShareBounds)+
    (1-c.earlyCommitmentWeight)*normalized(whole,c.wholeShareBounds));
}

function distribution(rows:readonly MilitaryRequest[],allowed:readonly MilitaryFamily[],minimum:number){
  const counts=new Map(allowed.map(family=>[family,0]));
  let total=0;
  for(const row of rows){
    if(!counts.has(row.unit.family))return null;
    counts.set(row.unit.family,counts.get(row.unit.family)!+row.quantity);
    total+=row.quantity;
  }
  if(allowed.length<2||total<minimum)return null;
  return new Map([...counts].map(([key,value])=>[key,value/total]));
}

export function traditionalistInnovator(rows:readonly MilitaryRequest[],opportunity:FamilyOpportunity,
  completeIntervals:number,c:LivingHistoryConfig):Observation{
  const whole=distribution(rows,opportunity.whole,c.minimumMilitaryRequests);
  if(!whole)return pending;
  const intervals=new Map<number,MilitaryRequest[]>();
  for(const row of rows){
    const bucket=intervals.get(row.interval)??[];
    bucket.push(row);
    intervals.set(row.interval,bucket);
  }
  let previous:ReturnType<typeof distribution>=null;
  const transitions:number[]=[];
  for(let index=0;index<completeIntervals;index++){
    const available=opportunity.intervals[String(index)];
    const current=available?distribution(intervals.get(index)??[],available,c.minimumIntervalRequests):null;
    if(previous&&current&&previous.size===current.size&&[...previous.keys()].every(key=>current.has(key))){
      transitions.push(.5*[...previous].reduce((sum,[key,share])=>sum+Math.abs(current.get(key)!-share),0));
    }
    previous=current;
  }
  if(!transitions.length)return pending;
  const d=-[...whole.values()].reduce((sum,p)=>p>0?sum+p*Math.log(p):sum,0)/Math.log(whole.size);
  const v=clamp(c.transitionMultiplier*percentile(transitions,.5));
  return measured(100*(c.diversityWeight*clamp(d)+(1-c.diversityWeight)*v));
}

export function militaryCommitment(rows:readonly MilitaryRequest[],c:LivingHistoryConfig){
  return rows.reduce((sum,row)=>sum+row.quantity/c.military[row.unit.tradition][1],0);
}

export function militaryMarks(rows:readonly MilitaryRequest[],opportunities:readonly MilitaryTradition[]|null,
  c:LivingHistoryConfig):Record<MilitaryTradition,Observation>{
  const total=militaryCommitment(rows,c);
  const counts=new Map<MilitaryTradition,{quantity:number;commitment:number}>();
  for(const {unit,quantity} of rows){
    const commitment=quantity/c.military[unit.tradition][1];
    const primary=counts.get(unit.tradition)??{quantity:0,commitment:0};
    counts.set(unit.tradition,{quantity:primary.quantity+quantity,commitment:primary.commitment+commitment});
    if(unit.unique){
      const unique=counts.get('UNIQUE')??{quantity:0,commitment:0};
      counts.set('UNIQUE',{quantity:unique.quantity+quantity,commitment:unique.commitment+commitment});
    }
  }
  const result={} as Record<MilitaryTradition,Observation>;
  for(const tradition of Object.keys(c.military) as MilitaryTradition[]){
    const observed=counts.get(tradition);
    if(!observed){
      result[tradition]=opportunities===null?pending:opportunities.includes(tradition)?measured(0):unavailable;
      continue;
    }
    const [meaningful,substantial,minShare,strong]=c.military[tradition];
    const {quantity,commitment}=observed,share=commitment/total;
    result[tradition]=measured((quantity>=substantial&&share>=minShare)||
      (quantity>=Math.ceil(c.strongFocusQuantityFraction*substantial)&&share>=strong)?1:
      quantity>=meaningful&&share>=minShare?.5:0);
  }
  return result;
}

export function economyMark(villagers:number,additionalTcs:number|null,placements:number,commitment:number,c:LivingHistoryConfig){
  let unresolved=false, best=0;
  for(const {villagers:requiredVillagers,additionalTownCentres:requiredTcs,eligiblePlacements:requiredPlacements,
    maximumMilitaryShare:cap,mark} of c.economy){
    if(villagers<requiredVillagers||placements<requiredPlacements||commitment>cap)continue;
    if(requiredTcs===0||(mark===.5&&placements>=c.meaningfulEconomyPlacementAlternative)||
      additionalTcs!==null&&additionalTcs>=requiredTcs){
      best=mark;
      if(best===1)return measured(1);
    }else if(additionalTcs===null)unresolved=true;
  }
  return unresolved?pending:measured(best);
}

export function aggregateRequired(games:readonly Observation[]):Observation{
  const values=games.filter(row=>row.status!=='LEFT_OUT');
  if(games.length&&!values.length)return unavailable;
  if(!values.length||values.some(row=>row.status==='PENDING'))return pending;
  if(values.every(row=>row.status==='UNAVAILABLE'))return unavailable;
  return values.every(row=>row.status==='QUALIFIED')?measured(average(values.map(row=>row.value!))):pending;
}

/** `atMs` is when the Battle was played, where the caller knows it. */
export type CohortMeasurement={context:string;value:number;atMs?:number};
export function recentWindowIsAmbiguous<T>(chronological:readonly T[],window:number,
  compare:(left:T,right:T)=>number){
  const boundary=chronological.length-window;
  if(boundary<=0)return false;
  const recent=chronological.slice(boundary);
  // Schedule slots can order two Battles even when a third Battle with the
  // same timestamp is unordered relative to both. The cutoff is known only
  // when each excluded Battle is strictly earlier than every included one.
  return chronological.slice(0,boundary).some(earlier=>recent.some(later=>compare(earlier,later)>=0));
}

export const tendencyOf=(value:number)=>value<bands.tendency.strongLeftBelow?'STRONG_LEFT':value<bands.tendency.leaningLeftBelow?'LEANING_LEFT':
  value<=bands.tendency.mixedUpTo?'MIXED':value<=bands.tendency.leaningRightUpTo?'LEANING_RIGHT':'STRONG_RIGHT';

/** The measured series, from genuine Battles alone. Internal: only publishPersonality decides what is shown of it. */
export function personalitySeries<T extends CohortMeasurement>(axis:LivingAxis,rows:readonly T[],presentationGate:boolean,
  c:LivingHistoryConfig,compare?:((left:T,right:T)=>number)){
  const groups=new Map<string,T[]>();
  for(const row of rows){
    const group=groups.get(row.context)??[];
    group.push(row);
    groups.set(row.context,group);
  }
  const cohort=[...groups].sort(([ak,a],[bk,b])=>b.length-a.length||ak.localeCompare(bk))[0]?.[1]??[];
  if(compare)cohort.sort(compare);
  const ambiguous=compare&&recentWindowIsAmbiguous(cohort,c.recentPersonalityBattles,compare);
  const selected=cohort.map(row=>row.value);
  const n=selected.length;
  const status=presentationGate&&!ambiguous&&n>=c.minimumComparableBattles?'READY':
    groups.size>1&&n<c.minimumComparableBattles?'CONTEXT_LIMITED':'DEVELOPING';
  const value=status==='READY'?c.careerWeight*percentile(selected,.5)+(1-c.careerWeight)*
    percentile(selected.slice(-c.recentPersonalityBattles),.5):null;
  const maturity=n>=bands.maturity.matureFrom?'MATURE':n>=bands.maturity.establishedFrom?'ESTABLISHED':
    n>=bands.maturity.emergingFrom?'EMERGING':n>=bands.maturity.earlyTendencyFrom?'EARLY_TENDENCY':'DEVELOPING';
  const tendency=value===null?null:tendencyOf(value);
  return {axis,labels:LIVING_AXES[axis],status,value,maturity,tendency,comparableBattles:n,
    // First and last comparable Battle. For the server: publishPersonality keeps them back.
    playedMs:n&&cohort.every(row=>row.atMs!==undefined)?[Math.min(...cohort.map(row=>row.atMs!)),Math.max(...cohort.map(row=>row.atMs!))]:null,
    variable:value!==null&&n>=bands.variableFromBattles&&percentile(selected,.75)-percentile(selected,.25)>=c.variabilityIqr} as const;
}

export function identitySeries(tradition:Tradition,values:readonly Observation[],c:LivingHistoryConfig){
  const marks=values.reduce((sum,row)=>sum+(row.status==='QUALIFIED'?row.value:0),0);
  const tolerance=Number.EPSILON*Math.max(1,marks)*values.length;
  const recent=values.slice(-c.affinityBattles).filter(row=>row.status==='QUALIFIED').map(row=>row.value!);
  const affinity=recent.length>=c.minimumAffinityOpportunities?100*average(recent):null;
  const affinityBand:LivingAffinity|null=affinity===null?null:affinity<bands.affinity.occasionalFrom?'DORMANT':affinity<bands.affinity.practisedFrom?'OCCASIONAL':
    affinity<bands.affinity.favouredFrom||recent.filter(mark=>mark>0).length<c.favouredMinimumUse?'PRACTISED':'FAVOURED';
  return {tradition,marks,affinity,affinityBand,
    status:values.some(row=>row.status==='QUALIFIED')?'MEASURED':values.some(row=>row.status==='PENDING')?'PENDING':'UNAVAILABLE',
    identities:IDENTITY_NAMES[tradition].flatMap((name,index)=>marks+tolerance>=c.tierMarks[index]?
      [{id:tradition+'_'+(index+1),name,affinityBand}]:[])};
}

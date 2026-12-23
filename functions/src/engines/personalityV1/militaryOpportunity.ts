import type {MilitaryFamily} from './livingHistoryMeasures.js';
import type {MilitaryTradition} from './livingHistoryConfig.js';
import {LIVING_MILITARY_TAXONOMY,livingMilitaryUnit} from './livingMilitaryTaxonomy.js';
import {MILITARY_OPPORTUNITY_188329} from './militaryOpportunity188329.js';

/**
 * Automatic build-exact military opportunity sets (spec 08 section 7).
 * Availability per age comes from the pinned per-civilization trees; the
 * player's age comes only from observed requests:
 * - lower bound: a request for an entity that the civilization's tree places in
 *   age A proves age A had been reached (the command cannot be issued earlier);
 * - upper bound: an age cannot have been reached before its advancement was
 *   first requested.
 * A later recorded starting age raises both bounds from the first moment.
 * An interval qualifies only when both bounds agree throughout it, so an age
 * advancement inside an interval, or an age that is merely estimated, never
 * yields an opportunity set. Anything else fails closed (null).
 */
export const MILITARY_OPPORTUNITY_VERSION='AOF_MILITARY_OPPORTUNITY_V1';
const AGE_EVIDENCE_VERSION='AOF_AGE_EVIDENCE_V1';
const TEN_MINUTES=600_000;
const AGE_TECHS=[101,102,103] as const;
const KINDS={unit:'u',technology:'t',building:'b'} as const;
type Table={civs:Record<string,{units:Record<string,readonly number[]>;evidence:Record<string,readonly string[]>}>};
const TABLES:Readonly<Record<number,Table>>=Object.freeze({188329:MILITARY_OPPORTUNITY_188329 as unknown as Table});

export interface AutomaticMilitaryOpportunity {
  taxonomy:string;opportunityKey:string;
  families:{whole:MilitaryFamily[];intervals:Record<string,MilitaryFamily[]>};
  traditions:MilitaryTradition[];
}

export function automaticMilitaryOpportunity(build:number|null,catalog:unknown,civilization:unknown,
  evidence:any,clock:number,startingAge=0):AutomaticMilitaryOpportunity|null{
  const table=build!==null&&Object.hasOwn(TABLES,build)?TABLES[build]:null;
  const civ=table&&typeof civilization==='number'&&Object.hasOwn(table.civs,String(civilization))?
    table.civs[String(civilization)]:null;
  if(!civ||catalog!=='AOF_ENTITY_CATALOG_V1_2'||!Number.isSafeInteger(clock)||clock<=0||
    evidence?.version!==AGE_EVIDENCE_VERSION||evidence.complete!==true||
    !Array.isArray(evidence.firstRequests)||evidence.firstRequests.length>20000)return null;
  const ageOf=new Map<string,number>();
  for(const [age,keys] of Object.entries(civ.evidence))for(const key of keys)ageOf.set(key,Number(age));
  const proofs:{at:number;age:number}[]=[],clicks=new Map<number,number>(),seen=new Set<string>();
  for(const row of evidence.firstRequests){
    const prefix=Object.hasOwn(KINDS,row?.kind)?KINDS[row.kind as keyof typeof KINDS]:null;
    if(!prefix||!Number.isSafeInteger(row.id)||row.id<0||!Number.isSafeInteger(row.atMs)||
      row.atMs<0||row.atMs>clock)return null;
    const key=prefix+row.id;
    if(seen.has(key))return null;
    seen.add(key);
    const age=ageOf.get(key);
    if(age!==undefined)proofs.push({at:row.atMs,age});
    if(prefix==='t'&&(AGE_TECHS as readonly number[]).includes(row.id))clicks.set(row.id,row.atMs);
  }
  // Ages reached before the start need no request, and a request for one contradicts that start.
  const reached=AGE_TECHS.slice(0,startingAge);
  if(!Number.isSafeInteger(startingAge)||startingAge<0||reached.some(id=>clicks.has(id)))return null;
  for(const id of reached)clicks.set(id,0);
  // Advancements are sequential: a later age cannot be requested before an earlier one.
  const [feudal,castle,imperial]=AGE_TECHS.map(id=>clicks.get(id));
  if((castle!==undefined&&(feudal===undefined||castle<feudal))||
    (imperial!==undefined&&(castle===undefined||imperial<castle)))return null;
  const lower=(t:number)=>proofs.reduce((age,p)=>p.at<=t&&p.age>age?p.age:age,1+reached.length);
  const upper=(t:number)=>1+[feudal,castle,imperial].filter(at=>at!==undefined&&at<=t).length;
  if(proofs.some(p=>p.age>upper(p.at)))return null;
  const available=(age:number)=>{
    const families=new Set<MilitaryFamily>(),traditions=new Set<MilitaryTradition>();
    for(let a=1;a<=age;a++)for(const id of civ.units[String(a)]??[]){
      const unit=livingMilitaryUnit(build,catalog,id);
      if(!unit)return null;
      families.add(unit.family);traditions.add(unit.tradition);
      if(unit.unique)traditions.add('UNIQUE');
    }
    return {families:[...families].sort(),traditions:[...traditions].sort()};
  };
  const finalAge=lower(clock);
  if(finalAge!==upper(clock))return null;
  const whole=available(finalAge);
  if(!whole)return null;
  const intervals:Record<string,MilitaryFamily[]>={};
  for(let i=0;i<Math.floor(clock/TEN_MINUTES);i++){
    const start=i*TEN_MINUTES,age=lower(start);
    if(age!==upper(start+TEN_MINUTES-1))continue;
    const set=available(age);
    if(!set)return null;
    intervals[String(i)]=set.families;
  }
  return {taxonomy:LIVING_MILITARY_TAXONOMY,opportunityKey:`BUILD_${build}_CIV_${civilization}`,
    families:{whole:whole.families,intervals},traditions:whole.traditions};
}

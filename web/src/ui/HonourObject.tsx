import type {AchievementSummary} from '../domain/league';
import {HonourPicture} from './CourtArt';
import {Medal,Shield,familyOf} from './HonourArt';
import {TrophyRelief} from './TrophyCase';

/** One earned honour as the same object wherever it is shown. An epithet is an inscription and has none. */
export function HonourObject({kind,name,rank}:{kind:NonNullable<AchievementSummary['kind']>;name:string;rank?:number|null}){
  if(kind==='EPITHET')return null;
  const step=kind==='DISTINCTION'?rank??1:null;
  return <HonourPicture name={step?familyOf(name):name} rank={step}>
    {kind==='HIGH_DISTINCTION'?<Medal name={name}/>:kind==='TROPHY'?<TrophyRelief name={name}/>:<Shield name={name} rank={step} rare={kind==='RARE'}/>}</HonourPicture>;
}

import type {AchievementSummary} from '../domain/league';
import {familyOf} from '../domain/recognition';
import {HonourPicture} from './CourtArt';

/** One earned honour as the same object wherever it is shown. An epithet is an inscription and has none. */
export function HonourObject({kind,name,rank}:{kind:NonNullable<AchievementSummary['kind']>;name:string;rank?:number|null}){
  if(kind==='EPITHET')return null;
  return kind==='DISTINCTION'?<HonourPicture name={familyOf(name)} rank={rank??1}/>:<HonourPicture name={name} rank={rank}/>;
}

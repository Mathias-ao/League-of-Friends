import {isolatedStagingProject} from './stagingProject';

export function recognitionEnabled(env:Record<string,string|boolean|undefined>|undefined){
  return env?.VITE_AOF_RECOGNITION_V1==='v1'&&isolatedStagingProject(env);
}
/** `getMyHighDistinctions`: The Last Standard, from sole FFA Battle victories. */
export interface HighDistinctions{
  distinctions:Array<{id:string;name:string;grade:number;victories:number;nextGradeAt:number|null;
    milestones:Array<{grade:number;battleId?:string;atMs?:number|null}>}>;
  pendingBattles:number;
}
export type UnbrokenState='DEVELOPING'|'EARNED'|'PENDING'|'PENDING_ORDER'|'ENDED';
export interface UnbrokenCampaign{
  seasonId:string;active:boolean;state:UnbrokenState;wins:number;pendingGames:number;eligible:boolean;
  commemoration:{streak:number|null;status:'DEVELOPING'|'ENDED_BY_DEFEAT'|'CONCLUDED_UNDEFEATED'}|null;
}
/** `getMyUnbroken`: the current Season's campaign and one commemoration per Season. */
export interface Unbroken{id:string;name:string;required:number;current:UnbrokenCampaign|null;commemorations:UnbrokenCampaign[]}

/** One honest line per state; an unresolved Game never reads as a claim either way. */
export function unbrokenText(campaign:UnbrokenCampaign,required:number){
  switch(campaign.state){
    case'EARNED':return `Unbroken: ${campaign.wins} Games won this Season, none lost.`;
    case'DEVELOPING':return `${campaign.wins} of ${required} Games won, none lost.`;
    case'ENDED':return campaign.commemoration?.streak?`Unbroken for ${campaign.commemoration.streak} Games before a defeat.`
      :'A Game was lost this Season.';
    case'PENDING_ORDER':return 'This Season’s campaign ended in defeat. Earlier qualification is pending.';
    default:return 'Developing: some Games are not yet decided.';
  }
}

/** A Distinction is called "Family · Rank". */
export const familyOf=(name:string)=>name.split(' · ')[0];

/** Where a High Distinction was earned: "Earned in First Muster (2), Second Muster." */
export function earnedIn(battles:readonly {title:string}[]|undefined):string{
  const counts=new Map<string,number>();
  for(const {title} of battles??[])counts.set(title,(counts.get(title)??0)+1);
  return counts.size?`Earned in ${[...counts].map(([title,count])=>title+(count>1?` (${count})`:'')).join(', ')}.`:'';
}

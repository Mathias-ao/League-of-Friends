export interface SeasonPlan {number:number;plannedMainEvents:number}
export interface PastStanding {playerId:string;steamName:string;leaguePoints:number;mainEventWins:number;warmupWins:number;wins:number;losses:number}
/** A closed Season as it was announced (design 01). */
export interface PastSeason {
  seasonId:string;number:number;name:string;closedAt:string|null;mainEventsPlayed:number;plannedMainEvents:number;
  championPlayerIds:string[];standings:(PastStanding&{rank:number})[];emperor:PastStanding|null;
  correction:{championChanged:boolean;standingsChanged:boolean}|null;beingCorrected:boolean;
}
export interface SeasonHonours {
  seasonId:string;
  /** Records and trophies are still being rebuilt after the closing. */
  settling:boolean;
  trophies:{name:string;holder:string;record:string}[];
  records:{code:string;name:string;tab:string;unit:string;value:number;holders:{playerId:string;name:string;matchId:string|null}[]}[];
}

export function numeral(value:number):string{
  let rest=value,text='';
  for(const [size,sign] of [[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']] as const)while(rest>=size){text+=sign;rest-=size;}
  return text;
}

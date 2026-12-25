export interface SeasonSetupRecord {
  seasonId:string;name:string;status:string;startsAt:string|null;endsAt:string|null;
  plannedMainEvents?:number;closedAt?:string|null;reopened?:boolean;catchingUp?:boolean;
}
export interface GoldPolicy {
  fingerprint:string;mainVictory:number;mainImperialVictory:number;
  policy:{policyId:string;warmupCompletion:number;warmupVictoryCompletion:number;mainService:number;bye:number;imperialParticipation:number;
    victory:Record<'PUNCHING_UP'|'EQUAL'|'PUNCHING_DOWN',number>};
  finalEventRewards?:{multiplayerWarmupVictory:number;mercenaryService:number;soleFfaVictory?:{warmup:number;mainEvent:number}};
  ffaPlacement?:Record<'warmup'|'mainEvent',{second:{gold:number};third:{gold:number}}>;
}
export interface SeasonBlocker {
  kind:string;eventId:string|null;matchId:string|null;eventTitle:string|null;message:string;cancellable?:boolean;endsAt?:string;
}
export interface SeasonNotice {eventId:string|null;eventTitle:string|null;message:string;}
export interface FinalStanding {rank:number;playerId:string;steamName:string;leaguePoints:number;mainEventWins:number;warmupWins:number;}
export interface SeasonClosing {
  seasonId:string;name:string;blockers:SeasonBlocker[];notices?:SeasonNotice[];mainEventsPlayed:number;plannedMainEvents:number;
  standings:FinalStanding[];emperor:Omit<FinalStanding,'rank'>|null;championPlayerIds:string[];
}

/** The amounts the Emperor confirms, in the words the Treasury uses. */
export function goldPolicyValues(gold:GoldPolicy):[string,string][] {
  const {policy,finalEventRewards:extra,ffaPlacement:places}=gold,rows:[string,string][]=[
    ['Warmup, defeat or victory',`${policy.warmupCompletion} or ${policy.warmupVictoryCompletion}`],
    ['1v1 Warmup victory bounty (weaker, equal, stronger opponent)',`${policy.victory.PUNCHING_DOWN}, ${policy.victory.EQUAL}, ${policy.victory.PUNCHING_UP}`],
    ['Warmup Bye',String(policy.bye)],['Main Event service',String(policy.mainService)],
    ['Main Event victory',String(gold.mainVictory)],['Victory over the Emperor, extra',String(gold.mainImperialVictory)],
    ['Warmup against the Emperor, extra',String(policy.imperialParticipation)]];
  if(extra)rows.push(['Team Warmup victory bounty',String(extra.multiplayerWarmupVictory)],['Mercenary service',String(extra.mercenaryService)]);
  if(extra?.soleFfaVictory)rows.push(['FFA won alone, Warmup or Main Event',`${extra.soleFfaVictory.warmup} or ${extra.soleFfaVictory.mainEvent}`]);
  if(places)rows.push(['FFA second and third place, Warmup',`${places.warmup.second.gold} and ${places.warmup.third.gold}`],
    ['FFA second and third place, Main Event',`${places.mainEvent.second.gold} and ${places.mainEvent.third.gold}`]);
  return rows;
}
export interface SeasonAdministrationData {
  schemaVersion:'AOF_SEASON_ADMINISTRATION_1';activeSeasonId:string|null;seasons:SeasonSetupRecord[];
  mayGovern?:boolean;goldPolicy?:GoldPolicy|null;
}
export interface SeasonCreationInput {requestId:string;name:string;startsAt:string;endsAt:string;mainEvents:number;}

/** UI validation supplements, and never replaces, the existing server guards. */
export function seasonCreation(name:string,startsAt:string,endsAt:string,requestId:string,mainEvents=9):SeasonCreationInput {
  const title=name.trim(),start=new Date(startsAt),end=new Date(endsAt);
  if(!title||title.length>100)throw Error('Season name must contain 1–100 characters.');
  if(!startsAt||!endsAt||!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))
    throw Error('Choose a valid Season opening and closing date/time.');
  if(start>=end)throw Error('Season end must be after its start.');
  if(!Number.isInteger(mainEvents)||mainEvents<1||mainEvents>50)throw Error('Plan the Season with 1 to 50 Main Events.');
  return {requestId,name:title,startsAt:start.toISOString(),endsAt:end.toISOString(),mainEvents};
}

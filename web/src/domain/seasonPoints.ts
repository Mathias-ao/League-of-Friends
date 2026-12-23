import balance from '../../../functions/config/season-points.json';

/** The announced amounts, from the file that settlement uses. */
export const seasonPoints={warmup:balance.warmup,mainEvent:balance.mainEvent,placement:balance.placement};
export const mainVictoryPoints=(format:string|null,diplomacyEnabled:unknown)=>{
  const {duelOrTeam,ffa,diplomaticFfaPool}=balance.mainEvent.victory;
  return format!=='FFA'?duelOrTeam:diplomacyEnabled?diplomaticFfaPool:ffa;
};
/** Keep full precision in storage; round shared points only for presentation. */
export function formatLeaguePoints(value:number):string {
  const rounded=Math.round(value*100)/100;
  return (Math.abs(rounded-value)>1e-9?"≈":"")+new Intl.NumberFormat("en-GB",{maximumFractionDigits:2}).format(Math.abs(value)<1e-9 ? 0:value);
}

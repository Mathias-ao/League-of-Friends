import configuration from '../../../functions/config/season-points.json';

export type SeasonPoints=(typeof configuration.versions)[number];
/** The announced amounts of the version a Match stores, from the file that settlement uses. Unknown versions announce nothing. */
export const seasonPointsFor=(rules:Record<string,unknown>|null|undefined):SeasonPoints|null=>
  configuration.versions.find(points=>points.version===rules?.modelVersion)??null;
export const mainVictoryPoints=(points:SeasonPoints,format:string|null,diplomacyEnabled:unknown)=>{
  const {duelOrTeam,ffa,diplomaticFfaPool}=points.mainEvent.victory;
  return format!=='FFA'?duelOrTeam:diplomacyEnabled?diplomaticFfaPool:ffa;
};
/** Keep full precision in storage; round shared points only for presentation. */
export function formatLeaguePoints(value:number):string {
  const rounded=Math.round(value*100)/100;
  return (Math.abs(rounded-value)>1e-9?"≈":"")+new Intl.NumberFormat("en-GB",{maximumFractionDigits:2}).format(Math.abs(value)<1e-9 ? 0:value);
}

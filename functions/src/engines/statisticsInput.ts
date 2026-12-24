/** Which measures read the recording worker's corrected input (true unit lists, orders that were not
 * cancelled, age times per civilization). A recording made before the correction keeps its numbers, so
 * these measures carry the input version in their model: old and new are never added or compared. */
const measures:ReadonlySet<string>=new Set([
  // Age times, and what is counted up to an age.
  'feudal','castle','imperial','earlyWalls','housesBeforeFeudal','wallStyle','tcIdle','darkAgeGap','farmsBeforeCastle','militaryBuildingsCastle',
  // Requests, without the cancelled ones.
  'villagers10','villagers20','villagerRequests','feudalVillagers','firstMilitary','firstMilitaryUnit','loom','horseCollar','buildOrderExecution',
  'food','wood','gold','stone','total','tradeUnits','ecoMilitary20','economyTechs','militaryCommitment','militaryTechs','unitRequests',
  'blacksmith30','army10','army15','army20',
  // Which units were ordered.
  'scouting','raidsOut','raidsIn','firstRaid','response','responded','received','garrisonsDuringRaids','skirmishes','skirmishTime','combatApm',
  'ecoActionsFights','battlesFought','battleTime','greatBattles','assistsOut','assistsIn','cooperation','reinforcements',
]);

export function labelStatisticsInput(models:Record<string,string>,scope:any):void{
  const version=typeof scope?.inputVersion==='string'?scope.inputVersion:'';
  if(!version)return;
  for(const [id,model] of Object.entries(models))
    if(measures.has(id)&&model&&model!=='unknown'&&!model.endsWith('+'+version))models[id]=model+'+'+version;
}

/** An age that was asked for but whose research time is unknown (such as Portuguese and their allies): say so. */
export function explainUnknownAges(unavailable:Record<string,string>,participant:any):void{
  const ages=participant?.opening?.ageUp??{},reason='The age time of this civilization or its allies is unknown.';
  const unknown=(age:string)=>ages[age]?.clickAtMs!=null&&ages[age].researchDurationMs===null;
  for(const age of ['feudal','castle','imperial'])if(unknown(age))unavailable[age]=reason;
  if(unknown('feudal'))unavailable.earlyWalls=unavailable.housesBeforeFeudal=reason;
}

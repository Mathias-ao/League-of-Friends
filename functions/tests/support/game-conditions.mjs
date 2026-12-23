// Synthetic played settings for tests of measured performances.
export function standard(count=2,townCenters=1){
  const fact=value=>({value,source:'controlled'});
  return {version:1,players:Array.from({length:count},(_,i)=>({replaySlot:i+1,townCenters:fact(townCenters),villagers:fact(3),usualVillagers:fact(3),militaryBuildings:fact(0)})),
    mapId:fact(9),moddedMap:fact(false),waterPercent:fact(0),waterPercentMax:fact(0),sharedLandmass:fact(true),
    startingAge:fact(0),endingAge:fact(3),resources:fact(0),population:fact(200),speed:fact(1.69),visibility:fact(0),treaty:fact(0),
    customScenario:fact(false),dataMod:fact(false),cheats:fact(false),empireWars:fact(false),suddenDeath:fact(false),turbo:fact(false),allTechnologies:fact(false)};
}

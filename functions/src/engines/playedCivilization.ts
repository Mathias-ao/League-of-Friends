import {civilizationIdentities} from '../domain/civilizationCatalogue.js';

const byGameId=new Map(civilizationIdentities.map(row=>[row.gameId,row.id]));
/** The civilizations really played, by player ID. The recording's slot is joined to the player through the approved
 * mapping, never by order. A number the catalogue does not know is left out. Callers show it only with an official result. */
export function playedCivilizations(source:any):Map<string,string>{
  const facts:any[]=source?.matchFacts?.players??[],played=new Map<string,string>();
  for(const {playerId,replaySlot} of source?.playerMapping??[]){
    const id=byGameId.get(facts.find(row=>(row.replaySlot??row.playerId)===replaySlot)?.civilization?.rawId);
    if(id)played.set(playerId,id);
  }
  return played;
}

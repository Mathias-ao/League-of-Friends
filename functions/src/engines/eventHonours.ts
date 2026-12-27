import type {DistinctionAward} from './distinctions.js';
import {publicBattles,type HighDistinctionAward} from './highDistinctions.js';
import type {RecordGame} from './competitiveRecords.js';
import type {SchoolAward} from './schools.js';

/** What the Imperial Verdict of an Event announces beside its Commendations, the weightiest first (owner, 25 December
 * 2026). Trophies are added when it is read, because their time can come later. */
export const HONOUR_KINDS=['HIGH_DISTINCTION','TROPHY','RARE','DISTINCTION'] as const;
export interface EventHonour {kind:typeof HONOUR_KINDS[number];playerId:string;name:string;description:string;rank:number|null;matchIds:string[]}
export const byWeight=(a:EventHonour,b:EventHonour)=>HONOUR_KINDS.indexOf(a.kind)-HONOUR_KINDS.indexOf(b.kind)||(b.rank??0)-(a.rank??0)||
  a.name.localeCompare(b.name)||a.playerId.localeCompare(b.playerId);

/** For every Event the honours its Battles brought. A rank is announced where it was reached, also after a higher one
 * came in a later Event. The epithet is left out: its Schools may come from elsewhere. */
export function buildEventHonours(games:readonly RecordGame[],high:ReadonlyMap<string,readonly HighDistinctionAward[]>,schools:ReadonlyMap<string,readonly SchoolAward[]>,
  distinctions:ReadonlyMap<string,readonly DistinctionAward[]>):Map<string,EventHonour[]>{
  const eventOf=new Map(games.map(({game})=>[game.matchId,game.eventId])),events=new Map<string,EventHonour[]>();
  const add=(eventId:string|null|undefined,honour:EventHonour)=>{if(eventId)events.set(eventId,[...events.get(eventId)??[],honour]);};
  // A medal with grades is news only where its grade rose.
  for(const [playerId,awards] of high)for(const award of awards)if(award.rises)for(const [eventId,rise] of new Map(award.rises.map(row=>[row.eventId,row])))
    add(eventId,{kind:'HIGH_DISTINCTION',playerId,name:award.name,description:award.description,rank:rise.rank,matchIds:[rise.matchId]});
  else for(const eventId of new Set(award.battles.map(row=>row.eventId)))
    if(eventId)add(eventId,{kind:'HIGH_DISTINCTION',playerId,name:award.name,description:award.description,rank:null,matchIds:publicBattles(award,{eventId}).map(row=>row.matchId)});
  for(const [playerId,awards] of schools)for(const award of awards)if(!award.epithet)
    add(eventOf.get(award.matchId),{kind:'RARE',playerId,name:award.name,description:award.description,rank:null,matchIds:[award.matchId]});
  for(const [playerId,awards] of distinctions)for(const award of awards){
    const reached=new Map<string,typeof award.rises[number]>();
    for(const rise of award.rises){const eventId=eventOf.get(rise.matchId);if(eventId)reached.set(eventId,rise);}
    for(const [eventId,rise] of reached)add(eventId,{kind:'DISTINCTION',playerId,name:rise.name,description:award.description,rank:rise.rank,matchIds:[rise.matchId]});
  }
  for(const honours of events.values())honours.sort(byWeight);
  return events;
}

import type {Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {rowsBeforeLastEvent,seasonRows,type SeasonRow} from '../engines/seasonStandings.js';
import {competitionRecords} from '../queries/seasonCompetitionRecord.js';

/** The points and win–loss of one Season, without names, order or Emperor: those are read live. */
export interface SeasonPart {
  rows:SeasonRow[];
  /** The same before the last settled Event, for the places won or lost since. */
  before:ReturnType<typeof rowsBeforeLastEvent>;
  /** Players with an accepted Season result, whose win–loss therefore comes from `rows`. */
  recorded:string[];
}
export async function buildSeasonPage(tx:Transaction,seasonId:string):Promise<{shared:SeasonPart;private:{}}>{
  const [standings,matches,ledger,events]=await Promise.all([
    tx.get(db.collection(collections.seasons).doc(seasonId).collection('standings')),
    tx.get(db.collection(collections.matches).where('seasonId','==',seasonId)),
    tx.get(db.collection(collections.leaguePointLedger).where('seasonId','==',seasonId)),
    tx.get(db.collection(collections.events).where('seasonId','==',seasonId))]);
  const recorded=new Set<string>();
  for(const row of matches.docs){
    const match=row.data();
    if(match.context?.affectsSeasonStats===true&&match.canonicalResult)
      for(const player of match.participants??[])recorded.add(player.playerId);
  }
  return {shared:{rows:seasonRows({standings:standings.docs,matches:matches.docs,ledger:ledger.docs,
    records:await competitionRecords(tx,matches.docs)}),
    before:rowsBeforeLastEvent({events:events.docs,matches:matches.docs,ledger:ledger.docs}),recorded:[...recorded].sort()},private:{}};
}

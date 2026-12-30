import type {Transaction} from 'firebase-admin/firestore';
import {db} from '../config/firebase.js';
import {collections} from '../domain/collections.js';
import {eventHistory,rowsBeforeLastEvent,seasonRows,type SeasonRow} from '../engines/seasonStandings.js';
import {competitionRecords} from '../queries/seasonCompetitionRecord.js';
import {readCurrentBattleWinners} from '../services/currentBattleWinners.js';

/** The points and win–loss of one Season, without names, order or Emperor: those are read live. */
export interface SeasonPart {
  rows:SeasonRow[];
  /** The same before the last settled Event, for the places won or lost since. */
  history:ReturnType<typeof eventHistory>;
  before:ReturnType<typeof rowsBeforeLastEvent>;
  /** Players with an accepted Season result, whose win–loss therefore comes from `rows`. */
  recorded:string[];
  /** Battles that hold a result which is no longer official, because its Games or their recording no longer prove it.
   * The Battle document alone cannot tell. With the revision of that result: a newer one is judged by the next build. */
  revoked:{matchId:string;revision:number}[];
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
  const counted=new Set<string>(),records=await competitionRecords(tx,matches.docs,counted);
  const doubtful=matches.docs.filter(row=>{
    const match=row.data();
    return match.status==='COMPLETED'&&match.canonicalResult&&!match.activeResultDisputeId&&match.opponentKind!=='AI'&&!counted.has(row.id);
  });
  const revoked=(await Promise.all(doubtful.map(async row=>await readCurrentBattleWinners(row,tx)?[]:[{matchId:row.id,revision:Number(row.data().canonicalResult.revision??1)}])))
    .flat().sort((a,b)=>a.matchId<b.matchId?-1:1);
  return {shared:{revoked,rows:seasonRows({standings:standings.docs,matches:matches.docs,ledger:ledger.docs,records}),
    history:eventHistory({events:events.docs,matches:matches.docs,ledger:ledger.docs,standings:standings.docs,revoked}),
    before:rowsBeforeLastEvent({events:events.docs,matches:matches.docs,ledger:ledger.docs}),recorded:[...recorded].sort()},private:{}};
}

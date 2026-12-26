import type {DocumentData as Data} from 'firebase-admin/firestore';
import {NOT_PLAYED} from '../domain/types.js';

/** An Event that has concluded and in which nothing is provisional: every Battle that counts has its result and its points,
 * as `standingsSettled` asks of the Event's page. */
export function eventSettled(event:Data,battles:readonly Data[]):boolean{
  const played=battles.filter(battle=>!NOT_PLAYED.includes(battle.status)&&!battle.replacementMatchId);
  return event.status==='COMPLETED'&&!!event.completedAt&&played.some(battle=>battle.scoringSnapshot?.rules?.act==='MAIN')&&
    played.every(battle=>battle.status==='COMPLETED'&&!!battle.canonicalResult&&!battle.activeResultDisputeId&&
      battle.scoringResultRevision===battle.canonicalResult.revision&&battle.scoringState!=='PLACEMENTS_PENDING');
}

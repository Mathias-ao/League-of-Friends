/** The canonical, match-local membership index (`participantIds`): sorted, unique, valid player ids derived
 * only from the authoritative `participants` of the same Match document. It is never a second authority; it is
 * rewritten in the same transaction as every write that creates or changes `participants`, and a read-only audit
 * measures it against `participants`. */
export const PARTICIPANT_ID_PATTERN=/^[A-Za-z0-9_-]{1,128}$/;
export const MAX_MATCH_PARTICIPANTS=8;

export type ParticipantIndexState='CORRECT'|'MISSING'|'MALFORMED'|'DUPLICATE'|'STALE'|'NO_PARTICIPANTS';

/** The index implied by `participants`, or null when `participants` itself is not a valid roster. */
export function canonicalParticipantIds(participants:unknown):string[]|null{
  if(!Array.isArray(participants)||!participants.length||participants.length>MAX_MATCH_PARTICIPANTS)return null;
  const ids=new Set<string>();
  for(const row of participants){
    const id=row&&typeof row==='object'?(row as {playerId?:unknown}).playerId:null;
    if(typeof id!=='string'||!PARTICIPANT_ID_PATTERN.test(id)||ids.has(id))return null;
    ids.add(id);
  }
  return [...ids].sort();
}
/** For writers: throws rather than writing a Match whose roster cannot be indexed. */
export function participantIdsOrThrow(participants:unknown):string[]{
  const ids=canonicalParticipantIds(participants);
  if(!ids)throw new Error('MATCH_PARTICIPANTS_NOT_INDEXABLE');
  return ids;
}
/** Classifies one stored Match against its own `participants`. Pure; no I/O. */
export function classifyParticipantIndex(match:{participants?:unknown;participantIds?:unknown}|null|undefined):ParticipantIndexState{
  const expected=canonicalParticipantIds(match?.participants);
  if(!expected)return 'NO_PARTICIPANTS';
  const stored=match?.participantIds;
  if(stored===undefined||stored===null)return 'MISSING';
  if(!Array.isArray(stored)||stored.some(id=>typeof id!=='string'||!PARTICIPANT_ID_PATTERN.test(id)))return 'MALFORMED';
  if(new Set(stored).size!==stored.length)return 'DUPLICATE';
  return stored.length===expected.length&&stored.every((id,index)=>id===expected[index])?'CORRECT':'STALE';
}

/** What `adminGetGrandOpeningReadiness` returns to the reigning Emperor. Counts and blockers only. */
export type OpeningBlocker='OFFICIAL_EVENT_II_NOT_SETTLED'|'NO_QUALIFIED_SOURCE_COVERAGE'|'REVELATION_READS_DISABLED'|
  'REVELATION_READ_FAILED'|'DISCLOSURE_AUTHORITY_UNAVAILABLE'|'CHALLENGE_CAPABILITY_UNAVAILABLE';
export interface OpeningReadiness{
  open:boolean;openedAt?:string|null;revision:string;blockers:OpeningBlocker[];countedEventIds:string[];
  eventCoverage:Array<{eventId:string;qualifiedGames:number}>;
  coverage:{settledEvents:number;battles:number;games:number;gamesWithCurrentSource:number;qualifiedGames:number;
    pendingGames:number;unreadableRetainers:number};
  diagnostics:{retainers:number;durationMs:number;failures:Record<string,number>}|null;
}
export const OPENING_CONFIRMATION='OPEN_THE_WAR_ROOM';
export const blockerText:Record<OpeningBlocker,string>={
  OFFICIAL_EVENT_II_NOT_SETTLED:'Official Event II has not settled.',
  NO_QUALIFIED_SOURCE_COVERAGE:'No qualified source coverage belongs to the counted Events.',
  REVELATION_READS_DISABLED:'Revelation reads are not enabled.',
  REVELATION_READ_FAILED:'Some Retainers’ histories could not be read.',
  DISCLOSURE_AUTHORITY_UNAVAILABLE:'The disclosure approval does not name the live authorities.',
  CHALLENGE_CAPABILITY_UNAVAILABLE:'Challenges are not yet available.'};
/** The Events the Emperor may confirm: counted, and with qualified coverage of their own. */
export const confirmableEvents=(readiness:OpeningReadiness)=>
  readiness.eventCoverage.filter(row=>row.qualifiedGames>0).map(row=>row.eventId);

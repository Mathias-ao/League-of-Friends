/** A Season is planned as nine official Main Events (owner, 22 December 2026). The number is set for each Season
 * before it opens. It is a plan: only the reigning Emperor closes a Season, earlier or later. */
export const DEFAULT_MAIN_EVENTS=9;
export const MAX_MAIN_EVENTS=50;
export const isSeasonLength=(value:unknown):value is number=>
  Number.isSafeInteger(value)&&Number(value)>=1&&Number(value)<=MAX_MAIN_EVENTS;
export const plannedMainEvents=(season:FirebaseFirestore.DocumentData|undefined):number=>
  isSeasonLength(season?.plannedMainEvents)?season!.plannedMainEvents:DEFAULT_MAIN_EVENTS;

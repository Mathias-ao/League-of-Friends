import {isolatedStagingProject} from './stagingProject';
import type {Standing} from './retainerStanding';

/** Cross-player summaries are default off and need the isolated project, as the server does. */
export function retainerSummaryEnabled(env:Record<string,string|boolean|undefined>|undefined){
  return env?.VITE_AOF_RETAINER_DISCLOSURE==='v1'&&isolatedStagingProject(env);
}
export type SummaryKind='IDENTITY'|'PERSONALITY'|'REPUTATION';
/** `getRetainerSummary`: only the allowlisted summary of one other Retainer; never relationships, Hostility,
 * Chronicle, testimony or evidence. PENDING is the server's honest "not yet established". */
export type RetainerSummary={version:string;playerId:string;summary:SummaryKind}&(
  |{state:'PENDING'}
  |{state:'AVAILABLE';identity:{id:string;name:string}}
  |{state:'AVAILABLE';sliders:Array<{axis:string;labels:string[];status:string;
    /** The side the published value leans to, never the number. */
    direction:'LEFT'|'BALANCED'|'RIGHT'|null;maturity:string;variable:boolean}>}
  |{state:'AVAILABLE';reputation:Array<Standing&{track:string}>});
/** Identity, Personality and Reputation are open to every Retainer before and after the opening (design 00 §4). */
export const summaryKinds:readonly SummaryKind[]=['IDENTITY','PERSONALITY','REPUTATION'];

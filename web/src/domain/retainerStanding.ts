import {isolatedStagingProject} from './stagingProject';

export type {RetainerStanding,Standing,RelationshipTrack,ReputationTrack} from '../../../functions/src/domain/retainerStanding';
export function retainerRevelationEnabled(env:Record<string,string|boolean|undefined>|undefined){
  return env?.VITE_AOF_RETAINER_REVELATION==='v1'&&isolatedStagingProject(env);
}
/** The War Room is open only when the server says the Emperor opened it and this build may show it. */
export function grandOpened(snapshot:{membership:string;viewer:unknown;revelation?:{open:boolean}},
  env:Record<string,string|boolean|undefined>|undefined){
  return snapshot.membership==='ACTIVE'&&!!snapshot.viewer&&snapshot.revelation?.open===true&&retainerRevelationEnabled(env);
}
// Stage vocabulary from design 09 §12.2 and 12 §4.
export const reputationStages=['Unestablished','Emerging','Recognised','Distinguished','Renowned','Legendary'];
export const relationshipStages={
  RIVALRY:['Unestablished','Friction','Competing','Rivalry','Nemesis','Archrival'],
  HOSTILITY:['Unestablished','Grudge','Bad Blood','Enmity','Blood Feud','Internecine Strife'],
  BOND:['Unestablished','Goodwill','Fellowship','Fealty','Shield Brother','Blood Sworn']};
export const trackTitle={GALLANTRY:'Gallantry',CRUELTY:'Cruelty',CHIVALRY:'Chivalry',RIVALRY:'Rivalry',HOSTILITY:'Hostility',BOND:'Bond'};

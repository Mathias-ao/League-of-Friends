import {isolatedStagingProject} from './stagingProject';

export type {LivingHistoryPlayer as LivingHistory} from '../../../functions/src/domain/livingHistoryPlayer';
export function livingHistoryEnabled(env:Record<string,string|boolean|undefined>|undefined){
  return env?.VITE_AOF_LIVING_HISTORY_PERSONALITY==='v1'&&isolatedStagingProject(env);
}

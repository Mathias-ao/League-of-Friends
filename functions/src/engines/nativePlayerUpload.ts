import {HttpsError} from 'firebase-functions/v2/https';
import {isolatedStagingProject} from '../config/stagingProject.js';

/** Separate ordinary-upload rollout; never grants the admin validation/publisher role. */
export const NATIVE_PLAYER_UPLOAD='AOF_NATIVE_PLAYER_UPLOAD_V1';
export const NATIVE_RECORDING_POLICY='NATIVE_PLAYER_UPLOAD';

export function requiresNativeRecording(match:{recordingPolicy?:unknown;opponentKind?:unknown},game:{aiOpponent?:unknown}):boolean {
  return match.recordingPolicy===NATIVE_RECORDING_POLICY&&match.opponentKind!=='AI'&&!game.aiOpponent;
}

export function exactNativeGame(env:NodeJS.ProcessEnv,matchId:string,gameId:string):boolean {
  return (env.AOF_NATIVE_PLAYER_UPLOAD_GAME_ALLOWLIST??'').split(',').some(entry=>entry.trim()===matchId+'/'+gameId);
}

export function assertNativePlayerUploadAllowed(env:NodeJS.ProcessEnv,matchId:string,gameId:string,eligibleNewGame=false):string {
  const project=isolatedStagingProject(env);
  const gameApproved=exactNativeGame(env,matchId,gameId)||
    eligibleNewGame&&env.AOF_NATIVE_PLAYER_UPLOAD_SCOPE==='eligible-games-v1';
  if(env.AOF_NATIVE_PLAYER_UPLOAD!=='recorded-events-v1'||
     !project||project!==env.AOF_NATIVE_REPLAY_PROJECT||
     !gameApproved||
     env.AOF_ACTIVE_NATIVE_PLAYER_READS!=='1'||env.AOF_ACTIVE_NATIVE_SOCIAL_READS!=='1'||!env.REPLAY_WORKER_AUTH_TOKEN||
     !/^[a-f0-9]{64}$/.test(env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION??''))
    throw new HttpsError('failed-precondition','Recording processing is unavailable for this Battle. Keep the recording and ask the Emperor to check recording service readiness.');
  return env.AOF_NATIVE_REPLAY_PROCESSOR_REVISION!;
}

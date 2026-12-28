import {createHash} from 'node:crypto';
import {playedMap} from './playedMap.js';
import type {GameOutcome} from '../domain/types.js';

/** Why a recording waits for the Emperor. Readers show their own words for a code and never the English reason. */
export type OutcomeReviewCode='MAP_MISMATCH'|'MAP_UNKNOWN'|'MAP_MODDED'|'MAP_CONFLICTING'|'MAP_UNVERIFIED'|'MAP_STYLE_DIFFERS'|'NAMES_UNRESOLVED'|
  'VERSION_NOT_VALIDATED'|'RULES_DIFFER'|'TEAMS_DIFFER'|'FFA_RESULT'|'OUTCOME_UNPROVEN'|'TIMING'|'ALREADY_USED'|'OTHER';
export const RECORDING_OUTCOME_VERSION='AOF_RECORDING_OUTCOME_V1';
/** Arabia, African Clearing and Gold Rush: the maps whose lobby style is proven to be Standard. */
const knownStandardMapIds=new Set([9,149,17]);
/** Qualified only for the DE wire formats exercised by our known-result corpus.
 * Resignations are terminal only when every opposing starter resigned normally,
 * a terminal postgame agrees with the stream clock, and locked teams match the
 * approved Battle. Disconnects, restores, diplomacy and incomplete outcomes go
 * to the Emperor; leaderboard rank is never interpreted as finishing order.
 */
export function deriveRecordingOutcome(match:any,game:any,source:any) {
  const facts=source?.matchFacts,hash=source?.sourceHash;
  const base={modelVersion:RECORDING_OUTCOME_VERSION,sourceHash:hash??null};
  /** Everything known to stand in the way, the deciding one first. One reason never hides another. */
  const found:{code:OutcomeReviewCode;reason:string}[]=[];
  const pending=(code:OutcomeReviewCode,reason:string)=>{found.push({code,reason});};
  const held=()=>({...base,state:'PENDING_ADMIN_REVIEW' as const,code:found[0].code as OutcomeReviewCode|null,codes:[...new Set(found.map(row=>row.code))],
    reason:found[0].reason as string|null,outcome:null as GameOutcome|null,evidenceToken:null as string|null});
  if(source?.state!=='READY'||facts?.source?.replaySha256!==hash){pending('OTHER','Recording provenance is incomplete.');return held();}
  const players=game?.players??[],mapping=source.playerMapping??[],roster=facts.players??[];
  if(players.length<2||mapping.length!==players.length||roster.length!==players.length||
    new Set(mapping.map((p:any)=>p.playerId)).size!==players.length||new Set(mapping.map((p:any)=>p.replaySlot)).size!==players.length||
    mapping.some((p:any)=>!players.some((q:any)=>q.playerId===p.playerId)||!roster.some((q:any)=>q.playerId===p.replaySlot))){
    // Without its players, only the map can still be compared.
    pending('NAMES_UNRESOLVED','Every approved starter must map uniquely to the recording.');
    if(playedMap(game?.gameConfigSnapshot??match?.gameConfigSnapshot,facts).kind==='OTHER')pending('MAP_MISMATCH','The played map could not be verified against the announced maps.');
    return held();
  }
  const ffa=match.format==='FFA';
  if(ffa)pending('FFA_RESULT','Fixed FFA winner and elimination order await a known-result recording test.');
  const h=facts.headerFieldCandidates??{},save=facts.game?.recordingVersion?.save_version;
  // Build 188329 is validated on 1v1 originals only; its team Games stay with the Emperor.
  const build=h['de.build'],validated=(save===68&&build===180059)||(save===68.9&&(build===185872||(build===188329&&players.length===2)));
  if(!validated)pending('VERSION_NOT_VALIDATED','This recording version needs outcome validation.');
  if(h['map.restore_time']!==0||facts.rules?.lockTeams?.value!==true||match.gameConfigSnapshot?.diplomacyEnabled===true)pending('RULES_DIFFER','Restored or diplomatic Games require outcome review.');
  const config=game.gameConfigSnapshot??match.gameConfigSnapshot;
  if(!config?.victory||config.victory.customRuleCode||config.victory.conquest!==true||
    facts.rules?.victoryTypeId?.value!==(config.victory.wonder||config.victory.relic?0:1)||h['de.cheats']!==false)pending('RULES_DIFFER','Victory rules or cheat settings need recording review.');
  const mapId=facts.rules?.mapId?.value,randomMapId=h['de.rms_map_id'],scenarioMapId=h['scenario.map_id'];
  const map=playedMap(config,facts).kind;
  if(map==='CONFLICTING')pending('MAP_CONFLICTING','The recording reports conflicting map identities.');
  else if(map==='MODDED')pending('MAP_MODDED','Downloaded or modded maps are not supported.');
  else if(map==='UNKNOWN')pending('MAP_UNKNOWN','The played map is not a known official map.');
  else if(map!=='ANNOUNCED')pending(map==='OTHER'?'MAP_MISMATCH':'MAP_UNVERIFIED','The played map could not be verified against the announced maps.');
  const playedStyle=scenarioMapId===0&&randomMapId===mapId&&knownStandardMapIds.has(mapId)?'STANDARD':null;
  const announcedStyle=config?.additionalSettings?.mapStyle;
  if(playedStyle&&announcedStyle&&playedStyle!==announcedStyle)pending('MAP_STYLE_DIFFERS','The played map style differs from the announced map style.');
  const teams=[...new Set(players.map((p:any)=>p.team))];
  // Sides and a winning side are known only for Games with two of them.
  if(ffa)return held();
  if(teams.length!==2||teams.some(team=>team!==1&&team!==2)){pending('TEAMS_DIFFER','The approved sides are incomplete.');return held();}
  const replayTeam=(p:any)=>roster.find((r:any)=>r.playerId===mapping.find((m:any)=>m.playerId===p.playerId)?.replaySlot)?.lobbyTeamIdRaw;
  const teamGroups=teams.map(team=>new Set(players.filter((p:any)=>p.team===team).map(replayTeam)));
  if(teamGroups.some(s=>s.size!==1||![...s].every(t=>Number.isInteger(t)&&Number(t)>1))||[...teamGroups[0]][0]===[...teamGroups[1]][0])pending('TEAMS_DIFFER','Recording teams do not match the approved sides.');
  if(Object.values(facts.diplomacy?.commandTimelines??{}).some((v:any)=>Array.isArray(v)?v.length>0:Object.keys(v??{}).length>0))pending('RULES_DIFFER','Diplomacy changes require review.');
  // How a Game ended is read only from versions this method was validated on.
  if(!validated)return held();
  const ending=recordedWinner(players,mapping,roster,facts,teams);
  if(typeof ending==='string')pending('OUTCOME_UNPROVEN',ending);
  if(found.length)return {...held(),provenWinnerTeam:typeof ending==='string'?null:ending.team as number};
  const {team,resigns,postgame}=ending as Exclude<typeof ending,string>;
  const outcome:GameOutcome={type:'TEAM_WIN',winnerTeam:team as number,winnerPlayerId:null};
  return {...base,state:'VERIFIED' as const,code:null,codes:[] as OutcomeReviewCode[],reason:null,outcome,evidenceToken:createHash('sha256').update(JSON.stringify([RECORDING_OUTCOME_VERSION,hash,mapping,outcome,resigns,postgame.map((e:any)=>e.sourceEventId)])).digest('hex')};
}

/** The one side that did not resign in a completely recorded Game, or why the recording does not prove it. */
function recordedWinner(players:any[],mapping:any[],roster:any[],facts:any,teams:unknown[]):string|{team:unknown;resigns:any[];postgame:any[]}{
  const duration=facts.game?.observedDurationMs,resigns=facts.result?.resignationEvidence??[],postgame=facts.result?.postgameEvidence??[];
  if(facts.game?.bodyParseComplete!==true||facts.game?.resignationCommandCount!==resigns.length||typeof facts.game?.guid!=='string'||!facts.game.guid)return 'The recording has incomplete framing, identity or resignation coverage.';
  if(!Number.isFinite(duration)||duration<=0||!postgame.some((e:any)=>e.decoded?.world_time===duration&&e.timestampMs===duration&&Number.isInteger(e.operationOrdinal)))return 'The recording does not establish a complete terminal postgame.';
  if(!resigns.length||resigns.some((e:any)=>e.commandLayout!=='de_legacy_resign_v1'||e.disconnected!==false||!Number.isInteger(e.operationOrdinal)||!Number.isFinite(e.atMs)||e.atMs<0||e.atMs>duration||!e.sourceEventId||!roster.some((r:any)=>r.playerId===e.replaySlot)))return 'Resignation evidence is incomplete, disconnected or unsupported.';
  if(!postgame.some((e:any)=>e.decoded?.world_time===duration&&e.operationOrdinal>Math.max(...resigns.map((r:any)=>r.operationOrdinal))))return 'Terminal evidence precedes the outcome commands.';
  const resigned=new Set(resigns.map((e:any)=>mapping.find((m:any)=>m.replaySlot===e.replaySlot)?.playerId));
  const candidates=teams.filter(team=>players.filter((p:any)=>p.team===team).every((p:any)=>!resigned.has(p.playerId))&&players.filter((p:any)=>p.team!==team).every((p:any)=>resigned.has(p.playerId)));
  if(candidates.length!==1)return 'The stream does not establish exactly one winning side.';
  return {team:candidates[0],resigns,postgame};
}

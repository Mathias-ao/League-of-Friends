import {OFFICIAL_MAPS,isOfficialMap,officialMapId} from '../domain/officialMaps.js';

/** What a recording proves about its map, compared with the maps announced for the Game.
 * - ANNOUNCED: one of them, or any known map where all are allowed.
 * - OTHER: proven to be a different map. Only then may anyone be told that the wrong map was played.
 * - UNVERIFIED: a known map, but an announced one has no known identity, so nothing can be compared.
 * - UNKNOWN, MODDED, CONFLICTING: the recording itself does not prove which map it was. */
export type PlayedMapKind='ANNOUNCED'|'OTHER'|'UNVERIFIED'|'UNKNOWN'|'MODDED'|'CONFLICTING';
export interface PlayedMap {kind:PlayedMapKind;mapId:number|null;name:string|null;expected:string[]}

/** Compares numeric identities, never file names or titles. Identities pinned on the Game decide before the official list. */
export function playedMap(config:any,facts:any):PlayedMap {
  const h=facts?.headerFieldCandidates??{},mapId=facts?.rules?.mapId?.value;
  const random=h['de.rms_map_id'],scenario=h['scenario.map_id'],mod=h['de.rms_mod_id'];
  const pool:string[]=Array.isArray(config?.maps?.pool)?config.maps.pool:[],pinned=config?.maps?.recordingMapIds as Record<string,number>|undefined;
  const answer=(kind:PlayedMapKind,name:string|null=null):PlayedMap=>({kind,mapId:name===null?null:mapId,name,expected:[...pool]});
  if((random!=null&&random!==0&&mapId!==random)||(scenario!=null&&scenario!==0&&mapId!==scenario))return answer('CONFLICTING');
  if(mod!=null&&mod!==0)return answer('MODDED');
  const name=Object.entries(pinned??{}).find(([,id])=>id===mapId)?.[0]??(isOfficialMap(mapId)?OFFICIAL_MAPS[mapId]:undefined);
  if(name===undefined)return answer('UNKNOWN');
  if(config?.maps?.selectionMode==='UNRESTRICTED')return answer('ANNOUNCED',name);
  const announced=pool.map(row=>pinned?Object.hasOwn(pinned,row)?pinned[row]:null:officialMapId(row));
  if(announced.includes(mapId))return answer('ANNOUNCED',name);
  // The Quick Search copy of a map has its own number. It is not accepted as announced, but it is no other map either.
  const plain=(row:string)=>row.trim().replace(/\s+/g,' ').toLowerCase().replace(/^qs /,'');
  const copy=pool.some(row=>plain(row)===plain(name));
  return answer(announced.length&&!copy&&announced.every(id=>id!==null)?'OTHER':'UNVERIFIED',name);
}

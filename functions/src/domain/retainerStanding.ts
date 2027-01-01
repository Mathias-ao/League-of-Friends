/** What a Retainer may see of their own standing: a verified stage or an honest reason there is none.
 * Reputation is shown from the start; Relationships only after the Grand Opening (design 00 §4). Banks, career units, thresholds, reason codes and incoming Hostility never leave here. */
// Structural input: this module is shared with the web build and must not pull in server code.
interface Row {dormant?:boolean;track:string;direction:'OUTGOING'|'INCOMING'|null;otherPlayerId:string|null;
  progression:'PRIVATE_PREVIEW'|'PENDING'|'UNAVAILABLE';stage:number|null}

export const RETAINER_STANDING_VERSION='AOF_RETAINER_STANDING_V1' as const;
export type StandingState='ESTABLISHED'|'UNESTABLISHED'|'PENDING'|'UNAVAILABLE';
export interface Standing {state:StandingState;stage:number|null}
export type ReputationTrack='GALLANTRY'|'CRUELTY'|'CHIVALRY';
export type RelationshipTrack='RIVALRY'|'BOND'|'HOSTILITY';
export interface RetainerStanding {
  version:typeof RETAINER_STANDING_VERSION;ownerPlayerId:string;
  /** False while any source is unread: nothing absent may then be read as "none". */
  complete:boolean;
  reputation:Array<Standing&{track:ReputationTrack}>;
  /** Null while the Grand Opening is closed: veiled, never "none". */
  relationships:null|Array<Standing&{dormant?:boolean;track:RelationshipTrack;direction:'OUTGOING'|'INCOMING';otherPlayerId:string}>;
}

function standing(row:Row|undefined,complete:boolean):Standing{
  if(!row)return {state:complete?'UNESTABLISHED':'PENDING',stage:null};
  if(row.progression!=='PRIVATE_PREVIEW')return {state:row.progression,stage:null};
  const stage=row.stage;
  if(stage===0)return {state:'UNESTABLISHED',stage:0};
  return typeof stage==='number'&&Number.isSafeInteger(stage)&&stage>0&&stage<=5?
    {state:'ESTABLISHED',stage}:{state:'PENDING',stage:null};
}

export function projectRetainerStanding(view:{ownerPlayerId:string;rows:readonly Row[];coverage:{complete:boolean}},
  relationshipsOpen:boolean,ownerHostility=false):RetainerStanding{
  const complete=view.coverage.complete;
  return {version:RETAINER_STANDING_VERSION,ownerPlayerId:view.ownerPlayerId,complete,
    reputation:(['GALLANTRY','CRUELTY','CHIVALRY'] as const).map(track=>
      ({track,...standing(view.rows.find(row=>row.track===track&&row.direction===null),complete)})),
    relationships:!relationshipsOpen?null:view.rows.flatMap(row=>(row.track==='RIVALRY'||row.track==='BOND'||ownerHostility&&row.track==='HOSTILITY'&&row.direction==='OUTGOING')&&row.direction&&row.otherPlayerId?
      [{track:row.track,direction:row.direction,otherPlayerId:row.otherPlayerId,...(row.dormant&&row.progression==='PRIVATE_PREVIEW'?{dormant:true}:{}),...standing(row,complete)}]:[])};
}

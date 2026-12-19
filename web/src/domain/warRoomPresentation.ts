import {canBrowseLeague,type LeagueRepository,type LeagueSnapshot} from './league';
import {recognitionEnabled} from './recognition';
import {retainerSummaryEnabled} from './retainerSummary';
import {grandOpened,retainerRevelationEnabled,type RetainerStanding} from './retainerStanding';
import {warRoomDuelEnabled} from './warRoomDuel';

type Environment=Record<string,string|boolean|undefined>|undefined;
export const relationshipTracks=['bond','rivalry','hostility'] as const;
export type Track=typeof relationshipTracks[number];
export type Milestone=1|2|3|4|5;
export type RelationshipMark={
  track:Track;stage:Milestone;developedAt?:string;
  direction?:'INCOMING'|'OUTGOING';
};
export type VisiblePair={ids:readonly [string,string];marks:RelationshipMark[]};
export type RetainerProfileContext={slide:'profile'|'relationship'|'chronicle';track?:Track;standingPending?:boolean};

function liveViewer(snapshot:LeagueSnapshot,repository:LeagueRepository,uid:string|null|undefined){
  return repository.mode==='live'&&!!uid&&repository.currentAuthUid?.()===uid&&
    snapshot.membership==='ACTIVE'&&!!snapshot.viewer;
}

export function mayReadImperialRoom(snapshot:LeagueSnapshot,repository:LeagueRepository,uid:string|null|undefined,env:Environment){
  return liveViewer(snapshot,repository,uid)&&canBrowseLeague(snapshot)&&grandOpened(snapshot,env);
}

export function mayUseFormalDuels(snapshot:LeagueSnapshot,repository:LeagueRepository,uid:string|null|undefined,env:Environment){
  return mayReadImperialRoom(snapshot,repository,uid,env)&&warRoomDuelEnabled(env);
}

export function mayManageGrandOpening(snapshot:LeagueSnapshot,repository:LeagueRepository,uid:string|null|undefined,env:Environment){
  return liveViewer(snapshot,repository,uid)&&retainerRevelationEnabled(env)&&
    snapshot.viewer?.role==='ADMIN'&&snapshot.viewer.playerId===snapshot.emperor?.playerId;
}

export function mayReadRecognition(snapshot:LeagueSnapshot,repository:LeagueRepository,uid:string|null|undefined,ownerId:string,env:Environment){
  return liveViewer(snapshot,repository,uid)&&canBrowseLeague(snapshot)&&snapshot.viewer?.playerId===ownerId&&recognitionEnabled(env);
}

export function mayReadRetainerSummary(snapshot:LeagueSnapshot,repository:LeagueRepository,uid:string|null|undefined,
  playerId:string,env:Environment){
  return liveViewer(snapshot,repository,uid)&&canBrowseLeague(snapshot)&&retainerSummaryEnabled(env)&&
    snapshot.viewer?.playerId!==playerId&&snapshot.players.some(player=>player.playerId===playerId);
}

/** Project only server-disclosed directions incident to this viewer. Missing rows do not establish another pair. */
export function disclosedPairs(standing:RetainerStanding|null,viewerId:string,roster:ReadonlySet<string>):VisiblePair[]{
  if(standing?.version!=='AOF_RETAINER_STANDING_V1'||standing.ownerPlayerId!==viewerId||!roster.has(viewerId))return [];
  const pairs=new Map<string,VisiblePair>();
  for(const row of standing.relationships??[]){
    if(row.otherPlayerId===viewerId||!roster.has(row.otherPlayerId)||row.state!=='ESTABLISHED'||
      !Number.isInteger(row.stage)||row.stage===null||row.stage<1||row.stage>5||
      (row.track!=='BOND'&&row.track!=='RIVALRY')||(row.direction!=='OUTGOING'&&row.direction!=='INCOMING'))continue;
    const pair=pairs.get(row.otherPlayerId)??{ids:[viewerId,row.otherPlayerId],marks:[]};
    pair.marks.push({track:row.track==='BOND'?'bond':'rivalry',stage:row.stage as Milestone,direction:row.direction});
    pairs.set(row.otherPlayerId,pair);
  }
  return [...pairs.values()];
}

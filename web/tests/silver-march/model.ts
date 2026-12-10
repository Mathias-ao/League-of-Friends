/** Pure model for the Silver March preview: the only place that decides what a Retainer may see
 *  before and after the (fictional) authorized Grand Opening. Kept free of React and of any
 *  import from `src/` so the disclosure rule is directly testable. */
import generated from './data.generated.json';

export type RevelationState='pre'|'post';
export type Provenance='REAL_EVALUATOR_SYNTHETIC_HISTORY'|'PRESENTATION_ONLY';
export interface ViewRow {track:string;direction:'OUTGOING'|'INCOMING'|null;otherPlayerId:string|null;
  progression:'PRIVATE_PREVIEW'|'PENDING'|'UNAVAILABLE';stage:number|null;reasonCodes:string[]}
export interface Retainer {key:string;playerId:string;name:string;rating:number;gold:number;
  career:{id:string;name:string;battles:number};evaluatedGames:number;
  view:{rows:ViewRow[];pendingTracks:{track:string}[];coverage:{complete:boolean}}|null;
  presentationOnly:{track:string;direction:'OUTGOING'|'INCOMING'|null;otherPlayerId:string|null;stage:number}[];
  identities:{id:string;name:string;affinityBand:'DORMANT'|'OCCASIONAL'|'PRACTISED'|'FAVOURED'|null}[];
  selectedIdentityId:string;sliders:unknown[];achievements:{awardId:string;name:string;description:string}[];
  provenance:Record<string,Provenance>}
export const data=generated as unknown as {version:string;retainers:Retainer[];provenanceKinds:Record<string,string>;
  /** Fictional league history: the same before and after revelation, and absent for a Retainer with no Battles. */
  events:{eventId:string;title:string}[];chronicles:Record<string,unknown>};
export const retainerByKey=(key:string)=>data.retainers.find(r=>r.key===key)??data.retainers[0];
export const nameOf=(playerId:string|null)=>data.retainers.find(r=>r.playerId===playerId)?.name??'Unknown Retainer';

/** What the client is ever given. Before the Grand Opening Personality, Reputation and Relationships
 *  are not merely hidden: they are absent from the payload. */
export type Visible=Pick<Retainer,'key'|'playerId'|'name'|'career'|'identities'|'selectedIdentityId'|'achievements'|'rating'|'gold'|'provenance'>&
  {revealed:false}|(Pick<Retainer,'key'|'playerId'|'name'|'career'|'identities'|'selectedIdentityId'|'achievements'|'rating'|'gold'|'provenance'|'view'|'presentationOnly'|'sliders'|'evaluatedGames'>&{revealed:true});
export function visibleTo(r:Retainer,state:RevelationState):Visible{
  const base={key:r.key,playerId:r.playerId,name:r.name,career:r.career,identities:r.identities,
    selectedIdentityId:r.selectedIdentityId,achievements:r.achievements,rating:r.rating,gold:r.gold,
    provenance:{identity:r.provenance.identity,accomplishments:r.provenance.accomplishments}};
  if(state==='pre')return {...base,revealed:false} as Visible;
  return {...base,provenance:r.provenance,revealed:true,view:r.view,presentationOnly:r.presentationOnly,sliders:r.sliders,
    evaluatedGames:r.evaluatedGames};
}

// Stage vocabulary from design 09 (Reputation) and 10 (Relationships); thresholds and banks stay internal.
export const reputationStage=['Unestablished','Emerging','Recognised','Distinguished','Renowned','Legendary'];
export const relationshipStage:Record<string,string[]>={
  RIVALRY:['Unestablished','Friction','Competing','Rivalry','Nemesis','Archrival'],
  BOND:['Unestablished','Goodwill','Fellowship','Fealty','Shield Brother','Blood Sworn']};
export const trackTitle:Record<string,string>={GALLANTRY:'Gallantry',CHIVALRY:'Chivalry',RIVALRY:'Rivalry',BOND:'Bond'};

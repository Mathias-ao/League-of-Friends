/** Owner-private view over the accepted Living History projection. This is a
 * disclosure firewall, not an evaluator: it renames nothing, scores nothing and
 * never reads another Retainer's history. Unsupported and incomplete evidence
 * is Pending or Unavailable with null numbers, never a verified zero. Thresholds,
 * banks beyond the current one, reciprocity holds and eligibility are not carried. */
import type {Subject} from '../domain/socialV1.js';
import type {HostedPendingSource} from './hostedSocialProgression.js';
import type {projectSocialEventProgression} from './socialEventProgression.js';

export const LIVING_HISTORY_VIEW_VERSION='AOF_LIVING_HISTORY_OWNER_VIEW_1' as const;
type Groups=ReturnType<typeof projectSocialEventProgression>;
export type LivingHistoryTrack='GALLANTRY'|'CHIVALRY'|'CRUELTY'|'RIVALRY'|'BOND'|'HOSTILITY';
export interface LivingHistoryRow {
  readonly track:LivingHistoryTrack;
  /** Relationship rows only, relative to the owner; the other Retainer is named, never their history. */
  readonly direction:'OUTGOING'|'INCOMING'|null;readonly otherPlayerId:string|null;
  readonly progression:'PRIVATE_PREVIEW'|'PENDING'|'UNAVAILABLE';
  readonly stage:number|null;readonly upBank:number|null;readonly careerUnits:number|null;
  readonly dormant?:boolean;
  readonly reasonCodes:readonly string[];
}
export interface LivingHistoryView {
  readonly version:typeof LIVING_HISTORY_VIEW_VERSION;readonly ownerPlayerId:string;
  readonly publicationAllowed:false;
  readonly coverage:{readonly complete:boolean;readonly ownBattles:number;readonly ownGames:number;
    readonly currentSources:number;readonly pendingSources:number};
  readonly rows:readonly LivingHistoryRow[];
  /** Tracks with no supported source method yet: Pending, not zero. */
  /** Tracks with no measuring method yet. Empty since H1 (#391): all six tracks are measured. */
  readonly pendingTracks:readonly {readonly track:string;readonly reasonCodes:readonly ['NOT_YET_MEASURED']}[];
}
const TRACKS=new Set<string>(['GALLANTRY','CHIVALRY','CRUELTY','RIVALRY','BOND']);
const owned=(s:Subject,owner:string)=>s.system==='REPUTATION'?s.playerId===owner:s.fromPlayerId===owner||s.toPlayerId===owner;

export function projectLivingHistoryView(input:{owner:string;ownerHostility?:boolean;groups:Groups;pendingSources:readonly HostedPendingSource[];
  coverage:{ownBattles:number;ownGames:number;currentSources:number}}):LivingHistoryView {
  const {owner,groups,pendingSources}=input,rows:LivingHistoryRow[]=[];
  for(const group of groups){
    const withheld=group.withheldRecording.map(w=>w.reason);
    const sourceGap=withheld.includes('SOURCE_NOT_CURRENT')||withheld.includes('ORDER_DEPENDENCY_UNAVAILABLE')||group.missingBattles.length>0;
    const overlap=withheld.includes('EVENT_OVERLAP_UNRESOLVED');
    for(const p of group.history.projections){
      const s=p.subject;
      const permitted=input.ownerHostility&&s.system==='RELATIONSHIP'&&s.track==='HOSTILITY'&&s.fromPlayerId===owner;
      if(!owned(s,owner)||!permitted&&!TRACKS.has(s.track))continue;
      const affected=pendingSources.filter(src=>!src.rosterPlayerIds||(s.system==='REPUTATION'?
        src.rosterPlayerIds.includes(s.playerId):src.rosterPlayerIds.includes(s.fromPlayerId)&&src.rosterPlayerIds.includes(s.toPlayerId)));
      const base={track:s.track as LivingHistoryTrack,
        direction:s.system==='RELATIONSHIP'?(s.fromPlayerId===owner?'OUTGOING' as const:'INCOMING' as const):null,
        otherPlayerId:s.system==='RELATIONSHIP'?(s.fromPlayerId===owner?s.toPlayerId:s.fromPlayerId):null};
      const hidden={stage:null,upBank:null,careerUnits:null};
      if(affected.length){
        const reasons=[...new Set(affected.flatMap(a=>a.reason?[a.reason]:[]))];
        rows.push({...base,progression:reasons.length?'UNAVAILABLE':'PENDING',...hidden,
          reasonCodes:reasons.length?reasons:['SOURCE_EVIDENCE_INCOMPLETE']});continue;
      }
      if(sourceGap){rows.push({...base,progression:'PENDING',...hidden,reasonCodes:['SOURCE_EVIDENCE_INCOMPLETE']});continue;}
      if(p.status==='PENDING'||p.currentStage===null){
        rows.push({...base,progression:'PENDING',...hidden,
          reasonCodes:[p.pendingReasons.some(r=>r.includes('ORDER_UNAVAILABLE'))?'HISTORICAL_ORDER_PENDING':'SOURCE_EVIDENCE_INCOMPLETE']});continue;
      }
      rows.push({...base,progression:'PRIVATE_PREVIEW',stage:p.currentStage,...(p.dormant?{dormant:true}:{}),
        upBank:s.system==='RELATIONSHIP'?p.upBank:null,careerUnits:s.system==='REPUTATION'?(p.careerUnits??null):null,
        reasonCodes:overlap?['EVENT_RECORDING_OVERLAP_WITHHELD']:[]});
    }
  }
  rows.sort((a,b)=>a.track.localeCompare(b.track)||(a.otherPlayerId??'').localeCompare(b.otherPlayerId??'')||
    (a.direction??'').localeCompare(b.direction??''));
  return {version:LIVING_HISTORY_VIEW_VERSION,ownerPlayerId:owner,publicationAllowed:false,
    coverage:{complete:pendingSources.length===0,...input.coverage,pendingSources:pendingSources.length},
    rows,pendingTracks:[]};
}

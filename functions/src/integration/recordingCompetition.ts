/**
 * Recording-derived directed competition, counterplay and protection for the
 * approved Living History evaluator (Reputation G2, CH1 and C1, Relationships
 * R2, B1 and H1).
 *
 * This is a binding layer, not a method, scorer or allocator. Inputs are the
 * unchanged output of bindSourceGrades() for current authenticated READY Games.
 * Only the five admitted routes are carried forward:
 *   RIVALRY   AOF_SV1E_PAIR_RAID_ENGAGEMENT_CONTEST_1  -> R2
 *   GALLANTRY AOF_SV1E_CHALLENGED_RETURN_PRESSURE_1    -> G2
 *   BOND      AOF_SV1E_THREAT_LINKED_DIRECTED_HELP_1   -> B1 (helper -> beneficiary)
 *   CHIVALRY  AOF_SV1E_NOTEWORTHY_THREAT_PROTECTION_1  -> CH1 (helper's own career)
 *   CRUELTY   AOF_SV1E_SUBSTANTIVE_ECONOMIC_PRESSURE_2 -> C1 (the attacker's own career)
 *   HOSTILITY AOF_SV1E_INVASIVE_PERSISTENCE_1         -> H1 (attacker -> victim, invasive persistence)
 * All are ORDINARY (1 unit) only. C2, other H1 contexts, H2, B2 material assistance,
 * weakening and every other pilot lane are neither read nor converted here.
 * The sole historical evaluator still owns caps, reciprocity and order.
 */
import type {Claim,Subject} from '../domain/socialV1.js';
import {validateSharedRecord} from '../domain/socialV1Validation.js';
import {bindingDigest} from '../engines/nativeRecordingIntegration.js';
import type {ActorConductWitness,AdmittedEffect,CalibratedSocialHistoryRules} from '../engines/socialV1History/history.js';
import type {bindSourceGrades} from './privateProgression.js';
import {projectSharedSocialSourceEvidence} from './socialEvidenceV1.js';

export const RECORDING_COMPETITION_VERSION='AOF_LIVING_HISTORY_RECORDING_COMPETITION_1' as const;
export const RECORDING_COMPETITION_ROUTES=Object.freeze({
  RIVALRY:Object.freeze({system:'RELATIONSHIP' as const,pilotRuleId:'E2E_PAIR_CONTEST',
    methodVersion:'AOF_SV1E_PAIR_RAID_ENGAGEMENT_CONTEST_1',ruleId:'R2'}),
  GALLANTRY:Object.freeze({system:'REPUTATION' as const,pilotRuleId:'E2E_DARING_OFFENSE',
    methodVersion:'AOF_SV1E_CHALLENGED_RETURN_PRESSURE_1',ruleId:'G2'}),
  BOND:Object.freeze({system:'RELATIONSHIP' as const,pilotRuleId:'E2E_DIRECTED_HELP',
    methodVersion:'AOF_SV1E_THREAT_LINKED_DIRECTED_HELP_1',ruleId:'B1'}),
  CHIVALRY:Object.freeze({system:'REPUTATION' as const,pilotRuleId:'E2E_NOTEWORTHY_DIRECTED_PROTECTION',
    methodVersion:'AOF_SV1E_NOTEWORTHY_THREAT_PROTECTION_1',ruleId:'CH1'}),
  CRUELTY:Object.freeze({system:'REPUTATION' as const,pilotRuleId:'E2E_SUBSTANTIVE_ECONOMIC_PRESSURE',
    methodVersion:'AOF_SV1E_SUBSTANTIVE_ECONOMIC_PRESSURE_2',ruleId:'C1'}),
  HOSTILITY:Object.freeze({system:'RELATIONSHIP' as const,pilotRuleId:'E2E_DISTINCT_RUPTURE_ANTAGONISM',
    methodVersion:'AOF_SV1E_INVASIVE_PERSISTENCE_1',ruleId:'H1'}),
});
export type RecordingTrack=keyof typeof RECORDING_COMPETITION_ROUTES;
const ORDINARY_BAND='1';

type Bound=ReturnType<typeof bindSourceGrades>;
/** Source-method opportunity fence, supplied by the caller and never defaulted.
 * Fixed locked-team 1v1-4v4 opposition is the only supported opportunity today;
 * FFA diplomacy and dynamic alignment stay withheld. */
export type RecordingOpportunity=(bound:Bound,subject:Subject,claimId:string)=>boolean;
export type WithheldRecordingReason='OPPORTUNITY_UNVERIFIED'|'SOURCE_EVIDENCE_NOT_ADMITTED';
export interface WithheldRecordingClaim {
  readonly battleId:string;readonly gameId:string;readonly claimId:string;
  readonly track:RecordingTrack;readonly reason:WithheldRecordingReason;
}
export interface RecordingEffect {
  readonly effect:AdmittedEffect;
  /** Source-bound other Retainer: the opponent, or the protected beneficiary.
   * Reputation Claims (Gallantry, Chivalry) name only their owner. */
  readonly counterpartPlayerId:string;
}
export interface RecordingCompetitionEvidence {
  readonly version:typeof RECORDING_COMPETITION_VERSION;
  readonly effects:readonly RecordingEffect[];
  readonly actorWitnesses:readonly ActorConductWitness[];
  readonly withheld:readonly WithheldRecordingClaim[];
}
function fail():never{throw new Error('RECORDING_COMPETITION_BINDING_MISMATCH');}
const ownerRelevant=(s:Subject,owner:string)=>s.system==='REPUTATION'?s.playerId===owner:
  s.fromPlayerId===owner||s.toPlayerId===owner;
// Gallantry and Chivalry are the owner's own career. A counterpart's Reputation
// is never read into this owner's private projection. Bond is helper -> beneficiary
// and is read for either participant, never mirrored.

export function bindRecordingCompetition(input:{
  owner:string;inputs:readonly Bound[];calibration:CalibratedSocialHistoryRules;opportunity:RecordingOpportunity;
}):RecordingCompetitionEvidence{
  const {owner,calibration,opportunity}=input;
  if(!owner||typeof opportunity!=='function'||calibration.policy.status!=='APPROVED'||!calibration.policy.approvalRef)fail();
  for(const route of Object.values(RECORDING_COMPETITION_ROUTES)){
    const rule=calibration.rules[route.ruleId];
    if(!rule||rule.eventDerived||rule.system!==route.system||rule.effect!=='STRENGTHEN'||rule.bands[ORDINARY_BAND]!==1)fail();
  }
  // Owner-private: a source without the owner cannot contribute, and the shared
  // binder rejects correlated, duplicate or unqualified original evidence.
  const ownerInputs=input.inputs.filter(bound=>bound.source.roster.some(p=>p.playerId===owner));
  const evidence=projectSharedSocialSourceEvidence(owner,ownerInputs);
  const admitted=new Set(evidence.deeds.filter(d=>d.decision==='SOURCE_ADMITTED').map(d=>d.claimId));
  const effects=new Map<string,RecordingEffect>(),withheld:WithheldRecordingClaim[]=[];
  for(const bound of ownerInputs){
    for(const effect of bound.effects){
      const old=effect.claim,track=old.subject.track;
      if(!Object.hasOwn(RECORDING_COMPETITION_ROUTES,track))continue;
      const route=RECORDING_COMPETITION_ROUTES[track as RecordingTrack];
      if(old.decision!=='QUALIFIED'||!ownerRelevant(old.subject,owner))continue;
      const card=bound.cards.find(c=>c.claimId===old.claimId);
      if(old.subject.system!==route.system||old.ruleId!==route.pilotRuleId||old.effect!=='STRENGTHEN'||
        old.significanceBandId!=='ORDINARY'||card?.methodVersion!==route.methodVersion||
        effect.battleId!==bound.source.battleId||effect.gameId!==bound.source.gameId||
        effect.eventId!==bound.source.eventId||effect.sourceAuthority!==bound.source.authorityRevision)fail();
      const base={battleId:effect.battleId,gameId:effect.gameId,claimId:old.claimId,track:track as RecordingTrack};
      if(card.decision!=='SOURCE_ADMITTED'||card.gradeBandId!=='ORDINARY'||!admitted.has(old.claimId)){
        withheld.push({...base,reason:'SOURCE_EVIDENCE_NOT_ADMITTED'});continue;
      }
      if(!opportunity(bound,old.subject,old.claimId)){withheld.push({...base,reason:'OPPORTUNITY_UNVERIFIED'});continue;}
      const claim:Claim={...old,ruleId:route.ruleId,policy:calibration.policy,significanceBandId:ORDINARY_BAND,
        claimRevision:bindingDigest([old.claimRevision,RECORDING_COMPETITION_VERSION,route.ruleId,calibration.policy])};
      validateSharedRecord('Claim',claim);
      const row:RecordingEffect={counterpartPlayerId:card.counterpartPlayerId,effect:{claim,battleId:effect.battleId,
        gameId:effect.gameId,eventId:effect.eventId,sourceAuthority:effect.sourceAuthority}};
      const prior=effects.get(claim.claimId);
      if(prior&&bindingDigest(prior)!==bindingDigest(row))fail();
      effects.set(claim.claimId,row);
    }
  }
  const kept=new Set(effects.keys());
  const witnessKeys=new Map<string,ActorConductWitness>();
  for(const bound of ownerInputs)for(const w of bound.actorWitnesses)
    if(kept.has(w.claimId))witnessKeys.set(bindingDigest(w),w);
  const byId=(a:{claimId:string},b:{claimId:string})=>a.claimId.localeCompare(b.claimId);
  return {version:RECORDING_COMPETITION_VERSION,
    effects:[...effects.values()].sort((a,b)=>byId(a.effect.claim,b.effect.claim)),
    actorWitnesses:[...witnessKeys.values()].sort(byId),
    withheld:withheld.sort(byId)};
}

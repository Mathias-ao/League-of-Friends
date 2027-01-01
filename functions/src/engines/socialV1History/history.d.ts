/** Type-only adapter for the frozen AOF_SOCIAL_V1_SHARED_1 contract.
 * Source authority and semantic admission must be server-resolved by #126 / INT-V1.
 */
import type {Claim, Receipt, PolicyRef, Subject, Ref, Position} from '../../domain/socialV1.js';

export declare const VERSION: 'AOF_SOCIAL_V1_HISTORY_1';
export interface HistoricalChapter {
  battleId: string; matchId: string; gameId: string; gameGuid: string | null;
  eventId: string; seasonId: string; sourceAuthority: string;
  revision: number; state: 'READY' | 'DISPUTED' | 'WITHDRAWN';
  /** Server-authenticated historical ordering; never upload/Firestore arrival time. */
  order: {event: number; battle: number; game: number; key: string} | null;
}
export interface AdmittedEffect {
  claim: Claim;
  battleId: string; gameId: string; eventId: string; sourceAuthority: string;
}
/** Server-derived Event deed. Never a source of independent actor conduct. */
export interface HistoricalEventContribution {
  battleId: string; gameId: string; eventId: string; sourceAuthority: string;
  contestRole?:'ISSUER'|'ACCEPTOR'|'ELIMINATOR'|'SERVICE';
  actorPlayerId: string; targetPlayerId: string; evidenceRevision: string;
  ruleId: string; significanceBandId: string;
  /** Common incident key only where the server independently verifies overlap. */
  contributionKey: string;
}
export interface ActorConductWitness {
  claimId: string; incidentId: string; battleId: string; actorPlayerId: string;
  qualification: 'QUALIFIED' | 'PENDING' | 'NOT_QUALIFIED';
  ref: Ref;
}
export type Polarity = 'STRENGTHEN' | 'WEAKEN';
export interface BoundaryRules {
  /** Upward per-boundary costs, indexed from stage 0->1. Not cumulative total points. */
  up: number[];
  /** Downward per-boundary costs, indexed from stage 1->0. */
  down: number[];
  /** Both directions must separately satisfy each ordinary stage 3+ minimum. */
  reciprocity?: Record<number, number>;
}
export interface CalibratedSocialHistoryRules {
  version: string; policy: PolicyRef;
  stages: {
    REPUTATION: Record<'GALLANTRY' | 'CRUELTY' | 'CHIVALRY', BoundaryRules>;
    RELATIONSHIP: Record<'RIVALRY' | 'HOSTILITY' | 'BOND', BoundaryRules>;
  };
  budgets: {
    reputationBattle: Record<'GALLANTRY' | 'CRUELTY' | 'CHIVALRY', Record<Polarity, number>>;
    reputationEvent?: Record<'GALLANTRY' | 'CRUELTY' | 'CHIVALRY', number>;
    relationshipEvent: Record<'RIVALRY' | 'HOSTILITY' | 'BOND', Record<Polarity, number>>;
  };
  rules: Record<string, {
    system: Subject['system']; track: string; effect: Polarity;
    /** Explicit significance-band -> units, no inherited/default numerical mapping. */
    bands: Record<string, number>;
    voluntaryContest?: boolean;
    eventDerived?: boolean;
    reciprocityEligible?: boolean;
  }>;
  treachery: {consumptionUnits: number; maximumStage: number};
}
export interface StrictTreacheryInput {
  incidentId: string; incidentRevision: string; qualifierVersion: string;
  victimPlayerId: string; responsiblePlayerId: string;
  battleId: string; gameId: string; eventId: string; sourceAuthority: string;
  qualifiedByStrictResolver: boolean; victimJudgment: 'BETRAYED' | 'FAIR_GAME' | 'PENDING';
  strictProofRef: Ref; bindingVictimJudgmentRef: Ref | null;
  strictGates: Record<'effectiveMutualAlliance' | 'unilateralRupture' |
    'orderedHostility' | 'kingLoss' | 'responsibility' |
    'associatedIncident' | 'eligibleModeAndIdentity', boolean>;
  historicalPosition: Position;
}
export interface ExplicitSkillAcknowledgment {
  battleId: string; gameId: string; eventId: string; sourceAuthority: string;
  fromPlayerId: string; toPlayerId: string; acknowledgedSuperiorPlayerId: string;
  qualification: 'QUALIFIED' | 'PENDING' | 'NOT_QUALIFIED';
  explicitStructuredJudgmentRef: Ref; historicalPosition: Position;
}
export interface HistoricalProjection {
  subject: Subject; stage: number; peak: number; upBank: number; downBank: number;
  currentStage: number | null; lastVerifiedHistoricalStage: number | null;
  status: 'VERIFIED' | 'PENDING'; pendingReasons: string[];
  dormant?:boolean;
  careerUnits?: number | null;
  transitions: Array<{kind: 'UP' | 'DOWN' | 'EXCEPTIONAL_UP'; stage: number; at: number[]}>;
  reciprocityEvents: number | null;
}
/** Internal, transaction-verified snapshots for private replay only. Never callable data. */
export interface LinkedHistory {
  version:'LINKED_HISTORY_1'; complete:true;
  battles:Array<{battleId:string;eventId:string;seasonId:string;humans:string[];officialMain:boolean;
    settled:boolean;end:number;conclusion?:number;result:string;corrections?:string[];emperor?:string}>;
  statements:Array<{id:string;author:string;recipient:string;name:string;words:string;slot:string;
    battleId:string;eventId:string;seasonId:string;end:number;available:number;at:number;revision:string;
    result:string;validity:'CURRENT'|'INVALID';incident:unknown;position:number[]}>;
  skillReflections?:Array<{id:string;respondent:string;counterpart:string;battleId:string;gameId:string;eventId:string;
    sourceAuthority:string;lossRevision:string;judgmentRef:string;position:number[];choice:string;
    claimId?:string;claimRevision?:string}>;
  findings?:Array<{claimId:string;claimRevision:string;revision:string;status:'SOURCE_ADMITTED';eventNumber:number;
    mercenary?:boolean;unprovokedBaseAttack?:boolean;sentFromOutsideAfterStart?:boolean;sharedChoke?:boolean;
    attackSeconds?:number;attackers?:number;fightingSeconds?:number;helpers?:number;defenders?:number;
    earlierOpposedBattles?:number;earlierFellowshipAndDistinctiveHostility?:boolean;otherTargetsAvailable?:boolean;
    raids?:number;directed?:number}>;
  answers?:Array<{id:string;respondent:string;status:'CURRENT'|'INVALID';judgmentRef:string;choice:string;position:number[]}>;
  issued?:Array<{id:string;code:string;respondent:string;counterpart:string;eventId:string;eventNumber:number}>;
  openers?:Array<{kind:'SERIOUS_ATTACK'|'ACCEPTED_ELIMINATION';battleId:string;gameId:string;eventId:string;
    actor:string;victim:string;revision:string;startedAtMs?:number;endedAtMs?:number}>;
  contestVersion?:'PLAYED_CONTEST_1';
  duels?:Array<{battleId:string;eventId:string;issuer:string;opponent:string;revision:string}>;
  reconciliation?:boolean;
  ruptures?:Array<{proofRevision:string;status:'SOURCE_ADMITTED';battleId:string;gameId:string;sourceAuthority:string;
    claimRevision:string;incidentId:string;victim:string;actor:string;effectiveAlliance:boolean;
    unilateralBreak:boolean;hostileAftermath:boolean}>;
  turningPoints?:Array<Pick<AdmittedEffect,'battleId'|'gameId'|'eventId'|'sourceAuthority'>&{
    historicalPosition:Position;kind:'NON_CONTACT'|'AGAINST_THE_ODDS'|'TRIAL';a:string;b:string;
    result:string;proofRevision:string;status:'SOURCE_ADMITTED';track:string;[field:string]:unknown}>;
  pairOwner?:string;
  peerTimes?:Record<string,number[]>;
  decisions?:Record<string,{basis:string;peerChoice?:string}>;
  escalations?:Array<{battleId:string;gameId:string;eventId:string;sourceAuthority:string;historicalPosition:Position;
    revision:string;status:'QUALIFIED';kind:string;a:string;b:string;winner?:string;incidentId?:string;peerAt?:number[]}>;
}
export interface HistoricalResult {
  pairCandidates?:Array<{id:string;prefix:string;owner:string;peer:string;ready:boolean;track:string;at:number[];
    eventId:string;battleId:string;revision:string;requiresAnswer:boolean;when?:number}>;
  questions?:Array<{id:string;code:string;respondent:string;counterpart:string;after:number[];anchor?:number[];track:string|null;choices:string[];status:'PENDING'|'ANSWERED'}>;
  version: typeof VERSION; sharedContract: 'AOF_SOCIAL_V1_SHARED_1';
  inputDigest: string; projectionRevision: string; policy: PolicyRef;
  publicationAllowed: boolean; officialWrites: false;
  projections: HistoricalProjection[]; receipts: Receipt[];
  simulation: null | {receiptPublicationBlocked: true};
  consumption: Array<{incidentId: string; budgetKey: string; requestedUnits: number;
    allocatedUnits: number; unappliedUnits: number}>;
  audit: Array<{claimId?: string; incidentId?: string; reason: string}>;
}
export declare function validateCalibration(c: CalibratedSocialHistoryRules): CalibratedSocialHistoryRules;
export declare function evaluateHistory(input: {
  linkedHistory?: LinkedHistory; chapters?: HistoricalChapter[]; effects?: AdmittedEffect[]; actorWitnesses?: ActorConductWitness[];
  eventContributions?: HistoricalEventContribution[];
  treachery?: StrictTreacheryInput[]; acknowledgments?: ExplicitSkillAcknowledgment[];
  calibration: CalibratedSocialHistoryRules;
  /** Must be supplied from an external, server-trusted approval registry. */
  trustedApprovals?: PolicyRef[];
}): HistoricalResult;

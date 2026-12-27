export type PlayerRole = "PLAYER" | "ADMIN";
export type MembershipStatus = "PENDING" | "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type SeasonStatus = "DRAFT" | "UPCOMING" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
export type EventStatus = "DRAFT" | "PUBLISHED" | "ACTIVE" | "COMPLETED" | "CANCELLED" | "POSTPONED";
export type CompetitionStyle = "ONE_V_ONE" | "TWO_V_TWO" | "BIG_TEAM" | "FFA";
export type MatchFormat = "ONE_V_ONE" | "TWO_V_TWO" | "THREE_V_THREE" | "FOUR_V_FOUR" | "ASYMMETRIC_TEAM" | "FFA";
export type MatchStatus = "PROPOSED" | "READY" | "ACTIVE" | "AWAITING_CONFIRMATION" | "COMPLETED" | "CANCELLED" | "DISPUTED";
export type GameStatus = "READY" | "AWAITING_CONFIRMATION" | "COMPLETED" | "REMAKE" | "NO_CONTEST" | "DISPUTED";
export type RsvpStatus = "YES" | "NO" | "UNANSWERED";
export type SignupState = "CONFIRMED" | "WAITING_LIST" | "NONE";
export type AttendanceStatus = "NOT_CHECKED" | "CHECKED_IN" | "NO_SHOW" | "LATE_ADDED";

export interface EntityRef {
  type: string;
  id: string;
}

export interface Player {
  leagueAlias?:string;
  steamPersonaName?:string|null;
  steamNameHistory?:string[];
  steamIdentityVersion?:string;
  steamName: string;
  steamId64?: string | null;
  steamNameNormalized: string | null;
  discordName: string | null;
  avatarUrl: string | null;
  membershipStatus: MembershipStatus;
  role: PlayerRole;
  currentPowerRating: number | null;
  powerRatingGames: number;
  powerRatingAlgorithmVersion: string | null;
  provisionalRating: boolean;
  goldBalance: number;
  /** What they decided to wear beside their name. */
  wornChoice?: Partial<WornChoice>;
}
/** What a player decided to wear. Without a word of theirs, and once nothing they chose is held any more, it is the newest. */
export interface WornChoice {
  title: "NEWEST" | "NONE" | { awardId: string };
  medals: "NEWEST" | "NONE" | { awardId: string }[];
}

export interface AuthLink {
  playerId: string;
  provider?: "STEAM" | "LEGACY";
  steamId64?: string | null;
}

export interface MatchPlanningConfig {
  pairingMode?: "RANDOM" | "ELO_BALANCED";
  prioritizeLargestTeams: boolean;
  preferredTeamSize: 2 | 3 | 4 | null;
  allowAsymmetricTeams: boolean;
  philosophy: "BALANCED" | "VARIETY";
  balanceWeight: number;
}

export interface MapConfiguration {
  recordingMapIds?:Record<string,number>;
  pool: string[];
  selectionMode: "ADMIN" | "RANDOM" | "PLAYER_CHOICE" | "UNRESTRICTED";
}

export type CivilizationDraftTurnOrder = "RANDOM" | "SLOT" | "TEAM_INTERLEAVED" | "TEAM_SNAKE";
export type CivilizationDraftReusePolicy =
  | "RESET_EACH_GAME"
  | "PLAYER_UNIQUE_IN_MATCH"
  | "TEAM_UNIQUE_IN_MATCH"
  | "MATCH_UNIQUE";

export interface CivilizationDraftConfiguration {
  ruleVersion: "AOF_CIV_DRAFT_V1";
  turnOrder: CivilizationDraftTurnOrder;
  reusePolicy: CivilizationDraftReusePolicy;
  uniqueWithinGame: boolean;
  gamePools?: Record<string, string[]>;
}

export interface CivilizationConfiguration {
  mode: "UNRESTRICTED" | "RANDOM" | "ALLOWED_LIST" | "BANNED_LIST" | "TEAM_THEME" | "DRAFT" | "CUSTOM";
  allowed: string[];
  banned: string[];
  draft?: CivilizationDraftConfiguration | null;
  customRuleCode: string | null;
}

export interface VictoryConfiguration {
  conquest: boolean;
  wonder: boolean;
  relic: boolean;
  customRuleCode: string | null;
}

export interface GameConfiguration {
  maps: MapConfiguration;
  civilizations: CivilizationConfiguration;
  victory: VictoryConfiguration;
  diplomacyEnabled: boolean | null;
  additionalSettings: Record<string, string | number | boolean | null>;
}

export interface ScoringSnapshot {
  profileId: string | null;
  profileVersion: number;
  rules: Record<string, unknown>;
}

export interface GoldRewardConfig {
  attendance: number;
  matchCompletion: number;
  matchWin: number;
  additionalRewards: Record<string, number>;
}

export interface CompetitionContext {
  type: "SEASON_EVENT" | "WAR_ROOM" | "CHALLENGE" | "EXHIBITION" | "OFF_SEASON" | "FINALS" | "SPECIAL";
  affectsLeaguePoints: boolean;
  affectsWarRoomPoints: boolean;
  affectsGold: boolean;
  affectsSeasonStats: boolean;
  affectsLifetimeStats: boolean;
  affectsPowerRating: boolean;
}

export interface MatchParticipant {
  playerId: string;
  team: number | null;
  slot: number;
}

export interface GamePlayer extends MatchParticipant {
  color: number | null;
  civilization: string | null;
  civilizationSelection: "RANDOM" | "CHOSEN" | "UNKNOWN";
  position: string | null;
}

export type GameOutcome =
  | {type:"COALITION_WIN";winnerTeam:null;winnerPlayerId:null;winnerPlayerIds:string[];}
  | {
      type: "TEAM_WIN";
      winnerTeam: number;
      winnerPlayerId: null;
    }
  | {
      type: "PLAYER_WIN";
      winnerTeam: null;
      winnerPlayerId: string;
    };

export type CanonicalGameResult = GameOutcome & {
  revision: number;
  seriesGameRevisions?: Record<string, number>;
  winningPlayerIds: string[];
  /** Non-winning official roster members; absent on historical results. */
  losingPlayerIds?: string[];
  source: "PLAYER_CONFIRMED" | "ADMIN_RESOLVED" | "ADMIN_CORRECTED" | "RECORDING_VERIFIED";
  submissionId: string | null;
  submittedBy: string | null;
  confirmedBy: string | null;
};

export interface SeriesRule {
  maxGames: number;
  gamesRequiredToWin: number;
}

export interface SpecialMatchCondition {
  type: string;
  description: string;
  config: Record<string, unknown>;
}

export interface ProposedMatch {
  format: MatchFormat;
  participants: MatchParticipant[];
  teamSizes?: [number, number];
  balanceEstimate?: {
    teamOneWinProbability: number;
    teamTwoWinProbability: number;
  };
}

/** A Battle in one of these states does not count for its Event. */
export const NOT_PLAYED=['PROPOSED','CANCELLED','VOID','SUPERSEDED'];

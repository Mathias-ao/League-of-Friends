import type {QualifiedEventEvidence} from '../integration/eventEvidence.js';

export const PLAYER_CHRONICLE_VERSION: "AOF_PLAYER_CHRONICLE_V2";

export interface PlayerChronicleProjectionInput {
  ownerPlayerId?: string;
  chapters?: unknown[];
  history?: unknown;
  names?: Record<string,string>;
  eventEvidence?: readonly QualifiedEventEvidence[];
}

export function projectPlayerChronicle(input?: PlayerChronicleProjectionInput): any;

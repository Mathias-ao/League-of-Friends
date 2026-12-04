export type TestimonyKind='ELIMINATED_BY'|'SURVIVED'|'STANDING_DEFEAT'|'RESIGNED'|'DISCONNECTED'|'UNATTRIBUTED';
export type BattleTestimony={kind:TestimonyKind;eliminatorPlayerId?:string};
export interface BattleReckoning {
  matchId:string;
  phase:'COLLECTING'|'REVEALED'|'PENDING';
  cutoffAt:string|null;
  viewerPlayerId:string;
  canSubmit:boolean;
  revision:string|null;
  participants:{
    playerId:string;
    submitted:boolean;
    readiness:'SEALED'|'VERIFIED_SURVIVOR'|'PENDING';
    officialWinner:boolean|null;
    survival:'STANDING'|'FALLEN'|'UNKNOWN';
    testimony?:BattleTestimony;
    attribution?:'PENDING'|'REVIEW'|'CREDITED'|'REJECTED';
    gold?:number;
    attributionDisputed?:boolean;
  }[];
}
export interface ReckoningReviewClaim {
  fallenPlayerId:string;
  eliminatorPlayerId:string;
  authorityRevision:string;
}
